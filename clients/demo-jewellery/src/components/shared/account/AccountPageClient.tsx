"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, LogOut, Package, ShieldCheck, Sparkles } from "lucide-react";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import { fetchCustomerOrders, formatPaise, type OrderSummary } from "@/lib/storefront/checkout-api";

type PageMode = "login" | "register" | "forgot" | "reset";

export function AccountPageClient() {
  const searchParams = useSearchParams();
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
    resetPassword,
    saveProfile,
  } = useCustomerAuth();

  const urlMode = searchParams.get("mode");
  const urlToken = searchParams.get("token") ?? "";
  const isResetFlow = urlMode === "reset" && Boolean(urlToken);

  const [mode, setMode] = useState<PageMode>(isResetFlow ? "reset" : "login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [profileNameDraft, setProfileNameDraft] = useState<string | null>(null);
  const [profileMobileDraft, setProfileMobileDraft] = useState<string | null>(null);
  const profileName = profileNameDraft ?? customer?.fullName ?? "";
  const profileMobile = profileMobileDraft ?? customer?.mobile ?? "";
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);

  useEffect(() => {
    if (!authenticated || !isLiveAuthAvailable) return;
    let cancelled = false;
    void fetchCustomerOrders().then((res) => {
      if (!cancelled && res.ok && Array.isArray(res.data.items)) {
        setOrders(res.data.items);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authenticated, isLiveAuthAvailable]);

  const switchMode = (next: PageMode) => {
    setMode(next);
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setPassword("");
    setConfirmPassword("");
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setSubmitting(true);

    if (mode === "reset") {
      if (password !== confirmPassword) {
        setSubmitting(false);
        setFieldErrors({ confirmPassword: "Passwords do not match." });
        setError("Passwords do not match.");
        return;
      }
      const res = await resetPassword({ token: urlToken, password, confirmPassword });
      setSubmitting(false);
      if (!res.ok) {
        setError(res.data.error || "Unable to reset password.");
        setFieldErrors(res.data.fieldErrors ?? {});
        return;
      }
      setNotice(res.data.message || "Password updated. You can now sign in.");
      setMode("login");
      setPassword("");
      setConfirmPassword("");
      return;
    }

    if (mode === "login") {
      const res = await signIn(email, password);
      setSubmitting(false);
      if (!res.ok) {
        setError(res.data.error || "Invalid email or password.");
        return;
      }
      setPassword("");
      setNotice("Signed in successfully.");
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
      setNotice(res.data.message || "Account created successfully. Please sign in.");
      return;
    }

    const res = await forgotPassword(email);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to process password reset request.");
      return;
    }
    setNotice(
      res.data.message || "If an account exists for that email, a reset link has been sent."
    );
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setNotice(null);
    setSubmitting(true);
    const res = await saveProfile({ fullName: profileName, mobile: profileMobile });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.data.error || "Unable to update profile.");
      setFieldErrors(res.data.fieldErrors ?? {});
      return;
    }
    setNotice(res.data.message || "Profile updated.");
    setProfileNameDraft(null);
    setProfileMobileDraft(null);
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6 lg:py-16">
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/10 px-3 py-1 text-[11px] font-semibold text-[#7A511D]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {brand.businessName}
        </span>
        <h1 className="font-display mt-3 text-3xl text-[#2A1116] sm:text-4xl">Member Account</h1>
      </div>

      {error ? (
        <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {notice}
        </div>
      ) : null}

      {!isLiveAuthAvailable ? (
        <div className="rounded-2xl border border-gold/35 bg-[#FFFBF5] p-8 text-center text-sm text-[#5C4438]">
          <p>Customer sign-in is active when connected to the live storefront backend.</p>
          <Link href="/" className="mt-4 inline-block text-xs font-semibold text-[#8B5A2B] underline">
            Return to Store
          </Link>
        </div>
      ) : loading ? (
        <div className="rounded-2xl border border-gold/35 bg-[#FFFBF5] p-10 text-center text-xs text-[#7A5D4F]">
          Loading account...
        </div>
      ) : authenticated && customer && !isResetFlow ? (
        <div className="rounded-2xl border border-gold/40 bg-[#FFFBF5] p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gold/30 pb-5">
            <div>
              <h2 className="font-display text-2xl text-[#2A1116]">{customer.fullName}</h2>
              <p className="text-xs text-[#6D564A]">{customer.email}</p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                await signOut();
                setSubmitting(false);
                setNotice("Signed out.");
              }}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-gold/50 bg-white px-4 py-2 text-xs font-semibold text-[#2A1116] hover:bg-gold/10"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-gold/30 bg-white p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#7A5D4F] uppercase">
                Email Status
              </p>
              <p className="mt-1 flex items-center gap-1.5 font-medium text-[#2A1116]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#8B5A2B]" aria-hidden="true" />
                <span>{customer.emailVerified ? "Verified" : "Not Verified"}</span>
              </p>
            </div>
            <div className="rounded-xl border border-gold/30 bg-white p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#7A5D4F] uppercase">
                Member Since
              </p>
              <p className="mt-1 font-medium text-[#2A1116]">{formatDate(customer.createdAt)}</p>
            </div>
            <div className="rounded-xl border border-gold/30 bg-white p-3.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#7A5D4F] uppercase">
                Last Sign In
              </p>
              <p className="mt-1 font-medium text-[#2A1116]">{formatDate(customer.lastLoginAt)}</p>
            </div>
          </div>

          <form onSubmit={(e) => void handleProfileSave(e)} className="mt-6 space-y-4">
            <h3 className="text-xs font-bold tracking-wider text-[#2A1116] uppercase">
              Edit Profile
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileNameDraft(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                />
                {fieldErrors.fullName ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                ) : null}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  value={profileMobile}
                  onChange={(e) => setProfileMobileDraft(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                  placeholder="+91 98765 43210"
                />
                {fieldErrors.mobile ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.mobile}</p>
                ) : null}
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="cursor-pointer rounded-full bg-gold px-6 py-2.5 text-xs font-bold text-[#2A1116] uppercase hover:bg-gold-light disabled:opacity-60"
            >
              {submitting ? "Saving..." : "Save Changes"}
            </button>
          </form>

          <div className="mt-8 border-t border-gold/30 pt-6">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-[#8B5A2B]" aria-hidden="true" />
              <h3 className="text-xs font-bold tracking-wider text-[#2A1116] uppercase">
                My Orders
              </h3>
            </div>
            {orders.length === 0 ? (
              <p className="mt-3 text-xs text-[#6D564A]">You have not placed any orders yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {orders.map((ord) => (
                  <div key={ord.id} className="rounded-xl border border-gold/30 bg-white p-4 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-mono font-semibold text-[#2A1116]">{ord.orderNumber}</span>
                      <span className="text-[#7A5D4F]">
                        {new Date(ord.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] text-[#5C4438]">
                      {ord.items.map((it) => (
                        <p key={it.id}>
                          {it.productName} ({it.colorName} · {it.size}) × {it.quantity}
                        </p>
                      ))}
                    </div>
                    <div className="mt-2.5 flex justify-between border-t border-gold/20 pt-2">
                      <span className="font-semibold text-[#2A1116]">
                        {formatPaise(ord.totalPaise)}
                      </span>
                      <span className="text-[10px] font-semibold tracking-wider text-[#8B5A2B] uppercase">
                        {ord.paymentStatus.replace(/_/g, " ")} · {ord.fulfillmentStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-gold/40 bg-[#FFFBF5] p-6 shadow-sm sm:p-8">
          {!isResetFlow ? (
            <div className="mb-6 flex rounded-full border border-gold/40 bg-white p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`flex-1 cursor-pointer rounded-full py-2.5 ${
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
                className={`flex-1 cursor-pointer rounded-full py-2.5 ${
                  mode === "register"
                    ? "bg-[#2A1116] text-gold-light"
                    : "text-[#6D564A] hover:text-[#2A1116]"
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <h2 className="font-display mb-4 text-xl text-[#2A1116]">Set New Password</h2>
          )}

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
            {mode === "register" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                />
                {fieldErrors.fullName ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                ) : null}
              </div>
            ) : null}

            {mode !== "reset" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                />
                {fieldErrors.email ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                ) : null}
              </div>
            ) : null}

            {mode === "register" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                  Mobile Number (Optional)
                </label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
                />
              </div>
            ) : null}

            {mode !== "forgot" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                  {mode === "reset" ? "New Password" : "Password"}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-xl border border-gold/40 bg-white pr-10 pl-3.5 text-xs focus:border-gold focus:outline-none"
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

            {mode === "register" || mode === "reset" ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#2A1116]">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-10 w-full rounded-xl border border-gold/40 bg-white pr-10 pl-3.5 text-xs focus:border-gold focus:outline-none"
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
              className="w-full cursor-pointer rounded-full bg-gold py-3 text-xs font-bold tracking-wide text-[#2A1116] uppercase hover:bg-gold-light disabled:opacity-60"
            >
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In"
                  : mode === "register"
                    ? "Create Account"
                    : mode === "reset"
                      ? "Reset Password"
                      : "Send Reset Link"}
            </button>

            {mode === "forgot" ? (
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="w-full cursor-pointer text-center text-xs text-[#6D564A]"
              >
                Back to Sign In
              </button>
            ) : null}
          </form>
        </div>
      )}
    </section>
  );
}
