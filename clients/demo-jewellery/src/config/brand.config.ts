import type { BrandColors, BrandConfig, BrandCustomizationOverride, ThemePreset } from "@/types/platform";

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "burgundy-gold",
    name: "Luxury Burgundy & Gold",
    description: "Signature royal burgundy paired with warm ivory and champagne gold",
    colors: {
      primary: "#651C32",
      primaryDeep: "#421020",
      secondary: "#EAC9CE",
      accent: "#C5A46D",
      accentLight: "#DAC196",
      background: "#F9F5EF",
      backgroundMuted: "#F2ECE1",
      text: "#242124",
      mutedText: "#77716D",
    },
  },
  {
    id: "modern-monochrome",
    name: "Modern Black & White",
    description: "Minimal high-fashion obsidian black, crisp alabaster and silver-stone",
    colors: {
      primary: "#171717",
      primaryDeep: "#09090B",
      secondary: "#E4E4E7",
      accent: "#71717A",
      accentLight: "#A1A1AA",
      background: "#FAFAFA",
      backgroundMuted: "#F4F4F5",
      text: "#18181B",
      mutedText: "#52525B",
    },
  },
  {
    id: "rose-ivory",
    name: "Elegant Rose & Ivory",
    description: "Romantic dusty rose, petal blush and warm pearl ivory",
    colors: {
      primary: "#8F4A59",
      primaryDeep: "#5D2A36",
      secondary: "#F5D6DC",
      accent: "#C99A7E",
      accentLight: "#DFBFA9",
      background: "#FCF7F6",
      backgroundMuted: "#F6ECEA",
      text: "#2C2224",
      mutedText: "#7A6A6D",
    },
  },
  {
    id: "royal-blue-gold",
    name: "Royal Blue & Gold",
    description: "Regal sapphire navy paired with antique burnished gold",
    colors: {
      primary: "#1D3557",
      primaryDeep: "#102038",
      secondary: "#D8E2EE",
      accent: "#C79C4E",
      accentLight: "#DFBE7D",
      background: "#F8F9FB",
      backgroundMuted: "#EEF1F6",
      text: "#1C2331",
      mutedText: "#636E7F",
    },
  },
  {
    id: "beige-brown",
    name: "Minimal Beige & Brown",
    description: "Earthy espresso brown, warm sand and soft linen tones",
    colors: {
      primary: "#5C4033",
      primaryDeep: "#3B2820",
      secondary: "#E6D8CC",
      accent: "#A88360",
      accentLight: "#C7A888",
      background: "#FBF8F4",
      backgroundMuted: "#F1EAE0",
      text: "#2A211C",
      mutedText: "#766A61",
    },
  },
  {
    id: "emerald-cream",
    name: "Emerald Green & Cream",
    description: "Rich heritage emerald paired with warm cream and antique brass",
    colors: {
      primary: "#144A39",
      primaryDeep: "#0B2E23",
      secondary: "#D4E5DD",
      accent: "#B89558",
      accentLight: "#D1B581",
      background: "#F9F8F3",
      backgroundMuted: "#EFF0E8",
      text: "#1B2622",
      mutedText: "#626E69",
    },
  },
  {
    id: "jewellery-ivory-emerald-gold",
    name: "Ivory, Champagne Gold & Emerald",
    description: "High jewellery maison palette with luminous ivory, champagne gold and imperial emerald",
    colors: {
      primary: "#134E3A",
      primaryDeep: "#0A2D21",
      secondary: "#DCE8E2",
      accent: "#C8A45D",
      accentLight: "#E2C98E",
      background: "#FAF7F0",
      backgroundMuted: "#F1ECE0",
      text: "#182420",
      mutedText: "#5B6B64",
    },
  },
  {
    id: "royal-maharashtrian",
    name: "Royal Maharashtrian Bridal",
    description: "Royal maroon, antique gold filigree, luminous ivory, emerald green and obsidian black",
    colors: {
      primary: "#541522",
      primaryDeep: "#360B14",
      secondary: "#123D30",
      accent: "#C5A059",
      accentLight: "#DFC48C",
      background: "#FFF8EC",
      backgroundMuted: "#F5EBDD",
      text: "#171717",
      mutedText: "#5C4B4E",
    },
  },
  {
    id: "emerald-green-gold",
    name: "Emerald Green & Gold",
    description: "Imperial emerald green paired with antique gold filigree and warm ivory",
    colors: {
      primary: "#123D30",
      primaryDeep: "#0A261D",
      secondary: "#D4E5DD",
      accent: "#C5A059",
      accentLight: "#DFC48C",
      background: "#FAF7F0",
      backgroundMuted: "#EFF2EC",
      text: "#16221D",
      mutedText: "#586961",
    },
  },
  {
    id: "ivory-antique-gold",
    name: "Ivory & Antique Gold",
    description: "Luminous pearl ivory with warm antique gold and deep espresso accents",
    colors: {
      primary: "#7A5B32",
      primaryDeep: "#4E381C",
      secondary: "#EFE4D2",
      accent: "#C5A059",
      accentLight: "#E2C890",
      background: "#FFFDF8",
      backgroundMuted: "#F5EFE2",
      text: "#261E14",
      mutedText: "#6E5E4B",
    },
  },
  {
    id: "royal-purple-gold",
    name: "Royal Purple & Gold",
    description: "Regal paithani plum purple paired with burnished gold and soft ivory",
    colors: {
      primary: "#43184A",
      primaryDeep: "#290D2E",
      secondary: "#EADCF0",
      accent: "#C5A059",
      accentLight: "#DFC48C",
      background: "#FCF8FD",
      backgroundMuted: "#F2EAF6",
      text: "#211624",
      mutedText: "#68586D",
    },
  },
  {
    id: "premium-black-gold",
    name: "Premium Black & Gold",
    description: "Obsidian black luxury showcase accented with champagne gold and warm ivory",
    colors: {
      primary: "#161618",
      primaryDeep: "#09090B",
      secondary: "#2A2620",
      accent: "#C5A059",
      accentLight: "#E2C890",
      background: "#FAF8F4",
      backgroundMuted: "#EFECE4",
      text: "#171717",
      mutedText: "#5A5650",
    },
  },
];

