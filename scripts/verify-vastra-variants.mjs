/**
 * Comprehensive standalone local runtime verifier for WebBharari Product Variant Management.
 * Run with backend started on http://127.0.0.1:8787 (npm run dev:backend):
 *   node scripts/verify-vastra-variants.mjs
 */
const API = process.env.API_URL || "http://127.0.0.1:8787";

async function main() {
  const health = await fetch(`${API}/health`);
  console.log("HEALTH:", health.status);
  if (health.status !== 200) throw new Error(`Backend unhealthy: ${health.status}`);

  const bizRes = await fetch(`${API}/api/v1/storefront/vastra-udyof/business`);
  const biz = await bizRes.json();
  console.log("TENANT:", biz.tenant?.slug, "MODE:", biz.tenant?.businessMode);

  const catRes = await fetch(`${API}/api/v1/storefront/vastra-udyof/categories`);
  const catJson = await catRes.json();
  console.log("CATEGORIES:", catJson.items?.length);

  const prodRes = await fetch(`${API}/api/v1/storefront/vastra-udyof/products?page=1&pageSize=100`);
  const prodJson = await prodRes.json();
  const items = prodJson.items || [];

  let totalVariants = 0;
  let totalStock = 0;
  let combinedColours = 0;
  let reservedLeaks = 0;
  let missingColourImages = 0;
  let mediaChecked = 0;
  let mediaFailed = 0;

  for (const c of catJson.items || []) {
    if (!c.imageUrl) { mediaFailed++; continue; }
    const sep = c.imageUrl.includes("?") ? "&" : "?";
    const r = await fetch(`${API}${c.imageUrl}${c.imageUrl.includes("tenant=") ? "" : `${sep}tenant=vastra-udyof`}`);
    mediaChecked++;
    if (r.status !== 200 || !(r.headers.get("content-type") || "").startsWith("image/")) mediaFailed++;
  }

  for (const p of items) {
    if (JSON.stringify(p).includes("reservedQuantity")) reservedLeaks++;
    for (const c of p.colors || []) {
      if (String(c.name || "").includes(",")) combinedColours++;
      if (!Array.isArray(c.images) || c.images.length === 0) missingColourImages++;
    }
    for (const v of p.variants || []) {
      totalVariants++;
      totalStock += v.availableQuantity || 0;
    }
    const imgUrl = p.images?.[0]?.url;
    if (imgUrl) {
      const sep = imgUrl.includes("?") ? "&" : "?";
      const r = await fetch(`${API}${imgUrl}${imgUrl.includes("tenant=") ? "" : `${sep}tenant=vastra-udyof`}`);
      mediaChecked++;
      if (r.status !== 200 || !(r.headers.get("content-type") || "").startsWith("image/")) mediaFailed++;
    }
  }

  const combo = await fetch(`${API}/api/v1/storefront/vastra-udyof/products?color=Pink&size=S`).then((r) => r.json());
  const jw = await fetch(`${API}/api/v1/storefront/jwellary/products?page=1&pageSize=100`).then((r) => r.json());

  console.log("PRODUCTS:", items.length, "VARIANTS:", totalVariants, "TOTAL_STOCK:", totalStock);
  console.log("COMBINED_COLOURS:", combinedColours, "RESERVED_LEAKS:", reservedLeaks);
  console.log("MISSING_COLOUR_SPECIFIC_IMAGES:", missingColourImages);
  console.log("MEDIA_CHECKED:", mediaChecked, "MEDIA_FAILED:", mediaFailed);
  console.log("FILTER_PINK_S:", combo.items?.length);
  console.log("JWELLARY_PRODUCTS:", jw.items?.length, "JWELLARY_RESERVED_LEAK:", JSON.stringify(jw).includes("reservedQuantity"));

  if (items.length !== 30 || totalVariants !== 214 || totalStock !== 557 || combinedColours > 0 || reservedLeaks > 0 || mediaFailed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("VERIFY_FAILED:", err);
  process.exit(1);
});
