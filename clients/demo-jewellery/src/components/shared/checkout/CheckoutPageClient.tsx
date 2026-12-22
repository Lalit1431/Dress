"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, RefreshCw, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { useStore } from "@/components/shared/providers/StoreProvider";
import { useBrand } from "@/components/shared/providers/PlatformProvider";
import { useCustomerAuth } from "@/components/shared/providers/CustomerAuthProvider";
import {
  cancelOrderPayment,
  createOrderForCheckout,
  fetchCheckoutQuote,
  fetchPaymentAvailability,
  formatPaise,
  loadRazorpaySdk,
  retryOrderPayment,
  verifyOrderPayment,
  type CheckoutQuoteResponse,
  type DeliveryAddressInput,
  type OrderSummary,
} from "@/lib/storefront/checkout-api";

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (resp: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

export function CheckoutPageClient() {
  const { cartItems, clearCart } = useStore();
  const { brand, isDemoMode } = useBrand();
  const { customer } = useCustomerAuth();

  const [checkingConfig, setCheckingConfig] = useState(true);
  const [gatewayAvailable, setGatewayAvailable] = useState(false);
  const [quote, setQuote] = useState<CheckoutQuoteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<
    "form" | "verifying" | "confirmed" | "failed" | "authorized"
  >("form");
  const [activeOrder, setActiveOrder] = useState<OrderSummary | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [idempotencyKey] = useState(
    () => `jw_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [addr, setAddr] = useState<DeliveryAddressInput>({
    fullName: "",
    email: "",
    mobile: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  });

  const resolvedAddr: DeliveryAddressInput = {
    ...addr,
    fullName: addr.fullName || customer?.fullName || "",
    email: addr.email || customer?.email || "",
    mobile: addr.mobile || customer?.mobile || "",
  };

  useEffect(() => {
    if (isDemoMode) return;
    let cancelled = false;
    void fetchPaymentAvailability().then(async (avail) => {
      if (cancelled) return;
      if (!avail.ok || !avail.data.available) {
        setGatewayAvailable(false);
        setCheckingConfig(false);
        return;
      }
      setGatewayAvailable(true);
      if (cartItems.length > 0) {
        const qRes = await fetchCheckoutQuote(
          cartItems.map((i) => ({
            productId: i.productId,
            size: i.size,
            colorName: i.color.name,
            quantity: i.quantity,
          }))
        );
        if (cancelled) return;
        if (qRes.ok) {
          setQuote(qRes.data);
        } else {
          setError(qRes.data.error || "Unable to quote cart items.");
        }
      }
      setCheckingConfig(false);
    });
    return () => {
      cancelled = true;
    };
  }, [cartItems, isDemoMode]);

  const launchRazorpay = async (
    order: OrderSummary,
    rzp: { keyId: string; orderId: string; amountPaise: number; currency: string },
    gToken: string | null
  ) => {
    const sdkReady = await loadRazorpaySdk();
    if (!sdkReady) {
      setBusy(false);
      setPhase("failed");
      setError("Unable to load Razorpay Checkout SDK. Please retry.");
      return;
    }

    const RazorpayCtor = (window as unknown as { Razorpay: RazorpayConstructor }).Razorpay;
    const instance = new RazorpayCtor({
      key: rzp.keyId,
      amount: rzp.amountPaise,
      currency: rzp.currency,
      name: brand.businessName,
      description: `Order ${order.orderNumber}`,
      order_id: rzp.orderId,
      prefill: {
        name: resolvedAddr.fullName,
        email: resolvedAddr.email,
        contact: resolvedAddr.mobile,
      },
      theme: { color: "#2A1116" },
      modal: {
        ondismiss: () => {
          setBusy(false);
          setPhase("failed");
          setError("Payment cancelled. You can retry safely.");
        },
      },
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        setPhase("verifying");
        setError(null);
        const vRes = await verifyOrderPayment(order.orderNumber, {
          razorpay_order_id: resp.razorpay_order_id,
          razorpay_payment_id: resp.razorpay_payment_id,
          razorpay_signature: resp.razorpay_signature,
          ...(gToken ? { guestAccessToken: gToken } : {}),
        });
        setBusy(false);
        if (vRes.status === 202) {
          setPhase("authorized");
          return;
        }
        if (!vRes.ok || !vRes.data.order) {
          setPhase("failed");
          setError(vRes.data.error || "Payment verification failed. Contact support before retrying.");
          return;
        }
        setActiveOrder(vRes.data.order);
        setPhase("confirmed");
        clearCart();
      },
    });
    instance.on("payment.failed", (resp) => {
      setBusy(false);
      setPhase("failed");
      setError(resp?.error?.description || "Payment failed.");
    });
    instance.open();
  };

  if (isDemoMode || (!checkingConfig && !gatewayAvailable)) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-16 text-center">
        <div className="rounded-2xl border border-gold/40 bg-[#FFFBF5] p-10">
          <Lock className="mx-auto h-10 w-10 text-[#8B5A2B]" aria-hidden="true" />
          <h1 className="font-display mt-4 text-3xl text-[#2A1116]">Online Payment Unavailable</h1>
          <p className="mt-2 text-sm text-[#5C4438]">
            Online Razorpay checkout is not enabled under this store&apos;s current package. Please
            continue placing your enquiry directly via WhatsApp from your shopping bag.
          </p>
          <Link
            href="/collections"
            className="mt-6 inline-block rounded-full bg-[#2A1116] px-6 py-3 text-xs font-semibold tracking-wider text-gold-light uppercase"
          >
            Browse Jewellery
          </Link>
        </div>
      </section>
    );
  }

  if (phase === "verifying") {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <RefreshCw className="mx-auto h-8 w-8 animate-spin text-[#8B5A2B]" aria-hidden="true" />
        <h1 className="font-display mt-4 text-2xl text-[#2A1116]">Verifying Payment...</h1>
      </section>
    );
  }

  if (phase === "confirmed" && activeOrder) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-14">
        <div className="rounded-2xl border border-gold/45 bg-[#FFFBF5] p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />
          <h1 className="font-display mt-3 text-3xl text-[#2A1116]">Order Confirmed</h1>
          <p className="mt-1 text-xs text-[#6D564A]">
            Order <strong className="font-mono">{activeOrder.orderNumber}</strong> · Paid{" "}
            {formatPaise(activeOrder.totalPaise)}
          </p>
          <Link
            href="/account"
            className="mt-6 inline-block rounded-full bg-gold px-6 py-3 text-xs font-bold text-[#2A1116] uppercase"
          >
            View My Orders
          </Link>
        </div>
      </section>
    );
  }

  if (phase === "authorized") {
    return (
      <section className="mx-auto max-w-xl px-6 py-16 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#8B5A2B]" aria-hidden="true" />
        <h1 className="font-display mt-3 text-2xl text-[#2A1116]">Payment Pending Capture</h1>
      </section>
    );
  }

  if (cartItems.length === 0 && !activeOrder) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="font-display text-2xl text-[#2A1116]">Your Bag is Empty</h1>
        <Link
          href="/collections"
          className="mt-5 inline-block rounded-full bg-[#2A1116] px-6 py-3 text-xs font-semibold text-gold-light uppercase"
        >
          Explore Collections
        </Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-8">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/10 px-3 py-1 text-[11px] font-semibold text-[#7A511D]">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {brand.businessName}
        </span>
        <h1 className="font-display mt-2 text-3xl text-[#2A1116] sm:text-4xl">Secure Checkout</h1>
      </div>

      {error ? (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {phase === "failed" && activeOrder ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-[#FFFBF5] p-4 text-xs">
          <span>
            Order <strong className="font-mono">{activeOrder.orderNumber}</strong> is unpaid.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await retryOrderPayment(activeOrder.orderNumber, guestToken ?? undefined);
                if (!r.ok || !r.data.razorpay?.orderId) {
                  setBusy(false);
                  setError(r.data.error || "Unable to retry.");
                  return;
                }
                await launchRazorpay(r.data.order, r.data.razorpay, guestToken);
              }}
              className="cursor-pointer rounded-full bg-gold px-4 py-2 text-[11px] font-bold text-[#2A1116] uppercase"
            >
              Retry Payment
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await cancelOrderPayment(activeOrder.orderNumber, guestToken ?? undefined);
                setBusy(false);
                setActiveOrder(null);
                setPhase("form");
              }}
              className="cursor-pointer rounded-full border border-gold/50 px-4 py-2 text-[11px] font-semibold uppercase"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || cartItems.length === 0) return;
            setBusy(true);
            setError(null);
            setFieldErrors({});
            const res = await createOrderForCheckout({
              items: cartItems.map((i) => ({
                productId: i.productId,
                size: i.size,
                colorName: i.color.name,
                quantity: i.quantity,
              })),
              shippingAddress: resolvedAddr,
              idempotencyKey,
            });
            if (!res.ok || !res.data.order || !res.data.razorpay?.orderId) {
              setBusy(false);
              setError(res.data.error || "Unable to create order.");
              setFieldErrors(res.data.fieldErrors ?? {});
              return;
            }
            const gTok = res.data.guestAccessToken ?? null;
            setActiveOrder(res.data.order);
            setGuestToken(gTok);
            await launchRazorpay(res.data.order, res.data.razorpay, gTok);
          }}
          className="space-y-4 rounded-2xl border border-gold/40 bg-[#FFFBF5] p-6 lg:col-span-7"
        >
          <h2 className="text-xs font-bold tracking-wider text-[#2A1116] uppercase">
            Delivery Details
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={resolvedAddr.fullName}
              onChange={(e) => setAddr((a) => ({ ...a, fullName: e.target.value }))}
              className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={resolvedAddr.email}
              onChange={(e) => setAddr((a) => ({ ...a, email: e.target.value }))}
              className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
            />
          </div>
          <input
            type="tel"
            required
            placeholder="Mobile Number"
            value={resolvedAddr.mobile}
            onChange={(e) => setAddr((a) => ({ ...a, mobile: e.target.value }))}
            className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
          />
          <input
            type="text"
            required
            placeholder="Street Address"
            value={resolvedAddr.addressLine1}
            onChange={(e) => setAddr((a) => ({ ...a, addressLine1: e.target.value }))}
            className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="City"
              value={resolvedAddr.city}
              onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))}
              className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="State"
              value={resolvedAddr.state}
              onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value }))}
              className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder="Postal Code"
              value={resolvedAddr.postalCode}
              onChange={(e) => setAddr((a) => ({ ...a, postalCode: e.target.value }))}
              className="h-10 w-full rounded-xl border border-gold/40 bg-white px-3.5 text-xs focus:border-gold focus:outline-none"
            />
          </div>
          {Object.keys(fieldErrors).length > 0 ? (
            <p className="text-[11px] text-red-600">{Object.values(fieldErrors)[0]}</p>
          ) : null}
          <button
            type="submit"
            disabled={busy || !quote}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gold py-3 text-xs font-bold tracking-wide text-[#2A1116] uppercase hover:bg-gold-light disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? "Opening Secure Payment..."
                : quote
                  ? `Pay Securely · ${formatPaise(quote.totalPaise)}`
                  : "Calculating..."}
            </span>
          </button>
        </form>

        <aside className="h-fit rounded-2xl border border-gold/40 bg-[#FFFBF5] p-6 lg:col-span-5">
          <h2 className="mb-4 text-xs font-bold tracking-wider text-[#2A1116] uppercase">
            Order Summary
          </h2>
          {quote ? (
            <div className="space-y-3 text-xs">
              {quote.items.map((it) => (
                <div key={it.variantId} className="flex justify-between border-b border-gold/25 pb-2.5">
                  <div>
                    <p className="font-semibold text-[#2A1116]">{it.productName}</p>
                    <p className="text-[11px] text-[#6D564A]">
                      {it.colorName} · {it.size} × {it.quantity}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatPaise(it.lineTotalPaise)}</p>
                </div>
              ))}
              <div className="flex justify-between pt-2 text-sm font-bold text-[#2A1116]">
                <span>Total Payable</span>
                <span>{formatPaise(quote.totalPaise)}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#6D564A]">Calculating verified total...</p>
          )}
        </aside>
      </div>
    </section>
  );
}
