"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

interface UseHeroTimelineOptions {
  isMobile?: boolean;
}

/**
 * Orchestrates the 6-stage cinematic entrance master timeline once on initial mount,
 * continuous idle animations (rotating badge, twinkling stars, floating accents),
 * viewport IntersectionObserver pause/resume for idle tweens, and full reduced-motion support.
 */
export function useHeroTimeline(options: UseHeroTimelineOptions = {}) {
  const containerRef = useRef<HTMLElement>(null);
  const idleTweensRef = useRef<gsap.core.Tween[]>([]);
  const badgeSpinRef = useRef<gsap.core.Tween | null>(null);
  const hasPlayedRef = useRef(false);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const isCompact =
        options.isMobile ??
        (typeof window !== "undefined" && window.innerWidth < 1024);

      const speedFactor = isCompact ? 0.68 : 1;

      const q = gsap.utils.selector(root);

      const headingWords = q("[data-hero-heading-word]");
      const headingStar = q("[data-hero-heading-star]");
      const headingStarInner = q("[data-hero-heading-star-inner]");
      const subheading = q("[data-hero-subheading]");
      const bgPanel = q("[data-hero-panel]");
      const model = q("[data-hero-model]");
      const leftItems = q("[data-hero-left]");
      const rightItems = q("[data-hero-right]");
      const arrowPath = Array.from(
        root.querySelectorAll<SVGPathElement>("[data-hero-arrow-path]")
      );
      const squigglePath = Array.from(
        root.querySelectorAll<SVGPathElement>("[data-hero-squiggle-path]")
      );
      const arrowHead = q("[data-hero-arrow-head]");
      const categoryItems = q("[data-hero-category]");
      const badgeRing = q("[data-hero-badge-ring]");
      const idleStars = q("[data-hero-idle-star]");
      const floatItems = q("[data-hero-float]");

      // Prepare hand-drawn SVG stroke lengths cleanly
      [...arrowPath, ...squigglePath].forEach((path) => {
        if (typeof path.getTotalLength === "function") {
          const length = path.getTotalLength();
          gsap.set(path, {
            strokeDasharray: length,
            strokeDashoffset: prefersReducedMotion ? 0 : length,
          });
        }
      });

      if (prefersReducedMotion || hasPlayedRef.current) {
        gsap.set(
          [
            headingWords,
            headingStar,
            subheading,
            bgPanel,
            model,
            leftItems,
            rightItems,
            arrowHead,
            categoryItems,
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

      // Stage 1: Initial hidden state (0.0 - 0.3s settle)
      gsap.set(headingWords, { opacity: 0, y: 35, filter: "blur(12px)" });
      gsap.set(headingStar, { opacity: 0, scale: 0.6, rotation: -45 });
      gsap.set(subheading, { opacity: 0, y: 18, filter: "blur(8px)" });
      gsap.set(bgPanel, { opacity: 0, scale: 0.86 });
      gsap.set(model, { opacity: 0, y: 100, scale: 0.96, filter: "blur(10px)" });
      gsap.set(leftItems, { opacity: 0, x: -24, filter: "blur(8px)" });
      gsap.set(rightItems, { opacity: 0, x: 24, filter: "blur(8px)" });
      gsap.set(arrowHead, { opacity: 0, scale: 0.7 });
      gsap.set(categoryItems, { opacity: 0, y: 20, filter: "blur(6px)" });

      const master = gsap.timeline({
        defaults: { ease: "power3.out" },
      });

      // Stage 1 -> Stage 2: Main Heading Reveal (0.3s - 1.1s)
      master
        .to(
          headingWords,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.72 * speedFactor,
            stagger: 0.2 * speedFactor,
            clearProps: "filter",
          },
          0.3 * speedFactor
        )
        .to(
          headingStar,
          {
            opacity: 1,
            scale: 1,
            rotation: 0,
            duration: 0.65 * speedFactor,
            ease: "back.out(1.6)",
          },
          0.42 * speedFactor
        )
        .to(
          subheading,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.58 * speedFactor,
            clearProps: "filter",
          },
          0.75 * speedFactor
        );

      // Stage 3: Decorative Panel & Fashion Model Reveal (0.5s - 1.6s)
      master
        .to(
          bgPanel,
          {
            opacity: 1,
            scale: 1,
            duration: 0.85 * speedFactor,
            ease: "power2.out",
          },
          0.5 * speedFactor
        )
        .to(
          model,
          {
            opacity: 1,
            y: 0,
            scale: 1,
            filter: "blur(0px)",
            duration: 1.05 * speedFactor,
            ease: "power3.out",
            clearProps: "filter",
          },
          0.55 * speedFactor
        );

      // Stage 4: Left-Side Content Reveal (1.3s - 2.1s)
      if (leftItems.length > 0) {
        master.to(
          leftItems,
          {
            opacity: 1,
            x: 0,
            filter: "blur(0px)",
            duration: 0.65 * speedFactor,
            stagger: 0.12 * speedFactor,
            clearProps: "filter",
          },
          1.3 * speedFactor
        );
      }

      if (squigglePath.length > 0) {
        master.to(
          squigglePath,
          {
            strokeDashoffset: 0,
            duration: 0.65 * speedFactor,
            ease: "power2.out",
          },
          1.55 * speedFactor
        );
      }

      // Stage 5: Right-Side Content & Hand-Drawn Arrow Reveal (1.8s - 2.7s)
      if (rightItems.length > 0) {
        master.to(
          rightItems,
          {
            opacity: 1,
            x: 0,
            filter: "blur(0px)",
            duration: 0.65 * speedFactor,
            stagger: 0.12 * speedFactor,
            clearProps: "filter",
          },
          1.8 * speedFactor
        );
      }

      if (arrowPath.length > 0) {
        master.to(
          arrowPath,
          {
            strokeDashoffset: 0,
            duration: 0.72 * speedFactor,
            ease: "power2.inOut",
          },
          1.95 * speedFactor
        );
      }

      if (arrowHead.length > 0) {
        master.to(
          arrowHead,
          {
            opacity: 1,
            scale: 1,
            duration: 0.25 * speedFactor,
            ease: "back.out(2)",
          },
          2.55 * speedFactor
        );
      }

      // Stage 6: Bottom Category Strip Sequential Reveal (2.5s - 3.4s)
      if (categoryItems.length > 0) {
        master.to(
          categoryItems,
          {
            opacity: 1,
            y: 0,
            filter: "blur(0px)",
            duration: 0.55 * speedFactor,
            stagger: 0.12 * speedFactor,
            clearProps: "filter",
          },
          2.5 * speedFactor
        );
      }

      // Continuous Idle Animations (begin smoothly after entrance reveals)
      const idleTweens: gsap.core.Tween[] = [];
      let isInViewport = true;

      if (badgeRing.length > 0) {
        const spin = gsap.to(badgeRing, {
          rotation: 360,
          duration: 18,
          repeat: -1,
          ease: "none",
          transformOrigin: "50% 50%",
        });
        badgeSpinRef.current = spin;
        idleTweens.push(spin);
      }

      if (headingStarInner.length > 0) {
        const centerStarSpin = gsap.to(headingStarInner, {
          rotation: 360,
          duration: 24,
          repeat: -1,
          ease: "none",
          transformOrigin: "50% 50%",
          paused: true,
        });
        idleTweens.push(centerStarSpin);
      }

      if (idleStars.length > 0) {
        const starTween = gsap.to(idleStars, {
          rotation: 90,
          scale: 1.08,
          opacity: 0.82,
          duration: 4.5,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
          stagger: 0.7,
          paused: true,
        });
        idleTweens.push(starTween);
      }

      if (floatItems.length > 0) {
        const floatTween = gsap.fromTo(
          floatItems,
          { y: -5 },
          {
            y: 5,
            duration: 3.8,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
            stagger: 0.5,
            paused: true,
          }
        );
        idleTweens.push(floatTween);
      }

      idleTweensRef.current = idleTweens;

      master.eventCallback("onComplete", () => {
        hasPlayedRef.current = true;
        if (isInViewport) {
          idleTweensRef.current.forEach((t) => t.resume());
        }
      });

      // Pause non-essential continuous animations when hero leaves viewport
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          idleTweensRef.current.forEach((t) => {
            if (isInViewport) {
              if (hasPlayedRef.current || t === badgeSpinRef.current) {
                t.resume();
              }
            } else {
              t.pause();
            }
          });
        },
        { threshold: 0.05 }
      );
      observer.observe(root);

      return () => {
        observer.disconnect();
        master.kill();
        idleTweensRef.current.forEach((t) => t.kill());
        idleTweensRef.current = [];
        badgeSpinRef.current = null;
      };
    },
    { scope: containerRef }
  );

  // Subtle desktop pointer parallax on the central model (no bounce)
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      window.innerWidth < 1024
    ) {
      return;
    }

    const modelEl = root.querySelector<HTMLElement>("[data-hero-model]");
    const panelEl = root.querySelector<HTMLElement>("[data-hero-panel]");
    if (!modelEl) return;

    const moveModelX = gsap.quickTo(modelEl, "x", { duration: 0.7, ease: "power2.out" });
    const movePanelX = panelEl
      ? gsap.quickTo(panelEl, "x", { duration: 0.9, ease: "power2.out" })
      : null;

    const onPointerMove = (e: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      const normX = (e.clientX - rect.left) / rect.width - 0.5;
      moveModelX(normX * 12);
      movePanelX?.(normX * -8);
    };

    const onPointerLeave = () => {
      moveModelX(0);
      movePanelX?.(0);
    };

    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerleave", onPointerLeave);
    return () => {
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
    };
  }, []);

  return { containerRef, badgeSpinRef };
}
