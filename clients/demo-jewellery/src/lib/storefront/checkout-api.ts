"use client";

import { getConfiguredTenantSlug, resolveApiUrl } from "@/lib/clientApi";

export interface PublicPaymentAvailability {
  available: boolean;
  provider: "razorpay";
  mode: "test" | "live" | null;
  keyId: string | null;
}

export interface QuotedLineItem {
  productId: string;
  productName: string;
  productSku: string;
  variantId: string;
  variantSku: string;
  colorName: string;
  size: string;
  imageUrl: string;
  quantity: number;
  unitPricePaise: number;
  originalPricePaise: number | null;
  lineTotalPaise: number;
  availableQuantity: number;
}

export interface CheckoutQuoteResponse {
  ok: true;
  currency: string;
  keyId: string;
  mode: "test" | "live";
  items: QuotedLineItem[];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerMobile: string;
  isGuest: boolean;
  currency: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  totalPaise: number;
  paymentStatus: string;
  fulfillmentStatus: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  itemCount: number;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    productSku: string;
    variantId: string | null;
    variantSku: string;
    colorName: string;
    size: string;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
    imageUrl: string;
  }>;
  createdAt: string;
}

export interface DeliveryAddressInput {
  fullName: string;
  email: string;
  mobile: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export function formatPaise(paise: number): string {
  const inr = (Number.isFinite(paise) ? paise : 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: inr % 1 === 0 ? 0 : 2,
  }).format(inr);
}

async function apiCall<T>(
  path: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T & { error?: string; code?: string; fieldErrors?: Record<string, string> } }> {
  const slug = getConfiguredTenantSlug();
  if (!slug) {
    return {
      ok: false,
      status: 400,
      data: { error: "Storefront tenant not configured." } as T & { error: string },
    };
  }
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  try {
    const res = await fetch(
      resolveApiUrl(`/api/v1/storefront/${encodeURIComponent(slug)}${path}`),
      { ...options, headers, credentials: "include", cache: "no-store" }
    );
    const data = (await res.json().catch(() => ({}))) as T & {
      error?: string;
      code?: string;
      fieldErrors?: Record<string, string>;
    };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: "Network error. Please retry." } as T & { error: string },
    };
  }
}

export function fetchPaymentAvailability() {
  return apiCall<PublicPaymentAvailability>("/payments/config", { method: "GET" });
}

export function fetchCheckoutQuote(
  items: Array<{ productId: string; size?: string; colorName?: string; quantity: number }>
) {
  return apiCall<CheckoutQuoteResponse>("/checkout/quote", {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export function createOrderForCheckout(payload: {
  items: Array<{ productId: string; size?: string; colorName?: string; quantity: number }>;
  shippingAddress: DeliveryAddressInput;
  idempotencyKey: string;
}) {
  return apiCall<{
    ok: true;
    order: OrderSummary;
    guestAccessToken?: string;
    razorpay: { keyId: string; orderId: string; amountPaise: number; currency: string; mode: "test" | "live" };
  }>("/checkout/orders", { method: "POST", body: JSON.stringify(payload) });
}

export function verifyOrderPayment(
  orderNumber: string,
  payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
    guestAccessToken?: string;
  }
) {
  return apiCall<{ ok: true; order?: OrderSummary; paymentStatus?: string; message?: string }>(
    `/checkout/orders/${encodeURIComponent(orderNumber)}/verify`,
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function retryOrderPayment(orderNumber: string, guestAccessToken?: string) {
  return apiCall<{
    ok: true;
    order: OrderSummary;
    razorpay: { keyId: string; orderId: string; amountPaise: number; currency: string; mode: "test" | "live" };
  }>(`/checkout/orders/${encodeURIComponent(orderNumber)}/retry`, {
    method: "POST",
    body: JSON.stringify({ ...(guestAccessToken ? { guestAccessToken } : {}) }),
  });
}

export function cancelOrderPayment(orderNumber: string, guestAccessToken?: string) {
  return apiCall<{ ok: true }>(
    `/checkout/orders/${encodeURIComponent(orderNumber)}/cancel`,
    {
      method: "POST",
      body: JSON.stringify({ ...(guestAccessToken ? { guestAccessToken } : {}) }),
    }
  );
}

export function fetchCustomerOrders() {
  return apiCall<{ ok: true; items: OrderSummary[] }>("/account/orders", { method: "GET" });
}

let sdkLoadPromise: Promise<boolean> | null = null;

export function loadRazorpaySdk(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
    return Promise.resolve(true);
  }
  if (sdkLoadPromise) return sdkLoadPromise;
  sdkLoadPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      sdkLoadPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });
  return sdkLoadPromise;
}
