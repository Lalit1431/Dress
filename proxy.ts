import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareDb } from "@/db";
import {
  classifyHostAndRoute,
  stripUntrustedRoutingHeaders,
} from "@/lib/routing/host-classifier";
import {
  getRuntimeHostConfig,
  resolveTenantHostFromRuntime,
} from "@/lib/routing/server-context";
import {
  buildTenantRobotsTxt,
  buildTenantSitemapXml,
  loadTenantStorefrontById,
} from "@/lib/storefront/tenant-data";

/**
 * Next.js 16 Edge/Worker Proxy for trusted host classification and route isolation.
 * Strips all spoofable client routing headers and derives host & tenant context strictly
 * from trusted server URL + verified Cloudflare D1 domains.
 */
export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  stripUntrustedRoutingHeaders(requestHeaders);

  const pathname = request.nextUrl.pathname;
  const hostConfig = await getRuntimeHostConfig();

  const decision = await classifyHostAndRoute({
    requestUrl: request.url,
    hostHeader: request.headers.get("host"),
    pathname,
    hostConfig,
    resolveTenantByHost: resolveTenantHostFromRuntime,
  });

  if (decision.action === "reject") {
    if (pathname.startsWith("/api/") || decision.routeNamespace === "blocked_route") {
      return NextResponse.json(
        { error: "Resource unavailable for this hostname." },
        {
          status: decision.statusCode,
          headers: { "cache-control": "no-store" },
        }
      );
    }

    const rejectUrl = request.nextUrl.clone();
    rejectUrl.pathname = "/internal/domain-rejected";
    rejectUrl.search = "";
    const response = NextResponse.rewrite(rejectUrl, {
      status: decision.statusCode,
      request: { headers: requestHeaders },
    });
    response.headers.set("cache-control", "no-store");
    return response;
  }

  // Propagate verified context internally on request headers only (never exposed in response headers)
  requestHeaders.set("x-resolved-host-kind", decision.hostKind);
  requestHeaders.set("x-resolved-route-namespace", decision.routeNamespace);
  if (decision.trustedHostname) {
    requestHeaders.set("x-resolved-trusted-host", decision.trustedHostname);
  }
  if (decision.tenantContext) {
    requestHeaders.set("x-resolved-tenant-id", decision.tenantContext.tenantId);
    requestHeaders.set("x-resolved-tenant-slug", decision.tenantContext.tenantSlug);
    requestHeaders.set("x-resolved-tenant-package", decision.tenantContext.packageId);
  }

  if (decision.action === "rewrite" && decision.rewritePathname) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = decision.rewritePathname;
    return NextResponse.rewrite(rewriteUrl, {
      request: { headers: requestHeaders },
    });
  }

  // Dynamic tenant SEO endpoints (/robots.txt & /sitemap.xml) on verified tenant domains
  if (
    decision.hostKind === "verified_tenant" &&
    decision.tenantContext &&
    decision.trustedHostname &&
    (pathname === "/robots.txt" || pathname === "/sitemap.xml")
  ) {
    if (pathname === "/robots.txt") {
      return new NextResponse(buildTenantRobotsTxt(decision.trustedHostname), {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    try {
      const db = await getCloudflareDb();
      const storefront = await loadTenantStorefrontById(
        db,
        decision.tenantContext.tenantId,
        decision.trustedHostname
      );
      if (storefront) {
        return new NextResponse(buildTenantSitemapXml(storefront), {
          status: 200,
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        });
      }
    } catch {
      return NextResponse.json({ error: "Storefront unavailable." }, { status: 404 });
    }
  }

  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|css|js|map)$).*)",
  ],
};
