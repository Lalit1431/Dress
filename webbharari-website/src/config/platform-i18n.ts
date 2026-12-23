export type PlatformLang = "en" | "mr";

export interface PlatformFaqItem {
  q: string;
  a: string;
}

export interface PlatformDictionary {
  nav: {
    home: string;
    templates: string;
    features: string;
    pricing: string;
    howItWorks: string;
    about: string;
    contact: string;
    bookDemo: string;
    getStarted: string;
    langToggle: string;
    themeDarkAria: string;
    themeLightAria: string;
    skipToContent: string;
    openMenuAria: string;
    closeMenuAria: string;
  };
  hero: {
    eyebrow: string;
    titlePrefix: string;
    titleAccent: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    footnote: string;
    mockupDesktopLabel: string;
    mockupSecondaryLabel: string;
    mockupAdminTitle: string;
    mockupAdminSub: string;
  };
  highlights: string[];
  marketplace: {
    eyebrow: string;
    title: string;
    description: string;
    allFilter: string;
    fashionFilter: string;
    jewelleryFilter: string;
    viewLiveDemo: string;
    viewDetails: string;
    comingSoonBadge: string;
    availableBadge: string;
    languagesPrefix: string;
    upcomingTitle: string;
  };
  liveDemo: {
    eyebrow: string;
    title: string;
    description: string;
    desktop: string;
    tablet: string;
    mobile: string;
    templateLabel: string;
    themeLabel: string;
    packageLabel: string;
    openFullDemo: string;
    resetDemo: string;
    backToPlatform: string;
  };
  featuresSection: {
    eyebrow: string;
    title: string;
    subtitle: string;
    includedBadge: string;
    bilingualBadge: string;
    packageDependentBadge: string;
    cards: Array<{ title: string; description: string; badgeKind: "included" | "bilingual" | "package" | "none" }>;
  };
  customization: {
    eyebrow: string;
    title: string;
    description: string;
    businessNameLabel: string;
    taglineLabel: string;
    accentLabel: string;
    languageLabel: string;
    whatsappLabel: string;
    resetBtn: string;
    ctaBtn: string;
    isolationNote: string;
  };
  pricing: {
    eyebrow: string;
    title: string;
    subtitle: string;
    oneTimeLabel: string;
    monthlyPrefix: string;
    monthlySuffix: string;
    recommendedBadge: string;
    getStartedCta: string;
    comparePlansBtn: string;
    hideComparisonBtn: string;
    featureCol: string;
    includedText: string;
    notIncludedText: string;
  };
  howItWorks: {
    eyebrow: string;
    title: string;
    steps: Array<{ step: string; title: string; desc: string }>;
  };
  adminShowcase: {
    eyebrow: string;
    title: string;
    description: string;
    workspaceLabel: string;
    badge: string;
    modules: string[];
    cards: Array<{ label: string; title: string; desc: string }>;
    previewCta: string;
  };
  industries: {
    eyebrow: string;
    title: string;
    subtitle: string;
    liveTag: string;
    upcomingTag: string;
  };
  portfolio: {
    eyebrow: string;
    title: string;
    description: string;
    noteTitle: string;
    noteBody: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    items: PlatformFaqItem[];
  };
  enquiry: {
    title: string;
    subtitle: string;
    primaryCta: string;
    whatsappCta: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    businessNameLabel: string;
    businessNamePlaceholder: string;
    categoryLabel: string;
    phoneLabel: string;
    phonePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    templateLabel: string;
    planLabel: string;
    messageLabel: string;
    messagePlaceholder: string;
    submitBtn: string;
    submittingBtn: string;
    readyTitle: string;
    readyStaticHint: string;
    readyWebhookSuccess: string;
    openWhatsAppReady: string;
    sendEmailReady: string;
    resetFormBtn: string;
    errors: {
      fullName: string;
      businessName: string;
      phone: string;
      email: string;
      message: string;
      webhookFailed: string;
    };
  };
  aboutPage: {
    eyebrow: string;
    title: string;
    lead: string;
    body: string[];
    architectureTitle: string;
    architectureDesc: string;
  };
  footer: {
    tagline: string;
    platformHeading: string;
    industriesHeading: string;
    companyHeading: string;
    contactHeading: string;
    whatsappSupport: string;
    privacy: string;
    terms: string;
    copyrightSuffix: string;
    switchLangLabel: string;
  };
}

