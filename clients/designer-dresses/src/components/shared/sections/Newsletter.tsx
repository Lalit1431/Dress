"use client";

import React, { useState } from "react";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { useBrand, usePackage } from "@/components/shared/providers/PlatformProvider";
import { validateEmail } from "@/lib/validation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";
import { EditorialReveal } from "@/components/shared/ui/MotionPrimitives";

export function Newsletter() {
  const { brand } = useBrand();
  const { isDemoMode } = usePackage();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateEmail(email);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSubmittedEmail(email.trim());
    setEmail("");
  };

  return (
    <section
      id="newsletter"
      aria-label="Newsletter Subscription"
      className="bg-ivory-muted/65 py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
        <EditorialReveal>
          <p className="text-burgundy text-[11px] font-medium tracking-[0.28em] uppercase">
            Private Preview List
          </p>
          <h2 className="font-display text-charcoal mt-3 text-3xl font-normal sm:text-4xl lg:text-[2.65rem]">
            {brand.industry === "jewellery"
              ? "Your Private Vault Preview"
              : "Your Front Row to Fashion"}
          </h2>
          <p className="font-editorial text-muted-text mx-auto mt-3 max-w-xl text-lg italic sm:text-xl">
            {brand.industry === "jewellery"
              ? "Be the first to discover heirloom gold, diamond, bridal and contemporary jewellery drops."
              : "Be the first to discover new collections, exclusive updates and fashion inspiration."}
          </p>

          {submittedEmail ? (
            <div className="border-gold/45 mx-auto mt-8 max-w-lg border bg-white px-6 py-5 text-center shadow-sm">
              <CheckCircle2
                className="text-burgundy mx-auto h-7 w-7"
                strokeWidth={1.6}
                aria-hidden="true"
              />
              <p className="font-display text-charcoal mt-2 text-lg">
                {isDemoMode
                  ? "Thank you for subscribing (Demonstration Preview)"
                  : "Thank you for joining our circle"}
              </p>
              <p className="text-muted-text mt-1 text-xs">
                {isDemoMode ? (
                  <>
                    <strong>{submittedEmail}</strong> passed frontend validation. Live mailing list
                    integration will be connected in the backend phase.
                  </>
                ) : (
                  <>
                    We have recorded <strong>{submittedEmail}</strong> for upcoming collection
                    updates from {brand.businessName}.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setSubmittedEmail(null)}
                className="text-burgundy mt-3 cursor-pointer text-[11px] font-medium tracking-[0.18em] uppercase underline-offset-4 hover:underline"
              >
                Test Another Email
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mx-auto mt-8 max-w-lg">
              <div className="flex flex-col gap-3 sm:flex-row">
                <label htmlFor="newsletter-email" className="sr-only">
                  Email Address
                </label>
                <input
                  id="newsletter-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your email address"
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "newsletter-error" : undefined}
                  className={cn(
                    "text-charcoal placeholder:text-muted-text/75 focus:border-burgundy h-12 flex-1 border bg-white px-4 text-sm focus:outline-none",
                    error ? "border-red-600" : "border-charcoal/20"
                  )}
                />
                <Button type="submit" size="lg" className="h-12 shrink-0">
                  <span>Subscribe</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              {error ? (
                <p id="newsletter-error" className="mt-2 text-left text-xs text-red-700">
                  {error}
                </p>
              ) : isDemoMode ? (
                <p className="text-muted-text mt-2.5 text-[11px]">
                  Frontend demonstration validation — no external email subscription is sent.
                </p>
              ) : null}
            </form>
          )}

          {brand.social.instagramUrl ? (
            <div className="mt-7 flex items-center justify-center">
              <a
                href={brand.social.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="editorial-link text-charcoal hover:text-burgundy text-xs font-medium tracking-[0.2em] uppercase"
              >
                <InstagramIcon className="text-burgundy h-4 w-4" />
                <span>Follow {brand.social.instagramHandle || brand.businessName}</span>
              </a>
            </div>
          ) : null}
        </EditorialReveal>
      </div>
    </section>
  );
}
