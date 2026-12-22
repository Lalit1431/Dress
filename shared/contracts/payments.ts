/**
 * Shared Tenant-Isolated Razorpay Payment Gateway & Order Management Contracts.
 * Monetary amounts are ALWAYS stored and computed in integer paise (INR * 100).
 * Secret credentials (Key Secret, Webhook Secret) are NEVER included in these contracts.
 */

export type PaymentMode = "test" | "live";

export type PaymentConnectionStatus =
  | "not_configured"
  | "configured"
  | "verified"
  | "error";

export type OrderPaymentStatus =
  | "pending"
  | "authorized"
  | "captured"
  | "failed"
  | "partially_refunded"
  | "refunded"
  | "reconciliation_required";

export type OrderFulfillmentStatus =
  | "pending_confirmation"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type RefundStatus = "created" | "processed" | "failed";

export const VALID_FULFILLMENT_TRANSITIONS: Record<
  OrderFulfillmentStatus,
  readonly OrderFulfillmentStatus[]
> = {
  pending_confirmation: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

export interface MaskedPaymentGatewayConfig {
  eligible: boolean;
  provider: "razorpay";
  enabled: boolean;
  mode: PaymentMode;
  keyId: string;
  keySecretConfigured: boolean;
  keySecretMasked: string;
  webhookSecretConfigured: boolean;
  webhookSecretMasked: string;
  webhookEndpointId: string | null;
  webhookUrl: string | null;
  connectionStatus: PaymentConnectionStatus;
  lastVerifiedAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
}

export interface SuperAdminPaymentStatusSummary {
  eligible: boolean;
  configured: boolean;
  enabled: boolean;
  mode: PaymentMode | null;
  connectionStatus: PaymentConnectionStatus;
  lastVerifiedAt: string | null;
}

export interface PublicPaymentAvailability {
  available: boolean;
  provider: "razorpay";
  mode: PaymentMode | null;
  keyId: string | null;
}

export interface DeliveryAddressSnapshot {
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

export interface OrderItemSnapshot {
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
  originalPricePaise: number | null;
  lineTotalPaise: number;
  imageUrl: string;
}

export interface OrderStatusHistoryItem {
  id: string;
  changeType: "payment" | "fulfillment" | "refund" | "reconciliation";
  fromStatus: string | null;
  toStatus: string;
  actorType: "system" | "webhook" | "customer" | "store_admin";
  note: string;
  createdAt: string;
}

export interface RefundRecordView {
  id: string;
  orderId: string;
  paymentId: string;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  amountPaise: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  processedAt: string | null;
  createdAt: string;
}

export interface OrderSummaryView {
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
  paymentStatus: OrderPaymentStatus;
  fulfillmentStatus: OrderFulfillmentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  itemCount: number;
  items: OrderItemSnapshot[];
  shippingAddress: DeliveryAddressSnapshot;
  paidAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetailView extends OrderSummaryView {
  history: OrderStatusHistoryItem[];
  refunds: RefundRecordView[];
}

export interface PaymentTransactionView {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  amountPaise: number;
  refundedPaise: number;
  refundablePaise: number;
  currency: string;
  status: string;
  method: string | null;
  failureCode: string | null;
  failureDescription: string | null;
  signatureVerified: boolean;
  capturedAt: string | null;
  createdAt: string;
  refunds: RefundRecordView[];
}

export interface SalesSummaryContract {
  totalOrders: number;
  paidOrders: number;
  pendingPayments: number;
  failedPayments: number;
  capturedTotalPaise: number;
  confirmedRefundsPaise: number;
  netCapturedPaise: number;
  disclaimer: string;
}

export function formatPaiseToINR(paise: number): string {
  const inr = (Number.isFinite(paise) ? paise : 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: inr % 1 === 0 ? 0 : 2,
  }).format(inr);
}

export function maskSecretValue(raw?: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) return "••••••••";
  return `••••••••${trimmed.slice(-4)}`;
}

export function validateDeliveryAddress(
  input: Partial<DeliveryAddressSnapshot>
): { ok: true; address: DeliveryAddressSnapshot } | { ok: false; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  const fullName = (input.fullName ?? "").trim();
  const email = (input.email ?? "").trim().toLowerCase();
  const mobile = (input.mobile ?? "").trim();
  const addressLine1 = (input.addressLine1 ?? "").trim();
  const addressLine2 = (input.addressLine2 ?? "").trim();
  const city = (input.city ?? "").trim();
  const state = (input.state ?? "").trim();
  const postalCode = (input.postalCode ?? "").trim();
  const country = (input.country ?? "India").trim() || "India";

  if (fullName.length < 2) fieldErrors.fullName = "Full name is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fieldErrors.email = "Valid email is required.";
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    fieldErrors.mobile = "Valid mobile number (10–15 digits) is required.";
  }
  if (addressLine1.length < 5) fieldErrors.addressLine1 = "Delivery street address is required.";
  if (city.length < 2) fieldErrors.city = "City is required.";
  if (state.length < 2) fieldErrors.state = "State is required.";
  if (!/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode)) {
    fieldErrors.postalCode = "Valid postal code is required.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    address: {
      fullName: fullName.slice(0, 120),
      email: email.slice(0, 254),
      mobile: mobile.slice(0, 24),
      addressLine1: addressLine1.slice(0, 240),
      ...(addressLine2 ? { addressLine2: addressLine2.slice(0, 240) } : {}),
      city: city.slice(0, 80),
      state: state.slice(0, 80),
      postalCode: postalCode.slice(0, 12),
      country: country.slice(0, 60),
    },
  };
}
