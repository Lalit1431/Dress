"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { PlatformLogo } from "@/components/shared/PlatformLogo";
import { InstagramIcon } from "@/components/shared/ui/Icons";
import { PLATFORM_AGENCY_CONFIG } from "@/config/platform-marketing.config";
import { cn } from "@/lib/utils";
import { PlatformThemeProvider, usePlatformAppearance } from "./PlatformThemeProvider";

function PlatformShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { resolvedTheme, toggleTheme, lang, toggleLang, t } = usePlatformAppearance();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = [
    { href: "/", label: t.nav.home, active: pathname === "/" },
    { href: "/templates", label: t.nav.templates, active: pathname?.startsWith("/templates") },
    { href: "/features", label: t.nav.features, active: pathname === "/features" },
    { href: "/pricing", label: t.nav.pricing, active: pathname === "/pricing" },
    { href: "/#how-it-works", label: t.nav.howItWorks, active: false },
    { href: "/about", label: t.nav.about, active: pathname === "/about" },
    { href: "/contact", label: t.nav.contact, active: pathname === "/contact" },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--platform-bg)] text-[var(--platform-text)]">
      <a
        href="#platform-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[70] focus:rounded-[8px] focus:bg-[var(--platform-accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--platform-on-accent)]"
      >
        {t.nav.skipToContent}
      </a>

      {/* Sticky Navigation Bar (76-88px height, crisp single-row desktop spacing) */}
      <header
        className={cn(
          "sticky top-0 z-50 border-b transition-all duration-200",
          scrolled
            ? "border-[var(--platform-border)] bg-[var(--platform-bg)]/92 shadow-xs backdrop-blur-md"
            : "border-[var(--platform-border)]/70 bg-[var(--platform-bg)]/95"
        )}
      >
        <div className="platform-container flex h-[76px] items-center justify-between gap-3 xl:h-[84px] xl:gap-6">
          <Link
            href="/"
            aria-label={PLATFORM_AGENCY_CONFIG.brandName}
            className="flex min-w-0 shrink-0 items-center rounded-[8px] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none"
          >
            <PlatformLogo
              variant="horizontal"
              alt={PLATFORM_AGENCY_CONFIG.brandName}
              className="h-8 w-auto sm:h-9 xl:h-10"
            />
          </Link>

          <nav
            aria-label="Platform Primary Navigation"
            className="hidden items-center gap-4 xl:flex 2xl:gap-7"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "rounded px-1.5 py-1 text-[14px] font-medium whitespace-nowrap transition-colors duration-150 focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none 2xl:text-[15.5px]",
                  item.active
                    ? "font-semibold text-[var(--platform-accent-text)]"
                    : "text-[var(--platform-text-secondary)] hover:text-[var(--platform-text)]"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleLang}
              aria-pressed={lang === "mr"}
              data-testid="platform-lang-toggle"
              className="cursor-pointer rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none xl:px-3.5 xl:py-2 xl:text-[13px]"
            >
              {t.nav.langToggle}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === "dark" ? t.nav.themeLightAria : t.nav.themeDarkAria}
              aria-pressed={resolvedTheme === "dark"}
              data-testid="platform-theme-toggle"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] transition-colors hover:border-[var(--platform-accent)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none xl:h-10 xl:w-10"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4 xl:h-[18px] xl:w-[18px]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 xl:h-[18px] xl:w-[18px]" aria-hidden="true" />
              )}
            </button>

            <Link
              href="/contact"
              className="hidden h-10 items-center rounded-[10px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-4 text-[14px] font-semibold whitespace-nowrap text-[var(--platform-text)] transition-colors hover:bg-[var(--platform-surface-subtle)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:outline-none sm:inline-flex xl:h-11 xl:px-5"
            >
              {t.nav.bookDemo}
            </Link>

            <Link
              href="/pricing"
              className="hidden h-10 items-center gap-1.5 rounded-[10px] bg-[var(--platform-accent)] px-4 text-[14px] font-semibold whitespace-nowrap text-[var(--platform-on-accent)] transition-colors hover:bg-[var(--platform-accent-hover)] focus:ring-2 focus:ring-[var(--platform-accent)] focus:ring-offset-2 focus:outline-none sm:inline-flex xl:h-11 xl:px-5"
            >
              <span>{t.nav.getStarted}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? t.nav.closeMenuAria : t.nav.openMenuAria}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] text-[var(--platform-text)] xl:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen ? (
          <div className="border-t border-[var(--platform-border)] bg-[var(--platform-bg)] px-4 py-4 xl:hidden">
            <nav aria-label="Mobile Navigation" className="flex flex-col gap-2">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "rounded-[8px] px-3 py-2.5 text-[15px] font-medium transition-colors",
                    item.active
                      ? "bg-[var(--platform-accent-soft)] font-semibold text-[var(--platform-accent-text)]"
                      : "text-[var(--platform-text-secondary)] hover:bg-[var(--platform-surface-subtle)] hover:text-[var(--platform-text)]"
                  )}
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--platform-border)] pt-3">
                <Link
                  href="/contact"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[8px] border border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] px-3 py-3 text-center text-[14px] font-semibold text-[var(--platform-text)]"
                >
                  {t.nav.bookDemo}
                </Link>
                <Link
                  href="/pricing"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[8px] bg-[var(--platform-accent)] px-3 py-3 text-center text-[14px] font-semibold text-[var(--platform-on-accent)]"
                >
                  {t.nav.getStarted}
                </Link>
              </div>
            </nav>
          </div>
        ) : null}
      </header>

      <main id="platform-main-content" className="flex-1">
        {children}
      </main>

      {/* Multi-Column Agency Footer */}
      <footer className="border-t border-[var(--platform-border)] bg-[var(--platform-bg-secondary)] py-14 lg:py-16">
        <div className="platform-container">
          <div className="grid grid-cols-1 gap-10 border-b border-[var(--platform-border)] pb-12 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex flex-col gap-3.5">
              <Link href="/" aria-label={PLATFORM_AGENCY_CONFIG.brandName} className="inline-flex self-start">
                <PlatformLogo
                  variant="horizontal"
                  alt={PLATFORM_AGENCY_CONFIG.brandName}
                  className="h-8 w-auto sm:h-9"
                />
              </Link>
              <p className="text-[14px] leading-[22px] text-[var(--platform-text-secondary)]">
                {t.footer.tagline}
              </p>
            </div>

            <div>
              <h3 className="mb-3.5 text-[13px] font-semibold tracking-[0.4px] text-[var(--platform-text)] uppercase">
                {t.footer.platformHeading}
              </h3>
              <ul className="flex flex-col gap-2.5 text-[14px] text-[var(--platform-text-secondary)]">
                <li>
                  <Link href="/templates" className="hover:text-[var(--platform-text)]">
                    {t.nav.templates}
                  </Link>
                </li>
                <li>
                  <Link href="/#live-demo" className="hover:text-[var(--platform-text)]">
                    {t.liveDemo.openFullDemo}
                  </Link>
                </li>
                <li>
                  <Link href="/features" className="hover:text-[var(--platform-text)]">
                    {t.nav.features}
                  </Link>
                </li>
                <li>
                  <Link href="/pricing" className="hover:text-[var(--platform-text)]">
                    {t.nav.pricing}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3.5 text-[13px] font-semibold tracking-[0.4px] text-[var(--platform-text)] uppercase">
                {t.footer.industriesHeading}
              </h3>
              <ul className="flex flex-col gap-2.5 text-[14px] text-[var(--platform-text-secondary)]">
                <li>
                  <Link href="/templates/designer-dresses" className="hover:text-[var(--platform-text)]">
                    Designer Dresses
                  </Link>
                </li>
                <li>
                  <Link href="/templates/jewellery-maison" className="hover:text-[var(--platform-text)]">
                    Jewellery Maison
                  </Link>
                </li>
                <li>
                  <Link href="/templates/basic-essential" className="hover:text-[var(--platform-text)]">
                    Essential Storefront
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3.5 text-[13px] font-semibold tracking-[0.4px] text-[var(--platform-text)] uppercase">
                {t.footer.companyHeading}
              </h3>
              <ul className="flex flex-col gap-2.5 text-[14px] text-[var(--platform-text-secondary)]">
                <li>
                  <Link href="/about" className="hover:text-[var(--platform-text)]">
                    {t.nav.about}
                  </Link>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-[var(--platform-text)]">
                    {t.nav.contact}
                  </Link>
                </li>
                <li>
                  <Link href="/#faq" className="hover:text-[var(--platform-text)]">
                    FAQ
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-3.5 text-[13px] font-semibold tracking-[0.4px] text-[var(--platform-text)] uppercase">
                {t.footer.contactHeading}
              </h3>
              <ul className="flex flex-col gap-2.5 text-[14px] text-[var(--platform-text-secondary)]">
                <li>{PLATFORM_AGENCY_CONFIG.phone}</li>
                <li>
                  <a
                    href={`mailto:${PLATFORM_AGENCY_CONFIG.email}`}
                    className="hover:text-[var(--platform-text)]"
                  >
                    {PLATFORM_AGENCY_CONFIG.email}
                  </a>
                </li>
                <li>
                  <a
                    href={`https://wa.me/${PLATFORM_AGENCY_CONFIG.whatsappDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[var(--platform-text)]"
                  >
                    {t.footer.whatsappSupport}
                  </a>
                </li>
                <li>
                  <a
                    href={PLATFORM_AGENCY_CONFIG.social.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 hover:text-[var(--platform-text)]"
                  >
                    <InstagramIcon className="h-3.5 w-3.5" />
                    <span>{PLATFORM_AGENCY_CONFIG.social.instagramHandle}</span>
                  </a>
                </li>
                <li>{PLATFORM_AGENCY_CONFIG.cityLabel}</li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-8 text-[14px] text-[var(--platform-text-secondary)]">
            <span>
              © {new Date().getFullYear()} {PLATFORM_AGENCY_CONFIG.brandName}. {t.footer.copyrightSuffix}
            </span>
            <div className="flex flex-wrap items-center gap-6">
              <Link href="/contact" className="hover:text-[var(--platform-text)]">
                {t.footer.privacy}
              </Link>
              <Link href="/contact" className="hover:text-[var(--platform-text)]">
                {t.footer.terms}
              </Link>
              <button
                type="button"
                onClick={toggleLang}
                className="cursor-pointer font-medium text-[var(--platform-accent-text)] hover:underline"
              >
                {t.footer.switchLangLabel}
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PlatformShell({ children }: { children: React.ReactNode }) {
  return (
    <PlatformThemeProvider>
      <PlatformShellInner>{children}</PlatformShellInner>
    </PlatformThemeProvider>
  );
}
