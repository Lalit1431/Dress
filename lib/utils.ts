import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { siteConfig } from "@/config/site";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat(siteConfig.currency.locale, {
    style: "currency",
    currency: siteConfig.currency.code,
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface WhatsAppProductEnquiryInput {
  productName: string;
  productCode: string;
  productSlug: string;
  selectedSize?: string;
  selectedColor?: string;
  origin?: string;
}

export function buildGeneralWhatsAppUrl(customMessage?: string): string {
  const message = customMessage ?? siteConfig.whatsapp.defaultMessage;
  return `https://wa.me/${siteConfig.whatsapp.digits}?text=${encodeURIComponent(message)}`;
}

export function buildProductWhatsAppUrl({
  productName,
  productCode,
  productSlug,
  selectedSize,
  selectedColor,
  origin,
}: WhatsAppProductEnquiryInput): string {
  const baseUrl = origin || "https://designerdressesofficial.example";
  const productUrl = `${baseUrl}/products/${productSlug}`;

  const lines = [
    `Hello ${siteConfig.brandName}, I would like to enquire about this piece:`,
    `• Product: ${productName}`,
    `• Product Code: ${productCode}`,
    selectedSize ? `• Selected Size: ${selectedSize}` : null,
    selectedColor ? `• Selected Colour: ${selectedColor}` : null,
    `• Product URL: ${productUrl}`,
  ].filter(Boolean);

  return `https://wa.me/${siteConfig.whatsapp.digits}?text=${encodeURIComponent(lines.join("\n"))}`;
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
  totalAmount: number
): string {
  const itemLines = items.map(
    (item, index) =>
      `${index + 1}. ${item.name} (${item.code}) — Size: ${item.size}, Colour: ${item.colorName}, Qty: ${item.quantity} (${formatINR(item.price * item.quantity)})`
  );

  const lines = [
    `Hello ${siteConfig.brandName}, I would like to enquire / place an order enquiry for my selected bag:`,
    "",
    ...itemLines,
    "",
    `Estimated Demo Subtotal: ${formatINR(totalAmount)}`,
  ];

  return `https://wa.me/${siteConfig.whatsapp.digits}?text=${encodeURIComponent(lines.join("\n"))}`;
}
