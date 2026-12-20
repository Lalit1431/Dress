"use client";

import React from "react";
import { motion, useReducedMotion, type HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface RevealProps extends HTMLMotionProps<"div"> {
  delay?: number;
  y?: number;
  className?: string;
  children: React.ReactNode;
}

export function EditorialReveal({ children, className, delay = 0, y = 24, ...props }: RevealProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.72,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = "center",
  theme = "light",
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  theme?: "light" | "dark";
  className?: string;
}) {
  const isCentered = align === "center";
  const isDark = theme === "dark";

  return (
    <EditorialReveal
      className={cn("max-w-2xl", isCentered ? "mx-auto text-center" : "text-left", className)}
    >
      {eyebrow ? (
        <p
          className={cn(
            "mb-3 text-[11px] font-medium tracking-[0.28em] uppercase",
            isDark ? "text-gold-light" : "text-burgundy"
          )}
        >
          {eyebrow}
        </p>
      ) : null}
      <h2
        className={cn(
          "font-display text-3xl font-normal tracking-[-0.015em] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]",
          isDark ? "text-ivory" : "text-charcoal"
        )}
      >
        {title}
      </h2>
      {subtitle ? (
        <p
          className={cn(
            "font-editorial mt-3 text-lg italic sm:text-xl",
            isDark ? "text-ivory/80" : "text-muted-text"
          )}
        >
          {subtitle}
        </p>
      ) : null}
      <div
        className={cn(
          "mt-5 flex items-center gap-3",
          isCentered ? "justify-center" : "justify-start"
        )}
        aria-hidden="true"
      >
        <span className="bg-gold/60 h-px w-10" />
        <span className="bg-gold h-1.5 w-1.5 rotate-45" />
        <span className="bg-gold/60 h-px w-10" />
      </div>
    </EditorialReveal>
  );
}
