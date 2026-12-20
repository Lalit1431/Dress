export type JewelleryLocale = "en" | "mr";

export const JEWELLERY_I18N: Record<
  JewelleryLocale,
  {
    nav: {
      home: string;
      collections: string;
      bridalSets: string;
      instagramFeed: string;
      craftsmanship: string;
      appointments: string;
      search: string;
      enquire: string;
      admin: string;
    };
    hero: {
      cta: string;
      secondaryCta: string;
      demoBadge: string;
      scrollHint: string;
    };
    categories: {
      eyebrow: string;
      title: string;
      subtitle: string;
      viewAll: string;
    };
    bridal: {
      eyebrow: string;
      title: string;
      subtitle: string;
      exploreCta: string;
    };
    catalogue: {
      eyebrow: string;
      title: string;
      subtitle: string;
      allFilter: string;
      searchPlaceholder: string;
      enquireBtn: string;
      viewDetails: string;
      priceOnEnquiry: string;
      demoBadge: string;
      noResults: string;
      videoBadge: string;
      codeLabel: string;
    };
    pdp: {
      backToCollection: string;
      codeLabel: string;
      finishLabel: string;
      variantLabel: string;
      craftTitle: string;
      enquireBtn: string;
      priceOnEnquiry: string;
      demoNotice: string;
      relatedEyebrow: string;
      relatedTitle: string;
    };
    craftsmanship: {
      eyebrow: string;
      title: string;
      cta: string;
    };
    appointments: {
      eyebrow: string;
      title: string;
      description: string;
      hoursLabel: string;
      locationLabel: string;
      instagramLabel: string;
      bookWhatsapp: string;
      followInstagram: string;
    };
    footer: {
      collectionsHeading: string;
      heritageHeading: string;
      connectHeading: string;
      instagramBtn: string;
      whatsappBtn: string;
      demoNotice: string;
      rights: string;
    };
  }
