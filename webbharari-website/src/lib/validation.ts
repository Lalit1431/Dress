import type { ResellerEnquiryPayload } from "@/types";

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return "Please enter your email address.";
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(trimmed)) {
    return "Please enter a valid email address (e.g. name@domain.com).";
  }
  return null;
}

export type ResellerFieldErrors = Partial<Record<keyof ResellerEnquiryPayload, string>>;

export function validateResellerEnquiry(payload: ResellerEnquiryPayload): ResellerFieldErrors {
  const errors: ResellerFieldErrors = {};

  if (!payload.fullName.trim() || payload.fullName.trim().length < 2) {
    errors.fullName = "Please enter your full name.";
  }

  if (!payload.businessName.trim() || payload.businessName.trim().length < 2) {
    errors.businessName = "Please enter your boutique or business name.";
  }

  const digits = payload.mobileNumber.replace(/[^\d+]/g, "");
  if (!digits || digits.replace(/\D/g, "").length < 8) {
    errors.mobileNumber = "Please enter a valid mobile or WhatsApp number.";
  }

  const emailError = validateEmail(payload.email);
  if (emailError) {
    errors.email = emailError;
  }

  if (!payload.city.trim()) {
    errors.city = "Please enter your city.";
  }

  if (!payload.country.trim()) {
    errors.country = "Please enter your country.";
  }

  if (!payload.businessType.trim()) {
    errors.businessType = "Please select your business type.";
  }

  if (!payload.expectedQuantity.trim()) {
    errors.expectedQuantity = "Please select an estimated order quantity.";
  }

  if (!payload.message.trim() || payload.message.trim().length < 10) {
    errors.message = "Please add a short note about your enquiry (at least 10 characters).";
  }

  return errors;
}
