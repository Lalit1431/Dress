import { runWithWorkerContext } from "@/utils/worker-context";
import { toNextRequest, type NextRequest } from "@/utils/next-server-shim";

import * as authForgotPassword from "./api/auth/forgot-password/route";
import * as authLogin from "./api/auth/login/route";
import * as authLogout from "./api/auth/logout/route";
import * as authMfaEnroll from "./api/auth/mfa/enroll/route";
import * as authMfaVerify from "./api/auth/mfa/verify/route";
import * as authResetPassword from "./api/auth/reset-password/route";
import * as authSelectStore from "./api/auth/select-store/route";

import * as mediaObject from "./api/media/object/route";
import * as mediaUpload from "./api/media/upload/route";
import * as mediaUploadUrl from "./api/media/upload-url/route";
import * as publicMedia from "./api/public/media/route";

import * as storeAdminCategories from "./api/store-admin/categories/route";
import * as storeAdminCategoryById from "./api/store-admin/categories/[id]/route";
import * as storeAdminContext from "./api/store-admin/context/route";
import * as storeAdminCustomization from "./api/store-admin/customization/route";
import * as storeAdminInventory from "./api/store-admin/inventory/route";
import * as storeAdminProducts from "./api/store-admin/products/route";
import * as storeAdminProductById from "./api/store-admin/products/[id]/route";
import * as storeAdminStaff from "./api/store-admin/staff/route";
import * as storeAdminStaffById from "./api/store-admin/staff/[id]/route";

import * as superAdminAuditLogs from "./api/super-admin/audit-logs/route";
import * as superAdminChangeRequests from "./api/super-admin/change-requests/route";
import * as superAdminChangeRequestById from "./api/super-admin/change-requests/[id]/route";
import * as superAdminChangeRequestCommits from "./api/super-admin/change-requests/[id]/commits/route";
import * as superAdminContext from "./api/super-admin/context/route";
import * as superAdminDeployments from "./api/super-admin/deployments/route";
import * as superAdminDomains from "./api/super-admin/domains/route";
import * as superAdminDomainById from "./api/super-admin/domains/[id]/route";
import * as superAdminMemberships from "./api/super-admin/memberships/route";
import * as superAdminOperations from "./api/super-admin/operations/route";
import * as superAdminOverview from "./api/super-admin/overview/route";
import * as superAdminPackages from "./api/super-admin/packages/route";
import * as superAdminSettings from "./api/super-admin/settings/route";
import * as superAdminSubscriptions from "./api/super-admin/subscriptions/route";
import * as superAdminTemplates from "./api/super-admin/templates/route";
import * as superAdminTenants from "./api/super-admin/tenants/route";
import * as superAdminTenantsOnboard from "./api/super-admin/tenants/onboard/route";
import * as superAdminTenantById from "./api/super-admin/tenants/[id]/route";
import * as superAdminTenantDocuments from "./api/super-admin/tenants/[id]/documents/route";
import * as superAdminTenantDocumentById from "./api/super-admin/tenants/[id]/documents/[docId]/route";
import * as superAdminTenantRequirements from "./api/super-admin/tenants/[id]/requirements/route";
import * as superAdminTenantTemplate from "./api/super-admin/tenants/[id]/template/route";
import * as superAdminTenantWorkspace from "./api/super-admin/tenants/[id]/workspace/route";
import * as superAdminUsers from "./api/super-admin/users/route";
import * as superAdminUserById from "./api/super-admin/users/[id]/route";

type RouteContext<T extends Record<string, string> = Record<string, string>> = {
  params: Promise<T>;
};

type RouteHandler = (
  request: NextRequest,
  context?: RouteContext<Record<string, string>>
) => Promise<Response>;

type RouteModule = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", RouteHandler>>;

