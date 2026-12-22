export interface NormalizedColorEntry {
  id: string;
  name: string;
  hex: string;
}

const KNOWN_COLOR_HEX_MAP: Readonly<Record<string, string>> = {
  red: "#DC2626",
  crimson: "#991B1B",
  maroon: "#800000",
  burgundy: "#651C32",
  wine: "#722F37",
  pink: "#EC4899",
  "baby pink": "#F9A8D4",
  "hot pink": "#DB2777",
  "dusty pink": "#D8A7B1",
  rose: "#F43F5E",
  peach: "#FDBA74",
  coral: "#FB7185",
  orange: "#F97316",
  rust: "#C2410C",
  yellow: "#EAB308",
  mustard: "#CA8A04",
  gold: "#D4AF37",
  golden: "#D4AF37",
  champagne: "#F7E7CE",
  green: "#16A34A",
  emerald: "#059669",
  mint: "#6EE7B7",
  olive: "#65A30D",
  sage: "#9CAF88",
  teal: "#0D9488",
  blue: "#2563EB",
  "royal blue": "#1D4ED8",
  navy: "#1E3A8A",
  "navy blue": "#1E3A8A",
  sky: "#38BDF8",
  "sky blue": "#38BDF8",
  aqua: "#06B6D4",
  turquoise: "#14B8A6",
  purple: "#9333EA",
  violet: "#7C3AED",
  lavender: "#C4B5FD",
  mauve: "#B784A7",
  magenta: "#C026D3",
  black: "#111827",
  charcoal: "#374151",
  grey: "#6B7280",
  gray: "#6B7280",
  silver: "#C0C0C0",
  white: "#FFFFFF",
  "off white": "#FAF9F6",
  ivory: "#FFFFF0",
  cream: "#FFFDD0",
  beige: "#F5F5DC",
  brown: "#78350F",
  coffee: "#6F4E37",
  copper: "#B87333",
  bronze: "#CD7F32",
  multicolor: "#64748B",
  default: "#0F172A",
};

export function resolveColorHexByName(name: string, fallback = "#64748B"): string {
  const key = name.trim().replace(/\s+/g, " ").toLowerCase();
  return KNOWN_COLOR_HEX_MAP[key] ?? fallback;
}

export function slugifyColorId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return slug ? `clr_${slug}` : "clr_default";
}

export function splitMultiValueList(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,|;\n]+/)) {
    const cleaned = part.trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

export function parseColorsWithHex(raw: string): {
  colors: NormalizedColorEntry[];
  error?: string;
} {
  const tokens = splitMultiValueList(raw);
  if (tokens.length === 0) return { colors: [] };

  const seenNames = new Set<string>();
  const colors: NormalizedColorEntry[] = [];
  for (const entry of tokens) {
    const colonIdx = entry.lastIndexOf(":");
    let name = entry;
    let hex: string;
    if (colonIdx > 0) {
      name = entry.slice(0, colonIdx).trim();
      const candidateHex = entry.slice(colonIdx + 1).trim();
      if (!/^#[0-9a-fA-F]{3,8}$/.test(candidateHex)) {
        return { colors: [], error: `Invalid hex colour "${candidateHex}" in "${entry}".` };
      }
      hex = candidateHex.toUpperCase();
    } else if (/^#[0-9a-fA-F]{3,8}$/.test(entry)) {
      name = entry.toUpperCase();
      hex = entry.toUpperCase();
    } else {
      hex = resolveColorHexByName(entry);
    }

    const nameKey = name.trim().toLowerCase();
    if (!nameKey || seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);
    colors.push({
      id: slugifyColorId(name),
      name,
      hex,
    });
  }
  return { colors };
}

export function normalizeColorEntries(
  input: unknown
): NormalizedColorEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: NormalizedColorEntry[] = [];
  for (const entry of input) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as { id?: unknown; name?: unknown; hex?: unknown };
    const rawName = typeof rec.name === "string" ? rec.name.trim().replace(/\s+/g, " ") : "";
    if (!rawName) continue;
    const key = rawName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const rawHex = typeof rec.hex === "string" ? rec.hex.trim() : "";
    const hex = /^#[0-9a-fA-F]{3,8}$/.test(rawHex)
      ? rawHex.toUpperCase()
      : resolveColorHexByName(rawName);
    const rawId = typeof rec.id === "string" ? rec.id.trim() : "";
    out.push({
      id: rawId || slugifyColorId(rawName),
      name: rawName,
      hex,
    });
  }
  return out;
}

export function buildVariantSku(baseCode: string, colorName: string, size: string): string {
  const seg = (s: string) =>
    s
      .toUpperCase()
      .trim()
      .replace(/[^A-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 16);
  const parts = [seg(baseCode) || "SKU"];
  const c = seg(colorName);
  const z = seg(size);
  if (c && c !== "DEFAULT") parts.push(c);
  if (z && z !== "STANDARD") parts.push(z);
  return parts.join("-").slice(0, 64);
}
