"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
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
  const [idempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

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
      setError("Unable to load Razorpay Checkout SDK. Please check your connection and retry.");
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
      theme: { color: "#651C32" },
      modal: {
        ondismiss: () => {
          setBusy(false);
          setError("Payment window closed. You can retry payment or cancel the order.");
          setPhase("failed");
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
          setError(
            vRes.data.error ||
              "Payment could not be verified yet. Do not pay twice — contact support with your order number."
          );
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
      setError(resp?.error?.description || "Payment failed. You can retry safely.");
    });
    instance.open();
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || cartItems.length === 0) return;
    setError(null);
    setFieldErrors({});
    setBusy(true);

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

    const gToken = res.data.guestAccessToken ?? null;
    setActiveOrder(res.data.order);
    setGuestToken(gToken);
    await launchRazorpay(res.data.order, res.data.razorpay, gToken);
  };

  const handleRetry = async () => {
    if (!activeOrder || busy) return;
    setBusy(true);
    setError(null);
    const res = await retryOrderPayment(activeOrder.orderNumber, guestToken ?? undefined);
    if (!res.ok || !res.data.razorpay?.orderId) {
      setBusy(false);
      setError(res.data.error || "Unable to retry payment.");
      return;
    }
    await launchRazorpay(res.data.order, res.data.razorpay, guestToken);
  };

  if (isDemoMode || (!checkingConfig && !gatewayAvailable)) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-16 text-center">
        <Lock className="text-burgundy mx-auto h-10 w-10" aria-hidden="true" />
        <h1 className="font-display text-charcoal mt-4 text-3xl">Online Checkout Unavailable</h1>
        <p className="text-muted-text mt-2 text-sm">
          Online Razorpay checkout is not currently enabled for this storefront. You can continue
          ordering via WhatsApp from your shopping bag.
        </p>
        <Link
          href="/collections"
          className="bg-burgundy text-ivory mt-6 inline-block px-6 py-3 text-xs tracking-[0.18em] uppercase"
        >
          Browse Collections
        </Link>
      </section>
    );
  }

  if (phase === "verifying") {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <RefreshCw className="text-burgundy mx-auto h-8 w-8 animate-spin" aria-hidden="true" />
        <h1 className="font-display mt-4 text-2xl">Verifying Payment Securely...</h1>
        <p className="text-muted-text mt-2 text-xs">
          Please wait while we confirm your payment directly with Razorpay. Do not close this tab.
        </p>
      </section>
    );
  }

  if (phase === "confirmed" && activeOrder) {
    return (
      <section className="mx-auto max-w-2xl px-6 py-14">
        <div className="border-gold/35 border bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" aria-hidden="true" />
          <h1 className="font-display text-charcoal mt-3 text-3xl">Order Confirmed</h1>
          <p className="text-muted-text mt-1 text-xs">
            Order <strong className="font-mono">{activeOrder.orderNumber}</strong> · Payment
            verified
          </p>
          <p className="mt-4 text-lg font-semibold text-charcoal">
            Paid: {formatPaise(activeOrder.totalPaise)}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/account"
              className="bg-burgundy text-ivory px-6 py-3 text-xs tracking-[0.18em] uppercase"
            >
              View My Orders
            </Link>
            <Link
              href="/collections"
              className="border-charcoal/20 border px-6 py-3 text-xs tracking-[0.18em] uppercase"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </section>
    );
  }

  if (phase === "authorized") {
    return (
      <section className="mx-auto max-w-xl px-6 py-16 text-center">
        <ShieldCheck className="text-burgundy mx-auto h-10 w-10" aria-hidden="true" />
        <h1 className="font-display mt-3 text-2xl">Payment Pending Capture</h1>
        <p className="text-muted-text mt-2 text-xs">
          Your payment has been authorized and is awaiting confirmation from Razorpay.
        </p>
      </section>
    );
  }

  if (cartItems.length === 0 && !activeOrder) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 text-center">
        <h1 className="font-display text-2xl">Your Shopping Bag is Empty</h1>
        <Link
          href="/collections"
          className="bg-burgundy text-ivory mt-5 inline-block px-6 py-3 text-xs tracking-[0.18em] uppercase"
        >
          Explore Collections
        </Link>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:py-14">
      <div className="mb-8">
        <p className="text-burgundy text-[11px] font-medium tracking-[0.24em] uppercase">
          {brand.businessName}
        </p>
        <h1 className="font-display text-charcoal mt-1 text-3xl sm:text-4xl">Secure Checkout</h1>
      </div>

      {error ? (
        <div className="mb-5 flex items-start gap-2 border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {phase === "failed" && activeOrder ? (
        <div className="border-gold/35 mb-6 flex flex-wrap items-center justify-between gap-3 border bg-white p-4 text-xs">
          <span>
            Order <strong className="font-mono">{activeOrder.orderNumber}</strong> is unpaid.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRetry()}
              className="bg-burgundy text-ivory cursor-pointer px-4 py-2 text-[11px] tracking-[0.14em] uppercase"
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
                setError("Order cancelled and stock released.");
              }}
              className="border-charcoal/20 cursor-pointer border px-4 py-2 text-[11px] tracking-[0.14em] uppercase"
            >
              Cancel Order
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handlePlaceOrder(e)}
          className="border-gold/30 space-y-4 border bg-white p-6 lg:col-span-7"
        >
          <h2 className="text-charcoal text-xs font-semibold tracking-[0.2em] uppercase">
            Customer &amp; Delivery Details
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
                Full Name
              </label>
              <input
                type="text"
                required
                value={resolvedAddr.fullName}
                onChange={(e) => setAddr((a) => ({ ...a, fullName: e.target.value }))}
                className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              />
              {fieldErrors.fullName ? (
                <p className="mt-1 text-[11px] text-red-600">{fieldErrors.fullName}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
                Email Address
              </label>
              <input
                type="email"
                required
                value={resolvedAddr.email}
                onChange={(e) => setAddr((a) => ({ ...a, email: e.target.value }))}
                className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              />
              {fieldErrors.email ? (
                <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
              Mobile Number
            </label>
            <input
              type="tel"
              required
              value={resolvedAddr.mobile}
              onChange={(e) => setAddr((a) => ({ ...a, mobile: e.target.value }))}
              className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              placeholder="+91 98765 43210"
            />
            {fieldErrors.mobile ? (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.mobile}</p>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
              Street Address
            </label>
            <input
              type="text"
              required
              value={resolvedAddr.addressLine1}
              onChange={(e) => setAddr((a) => ({ ...a, addressLine1: e.target.value }))}
              className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
            />
            {fieldErrors.addressLine1 ? (
              <p className="mt-1 text-[11px] text-red-600">{fieldErrors.addressLine1}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
                City
              </label>
              <input
                type="text"
                required
                value={resolvedAddr.city}
                onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))}
                className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
                State
              </label>
              <input
                type="text"
                required
                value={resolvedAddr.state}
                onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value }))}
                className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-[0.16em] uppercase">
                Postal Code
              </label>
              <input
                type="text"
                required
                value={resolvedAddr.postalCode}
                onChange={(e) => setAddr((a) => ({ ...a, postalCode: e.target.value }))}
                className="border-charcoal/20 focus:border-burgundy h-10 w-full border px-3 text-xs focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || checkingConfig || !quote}
            className="bg-burgundy text-ivory hover:bg-deep-burgundy mt-2 flex w-full cursor-pointer items-center justify-center gap-2 py-3.5 text-xs font-medium tracking-[0.2em] uppercase disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>
              {busy
                ? "Initializing Secure Payment..."
                : quote
                  ? `Pay Securely · ${formatPaise(quote.totalPaise)}`
                  : "Loading Total..."}
            </span>
          </button>
          <p className="text-muted-text text-[11px]">
            Payments are processed securely via Razorpay directly to {brand.businessName}&apos;s
            merchant account. No card details are stored on our servers.
          </p>
        </form>

        <aside className="border-gold/30 h-fit border bg-white p-6 lg:col-span-5">
          <h2 className="text-charcoal mb-4 text-xs font-semibold tracking-[0.2em] uppercase">
            Order Summary (Server Verified)
          </h2>
          {checkingConfig ? (
            <p className="text-muted-text text-xs">Verifying prices &amp; stock...</p>
          ) : quote ? (
            <div className="space-y-3 text-xs">
              {quote.items.map((it) => (
                <div key={it.variantId} className="border-gold/20 flex justify-between gap-3 border-b pb-3">
                  <div>
                    <p className="font-medium text-charcoal">{it.productName}</p>
                    <p className="text-muted-text text-[11px]">
                      {it.colorName} · {it.size} · Qty {it.quantity}
                    </p>
                  </div>
                  <p className="font-medium tabular-nums">{formatPaise(it.lineTotalPaise)}</p>
                </div>
              ))}
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between">
                  <span className="text-muted-text">Subtotal</span>
                  <span>{formatPaise(quote.subtotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-text">Shipping</span>
                  <span>{quote.shippingPaise > 0 ? formatPaise(quote.shippingPaise) : "₹0"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-text">Tax</span>
                  <span>{quote.taxPaise > 0 ? formatPaise(quote.taxPaise) : "₹0"}</span>
                </div>
                <div className="border-gold/30 flex justify-between border-t pt-2 text-sm font-semibold">
                  <span>Total Payable</span>
                  <span>{formatPaise(quote.totalPaise)}</span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-muted-text text-xs">Unable to calculate order total.</p>
          )}
        </aside>
      </div>
    </section>
  );
}
