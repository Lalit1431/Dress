"use client";

import React from "react";
import Image from "next/image";
import { MessageCircle, Play, ShoppingBag } from "lucide-react";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand, usePlatform } from "@/components/shared/providers/PlatformProvider";
import { buildProductWhatsAppUrl } from "@/lib/utils";
import { EditorialReveal, SectionHeader } from "@/components/shared/ui/MotionPrimitives";
import { Button } from "@/components/shared/ui/Button";

export function InstagramGallery() {
  const { openQuickView } = useStore();
  const { brand } = useBrand();
  const { instagramPosts, products } = usePlatform();

  if (instagramPosts.length === 0) return null;

  return (
    <section
      id="instagram"
      aria-label="Shop the Instagram Look"
      className="py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col items-center justify-between gap-6 md:flex-row md:items-end">
          <SectionHeader
            eyebrow={brand.social.instagramHandle}
            title="From Our Feed to Your Wardrobe"
            subtitle="Discover the looks you love on Instagram."
            align="left"
          />

          <div className="flex flex-col items-start gap-2 md:items-end">
            <Button asChild variant="secondary">
              <a href={brand.social.instagramUrl} target="_blank" rel="noopener noreferrer">
                <InstagramIcon className="h-4 w-4" />
                <span>Follow Us on Instagram</span>
              </a>
            </Button>
            <p className="text-muted-text text-[11px]">
              Editorial showcase prepared for brand-owned feed photography & reels
            </p>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-5 lg:grid-cols-6">
          {instagramPosts.map((post, idx) => {
            const linkedProduct = products.find((p) => p.id === post.linkedProductId);
            const enquiryUrl = linkedProduct
              ? buildProductWhatsAppUrl({
                  productName: linkedProduct.name,
                  productCode: linkedProduct.code,
                  productSlug: linkedProduct.slug,
                  brandName: brand.businessName,
                  whatsappDigits: brand.contact.whatsappDigits,
                })
              : brand.social.instagramUrl;

            return (
              <EditorialReveal
                key={post.id}
                delay={idx * 0.05}
                className="group border-gold/25 flex flex-col border bg-white"
              >
                <div className="bg-ivory-muted relative aspect-[3/4] w-full overflow-hidden">
                  <Image
                    src={post.image}
                    alt={post.alt}
                    fill
                    sizes="(max-width: 640px) 48vw, (max-width: 1024px) 32vw, 16vw"
                    className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                  />

                  <div
                    className="from-charcoal/80 to-charcoal/20 absolute inset-0 bg-gradient-to-t via-transparent opacity-75 transition-opacity group-hover:opacity-95"
                    aria-hidden="true"
                  />

                  {/* Reel indicator or Instagram mark */}
                  <div className="text-ivory absolute inset-x-3 top-3 flex items-center justify-between">
                    {post.isReel ? (
                      <span className="bg-charcoal/65 inline-flex items-center gap-1 px-2 py-0.5 text-[9px] font-medium tracking-[0.16em] uppercase backdrop-blur-xs">
                        <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        <span>Reel {post.durationLabel}</span>
                      </span>
                    ) : (
                      <span className="bg-charcoal/55 inline-flex items-center px-2 py-0.5 text-[9px] tracking-[0.16em] uppercase backdrop-blur-xs">
                        Lookbook
                      </span>
                    )}
                    <InstagramIcon className="text-ivory/90 h-3.5 w-3.5" />
                  </div>

                  {/* Overlay look actions */}
                  <div className="text-ivory absolute inset-x-3 bottom-3 space-y-2">
                    <p className="font-display text-sm leading-tight">{post.lookLabel}</p>
                    <div className="flex flex-col gap-1.5">
                      {linkedProduct ? (
                        <button
                          type="button"
                          onClick={() => openQuickView(linkedProduct)}
                          className="bg-ivory text-deep-burgundy hover:bg-gold-light inline-flex w-full cursor-pointer items-center justify-center gap-1.5 px-2.5 py-2 text-[9px] font-semibold tracking-[0.16em] uppercase transition-colors"
                        >
                          <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                          <span>Shop This Look</span>
                        </button>
                      ) : null}
                      <a
                        href={enquiryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border-ivory/45 bg-charcoal/45 text-ivory hover:border-gold hover:text-gold-light inline-flex w-full items-center justify-center gap-1.5 border px-2.5 py-1.5 text-[9px] font-medium tracking-[0.16em] uppercase backdrop-blur-xs transition-colors"
                      >
                        <MessageCircle className="h-3 w-3" aria-hidden="true" />
                        <span>Enquire</span>
                      </a>
                    </div>
                  </div>
                </div>
              </EditorialReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
