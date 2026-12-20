export type AdminDashboardLang = "en" | "mr";

export const ADMIN_DASHBOARD_I18N: Record<
  AdminDashboardLang,
  {
    brandRole: string;
    groups: {
      overview: string;
      business: string;
      platform: string;
      billing: string;
      administration: string;
      system: string;
    };
    nav: {
      overview: string;
      tenants: string;
      websites: string;
      domains: string;
      change_requests: string;
      templates: string;
      packages: string;
      features: string;
      deployments: string;
      media: string;
      subscriptions: string;
      payments: string;
      invoices: string;
      users: string;
      roles: string;
      tickets: string;
      analytics: string;
      db_explorer: string;
      audit: string;
      system_health: string;
      settings: string;
    };
    header: {
      searchPlaceholder: string;
      collapseSidebar: string;
      expandSidebar: string;
      openDrawer: string;
      closeDrawer: string;
      notifications: string;
      noNotifications: string;
      signOut: string;
      mfaActive: string;
      mfaTesting: string;
    };
    overview: {
      welcomeTitle: string;
      subtitleSuffix: string;
      systemsOperational: string;
      kpi: {
        totalClients: string;
        activeWebsites: string;
        mrr: string;
        arr: string;
        activeSubs: string;
        pendingPayments: string;
        newClientsMonth: string;
        openRequests: string;
      };
      revenueTitle: string;
      revenueSub: string;
      categoryTitle: string;
      categorySub: string;
      subscriptionTitle: string;
      subscriptionSub: string;
      deploymentTitle: string;
      deploymentSub: string;
      recentActivityTitle: string;
      viewAllLogs: string;
      recentWebsitesTitle: string;
      recentWebsitesSub: string;
      viewAllWebsites: string;
      noWebsites: string;
      noActivity: string;
    };
    common: {
      openWorkspace: string;
      actions: string;
      status: string;
      dismiss: string;
      loading: string;
      emptyTitle: string;
    };
  }
