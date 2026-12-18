"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Moon,
  Server,
  Shield,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { PlatformLogo } from "@/components/shared/PlatformLogo";
import { adminApiFetch, setInMemoryCsrfToken } from "@/components/shared/store-admin/clientApi";
import { cn } from "@/lib/utils";
import { ADMIN_AUTH_TRANSLATIONS, type AdminAuthLang } from "./adminAuthI18n";

export interface SuperAdminAuthContextState {
  authenticated: boolean;
  mfaRequired?: boolean;
  mfaVerified: boolean;
  mfaEnrolled: boolean;
  user?: { id: string; email: string; fullName: string };
}

interface SuperAdminAuthPortalProps {
  ctx: SuperAdminAuthContextState | null;
  platformBrandName: string;
  onRefreshContext: () => Promise<void>;
  onResetSession: () => Promise<void>;
}

type AuthScreenMode = "login" | "forgot_password" | "reset_password";

const THEME_STORAGE_KEY = "ddo_super_admin_theme";
const LANG_STORAGE_KEY = "ddo_super_admin_lang";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SuperAdminAuthPortal({
  ctx,
  platformBrandName,
  onRefreshContext,
  onResetSession,
}: SuperAdminAuthPortalProps) {
  const shouldReduceMotion = useReducedMotion();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [lang, setLang] = useState<AdminAuthLang>("en");
  const [screenMode, setScreenMode] = useState<AuthScreenMode>("login");

  // Credentials form state (no hardcoded defaults)
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Recovery flow state
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // MFA enrollment / verification state
  const [totpCode, setTotpCode] = useState("");
  const [totpError, setTotpError] = useState<string | null>(null);
  const [enrollUri, setEnrollUri] = useState<string | null>(null);
  const [enrollingMfa, setEnrollingMfa] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);

  // Real server feedback banners
  const [authErrorBanner, setAuthErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (savedTheme === "dark" || savedTheme === "light") {
          setTheme(savedTheme);
        }
        const savedLang = window.localStorage.getItem(LANG_STORAGE_KEY);
        if (savedLang === "en" || savedLang === "mr") {
          setLang(savedLang);
        }
      } catch {
        // Ignore storage restriction errors in hardened browsers
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const t = ADMIN_AUTH_TRANSLATIONS[lang];
  const isMfaRequired = ctx?.mfaRequired !== false;
  const isMfaStep = Boolean(ctx?.authenticated && isMfaRequired && !ctx.mfaVerified);

  const handleToggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleLang = () => {
    const next: AdminAuthLang = lang === "en" ? "mr" : "en";
    setLang(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
  };

  const clearErrors = () => {
    setAuthErrorBanner(null);
    setInfoBanner(null);
    setEmailError(null);
    setPasswordError(null);
    setTotpError(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const trimmedEmail = email.trim();
    let hasClientError = false;

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError(t.emailInvalidError);
      hasClientError = true;
    }
    if (password.length < 8) {
      setPasswordError(t.passwordMinError);
      hasClientError = true;
    }
    if (hasClientError) return;

    setSubmitting(true);
    try {
      const res = await adminApiFetch<{
        error?: string;
        csrfToken?: string;
        retryAfterSeconds?: number;
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          portal: "platform_admin",
        }),
      });

      if (!res.ok) {
        const retryMsg =
          typeof res.data.retryAfterSeconds === "number"
            ? ` (${res.data.retryAfterSeconds}s)`
            : "";
        setAuthErrorBanner(`${res.data.error ?? "Authentication failed."}${retryMsg}`);
        return;
      }

      if (res.data.csrfToken) {
        setInMemoryCsrfToken(res.data.csrfToken);
      }
      setPassword("");
      await onRefreshContext();
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const trimmed = resetEmail.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setEmailError(t.emailInvalidError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApiFetch<{ message?: string; error?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ email: trimmed }),
        }
      );
      if (!res.ok) {
        setAuthErrorBanner(res.data.error ?? "Unable to process password reset request.");
        return;
      }
      setInfoBanner(
        res.data.message ??
          "If an account exists for this email, password reset instructions have been sent."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (!resetToken.trim() || newPassword.length < 8) {
      setAuthErrorBanner(t.resetTokenInvalidError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApiFetch<{ ok?: boolean; error?: string }>(
        "/api/auth/reset-password",
        {
          method: "POST",
          body: JSON.stringify({
            token: resetToken.trim(),
            newPassword,
          }),
        }
      );
      if (!res.ok) {
        setAuthErrorBanner(res.data.error ?? "Password reset failed.");
        return;
      }
      setResetToken("");
      setNewPassword("");
      setScreenMode("login");
      setInfoBanner(t.resetSuccessFallback);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnrollMfa = async () => {
    clearErrors();
    setEnrollingMfa(true);
    try {
      const res = await adminApiFetch<{ otpAuthUri?: string; error?: string }>(
        "/api/auth/mfa/enroll",
        { method: "POST" }
      );
      if (!res.ok) {
        setAuthErrorBanner(res.data.error ?? "MFA secret generation failed.");
        return;
      }
      setEnrollUri(res.data.otpAuthUri ?? null);
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleVerifyMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    const cleaned = totpCode.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setTotpError(t.totpInvalidError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApiFetch<{ error?: string; csrfToken?: string }>(
        "/api/auth/mfa/verify",
        {
          method: "POST",
          body: JSON.stringify({ code: cleaned }),
        }
      );
      if (!res.ok) {
        setAuthErrorBanner(res.data.error ?? "Invalid TOTP verification code.");
        return;
      }
      if (res.data.csrfToken) {
        setInMemoryCsrfToken(res.data.csrfToken);
      }
      setTotpCode("");
      setEnrollUri(null);
      if (
        typeof window !== "undefined" &&
        window.location.pathname === "/admin/login"
      ) {
        window.history.replaceState(null, "", "/admin");
      }
      await onRefreshContext();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUri = async () => {
    if (!enrollUri || typeof navigator === "undefined" || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(enrollUri);
      setCopiedUri(true);
      setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Ignore clipboard API failure
    }
  };

  return (
    <div
      lang={lang}
      className={cn(
        "admin-portal-root font-[family-name:var(--font-admin-sans)] antialiased",
        theme === "dark" ? "dark" : ""
      )}
    >
      <div className="grid min-h-screen grid-cols-1 bg-[#FFFFFF] text-[#102544] lg:grid-cols-12 dark:bg-[#0B1220] dark:text-[#F8FAFC]">
        {/* Left 5/12 Brand & Animated Control-Plane Panel */}
        <aside className="relative flex flex-col justify-between overflow-hidden border-b border-[#1E3557] bg-[#102544] p-6 text-[#F8FAFC] sm:p-8 lg:col-span-5 lg:border-r lg:border-b-0 lg:p-10 xl:p-12">
          {/* Subtle architectural grid & ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)",
              backgroundSize: "24px 24px",
            }}
          />
          <motion.div
            aria-hidden="true"
            animate={
              shouldReduceMotion
                ? undefined
                : { x: [0, 22, -10, 0], y: [0, -18, 12, 0], scale: [1, 1.08, 0.96, 1] }
            }
            transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#FF7900]/15 blur-3xl"
          />
          <motion.div
            aria-hidden="true"
            animate={
              shouldReduceMotion
                ? undefined
                : { x: [0, -18, 14, 0], y: [0, 20, -12, 0], scale: [1, 0.94, 1.06, 1] }
            }
            transition={{ duration: 16, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <motion.div
                whileHover={shouldReduceMotion ? undefined : { scale: 1.05, rotate: -3 }}
                className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-white/15 bg-[#102544] shadow-lg shadow-[#FF7900]/20"
              >
                <PlatformLogo variant="icon" alt={platformBrandName} className="h-11 w-11 rounded-none" />
              </motion.div>
              <div>
                <p className="text-[17px] leading-[24px] font-semibold tracking-[-0.1px] text-[#F8FAFC]">
                  {platformBrandName}
                </p>
                <p className="text-[12px] leading-[16px] font-medium tracking-[0.1px] text-[#94A3B8]">
                  {t.controlPlaneSubtitle}
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-2 rounded-full border border-[#334155]/60 bg-[#1E3557]/90 px-3 py-1 font-[family-name:var(--font-admin-mono)] text-[12px] leading-[18px] text-[#F8FAFC]">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                {!shouldReduceMotion ? (
                  <motion.span
                    animate={{ scale: [1, 2.2], opacity: [0.75, 0] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
                    className="absolute inline-flex h-full w-full rounded-full bg-[#16A34A]"
                  />
                ) : null}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#16A34A]" />
              </span>
              <span>{t.hostIsolatedBadge}</span>
            </span>
          </div>

          <div className="relative z-10 my-8 flex max-w-xl flex-col gap-5 lg:my-10">
            <span className="inline-flex items-center gap-1.5 self-start rounded-[8px] border border-[#334155]/50 bg-[#1E3557] px-3 py-1 text-[12px] leading-[16px] font-medium tracking-[0.1px] text-[#FF7900]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.restrictedInfraBadge}</span>
            </span>

            <h1 className="text-[28px] leading-[36px] font-bold tracking-[-0.5px] text-balance text-[#F8FAFC] sm:text-[34px] sm:leading-[42px] lg:text-[38px] lg:leading-[46px] xl:text-[44px] xl:leading-[52px] lg:tracking-[-0.8px]">
              {t.heroTitle}
            </h1>

            <p className="text-[14px] leading-[22px] text-pretty text-[#94A3B8] lg:text-[15px] lg:leading-[24px]">
              {t.heroDescription}
            </p>

            {/* Animated Control-Plane Architecture Signal Topology */}
            <div className="rounded-[12px] border border-[#1E3557] bg-[#0B1220]/70 p-4 backdrop-blur-sm">
              <div className="relative grid grid-cols-3 items-center gap-2">
                {!shouldReduceMotion ? (
                  <motion.div
                    aria-hidden="true"
                    animate={{ left: ["14%", "86%"], opacity: [0, 1, 1, 0] }}
                    transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                    className="pointer-events-none absolute top-5 z-0 h-0.5 w-10 -translate-x-1/2 rounded-full bg-gradient-to-r from-transparent via-[#FF7900] to-transparent"
                  />
                ) : null}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-5 right-[18%] left-[18%] h-px bg-[#1E3557]"
                />

                {[
                  { Icon: Server, label: t.topologyHost, delay: 0 },
                  { Icon: Database, label: t.topologyD1, delay: 0.9 },
                  { Icon: HardDrive, label: t.topologyR2, delay: 1.8 },
                ].map((node) => {
                  const NodeIcon = node.Icon;
                  return (
                    <div key={node.label} className="relative z-10 flex flex-col items-center gap-2 text-center">
                      <motion.div
                        animate={
                          shouldReduceMotion
                            ? undefined
                            : {
                                borderColor: ["#1E3557", "rgba(255,121,0,0.7)", "#1E3557"],
                                boxShadow: [
                                  "0 0 0 0 rgba(255,121,0,0)",
                                  "0 0 18px 0 rgba(255,121,0,0.22)",
                                  "0 0 0 0 rgba(255,121,0,0)",
                                ],
                              }
                        }
                        transition={{
                          duration: 3.2,
                          repeat: Infinity,
                          delay: node.delay,
                          ease: "easeInOut",
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#1E3557] bg-[#1E3557] text-[#FF7900]"
                      >
                        <NodeIcon className="h-4 w-4" aria-hidden="true" />
                      </motion.div>
                      <span className="text-[11px] leading-[15px] font-medium text-[#CBD5E1]">
                        {node.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Verified Security Guarantees (zero fabricated metrics) */}
            <div className="grid grid-cols-1 gap-3 border-t border-[#1E3557] pt-4 sm:grid-cols-2">
              <div className="rounded-[10px] border border-[#1E3557] bg-[#1E3557]/60 p-3.5 transition-colors hover:border-[#334155]">
                <p className="text-[18px] leading-[26px] font-semibold tracking-[-0.25px] text-[#F8FAFC] tabular-nums lg:text-[20px]">
                  {t.securityCard1Title}
                </p>
                <p className="mt-0.5 text-[12px] leading-[16px] font-medium text-[#94A3B8]">
                  {t.securityCard1Desc}
                </p>
              </div>
              <div className="rounded-[10px] border border-[#1E3557] bg-[#1E3557]/60 p-3.5 transition-colors hover:border-[#334155]">
                <p className="text-[18px] leading-[26px] font-semibold tracking-[-0.25px] text-[#F8FAFC] tabular-nums lg:text-[20px]">
                  {t.securityCard2Title}
                </p>
                <p className="mt-0.5 text-[12px] leading-[16px] font-medium text-[#94A3B8]">
                  {t.securityCard2Desc}
                </p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3557] pt-4 text-[#94A3B8]">
            <span className="text-[12px] leading-[16px] font-medium">
              {t.routeLabel}{" "}
              <code className="font-[family-name:var(--font-admin-mono)] text-[12px] text-[#F8FAFC]">
                /admin/login
              </code>
            </span>
            <span className="text-[12px] leading-[16px] font-medium">
              {isMfaRequired ? t.mfaEnforcedLabel : t.mfaDeferredTestingLabel}
            </span>
          </div>
        </aside>

        {/* Right 7/12 Authentication Panel — sized proportionally for desktop viewports */}
        <section
          aria-label="Super Admin authentication panel"
          className="flex flex-col justify-between bg-[#FFFFFF] p-6 sm:p-8 lg:col-span-7 lg:px-12 lg:py-10 xl:px-16 dark:bg-[#0B1220]"
        >
          {/* Top Utility Bar (Clean production controls only) */}
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-1 text-[12px] leading-[16px] font-medium text-[#64748B] dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#94A3B8]">
              <Shield className="h-3.5 w-3.5 text-[#FF7900]" aria-hidden="true" />
              <span>{t.hostBoundStatus}</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLang}
                aria-pressed={lang === "mr"}
                className="cursor-pointer rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12px] leading-[16px] font-medium text-[#102544] transition-colors duration-150 hover:bg-[#F1F5F9] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
              >
                {t.langToggleLabel}
              </button>
              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label={t.themeToggleAria}
                aria-pressed={theme === "dark"}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white text-[#102544] transition-colors duration-150 hover:bg-[#F1F5F9] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:border-[#1E3557] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Centered Auth Card (proportioned cleanly across desktop & mobile screens) */}
          <div className="mx-auto my-8 w-full max-w-md sm:max-w-[500px] lg:max-w-[540px] xl:max-w-[580px]">
            <div className="rounded-[16px] border border-[#E2E8F0] bg-white p-6 shadow-md shadow-slate-900/[0.04] sm:p-8 lg:p-10 xl:p-12 dark:border-[#1E3557] dark:bg-[#102544] dark:shadow-black/30">
              {isMfaStep ? (
                <>
                  <header className="mb-7">
                    <div className="mb-3 inline-flex items-center gap-1.5 rounded-[6px] bg-[#FFF0E0] px-2.5 py-1 text-[12px] leading-[16px] font-semibold tracking-[0.3px] text-[#102544] dark:bg-[#1E3557] dark:text-[#FF7900]">
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.mfaBadge}</span>
                    </div>
                    <h2 className="mb-1.5 text-[24px] leading-[32px] font-semibold tracking-[-0.4px] text-[#102544] lg:text-[28px] lg:leading-[36px] dark:text-[#F8FAFC]">
                      {t.mfaHeading}
                    </h2>
                    <p className="text-[14px] leading-[22px] text-[#64748B] lg:text-[15px] dark:text-[#94A3B8]">
                      {t.mfaSubtitlePrefix}{" "}
                      <span className="font-medium text-[#102544] dark:text-[#F8FAFC]">
                        {ctx?.user?.email}
                      </span>
                    </p>
                  </header>

                  {authErrorBanner ? (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#DC2626] bg-[#FEE2E2] p-3 text-[#102544] dark:border-red-500/60 dark:bg-red-950/40 dark:text-[#F8FAFC]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[12px] leading-[16px] font-medium">
                          {t.authErrorTitle}
                        </p>
                        <p className="text-[13px] leading-[18px]">{authErrorBanner}</p>
                      </div>
                    </div>
                  ) : null}

                  {!ctx?.mfaEnrolled && !enrollUri ? (
                    <div className="mb-5 space-y-3 rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#1E3557] dark:bg-[#1E3557]/60">
                      <p className="text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
                        {t.mfaNotEnrolledPrompt}
                      </p>
                      <button
                        type="button"
                        disabled={enrollingMfa}
                        onClick={handleEnrollMfa}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#102544] bg-white px-4 py-2.5 text-[13px] font-medium text-[#102544] transition-colors hover:bg-[#F1F5F9] focus:ring-2 focus:ring-[#FF7900] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#FF7900] dark:bg-[#102544] dark:text-[#F8FAFC] dark:hover:bg-[#1E3557]"
                      >
                        {enrollingMfa ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <KeyRound className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {enrollingMfa ? t.generatingSecretButton : t.generateSecretButton}
                        </span>
                      </button>
                    </div>
                  ) : null}

                  {enrollUri ? (
                    <div className="mb-5 space-y-2 rounded-[8px] border border-[#E2E8F0] bg-[#F1F5F9] p-3.5 dark:border-[#1E3557] dark:bg-[#1E3557]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] leading-[16px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                          {t.enrollUriLabel}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUri}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[6px] border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#102544] hover:bg-[#F8FAFC] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:border-[#334155] dark:bg-[#102544] dark:text-[#F8FAFC]"
                        >
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>{copiedUri ? t.copiedUriLabel : t.copyUriButton}</span>
                        </button>
                      </div>
                      <code className="block break-all font-[family-name:var(--font-admin-mono)] text-[11px] leading-[16px] text-[#102544] dark:text-[#F8FAFC]">
                        {enrollUri}
                      </code>
                    </div>
                  ) : null}

                  <form onSubmit={handleVerifyMfaSubmit} className="flex flex-col gap-4" noValidate>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] leading-[16px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                        {t.totpLabel}
                      </span>
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 flex items-center text-[#64748B] dark:text-[#94A3B8]"
                        >
                          <KeyRound className="h-4 w-4" />
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => {
                            setTotpCode(e.target.value);
                            if (totpError) setTotpError(null);
                          }}
                          placeholder={t.totpPlaceholder}
                          aria-invalid={Boolean(totpError)}
                          aria-describedby={totpError ? "mfa-totp-error" : undefined}
                          className={cn(
                            "w-full rounded-[8px] border bg-white py-2.5 pr-3 pl-9 text-center font-[family-name:var(--font-admin-mono)] text-[16px] tracking-[0.35em] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]",
                            totpError
                              ? "border-[#DC2626]"
                              : "border-[#E2E8F0] dark:border-[#1E3557]"
                          )}
                        />
                      </div>
                      {totpError ? (
                        <span
                          id="mfa-totp-error"
                          role="alert"
                          className="text-[13px] leading-[18px] text-[#DC2626] dark:text-red-400"
                        >
                          {totpError}
                        </span>
                      ) : null}
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#FF7900] px-4 py-2.5 text-[14px] leading-[20px] font-medium text-[#102544] transition-colors duration-150 hover:bg-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{submitting ? t.verifyingMfaButton : t.verifyUnlockButton}</span>
                    </button>
                  </form>

                  <div className="mt-5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
                    <button
                      type="button"
                      onClick={onResetSession}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[#64748B] underline hover:text-[#102544] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t.cancelSignOutButton}</span>
                    </button>
                  </div>
                </>
              ) : screenMode === "forgot_password" ? (
                <>
                  <header className="mb-6">
                    <h2 className="mb-1 text-[24px] leading-[32px] font-semibold tracking-[-0.4px] text-[#102544] dark:text-[#F8FAFC]">
                      {t.forgotHeading}
                    </h2>
                    <p className="text-[14px] leading-[20px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.forgotSubtitle}
                    </p>
                  </header>

                  {authErrorBanner ? (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#DC2626] bg-[#FEE2E2] p-3 text-[#102544] dark:border-red-500/60 dark:bg-red-950/40 dark:text-[#F8FAFC]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400"
                        aria-hidden="true"
                      />
                      <p className="text-[13px] leading-[18px]">{authErrorBanner}</p>
                    </div>
                  ) : null}

                  {infoBanner ? (
                    <div
                      role="status"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#16A34A] bg-[#DCFCE7] p-3 text-[#102544] dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-[#F8FAFC]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <p className="text-[13px] leading-[18px]">{infoBanner}</p>
                    </div>
                  ) : null}

                  <form onSubmit={handleForgotPasswordSubmit} className="flex flex-col gap-4" noValidate>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] leading-[16px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                        {t.emailLabel}
                      </span>
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 flex items-center text-[#64748B] dark:text-[#94A3B8]"
                        >
                          <Mail className="h-4 w-4" />
                        </span>
                        <input
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={resetEmail}
                          onChange={(e) => {
                            setResetEmail(e.target.value);
                            if (emailError) setEmailError(null);
                          }}
                          placeholder={t.emailPlaceholder}
                          aria-invalid={Boolean(emailError)}
                          aria-describedby={emailError ? "forgot-email-error" : undefined}
                          className={cn(
                            "w-full rounded-[8px] border bg-white py-2 pr-3 pl-9 text-[14px] leading-[20px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]",
                            emailError
                              ? "border-[#DC2626]"
                              : "border-[#E2E8F0] dark:border-[#1E3557]"
                          )}
                        />
                      </div>
                      {emailError ? (
                        <span
                          id="forgot-email-error"
                          role="alert"
                          className="text-[13px] leading-[18px] text-[#DC2626] dark:text-red-400"
                        >
                          {emailError}
                        </span>
                      ) : null}
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#FF7900] px-4 py-2.5 text-[14px] leading-[20px] font-medium text-[#102544] transition-colors duration-150 hover:bg-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{submitting ? t.sendingResetButton : t.sendResetButton}</span>
                    </button>
                  </form>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-4 text-[13px] dark:border-[#1E3557]">
                    <button
                      type="button"
                      onClick={() => {
                        clearErrors();
                        setScreenMode("reset_password");
                      }}
                      className="cursor-pointer font-medium text-[#102544] underline hover:text-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#F8FAFC]"
                    >
                      {t.haveTokenButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearErrors();
                        setScreenMode("login");
                      }}
                      className="cursor-pointer font-medium text-[#64748B] hover:text-[#102544] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    >
                      {t.backToSignInButton}
                    </button>
                  </div>
                </>
              ) : screenMode === "reset_password" ? (
                <>
                  <header className="mb-6">
                    <h2 className="mb-1 text-[24px] leading-[32px] font-semibold tracking-[-0.4px] text-[#102544] dark:text-[#F8FAFC]">
                      {t.resetHeading}
                    </h2>
                    <p className="text-[14px] leading-[20px] text-[#64748B] dark:text-[#94A3B8]">
                      {t.resetSubtitle}
                    </p>
                  </header>

                  {authErrorBanner ? (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#DC2626] bg-[#FEE2E2] p-3 text-[#102544] dark:border-red-500/60 dark:bg-red-950/40 dark:text-[#F8FAFC]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400"
                        aria-hidden="true"
                      />
                      <p className="text-[13px] leading-[18px]">{authErrorBanner}</p>
                    </div>
                  ) : null}

                  <form onSubmit={handleResetPasswordSubmit} className="flex flex-col gap-4" noValidate>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[12px] leading-[16px] font-medium text-[#102544] dark:text-[#F8FAFC]">
                        {t.resetTokenLabel}
                      </span>
                      <input
                        type="text"
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder={t.resetTokenPlaceholder}
                        className="w-full rounded-[8px] border border-[#E2E8F0] bg-white px-3 py-2 font-[family-name:var(--font-admin-mono)] text-[13px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none dark:border-[#1E3557] dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                      />
                    </label>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="super-admin-new-password"
                        className="text-[12px] leading-[16px] font-medium text-[#102544] dark:text-[#F8FAFC]"
                      >
                        {t.newPasswordLabel}
                      </label>
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 flex items-center text-[#64748B] dark:text-[#94A3B8]"
                        >
                          <Lock className="h-4 w-4" />
                        </span>
                        <input
                          id="super-admin-new-password"
                          type={showNewPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder={t.newPasswordPlaceholder}
                          className="w-full rounded-[8px] border border-[#E2E8F0] bg-white py-2 pr-10 pl-9 text-[14px] leading-[20px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none dark:border-[#1E3557] dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((prev) => !prev)}
                          aria-label={showNewPassword ? t.hidePasswordAria : t.showPasswordAria}
                          aria-pressed={showNewPassword}
                          className="absolute right-2 cursor-pointer rounded p-1 text-[#64748B] hover:text-[#102544] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                        >
                          {showNewPassword ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#FF7900] px-4 py-2.5 text-[14px] leading-[20px] font-medium text-[#102544] transition-colors duration-150 hover:bg-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Shield className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {submitting ? t.resettingPasswordButton : t.resetPasswordButton}
                      </span>
                    </button>
                  </form>

                  <div className="mt-5 border-t border-[#E2E8F0] pt-4 text-[13px] dark:border-[#1E3557]">
                    <button
                      type="button"
                      onClick={() => {
                        clearErrors();
                        setScreenMode("login");
                      }}
                      className="cursor-pointer font-medium text-[#64748B] hover:text-[#102544] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                    >
                      {t.backToSignInButton}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <header className="mb-7">
                    <h2 className="mb-1.5 text-[24px] leading-[32px] font-semibold tracking-[-0.4px] text-[#102544] lg:text-[30px] lg:leading-[38px] dark:text-[#F8FAFC]">
                      {t.loginHeading}
                    </h2>
                    <p className="text-[14px] leading-[22px] text-[#64748B] lg:text-[15px] dark:text-[#94A3B8]">
                      {isMfaRequired ? t.loginSubtitle : t.loginSubtitleNoMfa}
                    </p>
                  </header>

                  {authErrorBanner ? (
                    <div
                      role="alert"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#DC2626] bg-[#FEE2E2] p-3 text-[#102544] dark:border-red-500/60 dark:bg-red-950/40 dark:text-[#F8FAFC]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-red-400"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[12px] leading-[16px] font-medium">
                          {t.authErrorTitle}
                        </p>
                        <p className="text-[13px] leading-[18px]">{authErrorBanner}</p>
                      </div>
                    </div>
                  ) : null}

                  {infoBanner ? (
                    <div
                      role="status"
                      className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-[#16A34A] bg-[#DCFCE7] p-3 text-[#102544] dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-[#F8FAFC]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A] dark:text-emerald-400"
                        aria-hidden="true"
                      />
                      <p className="text-[13px] leading-[18px]">{infoBanner}</p>
                    </div>
                  ) : null}

                  <form onSubmit={handleLoginSubmit} className="flex flex-col gap-5" noValidate>
                    {/* Email Input */}
                    <label className="flex flex-col gap-2">
                      <span className="text-[13px] leading-[18px] font-medium text-[#102544] lg:text-[14px] dark:text-[#F8FAFC]">
                        {t.emailLabel}
                      </span>
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 flex items-center text-[#64748B] dark:text-[#94A3B8]"
                        >
                          <Mail className="h-[18px] w-[18px]" />
                        </span>
                        <input
                          id="super-admin-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (emailError) setEmailError(null);
                          }}
                          placeholder={t.emailPlaceholder}
                          aria-invalid={Boolean(emailError)}
                          aria-describedby={emailError ? "super-admin-email-error" : undefined}
                          className={cn(
                            "w-full rounded-[10px] border bg-white py-3 pr-4 pl-10.5 text-[15px] leading-[22px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none lg:py-3.5 dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]",
                            emailError
                              ? "border-[#DC2626]"
                              : "border-[#E2E8F0] dark:border-[#1E3557]"
                          )}
                        />
                      </div>
                      {emailError ? (
                        <span
                          id="super-admin-email-error"
                          role="alert"
                          className="text-[13px] leading-[18px] text-[#DC2626] dark:text-red-400"
                        >
                          {emailError}
                        </span>
                      ) : null}
                    </label>

                    {/* Password Input + Recovery Action */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="super-admin-password"
                          className="text-[13px] leading-[18px] font-medium text-[#102544] lg:text-[14px] dark:text-[#F8FAFC]"
                        >
                          {t.passwordLabel}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            clearErrors();
                            setResetEmail(email.trim());
                            setScreenMode("forgot_password");
                          }}
                          className="cursor-pointer text-[13px] leading-[18px] font-medium text-[#102544] underline hover:text-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#F8FAFC] dark:hover:text-[#FF7900]"
                        >
                          {t.forgotPasswordLink}
                        </button>
                      </div>
                      <div className="relative flex items-center">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3.5 flex items-center text-[#64748B] dark:text-[#94A3B8]"
                        >
                          <Lock className="h-[18px] w-[18px]" />
                        </span>
                        <input
                          id="super-admin-password"
                          type={showPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (passwordError) setPasswordError(null);
                          }}
                          placeholder={t.passwordPlaceholder}
                          aria-invalid={Boolean(passwordError)}
                          aria-describedby={
                            passwordError ? "super-admin-password-error" : undefined
                          }
                          className={cn(
                            "w-full rounded-[10px] border bg-white py-3 pr-11 pl-10.5 text-[15px] leading-[22px] text-[#102544] placeholder:text-[#64748B] focus:border-[#FF7900] focus:ring-2 focus:ring-[#FF7900]/25 focus:outline-none lg:py-3.5 dark:bg-[#1E3557] dark:text-[#F8FAFC] dark:placeholder:text-[#94A3B8]",
                            passwordError
                              ? "border-[#DC2626]"
                              : "border-[#E2E8F0] dark:border-[#1E3557]"
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? t.hidePasswordAria : t.showPasswordAria}
                          aria-pressed={showPassword}
                          className="absolute right-2.5 cursor-pointer rounded p-1.5 text-[#64748B] hover:text-[#102544] focus:ring-2 focus:ring-[#FF7900] focus:outline-none dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                        >
                          {showPassword ? (
                            <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                          ) : (
                            <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {passwordError ? (
                        <span
                          id="super-admin-password-error"
                          role="alert"
                          className="text-[13px] leading-[18px] text-[#DC2626] dark:text-red-400"
                        >
                          {passwordError}
                        </span>
                      ) : null}
                    </div>

                    {/* Session Policy Note (replaces unsafe Remember Trusted Device bypass checkbox) */}
                    <p className="text-[13px] leading-[19px] text-[#64748B] dark:text-[#94A3B8]">
                      {isMfaRequired ? t.sessionNotice : t.sessionNoticeNoMfa}
                    </p>

                    {/* Submit Button */}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#FF7900] px-5 py-3.5 text-[15px] leading-[22px] font-semibold text-[#102544] transition-colors duration-150 hover:bg-[#E06A00] focus:ring-2 focus:ring-[#FF7900] focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 lg:py-4"
                    >
                      {submitting ? (
                        <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                      ) : (
                        <Shield className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                      <span>{submitting ? t.verifyingButton : t.signInButton}</span>
                    </button>
                  </form>
                </>
              )}

              {/* Restricted Access Footer Notice */}
              <div className="mt-6 flex items-start gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E3557]">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                />
                <p className="text-[13px] leading-[18px] text-balance text-[#64748B] dark:text-[#94A3B8]">
                  {t.restrictedNotice}
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Legal / Infrastructure Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 text-[13px] leading-[18px] text-[#64748B] dark:text-[#94A3B8]">
            <span>
              © {new Date().getFullYear()} {platformBrandName}. {t.copyrightSuffix}
            </span>
            <span>{t.infraFooter}</span>
          </footer>
        </section>
      </div>
    </div>
  );
}