> = {
  en: {
    nav: {
      home: "Home",
      collections: "Collections",
      bridalSets: "Bridal Sets",
      instagramFeed: "Catalogue",
      craftsmanship: "Craftsmanship",
      appointments: "Showroom",
      search: "Search",
      enquire: "WhatsApp Enquiry",
      admin: "Store Admin",
    },
    hero: {
      cta: "Explore The Collection",
      secondaryCta: "WhatsApp Enquiry",
      demoBadge: "Demo Preview Photography",
      scrollHint: "Scroll to discover",
    },
    categories: {
      eyebrow: "Maharashtrian Heritage",
      title: "Signature Bridal Categories",
      subtitle:
        "Traditional silhouettes curated for Muhurat, Nauvari draping, and celebratory bridal trousseaus.",
      viewAll: "View All Pieces",
    },
    bridal: {
      eyebrow: "Curated Occasions",
      title: "Royal Bridal Collections",
      subtitle: "From Muhurat heirloom pairings to Haldi, Sangeet and festive grace.",
      exploreCta: "Explore Edit",
    },
    catalogue: {
      eyebrow: "Instagram-Inspired Catalogue",
      title: "Curated Bridal Showcase",
      subtitle:
        "Browse pieces by category or product code and enquire directly on WhatsApp.",
      allFilter: "All Pieces",
      searchPlaceholder: "Search Nath, Thushi, Tanmani or code...",
      enquireBtn: "Enquire on WhatsApp",
      viewDetails: "View Piece",
      priceOnEnquiry: "Price on WhatsApp Enquiry",
      demoBadge: "Demo Preview",
      noResults: "No matching jewellery pieces found.",
      videoBadge: "Reel Clip",
      codeLabel: "Code",
    },
    pdp: {
      backToCollection: "All Jewellery",
      codeLabel: "Product Code",
      finishLabel: "Finish / Tone",
      variantLabel: "Fit / Variant",
      craftTitle: "Piece Details & Consultation",
      enquireBtn: "Enquire on WhatsApp",
      priceOnEnquiry: "Available on WhatsApp Enquiry",
      demoNotice:
        "Demo preview image — actual client product photography and availability are managed directly by the showroom.",
      relatedEyebrow: "Complete The Bridal Look",
      relatedTitle: "Complementary Pieces",
    },
    craftsmanship: {
      eyebrow: "Artisan Heritage",
      title: "Crafted in Tradition",
      cta: "Browse Full Catalogue",
    },
    appointments: {
      eyebrow: "Private Bridal Consultation",
      title: "Visit or Connect on WhatsApp",
      description:
        "Share any product code on WhatsApp for availability, custom sizing, or to schedule a private bridal styling session.",
      hoursLabel: "Consultation Hours",
      locationLabel: "Showroom Information",
      instagramLabel: "Official Instagram",
      bookWhatsapp: "Chat on WhatsApp",
      followInstagram: "Follow on Instagram",
    },
    footer: {
      collectionsHeading: "Jewellery",
      heritageHeading: "Experience",
      connectHeading: "Connect",
      instagramBtn: "Instagram",
      whatsappBtn: "WhatsApp",
      demoNotice:
        "Demo showcase uses placeholder photography; final catalogue imagery is uploaded by the store.",
      rights: "All rights reserved.",
    },
  },
  mr: {
    nav: {
      home: "मुख्यपृष्ठ",
      collections: "दागिने संग्रह",
      bridalSets: "वधू सेट्स",
      instagramFeed: "दालन",
      craftsmanship: "कलाकुसर",
      appointments: "भेट व चौकशी",
      search: "शोधा",
      enquire: "WhatsApp चौकशी",
      admin: "स्टोअर अ‍ॅडमिन",
    },
    hero: {
      cta: "संपूर्ण संग्रह पहा",
      secondaryCta: "WhatsApp चौकशी",
      demoBadge: "डेमो छायाचित्र",
      scrollHint: "खाली पहा",
    },
    categories: {
      eyebrow: "महाराष्ट्रीयन परंपरा",
      title: "पारंपरिक वधू दागिने प्रकार",
      subtitle: "नऊवारी व पैठणीसोबत शोभणारे अस्सल महाराष्ट्रीयन दागिने.",
      viewAll: "सर्व दागिने पहा",
    },
    bridal: {
      eyebrow: "खास प्रसंगांसाठी",
      title: "शाही वधू संग्रह",
      subtitle: "मुहूर्त, हळद, संगीत आणि सणांसाठी खास निवडलेले दागिने.",
      exploreCta: "संग्रह पहा",
    },
    catalogue: {
      eyebrow: "इंस्टाग्राम-प्रेरित दालन",
      title: "निवडक वधू दागिने",
      subtitle: "प्रकार किंवा कोडनुसार दागिने निवडा आणि थेट WhatsApp वर चौकशी करा.",
      allFilter: "सर्व दागिने",
      searchPlaceholder: "नथ, ठुशी, तन्मणी किंवा कोड शोधा...",
      enquireBtn: "WhatsApp वर विचारा",
      viewDetails: "माहिती पहा",
      priceOnEnquiry: "किंमत WhatsApp चौकशीवर",
      demoBadge: "डेमो",
      noResults: "कोणतेही दागिने सापडले नाहीत.",
      videoBadge: "रील",
      codeLabel: "कोड",
    },
    pdp: {
      backToCollection: "सर्व दागिने",
      codeLabel: "प्रॉडक्ट कोड",
      finishLabel: "रंग / फिनिश",
      variantLabel: "माप / प्रकार",
      craftTitle: "तपशील आणि चौकशी",
      enquireBtn: "WhatsApp वर चौकशी करा",
      priceOnEnquiry: "किंमत व उपलब्धता WhatsApp वर",
      demoNotice:
        "हे डेमो छायाचित्र आहे — प्रत्यक्ष दागिन्यांचे फोटो व उपलब्धता स्टोअर अ‍ॅडमिनमधून अद्ययावत केली जाते.",
      relatedEyebrow: "वधू शृंगार पूर्ण करा",
      relatedTitle: "संबंधित दागिने",
    },
    craftsmanship: {
      eyebrow: "मराठी कलाकुसर",
      title: "परंपरेचा शाही वारसा",
      cta: "दालन पहा",
    },
    appointments: {
      eyebrow: "खास वधू सल्लामसलत",
      title: "भेट किंवा WhatsApp वर संपर्क साधा",
      description:
        "दागिन्यांची उपलब्धता, माप आणि वधू सेट्ससाठी प्रॉडक्ट कोडसह थेट WhatsApp वर संदेश पाठवा.",
      hoursLabel: "वेळ",
      locationLabel: "दालन माहिती",
      instagramLabel: "अधिकृत इंस्टाग्राम",
      bookWhatsapp: "WhatsApp वर बोला",
      followInstagram: "इंस्टाग्राम पहा",
    },
    footer: {
      collectionsHeading: "दागिने प्रकार",
      heritageHeading: "दालन",
      connectHeading: "संपर्क",
      instagramBtn: "इंस्टाग्राम",
      whatsappBtn: "WhatsApp",
      demoNotice:
        "डेमोसाठी प्रतीकात्मक छायाचित्रे वापरली आहेत; प्रत्यक्ष उत्पादनांची छायाचित्रे स्टोअरद्वारे अपलोड केली जातात.",
      rights: "सर्व हक्क राखीव.",
    },
  },
};