> = {
  en: {
    brandRole: "Super Admin",
    groups: {
      overview: "Overview",
      business: "Business Management",
      platform: "Platform Management",
      billing: "Billing",
      administration: "Administration",
      system: "System",
    },
    nav: {
      overview: "Dashboard",
      tenants: "Clients",
      websites: "Websites",
      domains: "Domains",
      change_requests: "Change Requests",
      templates: "Templates",
      packages: "Packages",
      features: "Feature Management",
      deployments: "Deployments",
      media: "Media Library",
      subscriptions: "Subscriptions",
      payments: "Payments",
      invoices: "Invoices",
      users: "Users",
      roles: "Roles & Permissions",
      tickets: "Support Tickets",
      analytics: "Analytics",
      db_explorer: "Database Explorer",
      audit: "Audit Logs",
      system_health: "System Health",
      settings: "Settings",
    },
    header: {
      searchPlaceholder: "Search clients, domains...",
      collapseSidebar: "Collapse sidebar",
      expandSidebar: "Expand sidebar",
      openDrawer: "Open navigation menu",
      closeDrawer: "Close navigation drawer",
      notifications: "Notifications",
      noNotifications: "No new alerts right now.",
      signOut: "Sign Out",
      mfaActive: "MFA Verified",
      mfaTesting: "Testing Mode",
    },
    overview: {
      welcomeTitle: "Welcome back, Administrator",
      subtitleSuffix: "Platform health and multi-tenant revenue overview",
      systemsOperational: "Systems Operational",
      kpi: {
        totalClients: "Total Clients",
        activeWebsites: "Active Websites",
        mrr: "Monthly Recurring Revenue",
        arr: "Annual Recurring Revenue",
        activeSubs: "Active Subscriptions",
        pendingPayments: "Pending Payments",
        newClientsMonth: "New Clients This Month",
        openRequests: "Open Requests & CRs",
      },
      revenueTitle: "Revenue Overview",
      revenueSub: "Monthly recurring & settled revenue recorded in D1 (INR)",
      categoryTitle: "Websites by Category",
      categorySub: "Active & configured storefronts",
      subscriptionTitle: "Subscription Distribution",
      subscriptionSub: "Allocated package tiers across tenants",
      deploymentTitle: "Deployment Status",
      deploymentSub: "Cloudflare Workers & release state",
      recentActivityTitle: "Recent Platform Activity",
      viewAllLogs: "View all",
      recentWebsitesTitle: "Recent Websites",
      recentWebsitesSub: "Latest tenant storefronts configured or updated in D1",
      viewAllWebsites: "View All Websites",
      noWebsites: "No tenant websites have been provisioned in D1 yet.",
      noActivity: "No platform audit activity recorded yet.",
    },
    common: {
      openWorkspace: "Open Workspace",
      actions: "Actions",
      status: "Status",
      dismiss: "Dismiss",
      loading: "Loading D1 telemetry...",
      emptyTitle: "No records found",
    },
  },
  mr: {
    brandRole: "सुपर अ‍ॅडमिन",
    groups: {
      overview: "आढावा",
      business: "व्यवसाय व्यवस्थापन",
      platform: "प्लॅटफॉर्म व्यवस्थापन",
      billing: "बिलिंग",
      administration: "प्रशासन",
      system: "प्रणाली",
    },
    nav: {
      overview: "डॅशबोर्ड",
      tenants: "क्लायंट्स",
      websites: "वेबसाइट्स",
      domains: "डोमेन",
      change_requests: "बदल विनंत्या",
      templates: "टेम्पलेट्स",
      packages: "पॅकेजेस",
      features: "फीचर व्यवस्थापन",
      deployments: "डिप्लॉयमेंट्स",
      media: "मीडिया लायब्ररी",
      subscriptions: "सदस्यता",
      payments: "पेमेंट्स",
      invoices: "पावत्या",
      users: "वापरकर्ते",
      roles: "भूमिका व परवानग्या",
      tickets: "सपोर्ट तिकिटे",
      analytics: "विश्लेषण",
      db_explorer: "डेटाबेस एक्सप्लोरर",
      audit: "ऑडिट नोंदी",
      system_health: "सिस्टम स्थिती",
      settings: "सेटिंग्ज",
    },
    header: {
      searchPlaceholder: "क्लायंट्स, डोमेन शोधा...",
      collapseSidebar: "साइडबार लहान करा",
      expandSidebar: "साइडबार मोठा करा",
      openDrawer: "मेनू उघडा",
      closeDrawer: "मेनू बंद करा",
      notifications: "सूचना",
      noNotifications: "सध्या कोणत्याही नवीन सूचना नाहीत.",
      signOut: "बाहेर पडा",
      mfaActive: "MFA प्रमाणित",
      mfaTesting: "चाचणी मोड",
    },
    overview: {
      welcomeTitle: "पुन्हा स्वागत आहे, अ‍ॅडमिनिस्ट्रेटर",
      subtitleSuffix: "प्लॅटफॉर्म स्थिती आणि मल्टी-टेनंट महसूल आढावा",
      systemsOperational: "प्रणाली कार्यरत",
      kpi: {
        totalClients: "एकूण क्लायंट्स",
        activeWebsites: "सक्रिय वेबसाइट्स",
        mrr: "मासिक आवर्ती महसूल (MRR)",
        arr: "वार्षिक आवर्ती महसूल (ARR)",
        activeSubs: "सक्रिय सदस्यता",
        pendingPayments: "प्रलंबित पेमेंट्स",
        newClientsMonth: "या महिन्यातील नवीन क्लायंट्स",
        openRequests: "प्रलंबित विनंत्या व तिकिटे",
      },
      revenueTitle: "महसूल आढावा",
      revenueSub: "D1 मध्ये नोंदवलेला मासिक महसूल (INR)",
      categoryTitle: "श्रेणीनुसार वेबसाइट्स",
      categorySub: "एकूण क्लायंट स्टोअरफ्रंट्स",
      subscriptionTitle: "सदस्यता वितरण",
      subscriptionSub: "पॅकेज प्रकारानुसार क्लायंट्स",
      deploymentTitle: "डिप्लॉयमेंट स्थिती",
      deploymentSub: "Cloudflare Workers आणि प्रकाशन स्थिती",
      recentActivityTitle: "अलीकडील प्लॅटफॉर्म घडामोडी",
      viewAllLogs: "सर्व पहा",
      recentWebsitesTitle: "अलीकडील वेबसाइट्स",
      recentWebsitesSub: "D1 डेटाबेसमधील अद्ययावत क्लायंट स्टोअरफ्रंट्स",
      viewAllWebsites: "सर्व वेबसाइट्स पहा",
      noWebsites: "D1 मध्ये अद्याप कोणतीही वेबसाइट नोंदवलेली नाही.",
      noActivity: "अद्याप कोणतीही ऑडिट नोंद नाही.",
    },
    common: {
      openWorkspace: "वर्कस्पेस उघडा",
      actions: "क्रिया",
      status: "स्थिती",
      dismiss: "बंद करा",
      loading: "डेटा लोड होत आहे...",
      emptyTitle: "कोणतीही नोंद आढळली नाही",
    },
  },
};
