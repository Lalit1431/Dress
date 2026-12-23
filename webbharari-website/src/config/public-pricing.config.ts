import type { PackageType } from "@/types/platform";

export interface PublicPricingPlan {
  id: "starter" | "business" | "premium";
  internalPackageId: PackageType;
  name: string;
  audience: string;
  recommended?: boolean;
  setupPrice: string;
  freeHosting: string;
  monthlyFromMonth4: string;
  annualRenewal: string;
  productsLimit: string;
  storageLimit: string;
  firstYearTotal: string;
  firstYearBreakdown: string;
  features: string[];
}

export const PUBLIC_PRICING_PLANS: PublicPricingPlan[] = [
  {
    id: "starter",
    internalPackageId: "starter",
    name: "Starter",
    audience: "Small Businesses",
    setupPrice: "₹2,999",
    freeHosting: "3 Months Free",
    monthlyFromMonth4: "₹200/mo",
    annualRenewal: "₹2,400/yr",
    productsLimit: "Up to 50 Products",
    storageLimit: "500 MB Storage",
    firstYearTotal: "₹4,799",
    firstYearBreakdown: "₹2,999 setup + 9 months × ₹200",
    features: [
      "Standard Templates",
      "Up to 50 products & 500 MB storage",
      "Responsive mobile-first design",
      "WhatsApp ordering & enquiries",
      "Basic SEO & SSL security",
      "Basic email & WhatsApp support",
    ],
  },
  {
    id: "business",
    internalPackageId: "business",
    name: "Business",
    audience: "Growing Businesses",
    recommended: true,
    setupPrice: "₹5,999",
    freeHosting: "3 Months Free",
    monthlyFromMonth4: "₹400/mo",
    annualRenewal: "₹4,800/yr",
    productsLimit: "Up to 250 Products",
    storageLimit: "2 GB Storage",
    firstYearTotal: "₹9,599",
    firstYearBreakdown: "₹5,999 setup + 9 months × ₹400",
    features: [
      "Premium Animated Templates",
      "Up to 250 products & 2 GB storage",
      "Shopping cart & discount coupons",
      "Online payments (gateway-ready)",
      "Sales analytics & order tracking",
      "Priority WhatsApp support",
    ],
  },
  {
    id: "premium",
    internalPackageId: "premium",
    name: "Premium",
    audience: "Established Brands",
    setupPrice: "₹9,999",
    freeHosting: "3 Months Free",
    monthlyFromMonth4: "₹600/mo",
    annualRenewal: "₹7,200/yr",
    productsLimit: "Up to 1,000 Products",
    storageLimit: "5 GB Storage",
    firstYearTotal: "₹15,399",
    firstYearBreakdown: "₹9,999 setup + 9 months × ₹600",
    features: [
      "Everything in Business",
      "Up to 1,000 products & 5 GB storage",
      "Customized brand design & sections",
      "Advanced analytics & SEO setup",
      "Multi-staff store permissions",
      "Dedicated priority support",
    ],
  },
];

export const ALL_PLANS_INCLUDE: string[] = [
  "Responsive mobile, tablet & desktop design",
  "Free SSL certificate & fast global CDN",
  "Free subdomain + custom domain support",
  "Unified Store Admin dashboard",
  "Direct WhatsApp ordering & enquiries",
  "Product, inventory & order management",
  "Basic SEO metadata & clean URLs",
  "Light & dark mode + EN/Marathi storefront",
];

export interface PricingComparisonRow {
  feature: string;
  starter: string;
  business: string;
  premium: string;
}

export const PRICING_COMPARISON_ROWS: PricingComparisonRow[] = [
  { feature: "One-Time Setup", starter: "₹2,999", business: "₹5,999", premium: "₹9,999" },
  { feature: "Free Hosting", starter: "3 Months", business: "3 Months", premium: "3 Months" },
  { feature: "Monthly (from Month 4)", starter: "₹200 / mo", business: "₹400 / mo", premium: "₹600 / mo" },
  { feature: "Annual Renewal", starter: "₹2,400 / yr", business: "₹4,800 / yr", premium: "₹7,200 / yr" },
  { feature: "First-Year Total", starter: "₹4,799", business: "₹9,599", premium: "₹15,399" },
  { feature: "Template Tier", starter: "Standard", business: "Premium", premium: "Customized" },
  { feature: "Product Limit", starter: "50", business: "250", premium: "1,000" },
  { feature: "Media Storage", starter: "500 MB", business: "2 GB", premium: "5 GB" },
  { feature: "Shopping Cart & Coupons", starter: "Not included", business: "Included", premium: "Included" },
  { feature: "Online Payments (Gateway)", starter: "Not included", business: "Planned / Gateway-ready", premium: "Planned / Gateway-ready" },
  { feature: "Sales Analytics", starter: "Basic", business: "Included", premium: "Advanced" },
  { feature: "SEO Optimization", starter: "Basic", business: "Enhanced", premium: "Advanced" },
  { feature: "Support", starter: "Basic", business: "Standard", premium: "Priority" },
];

export const PRICING_FAQS: Array<{ q: string; a: string }> = [
  {
    q: "Are there hidden charges?",
    a: "No. Your one-time setup fee covers website configuration and launch, and your monthly hosting fee starts only from Month 4.",
  },
  {
    q: "When does free hosting start?",
    a: "Your 3 months of free hosting begin on the day your website goes live.",
  },
  {
    q: "Is a custom domain included?",
    a: "A free WebBharari subdomain is included. Custom domain connection is supported on all plans; domain registration charges are paid directly to your registrar.",
  },
  {
    q: "Can I upgrade my plan?",
    a: "Yes. You can upgrade from Starter to Business or Premium anytime as your product catalogue and business needs grow.",
  },
  {
    q: "What happens after three months?",
    a: "From Month 4 onward, simple monthly hosting applies (₹200, ₹400, or ₹600 per month depending on your plan), or you can choose annual renewal.",
  },
  {
    q: "Are payment gateway charges included?",
    a: "No. Third-party payment gateway transaction fees (such as Razorpay) are billed directly by the payment provider.",
  },
];
