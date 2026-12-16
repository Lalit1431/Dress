import { activeClientConfig } from "@/config/active-client";

const { brand } = activeClientConfig;

export const siteConfig = {
  brandName: brand.businessName,
  shortName: brand.shortName,
  tagline: brand.tagline,
  description: brand.description,
  instagram: {
    handle: brand.social.instagramHandle,
    url: brand.social.instagramUrl,
    note: brand.social.instagramNote,
  },
  whatsapp: {
    number: brand.contact.whatsappNumber,
    digits: brand.contact.whatsappDigits,
    defaultMessage: brand.contact.whatsappDefaultMessage,
  },
  email: brand.contact.email,
  phone: brand.contact.phoneNumber,
  address: brand.contact.address,
  location: brand.contact.locationLabel,
  businessHours: brand.contact.businessHours,
  currency: {
    code: brand.currency.code,
    symbol: brand.currency.symbol,
    locale: brand.currency.locale,
  },
  announcements: brand.homepage.announcements,
  demoDisclaimer: brand.demoDisclaimer,
} as const;

export type SiteConfig = typeof siteConfig;
