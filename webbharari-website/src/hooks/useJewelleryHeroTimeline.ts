"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

interface UseJewelleryHeroTimelineOptions {
  enabled?: boolean;
  isMobile?: boolean;
}

/**
 * Orchestrates the Jewellery Maison hero GSAP entrance timeline, continuous slow
 * geometric seal rotation & gemstone glint idle motion, viewport pause/resume,
 * and automatic `prefers-reduced-motion` fallback.
 */
export function useJewelleryHeroTimeline(
  options: UseJewelleryHeroTimelineOptions = {}
) {
  const { enabled = true, isMobile } = options;
  const containerRef = useRef<HTMLElement>(null);
  const sealSpinRef = useRef<gsap.core.Tween | null>(null);
  const idleTweensRef = useRef<gsap.core.Tween[]>([]);
  const hasPlayedRef = useRef(false);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const isCompact =
        isMobile ??
        (typeof window !== "undefined" && window.innerWidth < 1024);

      const speedFactor = isCompact ? 0.72 : 1;
      const q = gsap.utils.selector(root);

      const eyebrow = q("[data-j-hero-eyebrow]");
      const titleLines = q("[data-j-hero-title-line]");
      const subtitle = q("[data-j-hero-subtitle]");
      const modeSwitch = q("[data-j-hero-mode]");
      const ctas = q("[data-j-hero-cta]");
      const mainFrame = q("[data-j-hero-frame]");
      const insetCard = q("[data-j-hero-inset]");
      const sealWrap = q("[data-j-hero-seal]");
      const sealRing = q("[data-j-hero-seal-ring]");
      const facets = q("[data-j-hero-facet]");
      const categoryChips = q("[data-j-hero-cat]");
      const floatItems = q("[data-j-hero-float]");

      if (!enabled || prefersReducedMotion || hasPlayedRef.current) {
        gsap.set(
          [
            eyebrow,
            titleLines,
            subtitle,
            modeSwitch,
            ctas,
            mainFrame,
            insetCard,
            sealWrap,
            facets,
            categoryChips,
          ],
          {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            filter: "blur(0px)",
            clearProps: "filter",
          }
        );
        return;
      }

      // Stage 1: Set initial state without causing layout shift
      gsap.set(eyebrow, { opacity: 0, y: 14 });
      gsap.set(titleLines, { opacity: 0, y: 34, filter: "blur(10px)" });
      gsap.set(subtitle, { opacity: 0, y: 18, filter: "blur(6px)" });
      gsap.set(modeSwitch, { opacity: 0, y: 16 });
      gsap.set(ctas, { opacity: 0, y: 18 });
      gsap.set(mainFrame, { opacity: 0, y: 42, scale: 0.96, filter: "blur(8px)" });
      gsap.set(insetCard, { opacity: 0, y: 26, x: 14, scale: 0.95 });
      gsap.set(sealWrap, { opacity: 0, scale: 0.85 });
      gsap.set(facets, { opacity: 0, scale: 0.5, rotation: -30 });
      gsap.set(categoryChips, { opacity: 0, y: 14, filter: "blur(4px)" });

      const startIdleMotion = () => {
        if (prefersReducedMotion || !enabled) return;

        idleTweensRef.current.forEach((t) => t.kill());
        idleTweensRef.current = [];
        sealSpinRef.current?.kill();

        if (sealRing.length > 0) {
          sealSpinRef.current = gsap.to(sealRing, {
            rotation: 360,
            duration: 22,
            repeat: -1,
            ease: "none",
            transformOrigin: "50% 50%",
          });
        }

        if (facets.length > 0) {
          facets.forEach((el, idx) => {
            idleTweensRef.current.push(
              gsap.to(el, {
                rotation: idx % 2 === 0 ? "+=14" : "-=14",
                scale: idx % 2 === 0 ? 1.12 : 0.9,
                opacity: 0.85,
                duration: 2.8 + idx * 0.45,
                yoyo: true,
                repeat: -1,
                ease: "sine.inOut",
              })
            );
          });
        }

        if (floatItems.length > 0 && !isCompact) {
          floatItems.forEach((el, idx) => {
            idleTweensRef.current.push(
              gsap.to(el, {
                y: idx % 2 === 0 ? -5 : 5,
                duration: 3.4 + idx * 0.5,
                yoyo: true,
                repeat: -1,
                ease: "sine.inOut",
              })
            );
          });
        }
      };

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          hasPlayedRef.current = true;
          gsap.set(
            [
              eyebrow,
              titleLines,
              subtitle,
              modeSwitch,
              ctas,
              mainFrame,
              insetCard,
              sealWrap,
              facets,
              categoryChips,
            ],
            { clearProps: "filter" }
          );
          startIdleMotion();
        },
      });

      // Stage 2: Headline & Facet Reveal
      tl.to(eyebrow, { opacity: 1, y: 0, duration: 0.45 * speedFactor }, 0.12 * speedFactor)
        .to(
          titleLines,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.72 * speedFactor,
            stagger: 0.1 * speedFactor,
          },
          0.2 * speedFactor
        )
        .to(
          facets,
          {
            opacity: 1,
            scale: 1,
            rotation: 0,
            duration: 0.55 * speedFactor,
            stagger: 0.08 * speedFactor,
            ease: "back.out(1.4)",
          },
          0.32 * speedFactor
        )
        .to(
          subtitle,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.58 * speedFactor,
          },
          0.42 * speedFactor
        );

      // Stage 3: Dual Arch Gallery & Inset Card
      tl.to(
        mainFrame,
        {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: "blur(0px)",
          duration: 0.85 * speedFactor,
          ease: "power3.out",
        },
        0.3 * speedFactor
      )
        .to(
          insetCard,
          {
            opacity: 1,
            y: 0,
            x: 0,
            scale: 1,
            duration: 0.65 * speedFactor,
          },
          0.62 * speedFactor
        )
        .to(
          sealWrap,
          {
            opacity: 1,
            scale: 1,
            duration: 0.55 * speedFactor,
            ease: "back.out(1.2)",
          },
          0.74 * speedFactor
        );

      // Stage 4: Mode Switcher & CTAs
      tl.to(
        modeSwitch,
        {
          opacity: 1,
          y: 0,
          duration: 0.45 * speedFactor,
        },
        0.6 * speedFactor
      ).to(
        ctas,
        {
          opacity: 1,
          y: 0,
          duration: 0.5 * speedFactor,
        },
        0.72 * speedFactor
      );

      // Stage 5: Category Strip Sequential Reveal
      if (categoryChips.length > 0) {
        tl.to(
          categoryChips,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.46 * speedFactor,
            stagger: 0.08 * speedFactor,
          },
          0.95 * speedFactor
        );
      }

      return () => {
        tl.kill();
        sealSpinRef.current?.kill();
        idleTweensRef.current.forEach((t) => t.kill());
        idleTweensRef.current = [];
      };
    },
    { scope: containerRef, dependencies: [enabled, isMobile] }
  );

  // Pause non-essential idle animations when scrolled offscreen
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries[0]?.isIntersecting ?? true;
        if (isVisible) {
          sealSpinRef.current?.resume();
          idleTweensRef.current.forEach((t) => t.resume());
        } else {
          sealSpinRef.current?.pause();
          idleTweensRef.current.forEach((t) => t.pause());
        }
      },
      { threshold: 0.05 }
    );

    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return { containerRef, sealSpinRef };
}
