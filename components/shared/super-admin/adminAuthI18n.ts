export type AdminAuthLang = "en" | "mr";

export interface AdminAuthCopy {
  controlPlaneSubtitle: string;
  hostIsolatedBadge: string;
  restrictedInfraBadge: string;
  heroTitle: string;
  heroDescription: string;
  securityCard1Title: string;
  securityCard1Desc: string;
  securityCard2Title: string;
  securityCard2Desc: string;
  topologyHost: string;
  topologyD1: string;
  topologyR2: string;
  routeLabel: string;
  mfaEnforcedLabel: string;
  mfaDeferredTestingLabel: string;
  hostBoundStatus: string;
  langToggleLabel: string;
  themeToggleAria: string;
  // Login screen
  loginHeading: string;
  loginSubtitle: string;
  loginSubtitleNoMfa: string;
  authErrorTitle: string;
  emailLabel: string;
  emailPlaceholder: string;
  emailInvalidError: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  passwordMinError: string;
  showPasswordAria: string;
  hidePasswordAria: string;
  forgotPasswordLink: string;
  sessionNotice: string;
  sessionNoticeNoMfa: string;
  signInButton: string;
  verifyingButton: string;
  restrictedNotice: string;
  // MFA screen
  mfaHeading: string;
  mfaSubtitlePrefix: string;
  mfaBadge: string;
  mfaNotEnrolledPrompt: string;
  generateSecretButton: string;
  generatingSecretButton: string;
  enrollUriLabel: string;
  copyUriButton: string;
  copiedUriLabel: string;
  totpLabel: string;
  totpPlaceholder: string;
  totpInvalidError: string;
  verifyUnlockButton: string;
  verifyingMfaButton: string;
  cancelSignOutButton: string;
  // Forgot / Reset Password screen
  forgotHeading: string;
  forgotSubtitle: string;
  sendResetButton: string;
  sendingResetButton: string;
  haveTokenButton: string;
  backToSignInButton: string;
  resetHeading: string;
  resetSubtitle: string;
  resetTokenLabel: string;
  resetTokenPlaceholder: string;
  newPasswordLabel: string;
  newPasswordPlaceholder: string;
  resetTokenInvalidError: string;
  resetPasswordButton: string;
  resettingPasswordButton: string;
  resetSuccessFallback: string;
  // Footer
  copyrightSuffix: string;
  infraFooter: string;
}