const STATIC_ROUTES: Record<string, RouteModule> = {
  "/api/auth/forgot-password": authForgotPassword as RouteModule,
  "/api/auth/login": authLogin as RouteModule,
  "/api/auth/logout": authLogout as RouteModule,
  "/api/auth/mfa/enroll": authMfaEnroll as RouteModule,
  "/api/auth/mfa/verify": authMfaVerify as RouteModule,
  "/api/auth/reset-password": authResetPassword as RouteModule,
  "/api/auth/select-store": authSelectStore as RouteModule,
  "/api/media/object": mediaObject as RouteModule,
  "/api/media/upload": mediaUpload as RouteModule,
  "/api/media/upload-url": mediaUploadUrl as RouteModule,
  "/api/public/media": publicMedia as RouteModule,
  "/api/store-admin/categories": storeAdminCategories as RouteModule,
  "/api/store-admin/context": storeAdminContext as RouteModule,
  "/api/store-admin/customization": storeAdminCustomization as RouteModule,
  "/api/store-admin/inventory": storeAdminInventory as RouteModule,
  "/api/store-admin/products": storeAdminProducts as RouteModule,
  "/api/store-admin/staff": storeAdminStaff as RouteModule,
  "/api/super-admin/audit-logs": superAdminAuditLogs as RouteModule,
  "/api/super-admin/change-requests": superAdminChangeRequests as RouteModule,
  "/api/super-admin/context": superAdminContext as RouteModule,
  "/api/super-admin/deployments": superAdminDeployments as RouteModule,
  "/api/super-admin/domains": superAdminDomains as RouteModule,
  "/api/super-admin/memberships": superAdminMemberships as RouteModule,
  "/api/super-admin/operations": superAdminOperations as RouteModule,
  "/api/super-admin/overview": superAdminOverview as RouteModule,
  "/api/super-admin/packages": superAdminPackages as RouteModule,
  "/api/super-admin/settings": superAdminSettings as RouteModule,
  "/api/super-admin/subscriptions": superAdminSubscriptions as RouteModule,
  "/api/super-admin/templates": superAdminTemplates as RouteModule,
  "/api/super-admin/tenants": superAdminTenants as RouteModule,
  "/api/super-admin/tenants/onboard": superAdminTenantsOnboard as RouteModule,
  "/api/super-admin/users": superAdminUsers as RouteModule,
};

interface DynamicRouteEntry {
  pattern: RegExp;
  paramNames: string[];
  mod: RouteModule;
}

const DYNAMIC_ROUTES: DynamicRouteEntry[] = [
  {
    pattern: /^\/api\/store-admin\/categories\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminCategoryById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/products\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminProductById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/staff\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminStaffById as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/change-requests\/([^/]+)\/commits$/,
    paramNames: ["id"],
    mod: superAdminChangeRequestCommits as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/change-requests\/([^/]+)$/,
    paramNames: ["id"],
    mod: superAdminChangeRequestById as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/domains\/([^/]+)$/,
    paramNames: ["id"],
    mod: superAdminDomainById as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/documents\/([^/]+)$/,
    paramNames: ["id", "docId"],
    mod: superAdminTenantDocumentById as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/documents$/,
    paramNames: ["id"],
    mod: superAdminTenantDocuments as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/requirements$/,
    paramNames: ["id"],
    mod: superAdminTenantRequirements as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/template$/,
    paramNames: ["id"],
    mod: superAdminTenantTemplate as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/workspace$/,
    paramNames: ["id"],
    mod: superAdminTenantWorkspace as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)$/,
    paramNames: ["id"],
    mod: superAdminTenantById as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/users\/([^/]+)$/,
    paramNames: ["id"],
    mod: superAdminUserById as RouteModule,
  },
];

function isAllowedOrigin(origin: string, env: Record<string, unknown>): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost") ||
      host === "webbharari.in" ||
      host.endsWith(".webbharari.in")
    ) {
      return true;
    }
    const extra =
      typeof env.ALLOWED_ORIGINS === "string"
        ? env.ALLOWED_ORIGINS.split(",").map((s) => s.trim().toLowerCase())
        : [];
    return extra.includes(origin.toLowerCase());
  } catch {
    return false;
  }
}

function applyCorsHeaders(
  response: Response,
  request: Request,
  env: Record<string, unknown>
): Response {
  const origin = request.headers.get("origin");
  if (!origin || !isAllowedOrigin(origin, env)) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-CSRF-Token, X-Requested-With"
  );
  headers.set("Vary", "Origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(
    request: Request,
    env: Record<string, unknown>,
    _ctx: ExecutionContext
  ): Promise<Response> {
    if (request.method === "OPTIONS") {
      return applyCorsHeaders(new Response(null, { status: 204 }), request, env);
    }

    const url = new URL(request.url);
    if (url.pathname === "/health" || url.pathname === "/api/health") {
      return applyCorsHeaders(
        Response.json({ ok: true, service: "webbharari-api" }),
        request,
        env
      );
    }

    const response = await runWithWorkerContext({ env, request }, async () => {
      const nextReq = toNextRequest(request);
      const method = request.method.toUpperCase() as keyof RouteModule;

      const staticMod = STATIC_ROUTES[url.pathname];
      if (staticMod) {
        const handler = staticMod[method];
        if (!handler) {
          return Response.json({ error: "Method Not Allowed" }, { status: 405 });
        }
        return handler(nextReq);
      }

      for (const entry of DYNAMIC_ROUTES) {
        const match = url.pathname.match(entry.pattern);
        if (match) {
          const handler = entry.mod[method];
          if (!handler) {
            return Response.json({ error: "Method Not Allowed" }, { status: 405 });
          }
          const params: Record<string, string> = {};
          entry.paramNames.forEach((name, idx) => {
            params[name] = decodeURIComponent(match[idx + 1] ?? "");
          });
          return handler(nextReq, { params: Promise.resolve(params) });
        }
      }

      return Response.json({ error: "Not Found" }, { status: 404 });
    });

    return applyCorsHeaders(response, request, env);
  },
};

export default worker;
