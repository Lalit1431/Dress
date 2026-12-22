import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { siteConfig } from "@/config/site";
import { APP_CONFIG } from "@/config/app.config";
import { buildProductHref } from "@/lib/routing/storefront-routes";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(
  amount: number,
  currency: { locale: string; code: string } = siteConfig.currency
): string {
  return new Intl.NumberFormat(currency.locale, {
    style: "currency",
    currency: currency.code,
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface WhatsAppBrandContext {
  brandName?: string;
  whatsappDigits?: string;
  defaultMessage?: string;
}

export interface WhatsAppProductEnquiryInput extends WhatsAppBrandContext {
  productName: string;
  productCode: string;
  productSlug: string;
  variantSku?: string;
  selectedSize?: string;
  selectedColor?: string;
  origin?: string;
  isDemoMode?: boolean;
}

export function buildGeneralWhatsAppUrl(
  customMessage?: string,
  brand?: WhatsAppBrandContext
): string {
  const digits = brand?.whatsappDigits ?? siteConfig.whatsapp.digits;
  const message = customMessage ?? brand?.defaultMessage ?? siteConfig.whatsapp.defaultMessage;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildProductWhatsAppUrl({
  productName,
  productCode,
  productSlug,
  variantSku,
  selectedSize,
  selectedColor,
  origin,
  brandName,
  whatsappDigits,
  isDemoMode,
}: WhatsAppProductEnquiryInput): string {
  const baseUrl = origin || "https://designerdressesofficial.example";
  const productUrl = `${baseUrl}${buildProductHref(productSlug, {
    isDemoMode: isDemoMode ?? APP_CONFIG.mode === "demo",
  })}`;
  const name = brandName ?? siteConfig.brandName;
  const digits = whatsappDigits ?? siteConfig.whatsapp.digits;

  const lines = [
    `Hello ${name}, I would like to enquire about this piece:`,
    `• Product: ${productName}`,
    `• Product Code: ${productCode}`,
    variantSku && variantSku !== productCode ? `• Variant SKU: ${variantSku}` : null,
    selectedSize ? `• Selected Size: ${selectedSize}` : null,
    selectedColor ? `• Selected Colour: ${selectedColor}` : null,
    `• Product URL: ${productUrl}`,
  ].filter(Boolean);

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildBagWhatsAppUrl(
  items: Array<{
    name: string;
    code: string;
    sku?: string;
    size: string;
    colorName: string;
    quantity: number;
    price: number;
    hidePrice?: boolean;
  }>,
  totalAmount: number,
  brand?: WhatsAppBrandContext,
  options?: {
    hasHiddenPriceItems?: boolean;
    hasAllHiddenPriceItems?: boolean;
  }
): string {
  const name = brand?.brandName ?? siteConfig.brandName;
  const digits = brand?.whatsappDigits ?? siteConfig.whatsapp.digits;

  const itemLines = items.map((item, index) => {
    const skuPart = item.sku && item.sku !== item.code ? `${item.code} / SKU: ${item.sku}` : item.code;
    const priceLabel = item.hidePrice
      ? "Price on request"
      : `${formatINR(item.price)} each = ${formatINR(item.price * item.quantity)}`;
    return `${index + 1}. ${item.name} (${skuPart}) — Size: ${item.size}, Colour: ${item.colorName}, Qty: ${item.quantity} (${priceLabel})`;
  });

  const allHidden = options?.hasAllHiddenPriceItems || (items.length > 0 && items.every((i) => i.hidePrice));
  const anyHidden = options?.hasHiddenPriceItems || items.some((i) => i.hidePrice);

  const summaryLine = allHidden
    ? "Order Total: Price on request"
    : anyHidden
      ? `Known-Price Subtotal (excludes "Price on request" items): ${formatINR(totalAmount)}`
      : `Estimated Subtotal: ${formatINR(totalAmount)}`;

  const lines = [
    `Hello ${name}, I would like to enquire / place an order enquiry for my selected bag:`,
    "",
    ...itemLines,
    "",
    summaryLine,
  ];

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export interface SalesPackageEnquiryInput {
  packageName: string;
  oneTimePrice: string;
  monthlyMaintenance: string;
  businessName: string;
  contactName: string;
  contactPhone: string;
  requirements?: string;
}

/**
 * Generates a WhatsApp enquiry routed strictly to the platform sales team,
 * never to the demonstration retail storefront's customer WhatsApp number.
 */
export function buildSalesPackageWhatsAppUrl(input: SalesPackageEnquiryInput): string {
  const lines = [
    `Hello ${APP_CONFIG.salesEnquiry.agencyName}, I would like to purchase / enquire about an E-Commerce Website Package:`,
    `• Selected Package: ${input.packageName}`,
    `• One-Time Development Charge: ${input.oneTimePrice}`,
    `• Monthly Maintenance: ${input.monthlyMaintenance}`,
    `• Business Name: ${input.businessName}`,
    `• Contact Name: ${input.contactName}`,
    `• Contact Phone: ${input.contactPhone}`,
    input.requirements ? `• Additional Requirements: ${input.requirements}` : null,
  ].filter(Boolean);

  return `https://wa.me/${APP_CONFIG.salesEnquiry.whatsappDigits}?text=${encodeURIComponent(lines.join("\n"))}`;
}