export const ADMIN_AUTH_TRANSLATIONS: Record<AdminAuthLang, AdminAuthCopy> = {
  en: {
    controlPlaneSubtitle: "Multi-Tenant Control Plane",
    hostIsolatedBadge: "Host-Isolated",
    restrictedInfraBadge: "Restricted Infrastructure",
    heroTitle: "Centralized governance for every client storefront.",
    heroDescription:
      "Provision multi-tenant websites, manage Cloudflare D1 schemas, enforce package entitlements, and monitor live deployments from one audited console.",
    securityCard1Title: "8h Session",
    securityCard1Desc: "Host-Only __Host- Cookie",
    securityCard2Title: "TOTP + PBKDF2",
    securityCard2Desc: "MFA & Audit Trail Enforced",
    topologyHost: "Platform Host",
    topologyD1: "D1 Isolation",
    topologyR2: "R2 Vault",
    routeLabel: "Route:",
    mfaEnforcedLabel: "TOTP MFA Enforced",
    mfaDeferredTestingLabel: "MFA Deferred (Testing)",
    hostBoundStatus: "Host-Bound Platform Auth",
    langToggleLabel: "EN / मराठी",
    themeToggleAria: "Toggle light or dark mode",
    loginHeading: "Super Admin Portal",
    loginSubtitle:
      "Sign in with your agency administrator credentials to continue to MFA verification.",
    loginSubtitleNoMfa:
      "Sign in with your agency administrator credentials to open the Super Admin control plane.",
    authErrorTitle: "Authentication failed",
    emailLabel: "Email address",
    emailPlaceholder: "admin@yourplatform.com",
    emailInvalidError: "Enter a valid agency administrator email address.",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    passwordMinError: "Password must be at least 8 characters.",
    showPasswordAria: "Show password",
    hidePasswordAria: "Hide password",
    forgotPasswordLink: "Forgot password?",
    sessionNotice: "Host-only __Host- session • TOTP verification required on every login.",
    sessionNoticeNoMfa: "Host-only __Host- session • MFA disabled for testing (enable for prod in Settings).",
    signInButton: "Sign In Securely",
    verifyingButton: "Verifying Credentials...",
    restrictedNotice:
      "Restricted access: Login attempts, client IP hashes, and administrative mutations are recorded in the platform audit trail.",
    mfaHeading: "Two-Factor Verification",
    mfaSubtitlePrefix: "Verify TOTP for operator",
    mfaBadge: "MFA Required",
    mfaNotEnrolledPrompt:
      "Authenticator MFA is not yet enrolled for this account. Generate your secret below before verifying.",
    generateSecretButton: "Generate Authenticator Secret",
    generatingSecretButton: "Generating Secret...",
    enrollUriLabel: "Scan or enter this otpauth URI in your authenticator app:",
    copyUriButton: "Copy URI",
    copiedUriLabel: "Copied",
    totpLabel: "6-digit Authenticator Code",
    totpPlaceholder: "000000",
    totpInvalidError: "Enter a valid 6-digit numeric TOTP code.",
    verifyUnlockButton: "Verify & Unlock Console",
    verifyingMfaButton: "Verifying TOTP Code...",
    cancelSignOutButton: "Cancel & Sign Out",
    forgotHeading: "Reset Operator Password",
    forgotSubtitle:
      "Request a short-lived password reset token. All active sessions are revoked when a password is reset.",
    sendResetButton: "Request Reset Token",
    sendingResetButton: "Submitting Request...",
    haveTokenButton: "Already have a reset token?",
    backToSignInButton: "Back to Sign In",
    resetHeading: "Complete Password Reset",
    resetSubtitle:
      "Enter your reset token and choose a new password (minimum 8 characters).",
    resetTokenLabel: "Reset Token",
    resetTokenPlaceholder: "Paste reset token",
    newPasswordLabel: "New Password",
    newPasswordPlaceholder: "Minimum 8 characters",
    resetTokenInvalidError: "Enter a valid reset token and password (minimum 8 characters).",
    resetPasswordButton: "Reset Password",
    resettingPasswordButton: "Updating Password...",
    resetSuccessFallback: "Password updated. All previous sessions have been revoked.",
    copyrightSuffix: "All rights reserved.",
    infraFooter: "Cloudflare Workers • D1 Multi-Tenant",
  },
  mr: {
    controlPlaneSubtitle: "मल्टी-टेनंट कंट्रोल प्लेन",
    hostIsolatedBadge: "होस्ट विलगीकरण",
    restrictedInfraBadge: "प्रतिबंधित पायाभूत सुविधा",
    heroTitle: "प्रत्येक क्लायंट स्टोअरफ्रंटसाठी केंद्रीकृत नियंत्रण.",
    heroDescription:
      "एकाच ऑडिट केलेल्या कन्सोलमधून मल्टी-टेनंट वेबसाइट्स तयार करा, Cloudflare D1 स्कीमा व्यवस्थापित करा, पॅकेज अधिकार लागू करा आणि डिप्लॉयमेंटचे निरीक्षण करा.",
    securityCard1Title: "८ तास सत्र",
    securityCard1Desc: "फक्त होस्ट __Host- कुकी",
    securityCard2Title: "TOTP + PBKDF2",
    securityCard2Desc: "MFA आणि ऑडिट नोंद अनिवार्य",
    topologyHost: "प्लॅटफॉर्म होस्ट",
    topologyD1: "D1 विलगीकरण",
    topologyR2: "R2 वॉल्ट",
    routeLabel: "मार्ग:",
    mfaEnforcedLabel: "TOTP MFA अनिवार्य",
    mfaDeferredTestingLabel: "MFA चाचणीसाठी तात्पुरते बंद",
    hostBoundStatus: "होस्ट-आधारित प्लॅटफॉर्म प्रमाणीकरण",
    langToggleLabel: "EN / मराठी",
    themeToggleAria: "लाइट किंवा डार्क मोड बदला",
    loginHeading: "सुपर अ‍ॅडमिन पोर्टल",
    loginSubtitle:
      "MFA पडताळणीकडे पुढे जाण्यासाठी तुमच्या एजन्सी अ‍ॅडमिनिस्ट्रेटर खात्याने साइन इन करा.",
    loginSubtitleNoMfa:
      "सुपर अ‍ॅडमिन कंट्रोल प्लेन उघडण्यासाठी तुमच्या एजन्सी अ‍ॅडमिनिस्ट्रेटर खात्याने साइन इन करा.",
    authErrorTitle: "प्रमाणीकरण अयशस्वी",
    emailLabel: "ईमेल पत्ता",
    emailPlaceholder: "admin@yourplatform.com",
    emailInvalidError: "कृपया वैध एजन्सी अ‍ॅडमिनिस्ट्रेटर ईमेल पत्ता प्रविष्ट करा.",
    passwordLabel: "पासवर्ड",
    passwordPlaceholder: "तुमचा पासवर्ड प्रविष्ट करा",
    passwordMinError: "पासवर्ड किमान ८ वर्णांचा असणे आवश्यक आहे.",
    showPasswordAria: "पासवर्ड दाखवा",
    hidePasswordAria: "पासवर्ड लपवा",
    forgotPasswordLink: "पासवर्ड विसरलात?",
    sessionNotice: "फक्त होस्ट __Host- सत्र • प्रत्येक लॉगिनवर TOTP पडताळणी आवश्यक आहे.",
    sessionNoticeNoMfa: "फक्त होस्ट __Host- सत्र • चाचणीसाठी MFA बंद आहे (प्रॉडक्शनसाठी Settings मध्ये चालू करा).",
    signInButton: "सुरक्षित साइन इन करा",
    verifyingButton: "प्रमाणीकरण तपासत आहे...",
    restrictedNotice:
      "प्रतिबंधित प्रवेश: सर्व लॉगिन प्रयत्न, IP हॅश आणि प्रशासकीय बदल प्लॅटफॉर्म ऑडिट लॉगमध्ये नोंदवले जातात.",
    mfaHeading: "द्वि-घटक पडताळणी (MFA)",
    mfaSubtitlePrefix: "ऑपरेटरसाठी TOTP पडताळणी करा:",
    mfaBadge: "MFA आवश्यक",
    mfaNotEnrolledPrompt:
      "या खात्यासाठी अद्याप ऑथेंटिकेटर MFA नोंदवलेले नाही. पडताळणीपूर्वी खालील गुप्त की तयार करा.",
    generateSecretButton: "ऑथेंटिकेटर गुप्त की तयार करा",
    generatingSecretButton: "गुप्त की तयार होत आहे...",
    enrollUriLabel: "तुमच्या ऑथेंटिकेटर अ‍ॅपमध्ये ही otpauth URI स्कॅन किंवा प्रविष्ट करा:",
    copyUriButton: "URI कॉपी करा",
    copiedUriLabel: "कॉपी केले",
    totpLabel: "६-अंकी ऑथेंटिकेटर कोड",
    totpPlaceholder: "000000",
    totpInvalidError: "कृपया वैध ६-अंकी अंकीय TOTP कोड प्रविष्ट करा.",
    verifyUnlockButton: "पडताळणी करून कन्सोल उघडा",
    verifyingMfaButton: "TOTP कोड तपासत आहे...",
    cancelSignOutButton: "रद्द करा आणि साइन आउट करा",
    forgotHeading: "ऑपरेटर पासवर्ड रीसेट करा",
    forgotSubtitle:
      "अल्पकालीन पासवर्ड रीसेट टोकनची विनंती करा. पासवर्ड रीसेट केल्यावर सर्व सक्रिय सत्रे रद्द होतात.",
    sendResetButton: "रीसेट टोकन मागवा",
    sendingResetButton: "विनंती पाठवली जात आहे...",
    haveTokenButton: "आधीपासून रीसेट टोकन आहे का?",
    backToSignInButton: "साइन इनकडे परत जा",
    resetHeading: "पासवर्ड रीसेट पूर्ण करा",
    resetSubtitle: "तुमचे रीसेट टोकन आणि नवीन पासवर्ड (किमान ८ वर्ण) प्रविष्ट करा.",
    resetTokenLabel: "रीसेट टोकन",
    resetTokenPlaceholder: "रीसेट टोकन येथे पेस्ट करा",
    newPasswordLabel: "नवीन पासवर्ड",
    newPasswordPlaceholder: "किमान ८ वर्ण",
    resetTokenInvalidError: "कृपया वैध रीसेट टोकन आणि किमान ८ वर्णांचा पासवर्ड प्रविष्ट करा.",
    resetPasswordButton: "पासवर्ड बदला",
    resettingPasswordButton: "पासवर्ड अपडेट होत आहे...",
    resetSuccessFallback: "पासवर्ड अद्यतनित केला आहे. सर्व मागील सत्रे रद्द केली आहेत.",
    copyrightSuffix: "सर्व हक्क राखीव.",
    infraFooter: "Cloudflare Workers • D1 मल्टी-टेनंट",
  },
};
