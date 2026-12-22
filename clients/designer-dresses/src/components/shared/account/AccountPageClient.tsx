"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, LogOut, Package, ShieldCheck, User } from "lucide-react";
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
  const [ordersLoading, setOrdersLoading] = useState(false);

  useEffect(() => {
    if (!authenticated || !isLiveAuthAvailable) return;
    let cancelled = false;
    void fetchCustomerOrders().then((res) => {
      if (cancelled) return;
      setOrdersLoading(false);
      if (res.ok && Array.isArray(res.data.items)) {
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
        <p className="text-burgundy text-[11px] font-medium tracking-[0.26em] uppercase">
          {brand.businessName}
        </p>
        <h1 className="font-display text-charcoal mt-2 text-3xl sm:text-4xl">My Account</h1>
      </div>

      {error ? (
        <div className="mb-4 border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      ) : null}
      {notice ? (
        <div className="mb-4 border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {notice}
        </div>
      ) : null}

      {!isLiveAuthAvailable ? (
        <div className="border-gold/30 border bg-white p-8 text-center text-sm text-charcoal/80">
          <p>Customer sign-in is available when connected to the live storefront backend.</p>
          <Link href="/" className="text-burgundy mt-4 inline-block text-xs uppercase underline">
            Return to Store
          </Link>
        </div>
      ) : loading ? (
        <div className="border-gold/30 border bg-white p-10 text-center text-xs text-muted-text">
          Loading account...
        </div>
      ) : authenticated && customer && !isResetFlow ? (
        <div className="space-y-6">
          <div className="border-gold/35 border bg-white p-6 shadow-xs sm:p-8">
            <div className="border-gold/25 flex flex-wrap items-center justify-between gap-4 border-b pb-5">
              <div className="flex items-center gap-3">
                <div className="border-gold/40 text-burgundy flex h-12 w-12 items-center justify-center border bg-ivory">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-charcoal text-2xl">{customer.fullName}</h2>
                  <p className="text-muted-text text-xs">{customer.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  await signOut();
                  setSubmitting(false);
                  setNotice("You have been signed out.");
                }}
                className="border-charcoal/20 hover:border-burgundy hover:text-burgundy flex cursor-pointer items-center gap-2 border px-4 py-2 text-[11px] font-medium tracking-[0.16em] uppercase"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
              <div className="bg-ivory/70 border border-gold/20 p-3.5">
                <p className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  Email Status
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-medium text-charcoal">
                  <ShieldCheck className="h-3.5 w-3.5 text-burgundy" aria-hidden="true" />
                  <span>{customer.emailVerified ? "Verified" : "Not Verified"}</span>
                </p>
              </div>
              <div className="bg-ivory/70 border border-gold/20 p-3.5">
                <p className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  Member Since
                </p>
                <p className="mt-1 font-medium text-charcoal">{formatDate(customer.createdAt)}</p>
              </div>
              <div className="bg-ivory/70 border border-gold/20 p-3.5">
                <p className="text-muted-text text-[10px] tracking-[0.18em] uppercase">
                  Last Sign In
                </p>
                <p className="mt-1 font-medium text-charcoal">{formatDate(customer.lastLoginAt)}</p>
              </div>
            </div>

            <form onSubmit={(e) => void handleProfileSave(e)} className="mt-6 space-y-4">
              <h3 className="text-charcoal text-xs font-semibold tracking-[0.2em] uppercase">
                Edit Profile
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileNameDraft(e.target.value)}
                    className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
                  />
                  {fieldErrors.fullName ? (
                    <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                  ) : null}
                </div>
                <div>
                  <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={profileMobile}
                    onChange={(e) => setProfileMobileDraft(e.target.value)}
                    className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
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
                className="bg-burgundy text-ivory hover:bg-deep-burgundy cursor-pointer px-6 py-2.5 text-[11px] font-medium tracking-[0.18em] uppercase disabled:opacity-60"
              >
                {submitting ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>

          <div className="border-gold/35 border bg-white p-6 shadow-xs sm:p-8">
            <div className="border-gold/25 flex items-center gap-2 border-b pb-3">
              <Package className="text-burgundy h-4 w-4" aria-hidden="true" />
              <h3 className="text-charcoal text-xs font-semibold tracking-[0.2em] uppercase">
                My Orders
              </h3>
            </div>
            {ordersLoading ? (
              <p className="text-muted-text mt-4 text-xs">Loading orders...</p>
            ) : orders.length === 0 ? (
              <p className="text-muted-text mt-4 text-xs">You have not placed any orders yet.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {orders.map((ord) => (
                  <div key={ord.id} className="border-gold/25 border p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-charcoal">{ord.orderNumber}</span>
                      <span className="text-muted-text">
                        {new Date(ord.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-[11px] text-charcoal/80">
                      {ord.items.map((it) => (
                        <p key={it.id}>
                          {it.productName} ({it.colorName} · {it.size}) × {it.quantity}
                        </p>
                      ))}
                    </div>
                    <div className="border-gold/15 mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                      <span className="font-semibold">{formatPaise(ord.totalPaise)}</span>
                      <span className="text-[10px] tracking-[0.14em] uppercase text-burgundy">
                        Payment: {ord.paymentStatus.replace(/_/g, " ")} · Order:{" "}
                        {ord.fulfillmentStatus.replace(/_/g, " ")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="border-gold/35 border bg-white p-6 shadow-xs sm:p-8">
          {!isResetFlow ? (
            <div className="border-gold/25 mb-6 flex border-b text-xs tracking-[0.16em] uppercase">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`flex-1 cursor-pointer pb-3 font-medium ${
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
                className={`flex-1 cursor-pointer pb-3 font-medium ${
                  mode === "register"
                    ? "border-burgundy text-burgundy border-b-2"
                    : "text-muted-text hover:text-charcoal"
                }`}
              >
                Create Account
              </button>
            </div>
          ) : (
            <h2 className="font-display text-charcoal mb-4 text-xl">Set New Password</h2>
          )}

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
            {mode === "register" ? (
              <div>
                <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
                />
                {fieldErrors.fullName ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
                ) : null}
              </div>
            ) : null}

            {mode !== "reset" ? (
              <div>
                <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
                />
                {fieldErrors.email ? (
                  <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                ) : null}
              </div>
            ) : null}

            {mode === "register" ? (
              <div>
                <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                  Mobile Number (Optional)
                </label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
                />
              </div>
            ) : null}

            {mode !== "forgot" ? (
              <div>
                <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                  {mode === "reset" ? "New Password" : "Password"}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="border-charcoal/20 focus:border-burgundy h-10 w-full border pr-10 pl-3 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-muted-text absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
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
                <label className="text-charcoal mb-1 block text-[10px] font-semibold tracking-[0.18em] uppercase">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="border-charcoal/20 focus:border-burgundy h-10 w-full border pr-10 pl-3 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="text-muted-text absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer"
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
                  className="text-burgundy cursor-pointer text-[11px] underline"
                >
                  Forgot password?
                </button>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="bg-burgundy text-ivory hover:bg-deep-burgundy w-full cursor-pointer py-3 text-xs font-medium tracking-[0.18em] uppercase disabled:opacity-60"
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
                className="text-muted-text w-full cursor-pointer text-center text-xs"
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
