"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { heroSlides } from "@/data/editorial";
import { Button } from "@/components/shared/ui/Button";
import { cn } from "@/lib/utils";

export function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });

  const mainParallaxY = useTransform(scrollYProgress, [0, 1], [0, 48]);
  const accentParallaxY = useTransform(scrollYProgress, [0, 1], [0, -32]);

  useEffect(() => {
    if (isPaused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroSlides.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [isPaused, prefersReduced]);

  const currentSlide = heroSlides[activeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % heroSlides.length);
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Luxury fashion campaign hero"
      className="border-gold/25 bg-ivory relative overflow-hidden border-b"
    >
      {/* Subtle architectural background accent */}
      <div
        className="bg-ivory-muted/65 pointer-events-none absolute top-0 right-0 hidden h-full w-[38%] lg:block"
        aria-hidden="true"
      />
      <div
        className="border-gold/35 pointer-events-none absolute top-10 left-8 hidden h-24 w-24 border-t border-l lg:block"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-12 lg:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Editorial Copy */}
          <div className="relative z-10 order-2 lg:order-1 lg:col-span-5 lg:pr-4">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentSlide.id}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex items-center gap-3">
                  <span className="bg-gold h-px w-8" aria-hidden="true" />
                  <p className="text-burgundy text-[10px] font-semibold tracking-[0.3em] uppercase sm:text-[11px]">
                    {currentSlide.eyebrow}
                  </p>
                </div>

                <h1 className="font-display text-charcoal mt-5 text-4xl leading-[1.08] font-normal tracking-[-0.02em] sm:text-5xl lg:text-[3.5rem] xl:text-[4rem]">
                  <span className="block">{currentSlide.headlineLine1}</span>
                  <span className="font-editorial text-burgundy mt-1 block italic">
                    {currentSlide.headlineLine2}
                  </span>
                </h1>

                <p className="text-muted-text mt-5 max-w-md text-sm leading-relaxed sm:text-base">
                  {currentSlide.description}
                </p>

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                  <Button asChild size="lg">
                    <Link href={currentSlide.primaryCta.href}>{currentSlide.primaryCta.label}</Link>
                  </Button>
                  <Button asChild variant="secondary" size="lg">
                    <Link href={currentSlide.secondaryCta.href}>
                      {currentSlide.secondaryCta.label}
                    </Link>
                  </Button>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Slide Controls & Indicators */}
            <div className="border-gold/25 mt-10 flex items-center justify-between border-t pt-5">
              <div
                className="flex items-center gap-2.5"
                role="tablist"
                aria-label="Campaign slides"
              >
                {heroSlides.map((slide, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`View campaign slide ${idx + 1}: ${slide.accentCaption}`}
                      onClick={() => setActiveIndex(idx)}
                      className="group relative flex h-7 cursor-pointer items-center py-2"
                    >
                      <span
                        className={cn(
                          "block h-[2px] transition-all duration-500",
                          isActive ? "bg-burgundy w-10" : "bg-charcoal/25 group-hover:bg-gold w-5"
                        )}
                      />
                    </button>
                  );
                })}
                <span className="font-editorial text-muted-text ml-2 text-sm italic">
                  0{activeIndex + 1} / 0{heroSlides.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPaused((prev) => !prev)}
                  aria-label={isPaused ? "Play campaign slideshow" : "Pause campaign slideshow"}
                  className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border bg-white/70 transition-colors"
                >
                  {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous campaign slide"
                  className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border bg-white/70 transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next campaign slide"
                  className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-9 w-9 cursor-pointer items-center justify-center border bg-white/70 transition-colors"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Asymmetrical Editorial Imagery */}
          <div className="relative order-1 lg:order-2 lg:col-span-7">
            <div className="relative mx-auto max-w-2xl lg:mr-0 lg:ml-auto">
              {/* Main Large Editorial Portrait */}
              <motion.div
                style={prefersReduced ? undefined : { y: mainParallaxY }}
                className="relative ml-auto w-[88%] sm:w-[82%] lg:w-[78%]"
              >
                <div className="border-gold/30 bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden border shadow-[0_28px_60px_-24px_rgba(36,33,36,0.28)]">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentSlide.mainImage}
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0.35, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0.35 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      className="relative h-full w-full"
                    >
                      <Image
                        src={currentSlide.mainImage}
                        alt={currentSlide.mainImageAlt}
                        fill
                        preload
                        sizes="(max-width: 1024px) 85vw, 45vw"
                        className="object-cover object-top"
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>
              </motion.div>

              {/* Overlapping Secondary Craft / Detail Frame */}
              <motion.div
                style={prefersReduced ? undefined : { y: accentParallaxY }}
                className="border-gold/45 bg-ivory relative -mt-28 w-[48%] border p-2 shadow-[0_22px_50px_-16px_rgba(36,33,36,0.3)] sm:-mt-40 sm:w-[40%] sm:p-2.5 lg:absolute lg:bottom-8 lg:left-0 lg:mt-0 lg:w-[37%]"
              >
                <div className="bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentSlide.accentImage}
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0.4, scale: 1.02 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0.4 }}
                      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                      className="relative h-full w-full"
                    >
                      <Image
                        src={currentSlide.accentImage}
                        alt={currentSlide.accentImageAlt}
                        fill
                        loading="eager"
                        sizes="(max-width: 1024px) 40vw, 22vw"
                        className="object-cover object-center"
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>
                <p className="text-burgundy mt-2 truncate px-1 text-[10px] font-medium tracking-[0.18em] uppercase">
                  {currentSlide.accentCaption}
                </p>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