export const PLATFORM_TRANSLATIONS: Record<PlatformLang, PlatformDictionary> = {
  en: {
    nav: {
      home: "Home",
      templates: "Templates",
      features: "Features",
      pricing: "Pricing",
      howItWorks: "How It Works",
      about: "About",
      contact: "Contact",
      bookDemo: "Book a Demo",
      getStarted: "Get Started",
      langToggle: "EN | मराठी",
      themeDarkAria: "Switch to dark mode",
      themeLightAria: "Switch to light mode",
      skipToContent: "Skip to main content",
      openMenuAria: "Open navigation menu",
      closeMenuAria: "Close navigation menu",
    },
    hero: {
      eyebrow: "YOUR DIGITAL GROWTH PARTNER",
      titlePrefix: "Your Business Deserves a",
      titleAccent: "Better Website.",
      description:
        "Launch a fast, tailored website built for real retail conversion. Explore interactive industry templates, transparent INR pricing, and custom branding — all on one multi-tenant platform.",
      primaryCta: "Explore Website Templates",
      secondaryCta: "Book a Free Consultation",
      footnote: "Designed for businesses. Built for growth.",
      mockupDesktopLabel: "Fashion Boutique Demo",
      mockupSecondaryLabel: "Jewellery Showroom Demo",
      mockupAdminTitle: "Store Admin Ready",
      mockupAdminSub: "Theme, catalogue & enquiries",
    },
    highlights: [
      "Industry-Specific Templates",
      "Mobile-First Design",
      "Affordable INR Pricing",
      "Easy Customization",
      "WhatsApp Integration",
      "Dedicated Support",
    ],
    marketplace: {
      eyebrow: "EXPLORE OUR WEBSITE COLLECTION",
      title: "Find the Perfect Website for Your Business.",
      description:
        "Preview real, live-rendered templates designed for Indian retail and boutique brands before choosing your plan.",
      allFilter: "All Templates",
      fashionFilter: "Fashion",
      jewelleryFilter: "Jewellery",
      viewLiveDemo: "View Live Demo",
      viewDetails: "View Features",
      comingSoonBadge: "Coming Soon",
      availableBadge: "Live Demo Ready",
      languagesPrefix: "Languages:",
      upcomingTitle: "Upcoming Industry Templates",
    },
    liveDemo: {
      eyebrow: "INTERACTIVE LIVE PREVIEW",
      title: "Don't Just Imagine Your Website. Experience It.",
      description:
        "Interact with the actual live storefront inside Desktop, Tablet, or Mobile frames. Platform dark mode never affects client website designs.",
      desktop: "Desktop",
      tablet: "Tablet",
      mobile: "Mobile",
      templateLabel: "Template",
      themeLabel: "Store Theme",
      packageLabel: "Package",
      openFullDemo: "Open Full Demo",
      resetDemo: "Reset Demo",
      backToPlatform: "Back to Platform",
    },
    featuresSection: {
      eyebrow: "PLATFORM CAPABILITIES",
      title: "Everything Your Business Needs to Go Digital.",
      subtitle:
        "Built on clean multi-tenant architecture supporting WhatsApp-first storefronts, curated catalogues, and managed cloud operations.",
      includedBadge: "Included",
      bilingualBadge: "EN / मराठी",
      packageDependentBadge: "Package-dependent",
      cards: [
        {
          title: "Premium Design & Industry Templates",
          description:
            "Bespoke couture and luxury jewellery layouts engineered specifically for visual product presentation.",
          badgeKind: "included",
        },
        {
          title: "English & Marathi Storefronts",
          description:
            "Serve local and regional customers seamlessly with clean Noto Sans Devanagari typography.",
          badgeKind: "bilingual",
        },
        {
          title: "Mobile-First Shopping Experience",
          description:
            "Smooth touch navigation, responsive product grids, and fast loading on mobile data connections.",
          badgeKind: "none",
        },
        {
          title: "Curated Product Catalogue",
          description:
            "Rich multi-photo galleries, colour swatches, size selectors, categories, and occasion collections.",
          badgeKind: "none",
        },
        {
          title: "WhatsApp Enquiry & Bag Ordering",
          description:
            "Convert product views into pre-filled WhatsApp conversations with item code, colour, and size.",
          badgeKind: "none",
        },
        {
          title: "SEO Metadata & Analytics",
          description:
            "Clean Open Graph cards, per-store metadata, sitemaps, and enquiry tracking tailored to your package.",
          badgeKind: "package",
        },
        {
          title: "Custom Domain, Brand & Policies",
          description:
            "Connect your custom domain with SSL, your logo, palette, typography, and store legal pages.",
          badgeKind: "none",
        },
        {
          title: "Cloudflare Edge Hosting & Support",
          description:
            "Deployed on Cloudflare Workers/Pages + D1/R2 with ongoing monthly technical maintenance.",
          badgeKind: "package",
        },
      ],
    },
    customization: {
      eyebrow: "BRAND PERSONALIZATION",
      title: "Your Business. Your Brand. Your Website.",
      description:
        "Preview how any storefront adapts to your business name, colour palette, tagline, and EN/मराठी preferences without touching live client data.",
      businessNameLabel: "Business Name",
      taglineLabel: "Tagline",
      accentLabel: "Theme Accent",
      languageLabel: "Store Language",
      whatsappLabel: "WhatsApp Number",
      resetBtn: "Reset Preview",
      ctaBtn: "Customize Your Website",
      isolationNote: "Preview state stays isolated to this browser card and never modifies live store configs.",
    },
    pricing: {
      eyebrow: "TRANSPARENT PRICING",
      title: "Premium Websites. Flexible Plans.",
      subtitle:
        "Clear separation between one-time development setup and monthly hosting/maintenance. Upgrade cleanly as your business grows.",
      oneTimeLabel: "one-time setup",
      monthlyPrefix: "+",
      monthlySuffix: "hosting & maintenance",
      recommendedBadge: "Recommended",
      getStartedCta: "Get Started",
      comparePlansBtn: "Compare All Plans",
      hideComparisonBtn: "Hide Comparison",
      featureCol: "Capability",
      includedText: "Included",
      notIncludedText: "—",
    },
    howItWorks: {
      eyebrow: "OUR PROCESS",
      title: "From Idea to Live Website in 5 Simple Steps.",
      steps: [
        {
          step: "01",
          title: "Choose Your Design",
          desc: "Browse our live Fashion and Jewellery demos on desktop and mobile to pick your favourite style.",
        },
        {
          step: "02",
          title: "Pick a Plan",
          desc: "Choose Starter, Business, or Premium based on your catalogue size, animations, and management tools.",
        },
        {
          step: "03",
          title: "Share Your Details",
          desc: "Send us your shop logo, product photos, prices, WhatsApp number, and preferred language.",
        },
        {
          step: "04",
          title: "We Personalize Everything",
          desc: "Our team sets up your brand colours, domain name, and tailored content for your business.",
        },
        {
          step: "05",
          title: "Go Live & Grow",
          desc: "Launch your fast, secure online store and start receiving direct customer enquiries and orders.",
        },
      ],
    },
    adminShowcase: {
      eyebrow: "STORE MANAGEMENT",
      title: "Manage Your Website Without the Complexity.",
      description:
        "Eligible plans include a simple Store Admin dashboard so you can update products, photos, prices, and store colours anytime.",
      workspaceLabel: "Store Admin Workspace (Sample Preview)",
      badge: "Included in Eligible Plans",
      modules: [
        "Easy product & price updates",
        "Categories & collections",
        "Photo & banner uploads",
        "Colours, logo & font settings",
        "Stock availability tracking",
        "Team member access control",
      ],
      cards: [
        { label: "Catalogue", title: "Products & Variants", desc: "Sizes, colours, pricing & stock" },
        { label: "Leads", title: "WhatsApp Enquiries", desc: "Instant item-level buyer context" },
        { label: "Branding", title: "Live Theme Studio", desc: "Palette, fonts, logo & banners" },
      ],
      previewCta: "Explore Admin Demo",
    },
    industries: {
      eyebrow: "INDUSTRIES WE SERVE",
      title: "Built for Businesses Across Retail & Services.",
      subtitle:
        "Live multi-tenant templates today for Fashion and Jewellery, with additional local business verticals in active roadmap.",
      liveTag: "Available Now",
      upcomingTag: "Coming Soon",
    },
    portfolio: {
      eyebrow: "VERIFIED DEMO SHOWCASES",
      title: "Explore Our Craft Firsthand.",
      description:
        "Rather than displaying fabricated client statistics or placeholder reviews, we invite you to inspect our real working templates above.",
      noteTitle: "Verified Project Policy",
      noteBody:
        "Verified client case studies and testimonials will be published here after client launch sign-offs. Use the live demos above to inspect speed, mobile responsiveness, and animations directly.",
    },
    faq: {
      eyebrow: "FAQ",
      title: "Frequently Asked Questions",
      items: [
        {
          q: "Can I preview a full website before purchasing?",
          a: "Yes. Every available template includes a real interactive live demo where you can test desktop, tablet, mobile views, cart/wishlist flows, and WhatsApp enquiries.",
        },
        {
          q: "What is the difference between setup cost and monthly maintenance?",
          a: "The one-time setup charge covers configuring your brand, products, pages, and domain launch. Monthly maintenance covers hosting support, updates, backups, and technical assistance.",
        },
        {
          q: "Are domain charges or payment gateway fees included?",
          a: "No. Domain registration, optional third-party paid infrastructure, payment gateway transaction fees, and bespoke custom code are billed separately.",
        },
        {
          q: "Is Marathi language supported?",
          a: "Yes. Both this platform and eligible templates (such as Jewellery Maison) support crisp English and Marathi (मराठी) typography using Noto Sans Devanagari.",
        },
        {
          q: "Can I upgrade from Basic to Premium or Advanced later?",
          a: "Yes. All tiers share the same underlying platform, allowing feature upgrades without rebuilding your business website from scratch.",
        },
      ],
    },
    enquiry: {
      title: "Let's Build Something Great for Your Business.",
      subtitle:
        "Share your requirements below to generate a pre-filled WhatsApp enquiry directly with our team — no account required.",
      primaryCta: "Start Your Enquiry",
      whatsappCta: "Chat on WhatsApp",
      fullNameLabel: "Full name",
      fullNamePlaceholder: "Your full name",
      businessNameLabel: "Business name",
      businessNamePlaceholder: "e.g. Aaradhya Silk House",
      categoryLabel: "Business category",
      phoneLabel: "Phone or WhatsApp",
      phonePlaceholder: "+91 98XXX XXXXX",
      emailLabel: "Email address",
      emailPlaceholder: "you@yourbusiness.in",
      templateLabel: "Interested template",
      planLabel: "Preferred plan",
      messageLabel: "Project notes & requirements",
      messagePlaceholder: "Tell us about your products, business goals, or timeline...",
      submitBtn: "Prepare WhatsApp Enquiry",
      submittingBtn: "Preparing Enquiry...",
      readyTitle: "Your Enquiry Details Are Ready",
      readyStaticHint:
        "This preview runs without an active server inbox. Click below to send your pre-filled enquiry directly via WhatsApp or email.",
      readyWebhookSuccess: "Your enquiry has been submitted to our team. You can also message us directly on WhatsApp.",
      openWhatsAppReady: "Send on WhatsApp Now",
      sendEmailReady: "Send via Email",
      resetFormBtn: "Edit Enquiry",
      errors: {
        fullName: "Please enter your full name.",
        businessName: "Please enter your business name.",
        phone: "Please enter a valid 10+ digit phone or WhatsApp number.",
        email: "Please enter a valid email address.",
        message: "Please briefly describe your website requirements.",
        webhookFailed: "Unable to reach enquiry endpoint right now. Please send via WhatsApp below.",
      },
    },
    aboutPage: {
      eyebrow: "ABOUT OUR AGENCY",
      title: "Engineering High-Converting Websites for Growing Businesses.",
      lead: "We combine luxury-grade frontend craftsmanship with a scalable Cloudflare multi-tenant architecture so local brands launch fast without enterprise overhead.",
      body: [
        "Instead of fragile page-builder sites or expensive ground-up rewrites for every merchant, our four-layer hybrid template platform powers fashion boutiques, jewellery showrooms, and retail businesses with predictable pricing.",
        "Whether you need an essential WhatsApp-first catalogue (Basic), a cinematic GSAP campaign storefront (Premium), or a full custom workspace with Store Admin (Advanced), your website stays mobile-fast, bilingual-ready, and upgradeable.",
      ],
      architectureTitle: "Multi-Tenant Architecture & Hybrid Templates",
      architectureDesc: "Cloudflare Workers, D1 Tenant Isolation, R2 Media, and strict package entitlements.",
    },
    footer: {
      tagline: "Multi-business website builder platform and digital agency.",
      platformHeading: "Platform",
      industriesHeading: "Industries",
      companyHeading: "Company",
      contactHeading: "Contact",
      whatsappSupport: "WhatsApp Support",
      privacy: "Privacy Policy",
      terms: "Terms & Conditions",
      copyrightSuffix: "All rights reserved.",
      switchLangLabel: "मराठी आवृत्ती",
    },
  },
  mr: {
    nav: {
      home: "मुख्य पृष्ठ",
      templates: "टेम्पलेट्स",
      features: "सुविधा",
      pricing: "दरपत्रक",
      howItWorks: "कार्यपद्धती",
      about: "आमच्याबद्दल",
      contact: "संपर्क",
      bookDemo: "डेमो बुक करा",
      getStarted: "सुरू करा",
      langToggle: "EN | मराठी",
      themeDarkAria: "डार्क मोड चालू करा",
      themeLightAria: "लाइट मोड चालू करा",
      skipToContent: "मुख्य मजकुराकडे जा",
      openMenuAria: "मेनू उघडा",
      closeMenuAria: "मेनू बंद करा",
    },
    hero: {
      eyebrow: "तुमचा डिजिटल विकास भागीदार",
      titlePrefix: "तुमच्या व्यवसायाला द्या",
      titleAccent: "नवीन डिजिटल ओळख.",
      description:
        "तुमच्या व्यवसायासाठी आकर्षक, व्यावसायिक आणि परवडणारी वेबसाइट तयार करा. प्रीमियम वेबसाइट डिझाइन्स, आधुनिक सुविधा आणि योग्य किंमतीचे प्लॅन्स — सर्व एकाच ठिकाणी.",
      primaryCta: "वेबसाइट टेम्पलेट्स पाहा",
      secondaryCta: "मोफत सल्ला घ्या",
      footnote: "व्यवसायांसाठी डिझाइन केलेले. वाढीसाठी तयार.",
      mockupDesktopLabel: "फॅशन बुटीक डेमो",
      mockupSecondaryLabel: "ज्वेलरी शोरूम डेमो",
      mockupAdminTitle: "स्टोअर अ‍ॅडमिन सज्ज",
      mockupAdminSub: "थीम, कॅटलॉग आणि चौकशी नियंत्रण",
    },
    highlights: [
      "व्यवसायानुसार खास टेम्पलेट्स",
      "मोबाईल-प्रथम डिझाइन",
      "परवडणारे दरपत्रक",
      "सोपे कस्टमायझेशन",
      "WhatsApp जोडणी",
      "समर्पित तांत्रिक मदत",
    ],
    marketplace: {
      eyebrow: "आमचा वेबसाइट संग्रह पहा",
      title: "तुमच्या व्यवसायासाठी योग्य वेबसाइट निवडा.",
      description:
        "प्लॅन निवडण्यापूर्वी भारतीय फॅशन व ज्वेलरी व्यवसायांसाठी तयार केलेले प्रत्यक्ष लाइव्ह डेमो तपासून पहा.",
      allFilter: "सर्व टेम्पलेट्स",
      fashionFilter: "फॅशन",
      jewelleryFilter: "ज्वेलरी",
      viewLiveDemo: "लाइव्ह डेमो पहा",
      viewDetails: "सुविधा पहा",
      comingSoonBadge: "लवकरच येत आहे",
      availableBadge: "लाइव्ह डेमो उपलब्ध",
      languagesPrefix: "भाषा:",
      upcomingTitle: "आगामी व्यवसाय श्रेणी",
    },
    liveDemo: {
      eyebrow: "प्रत्यक्ष लाइव्ह प्रिव्ह्यू",
      title: "फक्त कल्पना करू नका — वेबसाइट प्रत्यक्ष अनुभवा.",
      description:
        "डेस्कटॉप, टॅबलेट किंवा मोबाईल फ्रेममध्ये खरी वेबसाइट वापरून पहा. प्लॅटफॉर्मचा डार्क मोड क्लायंट वेबसाइट डिझाइनवर परिणाम करत नाही.",
      desktop: "डेस्कटॉप",
      tablet: "टॅबलेट",
      mobile: "मोबाईल",
      templateLabel: "टेम्पलेट",
      themeLabel: "स्टोअर थीम",
      packageLabel: "पॅकेज",
      openFullDemo: "पूर्ण डेमो उघडा",
      resetDemo: "डेमो रीसेट करा",
      backToPlatform: "प्लॅटफॉर्मवर परत जा",
    },
    featuresSection: {
      eyebrow: "प्लॅटफॉर्म क्षमता",
      title: "तुमचा व्यवसाय ऑनलाइन नेण्यासाठी आवश्यक सर्व काही.",
      subtitle:
        "WhatsApp-केंद्रित स्टोअरफ्रंट, उत्पादन कॅटलॉग आणि सुरक्षित क्लाउड होस्टिंगसाठी स्वच्छ मल्टी-टेनंट आर्किटेक्चरवर आधारित.",
      includedBadge: "समाविष्ट",
      bilingualBadge: "EN / मराठी",
      packageDependentBadge: "पॅकेजवर अवलंबून",
      cards: [
        {
          title: "प्रीमियम डिझाइन आणि व्यवसाय टेम्पलेट्स",
          description: "बुटीक आणि सराफा शोरूमच्या उत्पादनांना उठून दिसणारे खास संपादकीय लेआउट्स.",
          badgeKind: "included",
        },
        {
          title: "इंग्रजी आणि मराठी वेबसाइट सपोर्ट",
          description: "स्थानिक ग्राहकांपर्यंत पोहोचण्यासाठी स्वच्छ Noto Sans Devanagari फॉन्टसह द्विभाषिक सुविधा.",
          badgeKind: "bilingual",
        },
        {
          title: "मोबाईल-फ्रेंडली खरेदी अनुभव",
          description: "इंस्टाग्राम व WhatsApp वरून येणाऱ्या ग्राहकांसाठी जलद लोडिंग आणि टच-फ्रेंडली नेव्हिगेशन.",
          badgeKind: "none",
        },
        {
          title: "उत्पादन कॅटलॉग व्यवस्थापन",
          description: "एकाधिक फोटो, रंग पर्याय, साइज निवड आणि सण-समारंभानुसार कलेक्शन्स.",
          badgeKind: "none",
        },
        {
          title: "WhatsApp चौकशी आणि ऑर्डरिंग",
          description: "उत्पादन कोड, साइज आणि रंगाच्या तपशिलासह थेट WhatsApp संदेश तयार होतात.",
          badgeKind: "none",
        },
        {
          title: "SEO आणि व्यवसाय विश्लेषण",
          description: "निवडलेल्या पॅकेजनुसार मेटाडेटा, सोशल प्रिव्ह्यू आणि चौकशी माहिती.",
          badgeKind: "package",
        },
        {
          title: "कस्टम डोमेन आणि ब्रँडिंग",
          description: "तुमचे स्वतःचे डोमेन, SSL, लोगो, रंगसंगती आणि व्यवसायाचे नियम.",
          badgeKind: "none",
        },
        {
          title: "Cloudflare होस्टिंग आणि देखभाल",
          description: "Cloudflare Workers/Pages वर वेगवान होस्टिंग आणि मासिक तांत्रिक सहाय्य.",
          badgeKind: "package",
        },
      ],
    },
    customization: {
      eyebrow: "ब्रँड वैयक्तिकरण",
      title: "तुमचा व्यवसाय. तुमचा ब्रँड. तुमची वेबसाइट.",
      description:
        "तुमच्या व्यवसायाचे नाव, रंग, टॅगलाइन आणि भाषा बदलून वेबसाइट कशी दिसेल याचा तात्पुरता प्रिव्ह्यू इथे पहा.",
      businessNameLabel: "व्यवसायाचे नाव",
      taglineLabel: "टॅगलाइन",
      accentLabel: "थीम रंग",
      languageLabel: "वेबसाइट भाषा",
      whatsappLabel: "WhatsApp क्रमांक",
      resetBtn: "प्रिव्ह्यू रीसेट करा",
      ctaBtn: "तुमची वेबसाइट कस्टमाइझ करा",
      isolationNote: "हा बदल फक्त या प्रिव्ह्यू पुरता मर्यादित आहे; प्रत्यक्ष क्लायंट डेटा बदलत नाही.",
    },
    pricing: {
      eyebrow: "पारदर्शक दरपत्रक",
      title: "प्रीमियम वेबसाइट्स. लवचिक प्लॅन्स.",
      subtitle:
        "एकदा भरायचे डेव्हलपमेंट शुल्क आणि मासिक होस्टिंग/देखभाल शुल्क यांमधील स्पष्ट विभागणी. व्यवसाय वाढेल तसा प्लॅन अपग्रेड करा.",
      oneTimeLabel: "एकदाच सेटअप शुल्क",
      monthlyPrefix: "+",
      monthlySuffix: "होस्टिंग व देखभाल",
      recommendedBadge: "सर्वोत्तम निवड",
      getStartedCta: "हा प्लॅन निवडा",
      comparePlansBtn: "सर्व प्लॅन्सची तुलना करा",
      hideComparisonBtn: "तुलना लपवा",
      featureCol: "सुविधा",
      includedText: "समाविष्ट",
      notIncludedText: "—",
    },
    howItWorks: {
      eyebrow: "आमची कार्यपद्धती",
      title: "कल्पनेपासून लाइव्ह वेबसाइटपर्यंत ५ सोप्या पायऱ्या.",
      steps: [
        {
          step: "०१",
          title: "डिझाइन निवडा",
          desc: "फॅशन किंवा ज्वेलरी क्षेत्रातील लाइव्ह वेबसाइट डेमो मोबाईल व डेस्कटॉपवर तपासून पहा.",
        },
        {
          step: "०२",
          title: "योग्य प्लॅन निवडा",
          desc: "गरजेनुसार Starter, Business किंवा Premium पॅकेजची निवड करा.",
        },
        {
          step: "०३",
          title: "व्यवसायाची माहिती द्या",
          desc: "तुमचा लोगो, उत्पादनांचे फोटो, दर, भाषा आणि WhatsApp क्रमांक शेअर करा.",
        },
        {
          step: "०४",
          title: "आम्ही वेबसाइट सजवतो",
          desc: "आमची टीम तुमचे ब्रँड रंग, डोमेन आणि इंग्रजी किंवा मराठी मजकूर व्यवस्थित सेट करते.",
        },
        {
          step: "०५",
          title: "वेबसाइट लाँच करा",
          desc: "तुमची वेगवान आणि सुरक्षित वेबसाइट लाइव्ह करा आणि थेट ग्राहकांच्या ऑर्डर्स मिळवा.",
        },
      ],
    },
    adminShowcase: {
      eyebrow: "स्टोअर व्यवस्थापन",
      title: "कोणत्याही तांत्रिक अडचणीशिवाय वेबसाइट सांभाळा.",
      description:
        "पात्र पॅकेजमध्ये सोपा Store Admin डॅशबोर्ड मिळतो, ज्यातून तुम्ही उत्पादने, फोटो, दर आणि रंग कधीही बदलू शकता.",
      workspaceLabel: "Store Admin कार्यक्षेत्र (नमुना प्रिव्ह्यू)",
      badge: "पॅकेजवर अवलंबून",
      modules: [
        "सोपे उत्पादन आणि दर बदल",
        "श्रेणी आणि कलेक्शन्स",
        "फोटो आणि बॅनर अपलोड",
        "रंग, लोगो आणि फॉन्ट सेटिंग्ज",
        "स्टॉक उपलब्धता ट्रॅकिंग",
        "टीम मेंबर प्रवेश नियंत्रण",
      ],
      cards: [
        { label: "कॅटलॉग", title: "उत्पादने व प्रकार", desc: "साइज, रंग, किंमत व साठा" },
        { label: "ग्राहक संपर्क", title: "WhatsApp लीड्स", desc: "उत्पादनाच्या तपशिलासह चौकशी" },
        { label: "डिझाइन", title: "लाइव्ह थीम स्टुडिओ", desc: "रंग, फॉन्ट, लोगो आणि बॅनर्स" },
      ],
      previewCta: "अ‍ॅडमिन डेमो पहा",
    },
    industries: {
      eyebrow: "आम्ही सेवा देणारी क्षेत्रे",
      title: "विविध व्यवसाय आणि सेवांसाठी उपयुक्त प्लॅटफॉर्म.",
      subtitle:
        "सध्या फॅशन आणि ज्वेलरीसाठी लाइव्ह टेम्पलेट्स उपलब्ध आहेत, तर इतर स्थानिक व्यवसायांसाठी नवीन डिझाइन्स लवकरच येत आहेत.",
      liveTag: "सध्या उपलब्ध",
      upcomingTag: "लवकरच येत आहे",
    },
    portfolio: {
      eyebrow: "प्रत्यक्ष डेमो प्रात्यक्षिक",
      title: "बनावट आकडेवारीऐवजी आमचे प्रत्यक्ष काम पहा.",
      description:
        "आम्ही खोट्या ग्राहक प्रतिक्रिया किंवा काल्पनिक आकडेवारी दाखवत नाही; वरील लाइव्ह डेमोमध्ये आमच्या कामाची गुणवत्ता स्वतः अनुभवा.",
      noteTitle: "पारदर्शक पोर्टफोलिओ धोरण",
      noteBody:
        "क्लायंट वेबसाइट्स लाँच झाल्यानंतर प्रमाणित केस स्टडीज येथे प्रसिद्ध केल्या जातील. तोपर्यंत डेस्कटॉप व मोबाईल डेमो स्वतः वापरून पहा.",
    },
    faq: {
      eyebrow: "नेहमी विचारले जाणारे प्रश्न",
      title: "तुमच्या शंकांचे निरसन",
      items: [
        {
          q: "वेबसाइट घेण्यापूर्वी पूर्ण डेमो पाहता येईल का?",
          a: "होय. उपलब्ध असलेल्या प्रत्येक टेम्पलेटचा प्रत्यक्ष डेमो डेस्कटॉप, टॅबलेट आणि मोबाईलवर तपासता येतो.",
        },
        {
          q: "सेटअप शुल्क आणि मासिक शुल्कात काय फरक आहे?",
          a: "एकदाच भरायचे सेटअप शुल्क ब्रँड डिझाइन, उत्पादने अपलोड आणि डोमेन लाँचसाठी असते. मासिक शुल्क होस्टिंग, सुरक्षा अपडेट्स आणि तांत्रिक मदतीसाठी असते.",
        },
        {
          q: "डोमेन किंवा पेमेंट गेटवे शुल्क पॅकेजमध्ये समाविष्ट आहे का?",
          a: "नाही. डोमेन नोंदणी, अतिरिक्त पेड इन्फ्रास्ट्रक्चर, पेमेंट गेटवे शुल्क आणि कस्टम डेव्हलपमेंट वेगळे आकारले जाते.",
        },
        {
          q: "मराठी भाषेचा संपूर्ण सपोर्ट मिळतो का?",
          a: "होय. हा प्लॅटफॉर्म तसेच Jewellery Maison सारखे पात्र टेम्पलेट्स इंग्रजी आणि मराठी (देवनागरी) दोन्ही भाषांना पूर्ण सपोर्ट करतात.",
        },
        {
          q: "भविष्यात Basic मधून Premium किंवा Advanced वर जाता येईल का?",
          a: "होय. सर्व पॅकेजेस एकाच मुख्य प्रणालीवर चालतात, त्यामुळे वेबसाइट पुन्हा न बनवता अपग्रेड करता येते.",
        },
      ],
    },
    enquiry: {
      title: "तुमच्या व्यवसायासाठी उत्तम वेबसाइट तयार करूया.",
      subtitle:
        "खालील माहिती भरा आणि कोणतेही खाते न बनवता आमच्या टीमला थेट WhatsApp वर चौकशी पाठवा.",
      primaryCta: "चौकशी सुरू करा",
      whatsappCta: "WhatsApp वर बोला",
      fullNameLabel: "पूर्ण नाव",
      fullNamePlaceholder: "तुमचे पूर्ण नाव",
      businessNameLabel: "व्यवसायाचे नाव",
      businessNamePlaceholder: "उदा. आराध्या सिल्क हाऊस",
      categoryLabel: "व्यवसायाचा प्रकार",
      phoneLabel: "फोन किंवा WhatsApp क्रमांक",
      phonePlaceholder: "+91 98XXX XXXXX",
      emailLabel: "ईमेल पत्ता",
      emailPlaceholder: "you@yourbusiness.in",
      templateLabel: "पसंतीचे टेम्पलेट",
      planLabel: "निवडलेला प्लॅन",
      messageLabel: "तुमच्या गरजा आणि संदेश",
      messagePlaceholder: "उत्पादने, भाषा (EN/मराठी) किंवा विशेष अपेक्षांबद्दल थोडक्यात लिहा...",
      submitBtn: "WhatsApp चौकशी तयार करा",
      submittingBtn: "चौकशी तयार होत आहे...",
      readyTitle: "तुमची चौकशी पाठवण्यासाठी तयार आहे",
      readyStaticHint:
        "हा स्टॅटिक प्रिव्ह्यू आहे; थेट आमच्या टीमपर्यंत पोहोचण्यासाठी खालील WhatsApp किंवा ईमेल बटणावर क्लिक करा.",
      readyWebhookSuccess: "तुमची चौकशी आमच्या टीमकडे नोंदवली गेली आहे. त्वरित संपर्कासाठी WhatsApp वापरू शकता.",
      openWhatsAppReady: "आता WhatsApp वर पाठवा",
      sendEmailReady: "ईमेलद्वारे पाठवा",
      resetFormBtn: "माहिती बदला",
      errors: {
        fullName: "कृपया तुमचे पूर्ण नाव प्रविष्ट करा.",
        businessName: "कृपया व्यवसायाचे नाव प्रविष्ट करा.",
        phone: "कृपया वैध १०+ अंकी फोन किंवा WhatsApp क्रमांक प्रविष्ट करा.",
        email: "कृपया वैध ईमेल पत्ता प्रविष्ट करा.",
        message: "कृपया तुमच्या वेबसाइटच्या गरजेबद्दल थोडक्यात लिहा.",
        webhookFailed: "सध्या सर्व्हरशी संपर्क होऊ शकला नाही. कृपया खालील WhatsApp बटण वापरा.",
      },
    },
    aboutPage: {
      eyebrow: "आमच्याबद्दल",
      title: "वाढत्या व्यवसायांसाठी परिणामकारक डिजिटल वेबसाइट्स.",
      lead: "आम्ही लक्झरी दर्जाची फ्रंटएंड रचना आणि Cloudflare मल्टी-टेनंट प्रणाली एकत्र आणतो, जेणेकरून स्थानिक ब्रँड्स कमी खर्चात ऑनलाइन येऊ शकतील.",
      body: [
        "प्रत्येक व्यवसायासाठी शून्यापासून महागडी वेबसाइट बनवण्याऐवजी, आमचे चार-स्तरीय हायब्रिड टेम्पलेट प्लॅटफॉर्म फॅशन बुटीक्स, सराफा शोरूम्स आणि किरकोळ विक्रेत्यांना पारदर्शक दरात सेवा देते.",
        "तुम्हाला साधी WhatsApp-केंद्रित कॅटलॉग वेबसाइट (Basic), सिनेमॅटिक अ‍ॅनिमेशन स्टोअर (Premium), किंवा पूर्ण Store Admin प्रणाली (Advanced) हवी असो — तुमची वेबसाइट वेगवान आणि अपग्रेड-सज्ज राहते.",
      ],
      architectureTitle: "मल्टी-टेनंट व हायब्रिड टेम्पलेट आर्किटेक्चर",
      architectureDesc: "Cloudflare Workers, D1 डेटा विलगीकरण, R2 मीडिया आणि स्पष्ट पॅकेज अधिकार.",
    },
    footer: {
      tagline: "मल्टी-बिझनेस वेबसाइट बिल्डर प्लॅटफॉर्म आणि डिजिटल एजन्सी.",
      platformHeading: "प्लॅटफॉर्म",
      industriesHeading: "व्यवसाय क्षेत्रे",
      companyHeading: "कंपनी",
      contactHeading: "संपर्क",
      whatsappSupport: "WhatsApp मदत",
      privacy: "गोपनीयता धोरण",
      terms: "अटी व शर्ती",
      copyrightSuffix: "सर्व हक्क राखीव.",
      switchLangLabel: "English Version",
    },
  },
};
