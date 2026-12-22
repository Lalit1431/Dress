"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { megaMenuCategories, megaMenuFeatured } from "@/data/navigation";
import { useBrand, usePackage, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { CategoryImageFrame } from "@/components/shared/ui/CategoryImageFrame";
import { buildCollectionHref } from "@/lib/routing/storefront-routes";

interface MegaMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MegaMenu({ isOpen, onClose }: MegaMenuProps) {
  const prefersReduced = useReducedMotion();
  const { source, categories } = usePlatform();
  const { brand } = useBrand();
  const { designVariant, isDemoMode } = usePackage();

  const useDynamicCategories =
    !isDemoMode ||
    ((source === "d1_tenant" || brand.industry === "jewellery" || designVariant === "jewellery") &&
      categories.length > 0);

  const categoryLinks = useDynamicCategories
    ? categories.map((c) => ({ label: c.title, href: buildCollectionHref(c.slug, { isDemoMode }) }))
    : megaMenuCategories;

  const featuredCards = useDynamicCategories
    ? categories.slice(0, 3).map((c) => ({
        title: c.title,
        subtitle: c.subtitle,
        href: buildCollectionHref(c.slug, { isDemoMode }),
        image: c.image,
        slug: c.slug,
      }))
    : megaMenuFeatured;

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="border-gold/25 bg-ivory absolute inset-x-0 top-full z-40 border-b shadow-[0_24px_60px_-15px_rgba(36,33,36,0.18)]"
          role="region"
          aria-label="Collections mega menu"
        >
          <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-8 px-6 py-10 lg:px-12">
            {/* Left column: curated categories */}
            <div className="border-gold/20 col-span-3 border-r pr-6">
              <p className="text-burgundy mb-4 text-[10px] font-semibold tracking-[0.26em] uppercase">
                Curated Categories
              </p>
              <ul className="space-y-2.5">
                {categoryLinks.map((cat) => (
                  <li key={cat.href}>
                    <Link
                      href={cat.href}
                      onClick={onClose}
                      className="group text-charcoal/85 hover:text-burgundy flex items-center justify-between py-1 text-sm transition-colors"
                    >
                      <span>{cat.label}</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href={buildCollectionHref("all", { isDemoMode })}
                onClick={onClose}
                className="editorial-link text-burgundy mt-6 text-[11px] font-medium tracking-[0.2em] uppercase"
              >
                <span>View All Ensembles</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Right columns: 3 editorial image cards */}
            <div className="col-span-9">
              <p className="text-muted-text mb-4 text-[10px] font-semibold tracking-[0.26em] uppercase">
                Editorial Highlights
              </p>
              <div className="grid grid-cols-3 gap-6">
                {featuredCards.map((item) => (
                  <Link
                    key={item.slug}
                    href={item.href}
                    onClick={onClose}
                    className="group block overflow-hidden"
                  >
                    <div className="bg-ivory-muted relative aspect-[4/3] w-full overflow-hidden">
                      <CategoryImageFrame
                        src={item.image}
                        alt={item.title}
                        sizes="(max-width: 1280px) 25vw, 320px"
                        className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                      />
                      <div className="from-charcoal/40 absolute inset-0 bg-gradient-to-t via-transparent to-transparent opacity-60 transition-opacity group-hover:opacity-80" />
                    </div>
                    <div className="mt-3">
                      <h3 className="font-display text-charcoal group-hover:text-burgundy text-base transition-colors">
                        {item.title}
                      </h3>
                      <p className="text-muted-text mt-0.5 text-xs">{item.subtitle}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
