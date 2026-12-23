"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { adminApiFetch } from "@/components/shared/store-admin/clientApi";
import {
  getDefaultThemeForTemplate,
  getThemesForTemplate,
} from "@/config/brand.config";
import { PLATFORM_TEMPLATE_SHOWCASE } from "@/config/platform-marketing.config";
import {
  buildDefaultTenantHostname,
  buildTenantOriginUrl,
  getTenantUrlEnvironment,
} from "@/lib/routing/tenant-url";
import { cn } from "@/lib/utils";

interface D1PackageItem {
  id: string;
  name: string;
  badge: string;
  oneTimePriceInr: number;
  monthlyPriceInr: number;
  maxProducts: number | null;
  maxStaffUsers: number;
  storageLimitMb?: number;
  freeHostingMonths?: number;
  enabledFeatures?: string[];
}

interface WizardProps {
  onCancel: () => void;
  onSuccess: (message: string) => Promise<void> | void;
}

const STEPS = [
  "Business Details",
  "Category",
  "Plan, Template & Theme",
  "Website Config",
  "Domain",
  "Store Admin",
  "Review",
  "Complete",
] as const;

const CATEGORIES = [
  { id: "clothing", label: "Fashion & Clothing", desc: "Boutiques, lehengas, western & ethnic wear." },
  { id: "saree", label: "Saree Boutique", desc: "Traditional silk, Paithani & Banarasi saree stores." },
  { id: "jewellery", label: "Jewellery", desc: "Bridal, gold, diamond & imitation jewellery." },
  { id: "footwear", label: "Footwear", desc: "Men's, women's & bridal footwear retailers." },
  { id: "cosmetics", label: "Cosmetics & Beauty", desc: "Skincare, makeup & beauty studios." },
] as const;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function formatStorage(mb?: number): string {
  if (!mb) return "500 MB";
  return mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${mb} MB`;
}

export function ClientOnboardingWizard({ onCancel, onSuccess }: WizardProps) {
  const [step, setStep] = useState(0);
  const [packages, setPackages] = useState<D1PackageItem[]>([]);
  const [loadingPkgs, setLoadingPkgs] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSummary, setCreatedSummary] = useState<{
    businessName: string;
    slug: string;
    hostname: string;
    ownerEmail: string;
  } | null>(null);

  // Form state
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  const [industryType, setIndustryType] = useState("clothing");
  const [templateId, setTemplateId] = useState("fashion-couture");
  const [templateVersion, setTemplateVersion] = useState("1.0.0");
  const [themeId, setThemeId] = useState("burgundy-gold");
  const [packageId, setPackageId] = useState("business");

  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#651C32");
  const [secondaryColor, setSecondaryColor] = useState("#C5A46D");
  const [backgroundColor, setBackgroundColor] = useState("#F9F5EF");
  const [defaultLocale, setDefaultLocale] = useState<"en" | "mr">("en");
  const [enableMarathi, setEnableMarathi] = useState(true);
  const [instagramUrl, setInstagramUrl] = useState("");

  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [domainType, setDomainType] = useState<"platform_subdomain" | "custom_domain">(
    "platform_subdomain"
  );
  const [customHostname, setCustomHostname] = useState("");

  const [accountMode, setAccountMode] = useState<"create" | "invite">("create");
  const [ownerPassword, setOwnerPassword] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingPkgs(true);
    void adminApiFetch<{ items?: D1PackageItem[] }>("/api/super-admin/packages").then((res) => {
      if (!active) return;
      if (res.ok && Array.isArray(res.data.items)) {
        setPackages(res.data.items);
      }
      setLoadingPkgs(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!slugTouched) {
      setSlug(slugify(businessName));
    }
  }, [businessName, slugTouched]);

  const templateKey: "fashion" | "jewellery" =
    templateId === "jewellery-maison" ? "jewellery" : "fashion";

  const compatibleTemplates = useMemo(() => {
    if (industryType === "jewellery") {
      return PLATFORM_TEMPLATE_SHOWCASE.filter(
        (t) => t.status === "available" && t.category === "jewellery"
      );
    }
    const fashionAll = PLATFORM_TEMPLATE_SHOWCASE.filter(
      (t) => t.status === "available" && t.category === "fashion"
    );
    if (packageId === "starter") {
      const essential = fashionAll.filter((t) => t.registryTemplateId === "basic-essential");
      return essential.length > 0 ? essential : fashionAll;
    }
    const couture = fashionAll.filter((t) => t.registryTemplateId === "fashion-couture");
    return couture.length > 0 ? couture : fashionAll;
  }, [industryType, packageId]);

  const compatibleThemes = useMemo(
    () => getThemesForTemplate(templateKey),
    [templateKey]
  );

  const selectedTheme =
    compatibleThemes.find((t) => t.id === themeId) ?? compatibleThemes[0];

  const applyThemePreset = (nextThemeId: string, key: "fashion" | "jewellery") => {
    const allowed = getThemesForTemplate(key);
    const resolved =
      allowed.find((p) => p.id === nextThemeId) ??
      allowed.find((p) => p.id === getDefaultThemeForTemplate(key)) ??
      allowed[0];
    if (resolved) {
      setThemeId(resolved.id);
      setPrimaryColor(resolved.colors.primary);
      setSecondaryColor(resolved.colors.accent);
      setBackgroundColor(resolved.colors.background);
    }
  };

  const selectedPkg = packages.find((p) => p.id === packageId) ?? packages[0];
  const freeMonths = selectedPkg?.freeHostingMonths ?? 3;
  const paidMonthsYr1 = Math.max(0, 12 - freeMonths);
  const firstYearTotal = selectedPkg
    ? selectedPkg.oneTimePriceInr + selectedPkg.monthlyPriceInr * paidMonthsYr1
    : 0;

  const tenantUrlEnv = getTenantUrlEnvironment();
  const defaultSubdomainHost = buildDefaultTenantHostname(slug || "store");
  const effectiveHostname =
    domainType === "custom_domain" && customHostname.trim()
      ? customHostname.trim().toLowerCase()
      : defaultSubdomainHost;
  const effectivePreviewUrl = buildTenantOriginUrl(effectiveHostname);

  const validateCurrentStep = (): string | null => {
    if (step === 0) {
      if (businessName.trim().length < 2) return "Enter a valid business name.";
      if (ownerName.trim().length < 2) return "Enter the business owner name.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail.trim()))
        return "Enter a valid owner email address.";
    }
    if (step === 4) {
      if (!slugify(slug)) return "Enter a valid tenant slug.";
      if (domainType === "custom_domain" && !customHostname.includes("."))
        return "Enter a valid custom domain (e.g. shop.example.com).";
    }
    if (step === 5 && accountMode === "create" && ownerPassword.length < 8) {
      return "Temporary password must be at least 8 characters.";
    }
    return null;
  };

  const handleNext = () => {
    const err = validateCurrentStep();
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(STEPS.length - 2, s + 1));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    const res = await adminApiFetch<{
      ok?: boolean;
      error?: string;
      tenant?: { businessName: string; slug: string; hostname: string };
      owner?: { email: string };
    }>("/api/super-admin/tenants/onboard", {
      method: "POST",
      body: JSON.stringify({
        businessName,
        ownerName,
        ownerEmail,
        mobile,
        whatsapp: whatsapp || mobile,
        address,
        description,
        industryType,
        templateId,
        templateVersion,
        themeId: selectedTheme?.id ?? themeId,
        packageId,
        logoUrl,
        primaryColor,
        secondaryColor,
        backgroundColor,
        defaultLocale,
        enableMarathi,
        instagramUrl,
        slug,
        domainType,
        hostname: effectiveHostname,
        accountMode,
        ownerPassword: accountMode === "create" ? ownerPassword : "",
      }),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.data.error ?? "Onboarding failed. Please review your details.");
      return;
    }

    setCreatedSummary({
      businessName: res.data.tenant?.businessName ?? businessName,
      slug: res.data.tenant?.slug ?? slug,
      hostname: res.data.tenant?.hostname ?? effectiveHostname,
      ownerEmail: res.data.owner?.email ?? ownerEmail,
    });
    setStep(7);
    await onSuccess(`Onboarded ${businessName} (status: onboarding, domain pending).`);
  };

  const inputCls =
    "h-10 w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#F97316] focus:outline-none dark:border-[#1E3557] dark:bg-[#0B1220] dark:text-[#F8FAFC]";
  const labelCls = "mb-1 block text-[12px] font-semibold text-[#0F172A] dark:text-[#E2E8F0]";

  return (
    <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-5 shadow-sm sm:p-6 dark:border-[#1E3557] dark:bg-[#102544]">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4 dark:border-[#1E3557]">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[#F97316] uppercase">
            WebBharari Onboarding
          </p>
          <h2 className="text-[20px] font-bold text-[#0F172A] dark:text-white">
            Unified Client Onboarding Wizard
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close onboarding wizard"
          className="cursor-pointer rounded-[8px] border border-[#E2E8F0] p-2 text-[#64748B] hover:text-[#0F172A] dark:border-[#1E3557] dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Stepper */}
      <ol className="mb-6 flex gap-1.5 overflow-x-auto pb-2">
        {STEPS.map((label, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <li
              key={label}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold",
                active
                  ? "bg-[#F97316] text-white"
                  : done
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                    : "bg-[#F1F5F9] text-[#64748B] dark:bg-[#1E3557] dark:text-[#94A3B8]"
              )}
            >
              {done ? <Check className="h-3 w-3" /> : <span>{idx + 1}</span>}
              <span>{label}</span>
            </li>
          );
        })}
      </ol>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      ) : null}

      {/* Step Content */}
      <div className="min-h-[260px]">
        {step === 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Business Name *</label>
              <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Kalakruti Boutique" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Owner Full Name *</label>
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner name" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Owner Email *</label>
              <input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="owner@business.com" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Mobile Number</label>
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+91 98XXXXXXXX" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>WhatsApp Number</label>
              <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="Same as mobile if blank" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Business Address</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="City, State" className={inputCls} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Business Description</label>
              <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description for SEO & storefront..." className={cn(inputCls, "h-auto py-2")} />
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setIndustryType(cat.id);
                  if (cat.id === "jewellery") {
                    setTemplateId("jewellery-maison");
                    setTemplateVersion("2.0.0");
                    applyThemePreset("royal-maharashtrian", "jewellery");
                  } else {
                    setTemplateId("fashion-couture");
                    setTemplateVersion("1.0.0");
                    applyThemePreset("burgundy-gold", "fashion");
                  }
                }}
                className={cn(
                  "cursor-pointer rounded-[12px] border p-4 text-left transition-colors",
                  industryType === cat.id
                    ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                    : "border-[#E2E8F0] hover:border-[#F97316]/60 dark:border-[#1E3557]"
                )}
              >
                <p className="text-[14px] font-bold text-[#0F172A] dark:text-white">{cat.label}</p>
                <p className="mt-1 text-[12px] text-[#64748B] dark:text-[#94A3B8]">{cat.desc}</p>
              </button>
            ))}
          </div>
        ) : null}

        {/* Step 3: Plan, Template & Theme */}
        {step === 2 ? (
          <div className="space-y-6">
            {/* 1. Pricing Plans from Local D1 */}
            <div>
              <h3 className="mb-3 text-[13px] font-bold tracking-wide text-[#0F172A] uppercase dark:text-white">
                1. Choose Plan
              </h3>
              {loadingPkgs ? (
                <div className="flex items-center justify-center py-6 text-[13px] text-[#64748B]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading packages from D1...
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  {packages.map((pkg) => {
                    const active = pkg.id === packageId;
                    const free = pkg.freeHostingMonths ?? 3;
                    const yr1 = pkg.oneTimePriceInr + pkg.monthlyPriceInr * Math.max(0, 12 - free);
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          setPackageId(pkg.id);
                          if (industryType !== "jewellery") {
                            setTemplateId(pkg.id === "starter" ? "basic-essential" : "fashion-couture");
                            setTemplateVersion("1.0.0");
                          }
                        }}
                        className={cn(
                          "cursor-pointer rounded-[14px] border p-4 text-left transition-all",
                          active
                            ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                            : "border-[#E2E8F0] bg-white hover:border-[#F97316]/60 dark:border-[#1E3557] dark:bg-[#0B1220]"
                        )}
                      >
                        <p className="text-[10px] font-bold tracking-wider text-[#F97316] uppercase">
                          {pkg.badge}
                        </p>
                        <p className="mt-1 text-[17px] font-bold text-[#0F172A] dark:text-white">
                          {pkg.name}
                        </p>
                        <p className="mt-1.5 text-[20px] font-bold text-[#0F172A] dark:text-white">
                          ₹{pkg.oneTimePriceInr.toLocaleString("en-IN")}{" "}
                          <span className="text-[11px] font-medium text-[#64748B]">setup</span>
                        </p>
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          {free} months free · ₹{pkg.monthlyPriceInr}/mo after
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {pkg.maxProducts ?? "Unlimited"} products · {formatStorage(pkg.storageLimitMb)}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-[#0F172A] dark:text-[#E2E8F0]">
                          Year 1 Total: ₹{yr1.toLocaleString("en-IN")}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Compatible Templates & Live Theme Preview */}
            <div>
              <h3 className="mb-3 text-[13px] font-bold tracking-wide text-[#0F172A] uppercase dark:text-white">
                2. Select Compatible Template &amp; Theme
              </h3>
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-6">
                  <div className="grid grid-cols-1 gap-3">
                    {compatibleTemplates.map((tpl) => {
                      const regId = tpl.registryTemplateId ?? tpl.id;
                      const active = templateId === regId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            const nextKey: "fashion" | "jewellery" =
                              regId === "jewellery-maison" ? "jewellery" : "fashion";
                            setTemplateId(regId);
                            setTemplateVersion(regId === "jewellery-maison" ? "2.0.0" : "1.0.0");
                            applyThemePreset(getDefaultThemeForTemplate(nextKey), nextKey);
                          }}
                          className={cn(
                            "cursor-pointer overflow-hidden rounded-[12px] border text-left transition-all",
                            active
                              ? "border-2 border-[#F97316] ring-1 ring-[#F97316]/30"
                              : "border-[#E2E8F0] dark:border-[#1E3557]"
                          )}
                        >
                          <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#F8FAFC]">
                            {regId === "jewellery-maison" ? (
                              <div
                                className="flex h-full w-full flex-col"
                                style={{
                                  backgroundColor: selectedTheme?.colors.primary ?? "#541522",
                                  color: selectedTheme?.colors.background ?? "#FFF8EC",
                                }}
                              >
                                <div
                                  className="flex items-center justify-between px-3 py-1.5 text-[7px] font-semibold uppercase"
                                  style={{
                                    backgroundColor: selectedTheme?.colors.primaryDeep ?? "#360B14",
                                    color: selectedTheme?.colors.accentLight ?? "#DFC48C",
                                  }}
                                >
                                  <span>{businessName || "RAJWADA JEWELLERY"}</span>
                                  <span>{selectedPkg?.name ?? "Business"}</span>
                                </div>
                                <div
                                  className="m-2.5 grid flex-1 grid-cols-12 items-center gap-2 rounded-md border p-2.5"
                                  style={{
                                    borderColor: selectedTheme?.colors.accent ?? "#C5A059",
                                    backgroundColor: selectedTheme?.colors.primaryDeep ?? "#360B14",
                                  }}
                                >
                                  <div className="col-span-6 space-y-1">
                                    <p
                                      className="font-display text-[11px] leading-tight uppercase"
                                      style={{ color: selectedTheme?.colors.accentLight ?? "#DFC48C" }}
                                    >
                                      {businessName || "RAJWADA JEWELLERY"}
                                    </p>
                                    <span
                                      className="inline-block rounded px-1.5 py-0.5 text-[6px] font-bold text-[#171717]"
                                      style={{ backgroundColor: selectedTheme?.colors.accent ?? "#C5A059" }}
                                    >
                                      EXPLORE
                                    </span>
                                  </div>
                                  <div className="relative col-span-6 aspect-[4/3] overflow-hidden rounded border border-white/20">
                                    <Image
                                      src={tpl.desktopImage}
                                      alt={tpl.name}
                                      fill
                                      sizes="220px"
                                      className="object-cover object-center"
                                    />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <Image
                                src={tpl.desktopImage}
                                alt={tpl.name}
                                fill
                                sizes="320px"
                                className="object-cover object-top"
                              />
                            )}
                          </div>
                          <div className="p-3">
                            <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">{tpl.name}</p>
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">{tpl.categoryLabel}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className={labelCls}>Theme Preset ({templateKey === "jewellery" ? "Rajwada Jewellery" : "Designer Dresses"})</label>
                    <select
                      value={selectedTheme?.id ?? themeId}
                      onChange={(e) => applyThemePreset(e.target.value, templateKey)}
                      className={inputCls}
                    >
                      {compatibleThemes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Storefront UI Preview */}
                <div className="lg:col-span-6">
                  <div
                    className="flex h-full flex-col overflow-hidden rounded-[12px] border shadow-sm"
                    style={{
                      borderColor: selectedTheme?.colors.accent ?? "#C5A059",
                      backgroundColor: selectedTheme?.colors.background ?? "#FFF8EC",
                    }}
                  >
                    <div
                      className="flex items-center justify-between px-3.5 py-2 text-[10px] font-semibold tracking-wider uppercase"
                      style={{
                        backgroundColor: selectedTheme?.colors.primaryDeep ?? "#360B14",
                        color: selectedTheme?.colors.accentLight ?? "#DFC48C",
                      }}
                    >
                      <span className="truncate">
                        {businessName || (templateKey === "jewellery" ? "Rajwada Jewellery" : "Designer Dresses")}
                      </span>
                      <span>
                        {selectedPkg?.name ?? "Business"} · {packageId === "starter" ? "Starter Banner" : "Full Showcase"}
                      </span>
                    </div>

                    {packageId === "starter" ? (
                      <div
                        className="flex flex-1 flex-col justify-between gap-3 p-4"
                        style={{
                          backgroundColor: selectedTheme?.colors.primary ?? "#541522",
                          color: "#FFFFFF",
                        }}
                      >
                        <div>
                          <p
                            className="text-[9px] font-semibold tracking-[0.2em] uppercase"
                            style={{ color: selectedTheme?.colors.accentLight ?? "#DFC48C" }}
                          >
                            Starter Plan Storefront
                          </p>
                          <p className="font-display mt-1 text-[18px] leading-tight uppercase">
                            {businessName || (templateKey === "jewellery" ? "Rajwada Jewellery" : "Essential Store")}
                          </p>
                          <p className="mt-1 text-[11px] text-white/80">
                            Compact banner, clean category strip &amp; direct WhatsApp enquiries.
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {["Categories", "Catalogue", "WhatsApp"].map((pill) => (
                            <span
                              key={pill}
                              className="rounded border border-white/25 bg-black/20 px-2 py-1 text-center text-[10px] font-semibold"
                            >
                              {pill}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="grid flex-1 grid-cols-12 items-center gap-3 p-4"
                        style={{
                          backgroundColor: selectedTheme?.colors.primary ?? "#541522",
                          color: "#FFFFFF",
                        }}
                      >
                        <div className="col-span-6 space-y-2">
                          <span
                            className="inline-block rounded-full border px-2 py-0.5 text-[8px] font-semibold tracking-wider uppercase"
                            style={{
                              borderColor: selectedTheme?.colors.accent ?? "#C5A059",
                              color: selectedTheme?.colors.accentLight ?? "#DFC48C",
                            }}
                          >
                            {selectedTheme?.name}
                          </span>
                          <p
                            className="font-display text-[17px] leading-tight uppercase"
                            style={{ color: selectedTheme?.colors.accentLight ?? "#DFC48C" }}
                          >
                            {businessName || (templateKey === "jewellery" ? "Rajwada Jewellery" : "Designer Dresses")}
                          </p>
                          <div className="flex gap-1.5 pt-1">
                            <span
                              className="rounded px-2.5 py-1 text-[9px] font-bold text-[#171717]"
                              style={{ backgroundColor: selectedTheme?.colors.accent ?? "#C5A059" }}
                            >
                              Explore
                            </span>
                            <span className="rounded border border-white/35 px-2.5 py-1 text-[9px] font-semibold">
                              WhatsApp
                            </span>
                          </div>
                        </div>
                        <div className="relative col-span-6 aspect-[4/3] overflow-hidden rounded-lg border border-white/25">
                          <Image
                            src={
                              templateKey === "jewellery"
                                ? "/images/jewellery/hero-luxury-bridal.jpg"
                                : "/images/hero/hero-1-main.jpg"
                            }
                            alt="Storefront preview"
                            fill
                            sizes="240px"
                            className="object-cover object-top"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between border-t border-black/10 px-3.5 py-2 text-[11px]">
                      <span className="font-medium text-[#475569]">Theme: {selectedTheme?.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: selectedTheme?.colors.primary }} />
                        <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: selectedTheme?.colors.accent }} />
                        <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: selectedTheme?.colors.background }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Logo URL (optional)</label>
              <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Instagram URL</label>
              <input value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className={inputCls} />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <label className={labelCls}>Primary</label>
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-10 w-full cursor-pointer rounded-[8px] border border-[#E2E8F0]" />
              </div>
              <div>
                <label className={labelCls}>Accent</label>
                <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-10 w-full cursor-pointer rounded-[8px] border border-[#E2E8F0]" />
              </div>
              <div>
                <label className={labelCls}>Background</label>
                <input type="color" value={backgroundColor} onChange={(e) => setBackgroundColor(e.target.value)} className="h-10 w-full cursor-pointer rounded-[8px] border border-[#E2E8F0]" />
              </div>
            </div>
            <div>
              <label className={labelCls}>Default Language</label>
              <select value={defaultLocale} onChange={(e) => setDefaultLocale(e.target.value as "en" | "mr")} className={inputCls}>
                <option value="en">English</option>
                <option value="mr">Marathi (मराठी)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-6 text-[13px] font-medium text-[#0F172A] dark:text-[#E2E8F0]">
              <input type="checkbox" checked={enableMarathi} onChange={(e) => setEnableMarathi(e.target.checked)} className="h-4 w-4 accent-[#F97316]" />
              Enable English &amp; Marathi bilingual storefront
            </label>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Unique Tenant Slug *</label>
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
                placeholder="kalakruti-boutique"
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDomainType("platform_subdomain")}
                className={cn(
                  "cursor-pointer rounded-[10px] border p-3.5 text-left",
                  domainType === "platform_subdomain"
                    ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                    : "border-[#E2E8F0] dark:border-[#1E3557]"
                )}
              >
                <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                  {tenantUrlEnv.isLocal ? "Local Dev Subdomain" : "WebBharari Subdomain"}
                </p>
                <p className="text-[12px] text-[#64748B]">{effectivePreviewUrl}</p>
              </button>
              <button
                type="button"
                onClick={() => setDomainType("custom_domain")}
                className={cn(
                  "cursor-pointer rounded-[10px] border p-3.5 text-left",
                  domainType === "custom_domain"
                    ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                    : "border-[#E2E8F0] dark:border-[#1E3557]"
                )}
              >
                <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">Custom Domain</p>
                <p className="text-[12px] text-[#64748B]">Connect client&apos;s own .com / .in</p>
              </button>
            </div>
            {domainType === "custom_domain" ? (
              <div>
                <label className={labelCls}>Custom Hostname *</label>
                <input value={customHostname} onChange={(e) => setCustomHostname(e.target.value)} placeholder="shop.clientdomain.com" className={inputCls} />
              </div>
            ) : null}
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              {tenantUrlEnv.isLocal
                ? "Local *.localhost URLs never trigger Cloudflare DNS or SSL provisioning."
                : "Domain is registered as pending; Cloudflare DNS/SSL provisioning remains manual until approved."}
            </p>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAccountMode("create")}
                className={cn(
                  "cursor-pointer rounded-[10px] border p-3.5 text-left",
                  accountMode === "create"
                    ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                    : "border-[#E2E8F0] dark:border-[#1E3557]"
                )}
              >
                <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">Create / Link with Password</p>
                <p className="text-[12px] text-[#64748B]">Hashed securely via PBKDF2-SHA256.</p>
              </button>
              <button
                type="button"
                onClick={() => setAccountMode("invite")}
                className={cn(
                  "cursor-pointer rounded-[10px] border p-3.5 text-left",
                  accountMode === "invite"
                    ? "border-2 border-[#F97316] bg-[#FFF7ED] dark:bg-[#1E3557]"
                    : "border-[#E2E8F0] dark:border-[#1E3557]"
                )}
              >
                <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">Invite (Reset Required)</p>
                <p className="text-[12px] text-[#64748B]">Creates invited store_owner membership.</p>
              </button>
            </div>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              Store Owner Email: <strong>{ownerEmail || "—"}</strong> (existing accounts are linked without overwriting their password).
            </p>
            {accountMode === "create" ? (
              <div>
                <label className={labelCls}>Temporary Password (min 8 characters) *</label>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Enter secure temporary password"
                  className={inputCls}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 6 ? (
          <div className="space-y-4 text-[13px]">
            <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-2 dark:border-[#1E3557] dark:bg-[#0B1220]">
              <div><span className="text-[#64748B]">Business:</span> <strong className="text-[#0F172A] dark:text-white">{businessName}</strong></div>
              <div><span className="text-[#64748B]">Category:</span> <strong>{industryType}</strong></div>
              <div><span className="text-[#64748B]">Template / Theme:</span> <strong>{templateId} ({selectedTheme?.name ?? themeId})</strong></div>
              <div><span className="text-[#64748B]">Domain (pending):</span> <strong>{effectiveHostname}</strong></div>
              <div><span className="text-[#64748B]">Store Owner:</span> <strong>{ownerName} ({ownerEmail})</strong></div>
              <div><span className="text-[#64748B]">Languages:</span> <strong>{enableMarathi ? "EN + मराठी" : "EN"}</strong></div>
            </div>
            {selectedPkg ? (
              <div className="rounded-[12px] border border-[#F97316]/40 bg-[#FFF7ED] p-4 dark:bg-[#1E3557]">
                <p className="font-bold text-[#0F172A] dark:text-white">
                  Plan: {selectedPkg.name} — ₹{selectedPkg.oneTimePriceInr.toLocaleString("en-IN")} setup
                </p>
                <p className="mt-1 text-[#475569] dark:text-[#CBD5E1]">
                  {freeMonths} months free hosting · ₹{selectedPkg.monthlyPriceInr}/month starting Month {freeMonths + 1} · Year 1 Total: <strong>₹{firstYearTotal.toLocaleString("en-IN")}</strong>
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 7 && createdSummary ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" />
            <h3 className="text-[20px] font-bold text-[#0F172A] dark:text-white">
              Client Onboarded Successfully
            </h3>
            <p className="max-w-md text-[13px] text-[#64748B] dark:text-[#94A3B8]">
              <strong>{createdSummary.businessName}</strong> created with status <strong>onboarding</strong>. Domain <strong>{createdSummary.hostname}</strong> is pending verification, and <strong>{createdSummary.ownerEmail}</strong> is assigned as <strong>store_owner</strong>.
            </p>
            <button
              type="button"
              onClick={onCancel}
              className="mt-2 cursor-pointer rounded-[10px] bg-[#0F172A] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#1E293B]"
            >
              Back to Clients Directory
            </button>
          </div>
        ) : null}
      </div>

      {/* Footer Navigation */}
      {step < 7 ? (
        <div className="mt-6 flex items-center justify-between border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
          <button
            type="button"
            onClick={() => (step === 0 ? onCancel() : setStep((s) => s - 1))}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] px-4 py-2 text-[13px] font-semibold text-[#0F172A] hover:bg-[#F8FAFC] dark:border-[#1E3557] dark:text-white dark:hover:bg-[#1E3557]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{step === 0 ? "Cancel" : "Back"}</span>
          </button>

          {step < 6 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#F97316] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#EA580C]"
            >
              <span>Next</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] bg-[#F97316] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#EA580C] disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{submitting ? "Creating Client..." : "Create Client"}</span>
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
