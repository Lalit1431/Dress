import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { siteConfig } from "@/config/site";
import { APP_CONFIG } from "@/config/app.config";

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
  selectedSize?: string;
  selectedColor?: string;
  origin?: string;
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
  selectedSize,
  selectedColor,
  origin,
  brandName,
  whatsappDigits,
}: WhatsAppProductEnquiryInput): string {
  const baseUrl = origin || "https://designerdressesofficial.example";
  const productUrl = `${baseUrl}/products/${productSlug}`;
  const name = brandName ?? siteConfig.brandName;
  const digits = whatsappDigits ?? siteConfig.whatsapp.digits;

  const lines = [
    `Hello ${name}, I would like to enquire about this piece:`,
    `• Product: ${productName}`,
    `• Product Code: ${productCode}`,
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
    size: string;
    colorName: string;
    quantity: number;
    price: number;
  }>,
  totalAmount: number,
  brand?: WhatsAppBrandContext
): string {
  const name = brand?.brandName ?? siteConfig.brandName;
  const digits = brand?.whatsappDigits ?? siteConfig.whatsapp.digits;

  const itemLines = items.map(
    (item, index) =>
      `${index + 1}. ${item.name} (${item.code}) — Size: ${item.size}, Colour: ${item.colorName}, Qty: ${item.quantity} (${formatINR(item.price * item.quantity)})`
  );

  const lines = [
    `Hello ${name}, I would like to enquire / place an order enquiry for my selected bag:`,
    "",
    ...itemLines,
    "",
    `Estimated Demo Subtotal: ${formatINR(totalAmount)}`,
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
