"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Heart,
  LogOut,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";

type AuthMode = "login" | "register" | "forgot";

export function AccountModal() {
  const {
    isAccountModalOpen,
    closeAccountModal,
    wishlistCount,
    cartCount,
    openWishlist,
    openCart,
  } = useStore();
  const { brand } = useBrand();
  const {
    customer,
    authenticated,
    loading,
    isLiveAuthAvailable,
    signIn,
    signUp,
    signOut,
    forgotPassword,
  } = useCustomerAuth();
  const prefersReduced = useReducedMotion();

  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isAccountModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAccountModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isAccountModalOpen, closeAccountModal]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setSubmitting(true);

    if (mode === "login") {
      const res = await signIn(email, password);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.data.error || "Invalid email or password.");
        return;
      }
      setPassword("");
      setNotice("Signed in to your jewellery account.");
      return;
    }

    if (mode === "register") {
      if (password !== confirmPassword) {
        setSubmitting(false);
        setFieldErrors({ confirmPassword: "Passwords do not match." });
        setError("Passwords do not match.");
        return;
      }
      const res = await signUp({
        fullName,
        email,
        mobile: mobile.trim() || undefined,
        password,
        confirmPassword,
      });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.data.error || "Unable to create account.");
        setFieldErrors(res.data.fieldErrors ?? {});
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setMode("login");
      setNotice(res.data.message || "Account created! Please sign in.");
      return;
    }

    const res = await forgotPassword(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to send reset link.");
      return;
    }
    setNotice(
      res.data.message || "If an account exists for that email, a reset link has been sent."
    );
  };

  const generalWhatsappUrl = buildGeneralWhatsAppUrl(undefined, {
    brandName: brand.businessName,
    whatsappDigits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  });

  return (
    <AnimatePresence>
      {isAccountModalOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0D10]/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Member Account"
          onClick={closeAccountModal}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={prefersReduced ? { opacity: 1 } : { scale: 0.97, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gold/45 bg-[#FFFBF5] p-6 shadow-2xl sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-gold/30 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/55 bg-[#2A1116] text-gold-light">
                  {authenticated ? <Sparkles className="h-4 w-4" /> : <User className="h-4 w-4" />}
                </div>
                <div>
                  <h2 className="font-display text-xl text-[#2A1116]">
                    {authenticated && customer
                      ? `Namaste, ${customer.fullName.split(" ")[0]}`
                      : mode === "register"
                        ? "Join Our Circle"
                        : mode === "forgot"
                          ? "Recover Access"
                          : "Member Sign In"}
                  </h2>
                  <p className="text-[11px] font-medium tracking-wide text-[#7A5D4F]">
                    {brand.businessName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                aria-label="Close account dialog"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-gold/40 text-[#2A1116] hover:bg-gold/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error ? (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            ) : null}
            {notice ? (
              <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                {notice}
              </div>
            ) : null}

            {!isLiveAuthAvailable ? (
              <p className="mt-4 text-xs leading-relaxed text-[#5C4438]">
                Customer accounts connect when the live storefront backend is active. Your saved
                Wishlist and Bag stay available right in this browser.
              </p>
            ) : loading ? (
              <p className="mt-6 text-center text-xs text-[#7A5D4F]">Checking your session...</p>
            ) : authenticated && customer ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-gold/35 bg-white p-4 text-xs">
                  <p className="font-semibold text-[#2A1116]">{customer.fullName}</p>
                  <p className="mt-0.5 text-[#6D564A]">{customer.email}</p>
                  {customer.mobile ? (
                    <p className="mt-0.5 text-[#6D564A]">{customer.mobile}</p>
                  ) : null}
                  <span className="mt-2 inline-flex rounded-full bg-gold/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#5C3A16]">
                    {customer.emailVerified ? "Email Verified" : "Email Not Verified"}
                  </span>
                </div>

                <div className="flex gap-2.5">
                  <Link
                    href="/account"
                    onClick={closeAccountModal}
                    className="flex flex-1 items-center justify-center rounded-full bg-[#2A1116] px-4 py-2.5 text-xs font-semibold tracking-wide text-gold-light hover:bg-[#3B1820]"
                  >
                    My Account
                  </Link>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      await signOut();
                      setSubmitting(false);
                      setNotice("Signed out.");
                      setMode("login");
                    }}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-gold/50 bg-white px-4 py-2.5 text-xs font-semibold text-[#2A1116] hover:bg-gold/10"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <div className="mb-4 flex rounded-full border border-gold/40 bg-white p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`flex-1 cursor-pointer rounded-full py-2 transition-colors ${
                      mode === "login"
                        ? "bg-[#2A1116] text-gold-light"
                        : "text-[#6D564A] hover:text-[#2A1116]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`flex-1 cursor-pointer rounded-full py-2 transition-colors ${
                      mode === "register"
                        ? "bg-[#2A1116] text-gold-light"
                        : "text-[#6D564A] hover:text-[#2A1116]"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                  {mode === "register" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                        placeholder="Your full name"
                      />
                      {fieldErrors.fullName ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                      placeholder="you@example.com"
                    />
                    {fieldErrors.email ? (
                      <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                    ) : null}
                  </div>

                  {mode === "register" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                        Mobile Number (Optional)
                      </label>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                        placeholder="+91 98765 43210"
                      />
                      {fieldErrors.mobile ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.mobile}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {mode !== "forgot" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete={mode === "register" ? "new-password" : "current-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="h-10 w-full rounded-xl border border-gold/40 bg-white pr-10 pl-3.5 text-xs focus:border-gold focus:outline-none"
                          placeholder={mode === "register" ? "Min 8 chars, letters & numbers" : "Enter password"}
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((v) => !v)}
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-[#7A5D4F]"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.password ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.password}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {mode === "register" ? (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirm ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="h-10 w-full rounded-xl border border-gold/40 bg-white pr-10 pl-3.5 text-xs focus:border-gold focus:outline-none"
                          placeholder="Confirm password"
                        />
                        <button
                          type="button"
                          aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                          onClick={() => setShowConfirm((v) => !v)}
                          className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-[#7A5D4F]"
                        >
                          {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {fieldErrors.confirmPassword ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.confirmPassword}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {mode === "login" ? (
                    <div className="text-right">
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="cursor-pointer text-[11px] font-medium text-[#8B5A2B] underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full cursor-pointer rounded-full bg-gold py-2.5 text-xs font-bold tracking-wide text-[#2A1116] uppercase transition-colors hover:bg-gold-light disabled:opacity-60"
                  >
                    {submitting
                      ? "Please wait..."
                      : mode === "login"
                        ? "Sign In"
                        : mode === "register"
                          ? "Create Account"
                          : "Send Reset Link"}
                  </button>

                  {mode === "forgot" ? (
                    <button
                      type="button"
                      onClick={() => switchMode("login")}
                      className="w-full cursor-pointer text-center text-[11px] text-[#6D564A]"
                    >
                      Back to Sign In
                    </button>
                  ) : null}
                </form>

                <p className="mt-3 text-[11px] text-[#7A5D4F]">
                  Guest browsing, Wishlist, Bag, and WhatsApp enquiries work without signing in.
                </p>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  closeAccountModal();
                  openWishlist();
                }}
                className="flex cursor-pointer flex-col items-start rounded-xl border border-gold/35 bg-white p-3.5 text-left hover:border-gold"
              >
                <Heart className="h-4 w-4 text-[#8B5A2B]" />
                <span className="font-display mt-1.5 text-lg text-[#2A1116]">
                  {wishlistCount} Saved
                </span>
                <span className="text-[10px] font-medium tracking-wider text-[#7A5D4F] uppercase">
                  Wishlist
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAccountModal();
                  openCart();
                }}
                className="flex cursor-pointer flex-col items-start rounded-xl border border-gold/35 bg-white p-3.5 text-left hover:border-gold"
              >
                <ShoppingBag className="h-4 w-4 text-[#8B5A2B]" />
                <span className="font-display mt-1.5 text-lg text-[#2A1116]">
                  {cartCount} In Bag
                </span>
                <span className="text-[10px] font-medium tracking-wider text-[#7A5D4F] uppercase">
                  Shopping Bag
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <a
                href={generalWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2A1116] px-5 py-2.5 text-xs font-semibold text-gold-light hover:bg-[#3B1820]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Chat with Stylist on WhatsApp</span>
              </a>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
