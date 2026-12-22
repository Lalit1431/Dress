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
  User,
  X,
} from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import { buildGeneralWhatsAppUrl } from "@/lib/utils";
import { Button } from "@/components/shared/ui/Button";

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
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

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
    setSuccessMsg(null);
    setPassword("");
    setConfirmPassword("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);
    setSubmitting(true);

    if (mode === "login") {
      const res = await signIn(email, password);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.data.error || "Unable to sign in.");
        return;
      }
      setPassword("");
      setSuccessMsg("Welcome back!");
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
      setSuccessMsg(res.data.message || "Account created! Please sign in.");
      return;
    }

    const res = await forgotPassword(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to request password reset.");
      return;
    }
    setSuccessMsg(
      res.data.message || "If an account exists for that email, a reset link has been sent."
    );
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    await signOut();
    setSubmitting(false);
    setSuccessMsg("You have been signed out.");
    setMode("login");
  };

  const hasWhatsapp = Boolean(brand.contact.whatsappDigits?.trim());
  const generalWhatsappUrl = hasWhatsapp
    ? buildGeneralWhatsAppUrl(undefined, {
        brandName: brand.businessName,
        whatsappDigits: brand.contact.whatsappDigits,
        defaultMessage: brand.contact.whatsappDefaultMessage,
      })
    : null;

  return (
    <AnimatePresence>
      {isAccountModalOpen ? (
        <motion.div
          initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="bg-charcoal/60 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Client Account"
          onClick={closeAccountModal}
        >
          <motion.div
            initial={prefersReduced ? { opacity: 1 } : { y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 1 } : { y: 20, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="border-gold/35 bg-ivory max-h-[90vh] w-full max-w-md overflow-y-auto border p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-gold/25 flex items-start justify-between border-b pb-4">
              <div className="flex items-center gap-3">
                <div className="border-gold/40 text-burgundy flex h-10 w-10 items-center justify-center border bg-white">
                  <User className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="font-display text-charcoal text-xl">
                    {authenticated && customer
                      ? `Hello, ${customer.fullName.split(" ")[0]}`
                      : mode === "register"
                        ? "Create Account"
                        : mode === "forgot"
                          ? "Forgot Password"
                          : "Client Sign In"}
                  </h2>
                  <p className="text-muted-text text-[10px] tracking-[0.22em] uppercase">
                    {brand.businessName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                aria-label="Close account dialog"
                className="border-charcoal/15 text-charcoal hover:border-burgundy hover:text-burgundy flex h-8 w-8 cursor-pointer items-center justify-center border"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error ? (
              <div className="mt-4 border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {error}
              </div>
            ) : null}
            {successMsg ? (
              <div className="mt-4 border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                {successMsg}
              </div>
            ) : null}

            {!isLiveAuthAvailable ? (
              <p className="text-muted-text mt-4 text-xs leading-relaxed">
                Sign-in connects to the live storefront backend. In demo preview, your Wishlist and
                Shopping Bag remain saved locally in your browser.
              </p>
            ) : loading ? (
              <p className="text-muted-text mt-6 text-center text-xs">Checking your session...</p>
            ) : authenticated && customer ? (
              <div className="mt-4 space-y-4">
                <div className="border border-gold/30 bg-white p-4 text-xs">
                  <p className="font-medium text-charcoal">{customer.fullName}</p>
                  <p className="text-muted-text mt-0.5">{customer.email}</p>
                  {customer.mobile ? (
                    <p className="text-muted-text mt-0.5">{customer.mobile}</p>
                  ) : null}
                  <p className="mt-2 inline-block border border-gold/30 px-2 py-0.5 text-[10px] tracking-[0.16em] uppercase text-charcoal/80">
                    {customer.emailVerified ? "Email Verified" : "Email Not Verified"}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/account"
                    onClick={closeAccountModal}
                    className="bg-burgundy text-ivory hover:bg-deep-burgundy flex items-center justify-center px-4 py-2.5 text-[11px] font-medium tracking-[0.16em] uppercase"
                  >
                    My Account
                  </Link>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSignOut()}
                    className="border-charcoal/20 text-charcoal hover:border-burgundy hover:text-burgundy flex cursor-pointer items-center justify-center gap-1.5 border bg-white px-4 py-2.5 text-[11px] font-medium tracking-[0.16em] uppercase disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <div className="border-gold/25 mb-4 flex border-b text-[11px] tracking-[0.16em] uppercase">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`flex-1 cursor-pointer pb-2.5 font-medium transition-colors ${
                      mode === "login"
                        ? "border-burgundy text-burgundy border-b-2"
                        : "text-muted-text hover:text-charcoal"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`flex-1 cursor-pointer pb-2.5 font-medium transition-colors ${
                      mode === "register"
                        ? "border-burgundy text-burgundy border-b-2"
                        : "text-muted-text hover:text-charcoal"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                  {mode === "register" ? (
                    <div>
                      <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="border-charcoal/20 focus:border-burgundy h-10 w-full border bg-white px-3 text-xs focus:outline-none"
                        placeholder="Your full name"
                      />
                      {fieldErrors.fullName ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="border-charcoal/20 focus:border-burgundy h-10 w-full border bg-white px-3 text-xs focus:outline-none"
                      placeholder="you@example.com"
                    />
                    {fieldErrors.email ? (
                      <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                    ) : null}
                  </div>

                  {mode === "register" ? (
                    <div>
                      <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                        Mobile Number (Optional)
                      </label>
                      <input
                        type="tel"
                        autoComplete="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="border-charcoal/20 focus:border-burgundy h-10 w-full border bg-white px-3 text-xs focus:outline-none"
                        placeholder="+91 98765 43210"
                      />
                      {fieldErrors.mobile ? (
                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.mobile}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {mode !== "forgot" ? (
                    <div>
                      <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete={mode === "register" ? "new-password" : "current-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="border-charcoal/20 focus:border-burgundy h-10 w-full border bg-white pr-10 pl-3 text-xs focus:outline-none"
                          placeholder={mode === "register" ? "Min 8 chars, letters & numbers" : "Enter password"}
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          onClick={() => setShowPassword((v) => !v)}
                          className="text-muted-text hover:text-charcoal absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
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
                      <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                        Confirm Password
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirm ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="border-charcoal/20 focus:border-burgundy h-10 w-full border bg-white pr-10 pl-3 text-xs focus:outline-none"
                          placeholder="Re-enter password"
                        />
                        <button
                          type="button"
                          aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                          onClick={() => setShowConfirm((v) => !v)}
                          className="text-muted-text hover:text-charcoal absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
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
                        className="text-burgundy cursor-pointer text-[11px] underline underline-offset-2"
                      >
                        Forgot password?
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="bg-burgundy text-ivory hover:bg-deep-burgundy w-full cursor-pointer py-3 text-[11px] font-medium tracking-[0.18em] uppercase disabled:opacity-60"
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
                      className="text-muted-text hover:text-charcoal w-full cursor-pointer pt-1 text-center text-[11px]"
                    >
                      Back to Sign In
                    </button>
                  ) : null}
                </form>

                <p className="text-muted-text mt-3 text-[11px] leading-relaxed">
                  Guest browsing, Wishlist, Shopping Bag, and WhatsApp enquiries remain available
                  without signing in.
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
                className="border-gold/30 hover:border-burgundy flex cursor-pointer flex-col items-start border bg-white p-4 text-left transition-colors"
              >
                <Heart className="text-burgundy h-4 w-4" />
                <span className="font-display text-charcoal mt-2 text-lg">
                  {wishlistCount} Saved
                </span>
                <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  View Wishlist
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAccountModal();
                  openCart();
                }}
                className="border-gold/30 hover:border-burgundy flex cursor-pointer flex-col items-start border bg-white p-4 text-left transition-colors"
              >
                <ShoppingBag className="text-burgundy h-4 w-4" />
                <span className="font-display text-charcoal mt-2 text-lg">{cartCount} In Bag</span>
                <span className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  View Bag
                </span>
              </button>
            </div>

            <div className="mt-5 space-y-2.5">
              {generalWhatsappUrl ? (
                <a
                  href={generalWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-burgundy text-ivory hover:bg-deep-burgundy flex w-full items-center justify-center gap-2 px-5 py-3 text-xs font-medium tracking-[0.18em] uppercase"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Chat with Stylist on WhatsApp</span>
                </a>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={closeAccountModal}
              >
                Continue Exploring
              </Button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
