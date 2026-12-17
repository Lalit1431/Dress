"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Orchestrates GSAP + ScrollTrigger entrance choreography, continuous hero float,
 * optional desktop pointer parallax, and scroll-triggered section staggers with full
 * reduced-motion respect and automatic React unmount cleanup.
 */
export function usePlatformLandingMotion() {
  const scopeRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = scopeRef.current;
      if (!root || typeof window === "undefined") return;

      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReducedMotion) return;

      const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

      // 1. Staggered hero copy + mockup layer entrance
      const heroItems = root.querySelectorAll<HTMLElement>("[data-hero-reveal]");
      if (heroItems.length > 0) {
        gsap.from(heroItems, {
          y: 22,
          opacity: 0,
          duration: 0.65,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      }

      const heroMockups = root.querySelectorAll<HTMLElement>("[data-hero-mockup]");
      if (heroMockups.length > 0) {
        gsap.from(heroMockups, {
          y: 28,
          opacity: 0,
          scale: 0.97,
          duration: 0.75,
          stagger: 0.12,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      }

      // 2. Subtle floating depth for secondary mockups on desktop
      if (!isCoarsePointer) {
        root.querySelectorAll<HTMLElement>("[data-float-layer]").forEach((el, idx) => {
          gsap.to(el, {
            y: idx % 2 === 0 ? -7 : 7,
            duration: 3.6 + idx * 0.6,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
        });
      }

      // 3. ScrollTrigger reveals for sections & bento/timeline grids
      root.querySelectorAll<HTMLElement>("[data-scroll-reveal]").forEach((section) => {
        gsap.from(section, {
          y: 24,
          opacity: 0,
          duration: 0.6,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: section,
            start: "top 86%",
            once: true,
          },
        });
      });

      root.querySelectorAll<HTMLElement>("[data-stagger-group]").forEach((group) => {
        const items = group.querySelectorAll<HTMLElement>("[data-stagger-item]");
        if (items.length === 0) return;
        gsap.from(items, {
          y: 20,
          opacity: 0,
          duration: 0.5,
          stagger: 0.07,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: group,
            start: "top 84%",
            once: true,
          },
        });
      });

      ScrollTrigger.refresh();
    },
    { scope: scopeRef }
  );

  // Subtle pointer parallax on non-touch desktop hero
  useEffect(() => {
    const root = scopeRef.current;
    if (!root || typeof window === "undefined") return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.matchMedia("(pointer: coarse)").matches
    ) {
      return;
    }

    const heroSection = root.querySelector<HTMLElement>("[data-parallax-stage]");
    if (!heroSection) return;

    const layers = Array.from(heroSection.querySelectorAll<HTMLElement>("[data-parallax-depth]"));
    if (layers.length === 0) return;

    const onMove = (e: MouseEvent) => {
      const rect = heroSection.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;

      layers.forEach((layer) => {
        const depth = Number(layer.dataset.parallaxDepth || "10");
        gsap.to(layer, {
          x: nx * depth,
          y: ny * depth,
          duration: 0.55,
          ease: "power2.out",
          overwrite: "auto",
        });
      });
    };

    const onLeave = () => {
      layers.forEach((layer) => {
        gsap.to(layer, {
          x: 0,
          y: 0,
          duration: 0.65,
          ease: "power2.out",
          overwrite: "auto",
        });
      });
    };

    heroSection.addEventListener("mousemove", onMove, { passive: true });
    heroSection.addEventListener("mouseleave", onLeave);
    return () => {
      heroSection.removeEventListener("mousemove", onMove);
      heroSection.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return scopeRef;
}
