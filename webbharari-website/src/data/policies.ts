export interface PolicyPageContent {
  slug: string;
  title: string;
  eyebrow: string;
  summary: string;
  notice: string;
  sections: Array<{
    heading: string;
    body: string[];
  }>;
}

export const policyPages: Record<string, PolicyPageContent> = {
  "shipping-information": {
    slug: "shipping-information",
    title: "Shipping Information",
    eyebrow: "Worldwide Dispatch",
    summary:
      "Placeholder shipping guidelines for Designer Dresses Official. Final transit windows and carrier tariffs are confirmed upon WhatsApp order consultation.",
    notice:
      "Placeholder policy content for demonstration purposes until business-approved shipping terms are provided.",
    sections: [
      {
        heading: "Domestic & International Dispatch",
        body: [
          "Designer Dresses Official offers worldwide shipping across India, the United Kingdom, the United States, Canada, the UAE, Australia, and Singapore.",
          "Ready-to-ship ensembles and bespoke made-to-order pieces carry different preparation timelines, which our styling team confirms prior to dispatch.",
        ],
      },
      {
        heading: "Order Tracking & Customs",
        body: [
          "Once dispatched, tracking details are shared directly via WhatsApp and email.",
          "Any applicable destination customs duties or import taxes are governed by local regulations in the receiving country.",
        ],
      },
    ],
  },
  "return-policy": {
    slug: "return-policy",
    title: "Return & Exchange Policy",
    eyebrow: "Client Care",
    summary:
      "Placeholder return and alteration guidance for made-to-order, ready-to-ship, and wholesale orders.",
    notice:
      "Placeholder policy content for demonstration purposes until business-approved return terms are provided.",
    sections: [
      {
        heading: "Eligibility & Condition",
        body: [
          "Because luxury ethnic wear and tailored pieces are delicately embroidered, items requested for exchange must remain unworn, unwashed, and with all original tags intact.",
          "Custom-stitched, altered, or bulk wholesale orders are reviewed individually with our client care team via WhatsApp.",
        ],
      },
      {
        heading: "How to Request Assistance",
        body: [
          "Please reach out to our concierge team on WhatsApp with your product code and unboxing details within the approved review window.",
        ],
      },
    ],
  },
  "size-guide": {
    slug: "size-guide",
    title: "Size & Measurement Guide",
    eyebrow: "Atelier Fit Reference",
    summary:
      "Standard Indian ethnic wear garment measurements for lehengas, anarkalis, gowns, and stitched saree blouses.",
    notice:
      "Standard reference chart for demonstration; custom sizing consultations are available on WhatsApp.",
    sections: [
      {
        heading: "How to Measure",
        body: [
          "Bust: Measure around the fullest part of your chest with a relaxed tape.",
          "Waist: Measure around your natural waistline where your lehenga skirt or saree pleats sit.",
          "Hip: Measure around the fullest part of your hips for fitted gowns and sharara silhouettes.",
        ],
      },
    ],
  },
  faqs: {
    slug: "faqs",
    title: "Frequently Asked Questions",
    eyebrow: "Client Concierge",
    summary:
      "Answers to common enquiries regarding retail styling, worldwide delivery, and wholesale or reseller partnerships.",
    notice:
      "Demonstration FAQ information. Connect with our team on WhatsApp for direct assistance.",
    sections: [
      {
        heading: "How do I place an order or request styling assistance?",
        body: [
          "You can add looks to your Shopping Bag for a curated summary or click any 'Enquire on WhatsApp' button to connect directly with our stylists with the exact product code, size, and colour.",
        ],
      },
      {
        heading: "Do you accept wholesale and boutique reseller enquiries?",
        body: [
          "Yes. Boutiques, bridal stylists, and resellers worldwide can submit an enquiry through our Reseller modal or reach out directly via WhatsApp for catalogue and bulk pricing details.",
        ],
      },
      {
        heading: "Are the prices shown on this site final?",
        body: [
          "All prices displayed in this storefront prototype are sample demonstration figures in INR for presentation purposes.",
        ],
      },
    ],
  },
  "privacy-policy": {
    slug: "privacy-policy",
    title: "Privacy Policy",
    eyebrow: "Legal",
    summary:
      "Placeholder privacy notice explaining how local browser storage and enquiry details are handled in this frontend prototype.",
    notice:
      "Placeholder policy content for demonstration purposes until business-approved legal text is supplied.",
    sections: [
      {
        heading: "Local Browser Storage",
        body: [
          "This storefront prototype stores your wishlist selections and shopping bag items exclusively in your browser's localStorage so your selections persist across visits.",
          "No customer accounts, payment credentials, or backend database submissions are processed in this phase.",
        ],
      },
    ],
  },
  "terms-and-conditions": {
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    eyebrow: "Legal",
    summary:
      "Placeholder terms governing demonstration browsing, sample pricing, and WhatsApp order consultations.",
    notice:
      "Placeholder policy content for demonstration purposes until business-approved legal text is supplied.",
    sections: [
      {
        heading: "Demonstration Storefront Scope",
        body: [
          "Product descriptions, demonstration prices in INR, and availability labels on this preview platform are illustrative. Final order confirmation, custom measurements, and shipping quotes are verified directly by Designer Dresses Official.",
        ],
      },
    ],
  },
  "contact-us": {
    slug: "contact-us",
    title: "Contact Us",
    eyebrow: "Concierge & Wholesale Desk",
    summary:
      "Connect with Designer Dresses Official for retail styling, bridal appointments, worldwide dispatch, and reseller partnerships.",
    notice: "Provisional WhatsApp contact from the official Instagram profile is active below.",
    sections: [
      {
        heading: "Direct Channels",
        body: [
          "WhatsApp Concierge: +91 6355216050",
          "Instagram: @designer_dresses_official_",
          "Client Support: Worldwide retail & wholesale enquiries welcome.",
        ],
      },
    ],
  },
};
