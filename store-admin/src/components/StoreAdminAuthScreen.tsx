"use client";

import React, { useState } from "react";
import { ArrowRight, Eye, EyeOff, KeyRound, LifeBuoy, Lock, Mail } from "lucide-react";
import { PlatformLogo } from "./PlatformLogo";

export interface StoreAdminAuthScreenProps {
  initialAccessMode: "platform_store_admin" | "tenant_custom_domain";
  authMode: "login" | "forgot" | "reset";
  loginEmail: string;
  loginPassword: string;
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
  authError: string | null;
  statusMessage: string | null;
  authSubmitting: boolean;
  onLoginEmailChange: (value: string) => void;
  onLoginPasswordChange: (value: string) => void;
  onResetTokenChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  onSwitchMode: (mode: "login" | "forgot" | "reset") => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function StoreAdminAuthScreen({
  initialAccessMode,
  authMode,
  loginEmail,
  loginPassword,
  resetToken,
  newPassword,
  confirmPassword,
  authError,
  statusMessage,
  authSubmitting,
  onLoginEmailChange,
  onLoginPasswordChange,
  onResetTokenChange,
  onNewPasswordChange,
  onConfirmPasswordChange,
  onSwitchMode,
  onSubmit,
}: StoreAdminAuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const heading =
    authMode === "forgot"
      ? "Forgot password"
      : authMode === "reset"
        ? "Set new password"
        : "Welcome back";

  const subtitle =
    authMode === "forgot"
      ? "Enter your registered email to receive password reset instructions."
      : authMode === "reset"
        ? "Enter your reset token and choose a new password for your store."
        : "Sign in to manage your online store.";

  const submitLabel = authSubmitting
    ? authMode === "login"
      ? "Signing in..."
      : "Please wait..."
    : authMode === "forgot"
      ? "Send Reset Link"
      : authMode === "reset"
        ? "Update Password"
        : "Sign In";

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#FFFFFF] font-[family-name:var(--font-admin-sans)] text-[#0F172A] antialiased grid grid-cols-1 lg:grid-cols-2">
      {/* Left Section — 50% Navy Blue Gradient + Orange Highlights */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#0F172A] p-6 text-[#F8FAFC] lg:p-8">
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-[#F97316]/15 blur-3xl"
          aria-hidden="true"
        />

        {/* Brand Logo & Name */}
        <div className="relative z-10 flex items-center justify-center gap-3 lg:justify-start">
          <PlatformLogo
            variant="icon"
            alt="WebBharari"
            className="h-10 w-10 rounded-[8px] shadow-sm"
          />
          <span className="text-[20px] font-semibold leading-[28px] tracking-[-0.25px] text-[#F8FAFC]">
            WebBharari
          </span>
        </div>

        {/* Hero Copy + Abstract E-Commerce Dashboard Illustration */}
        <div className="relative z-10 mx-auto my-6 flex w-full max-w-xl flex-col items-center gap-5 text-center lg:my-8 xl:max-w-2xl">
          <h1 className="text-balance text-[30px] font-bold leading-[38px] tracking-[-0.5px] text-[#F8FAFC] sm:text-[36px] sm:leading-[44px] lg:text-[42px] lg:leading-[50px] xl:text-[48px] xl:leading-[56px] xl:tracking-[-0.75px]">
            Your Business. Your Control.
          </h1>
          <p className="max-w-lg text-pretty text-[15px] leading-[22px] text-[#94A3B8] lg:text-[16px] lg:leading-[24px]">
            Manage your products, inventory, orders and website from one powerful dashboard.
          </p>

          {/* Minimal Abstract E-Commerce Dashboard Illustration */}
          <div className="mt-2 w-full rounded-[14px] border border-[#1E293B] bg-[#0F172A]/75 p-4 shadow-2xl sm:p-5 lg:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#1E293B] pb-3.5">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-[#F97316]" />
                <span className="h-3 w-3 rounded-full bg-[#94A3B8]/40" />
                <span className="h-3 w-3 rounded-full bg-[#94A3B8]/40" />
              </div>
              <span className="font-[family-name:var(--font-admin-mono)] text-[12px] leading-[18px] text-[#94A3B8]">
                store-console
              </span>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-3 sm:gap-4">
              <div className="rounded-[10px] border border-[#1E293B] bg-[#1E293B]/80 p-3.5 text-left lg:p-4">
                <span className="mb-2.5 block h-2 w-7 rounded-full bg-[#F97316]" />
                <span className="mb-1.5 block h-3.5 w-16 rounded bg-[#F8FAFC]/80" />
                <span className="block h-2.5 w-12 rounded bg-[#94A3B8]/50" />
              </div>
              <div className="rounded-[10px] border border-[#1E293B] bg-[#1E293B]/80 p-3.5 text-left lg:p-4">
                <span className="mb-2.5 block h-2 w-7 rounded-full bg-[#16A34A]" />
                <span className="mb-1.5 block h-3.5 w-14 rounded bg-[#F8FAFC]/80" />
                <span className="block h-2.5 w-16 rounded bg-[#94A3B8]/50" />
              </div>
              <div className="rounded-[10px] border border-[#1E293B] bg-[#1E293B]/80 p-3.5 text-left lg:p-4">
                <span className="mb-2.5 block h-2 w-7 rounded-full bg-[#94A3B8]" />
                <span className="mb-1.5 block h-3.5 w-20 rounded bg-[#F8FAFC]/80" />
                <span className="block h-2.5 w-10 rounded bg-[#94A3B8]/50" />
              </div>
            </div>

            <div className="grid grid-cols-12 items-end gap-3 sm:gap-4">
              <div className="col-span-7 flex h-28 items-end justify-between gap-2 rounded-[10px] border border-[#1E293B] bg-[#1E293B]/60 p-3.5 lg:h-36 lg:p-4">
                <span className="h-10 w-full rounded-[4px] bg-[#94A3B8]/30 lg:h-12" />
                <span className="h-14 w-full rounded-[4px] bg-[#94A3B8]/40 lg:h-18" />
                <span className="h-12 w-full rounded-[4px] bg-[#94A3B8]/35 lg:h-14" />
                <span className="h-20 w-full rounded-[4px] bg-[#F97316]/80 lg:h-24" />
                <span className="h-16 w-full rounded-[4px] bg-[#94A3B8]/45 lg:h-20" />
                <span className="h-24 w-full rounded-[4px] bg-[#F97316] lg:h-28" />
              </div>
              <div className="col-span-5 flex flex-col gap-2">
                <div className="flex items-center justify-between rounded-[10px] border border-[#1E293B] bg-[#1E293B]/60 p-2.5 lg:p-3">
                  <span className="h-2.5 w-14 rounded bg-[#F8FAFC]/70" />
                  <span className="h-2.5 w-5 rounded-full bg-[#F97316]" />
                </div>
                <div className="flex items-center justify-between rounded-[10px] border border-[#1E293B] bg-[#1E293B]/60 p-2.5 lg:p-3">
                  <span className="h-2.5 w-16 rounded bg-[#F8FAFC]/70" />
                  <span className="h-2.5 w-5 rounded-full bg-[#16A34A]" />
                </div>
                <div className="flex items-center justify-between rounded-[10px] border border-[#1E293B] bg-[#1E293B]/60 p-2.5 lg:p-3">
                  <span className="h-2.5 w-12 rounded bg-[#F8FAFC]/70" />
                  <span className="h-2.5 w-5 rounded-full bg-[#94A3B8]/60" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subtle Bottom Accent Line */}
        <div className="relative z-10 hidden items-center gap-2 text-[#94A3B8] lg:flex">
          <span className="h-0.5 w-8 rounded-full bg-[#F97316]" aria-hidden="true" />
          <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px]">
            Centralized E-Commerce Store Management
          </span>
        </div>
      </aside>

      {/* Right Section — 50% Clean White Sign-In Panel */}
      <main className="flex flex-col justify-between bg-[#FFFFFF] p-6 lg:p-8">
        <div className="hidden lg:block" />

        <div className="mx-auto my-6 w-full max-w-md sm:max-w-lg lg:my-8 lg:max-w-[500px] xl:max-w-[540px]">
          <header className="mb-7 text-center lg:text-left">
            <span className="mb-2.5 inline-block text-[12px] font-semibold uppercase leading-[16px] tracking-wider text-[#64748B] lg:text-[13px]">
              {initialAccessMode === "tenant_custom_domain"
                ? "STORE ADMIN PORTAL · /ADMIN"
                : "STORE ADMIN PORTAL"}
            </span>
            <h2 className="mb-1.5 text-[28px] font-bold leading-[36px] tracking-[-0.5px] text-[#0F172A] lg:text-[34px] lg:leading-[42px]">
              {heading}
            </h2>
            <p className="text-[15px] leading-[22px] text-[#64748B] lg:text-[16px] lg:leading-[24px]">{subtitle}</p>
          </header>

          <form onSubmit={onSubmit} className="flex flex-col gap-5">
            {authMode !== "reset" ? (
              <label className="flex flex-col gap-2">
                <span className="text-[13px] font-medium leading-[18px] tracking-[0.1px] text-[#0F172A] lg:text-[14px]">
                  Email address
                </span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 flex items-center text-[#64748B]"
                  >
                    <Mail className="h-4 w-4 lg:h-[18px] lg:w-[18px]" />
                  </span>
                  <input
                    id="email-input"
                    type="email"
                    required
                    inputMode="email"
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => onLoginEmailChange(e.target.value)}
                    placeholder="owner@yourstore.com"
                    className="w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] py-3 pl-10 pr-3.5 text-[15px] leading-[22px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                  />
                </div>
              </label>
            ) : null}

            {authMode === "login" ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password-input"
                    className="text-[13px] font-medium leading-[18px] tracking-[0.1px] text-[#0F172A] lg:text-[14px]"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => onSwitchMode("forgot")}
                    className="cursor-pointer text-[13px] font-medium leading-[18px] tracking-[0.1px] text-[#0F172A] underline transition-colors duration-150 hover:text-[#EA580C]"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 flex items-center text-[#64748B]"
                  >
                    <Lock className="h-4 w-4 lg:h-[18px] lg:w-[18px]" />
                  </span>
                  <input
                    id="password-input"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => onLoginPasswordChange(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] py-3 pl-10 pr-11 text-[15px] leading-[22px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2.5 cursor-pointer rounded-[6px] p-1.5 text-[#64748B] hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 lg:h-[18px] lg:w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4 lg:h-[18px] lg:w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            ) : null}

            {authMode === "reset" ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#0F172A]">
                    Reset token
                  </span>
                  <div className="relative flex items-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 flex items-center text-[#64748B]"
                    >
                      <KeyRound className="h-4 w-4" />
                    </span>
                    <input
                      type="text"
                      required
                      value={resetToken}
                      onChange={(e) => onResetTokenChange(e.target.value)}
                      placeholder="Paste reset token"
                      className="w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] py-2.5 pl-9 pr-3 font-[family-name:var(--font-admin-mono)] text-[12px] leading-[18px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                    />
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#0F172A]">
                    New password
                  </span>
                  <div className="relative flex items-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 flex items-center text-[#64748B]"
                    >
                      <Lock className="h-4 w-4" />
                    </span>
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => onNewPasswordChange(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] py-2.5 pl-9 pr-10 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label="Toggle new password visibility"
                      className="absolute right-2 cursor-pointer rounded-[6px] p-1.5 text-[#64748B] hover:text-[#0F172A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-medium leading-[16px] tracking-[0.1px] text-[#0F172A]">
                    Confirm new password
                  </span>
                  <div className="relative flex items-center">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 flex items-center text-[#64748B]"
                    >
                      <Lock className="h-4 w-4" />
                    </span>
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => onConfirmPasswordChange(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full rounded-[8px] border border-[#E2E8F0] bg-[#FFFFFF] py-2.5 pl-9 pr-3 text-[14px] leading-[20px] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#F97316] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]"
                    />
                  </div>
                </label>
              </>
            ) : null}

            {authError ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#DC2626]/20 bg-[#FEE2E2] px-3 py-2 text-[13px] leading-[18px] text-[#DC2626]"
              >
                {authError}
              </div>
            ) : null}

            {statusMessage ? (
              <div
                role="status"
                className="rounded-[8px] border border-[#16A34A]/20 bg-[#DCFCE7] px-3 py-2 text-[13px] leading-[18px] text-[#16A34A]"
              >
                {statusMessage}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={authSubmitting}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border-b-2 border-[#F97316] bg-[#0F172A] px-5 py-3.5 text-[15px] font-medium leading-[22px] text-[#FFFFFF] transition-colors duration-150 hover:bg-[#1E293B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-75"
            >
              <span>{submitLabel}</span>
              <ArrowRight className="h-4 w-4 text-[#F97316] lg:h-[18px] lg:w-[18px]" aria-hidden="true" />
            </button>
          </form>

          {authMode !== "login" ? (
            <div className="mt-4 flex items-center justify-between text-[12px] font-medium leading-[16px]">
              <button
                type="button"
                onClick={() => onSwitchMode("login")}
                className="cursor-pointer text-[#0F172A] underline transition-colors duration-150 hover:text-[#EA580C]"
              >
                Back to Sign In
              </button>
              {authMode === "forgot" ? (
                <button
                  type="button"
                  onClick={() => onSwitchMode("reset")}
                  className="cursor-pointer text-[#0F172A] underline transition-colors duration-150 hover:text-[#EA580C]"
                >
                  Have a reset token?
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Support Section */}
          <div className="mt-6 border-t border-[#E2E8F0] pt-4 text-center lg:text-left">
            <p className="text-[13px] leading-[18px] text-[#64748B]">
              Need help accessing your account?
            </p>
            <a
              href="mailto:webbharari@gmail.com"
              className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium leading-[16px] text-[#0F172A] underline transition-colors duration-150 hover:text-[#EA580C]"
            >
              <LifeBuoy className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
              <span>webbharari@gmail.com</span>
            </a>
          </div>
        </div>

        {/* Footer */}
        <footer className="pt-4 text-center lg:text-left">
          <p className="text-[13px] leading-[18px] text-[#64748B]">
            © 2026 WebBharari. All rights reserved.
          </p>
        </footer>
      </main>
    </div>
  );
}