export const TEMPLATE_THEME_IDS: Record<"fashion" | "jewellery", readonly string[]> = {
  fashion: [
    "burgundy-gold",
    "modern-monochrome",
    "rose-ivory",
    "royal-blue-gold",
    "beige-brown",
  ],
  jewellery: [
    "royal-maharashtrian",
    "emerald-green-gold",
    "ivory-antique-gold",
    "royal-purple-gold",
    "premium-black-gold",
  ],
};

export function getDefaultThemeForTemplate(template: "fashion" | "jewellery"): string {
  return template === "jewellery" ? "royal-maharashtrian" : "burgundy-gold";
}

export function getThemesForTemplate(template: "fashion" | "jewellery"): ThemePreset[] {
  const allowed = new Set(TEMPLATE_THEME_IDS[template]);
  return THEME_PRESETS.filter((preset) => allowed.has(preset.id));
}

function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex) return fallback;
  const clean = hex.trim();
  return /^#[0-9a-fA-F]{6}$/.test(clean) ? clean : fallback;
}

function darkenHex(hex: string, amount = 0.34): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function lightenHex(hex: string, amount = 0.22): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function extractWhatsappDigits(phone: string, fallback: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  return digits.length >= 8 ? digits : fallback;
}

export function applyBrandCustomization(
  base: BrandConfig,
  override: BrandCustomizationOverride | null | undefined
): BrandConfig {
  if (!override) return base;

  const preset = override.presetId
    ? THEME_PRESETS.find((p) => p.id === override.presetId)
    : undefined;

  const baseColors = preset ? preset.colors : base.colors;
  const primary = normalizeHex(override.primaryColor, baseColors.primary);
  const secondary = normalizeHex(override.secondaryColor, baseColors.secondary);
  const accent = normalizeHex(override.accentColor, baseColors.accent);
  const background = normalizeHex(override.backgroundColor, baseColors.background);

  const colors: BrandColors = {
    primary,
    primaryDeep: override.primaryColor ? darkenHex(primary, 0.34) : baseColors.primaryDeep,
    secondary,
    accent,
    accentLight: override.accentColor ? lightenHex(accent, 0.24) : baseColors.accentLight,
    background,
    backgroundMuted: override.backgroundColor ? darkenHex(background, 0.04) : baseColors.backgroundMuted,
    text: baseColors.text,
    mutedText: baseColors.mutedText,
  };

  const nextName = override.businessName?.trim() || base.businessName;
  const words = nextName.split(/\s+/).filter(Boolean);
  const logoTop =
    words.length > 1 ? words.slice(0, -1).join(" ").toUpperCase() : nextName.toUpperCase();
  const logoBottom =
    words.length > 1 ? words[words.length - 1] : base.logoTextBottom;

  const nextWhatsapp = override.whatsappNumber?.trim() || base.contact.whatsappNumber;

  return {
    ...base,
    businessName: nextName,
    shortName: nextName,
    logoTextTop: override.businessName?.trim() ? logoTop : base.logoTextTop,
    logoTextBottom: override.businessName?.trim() ? logoBottom : base.logoTextBottom,
    logoUrl: override.logoUrl !== undefined ? override.logoUrl || undefined : base.logoUrl,
    tagline: override.tagline?.trim() || base.tagline,
    colors,
    contact: {
      ...base.contact,
      whatsappNumber: nextWhatsapp,
      whatsappDigits: extractWhatsappDigits(nextWhatsapp, base.contact.whatsappDigits),
    },
    social: {
      ...base.social,
      instagramUrl: override.instagramUrl?.trim() || base.social.instagramUrl,
    },
  };
}

export function buildThemeCssVariables(colors: BrandColors): Record<string, string> {
  return {
    "--color-burgundy": colors.primary,
    "--color-deep-burgundy": colors.primaryDeep,
    "--color-soft-rose": colors.secondary,
    "--color-gold": colors.accent,
    "--color-gold-light": colors.accentLight,
    "--color-ivory": colors.background,
    "--color-ivory-muted": colors.backgroundMuted,
    "--color-charcoal": colors.text,
    "--color-muted-text": colors.mutedText,
  };
}
