import type { NextRequest } from "next/server";
import {
  listPublicStorefrontProducts,
  listPublicStorefrontProductsByIds,
} from "@/lib/storefront/public";
import { buildPublicStorefrontDeps, toPublicJsonResponse } from "@/api/v1/storefront/_shared";

const PRODUCT_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const MAX_BATCH_IDS = 50;

function parseBooleanFlag(raw: string | null): boolean {
  return raw === "true" || raw === "1";
}

function parsePositiveInt(raw: string | null, fallback: number): number | undefined {
  if (raw === null || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) return undefined;
  return Math.trunc(parsed);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenant: string }> }
) {
  const { tenant } = await context.params;
  const sp = request.nextUrl.searchParams;

  if (sp.has("ids")) {
    const allIdsParams = sp.getAll("ids");
    if (allIdsParams.length > 1) {
      return toPublicJsonResponse({
        status: 400,
        body: {
          error: "Repeated ids query parameters are not allowed.",
          code: "DUPLICATE_IDS_PARAM",
        },
      });
    }

    const incompatible = [
      "page",
      "pageSize",
      "category",
      "q",
      "newArrival",
      "bestSeller",
      "trending",
      "sort",
      "fabric",
      "size",
      "color",
    ].filter((key) => sp.has(key));
    for (const key of sp.keys()) {
      if (key.startsWith("cf.")) incompatible.push(key);
    }

    if (incompatible.length > 0) {
      return toPublicJsonResponse({
        status: 400,
        body: {
          error: `Batch ids lookup cannot be combined with: ${incompatible.join(", ")}.`,
          code: "INCOMPATIBLE_BATCH_PARAMS",
        },
      });
    }

    const rawIds = sp.get("ids") ?? "";
    if (rawIds.trim() === "") {
      return toPublicJsonResponse({
        status: 400,
        body: {
          error: "ids must be a non-empty comma-separated list of product IDs.",
          code: "INVALID_IDS",
        },
      });
    }

    const rawTokens = rawIds.split(",");
    if (rawTokens.length > MAX_BATCH_IDS) {
      return toPublicJsonResponse({
        status: 400,
        body: {
          error: `At most ${MAX_BATCH_IDS} product IDs may be requested at once.`,
          code: "TOO_MANY_IDS",
        },
      });
    }

    const requestedIds: string[] = [];
    const seen = new Set<string>();
    for (const rawToken of rawTokens) {
      const token = rawToken.trim();
      if (!token) {
        return toPublicJsonResponse({
          status: 400,
          body: {
            error: "ids must not contain empty entries.",
            code: "INVALID_IDS",
          },
        });
      }
      if (!PRODUCT_ID_REGEX.test(token)) {
        return toPublicJsonResponse({
          status: 400,
          body: {
            error: "One or more product IDs have an invalid format.",
            code: "INVALID_IDS",
          },
        });
      }
      if (!seen.has(token)) {
        seen.add(token);
        requestedIds.push(token);
      }
    }

    const deps = await buildPublicStorefrontDeps(request);
    const res = await listPublicStorefrontProductsByIds(deps, tenant, requestedIds);
    return toPublicJsonResponse(res);
  }

  const page = parsePositiveInt(sp.get("page"), 1);
  const pageSize = parsePositiveInt(sp.get("pageSize"), 24);
  if (page === undefined || pageSize === undefined) {
    return toPublicJsonResponse({
      status: 400,
      body: { error: "page and pageSize must be positive integers.", code: "INVALID_PAGINATION" },
    });
  }

  const rawSort = sp.get("sort")?.trim() ?? "newest";
  if (rawSort !== "newest" && rawSort !== "price_asc" && rawSort !== "price_desc") {
    return toPublicJsonResponse({
      status: 400,
      body: {
        error: "sort must be one of: newest, price_asc, price_desc.",
        code: "INVALID_SORT",
      },
    });
  }

  const customFilters: Record<string, string> = {};
  for (const [key, val] of sp.entries()) {
    if (key.startsWith("cf.")) {
      const fieldKey = key.slice(3).trim();
      if (fieldKey) {
        customFilters[fieldKey] = val;
      }
    }
  }

  const deps = await buildPublicStorefrontDeps(request);
  const res = await listPublicStorefrontProducts(deps, tenant, {
    page,
    pageSize,
    category: sp.get("category"),
    q: sp.get("q"),
    fabric: sp.get("fabric"),
    size: sp.get("size"),
    color: sp.get("color"),
    newArrival: parseBooleanFlag(sp.get("newArrival")),
    bestSeller: parseBooleanFlag(sp.get("bestSeller")),
    trending: parseBooleanFlag(sp.get("trending")),
    sort: rawSort,
    customFilters,
  });
  return toPublicJsonResponse(res);
}
