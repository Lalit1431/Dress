import { runWithWorkerContext } from "@/utils/worker-context";
import { toNextRequest, type NextRequest } from "@/utils/next-server-shim";
import { getCloudflareDb } from "@/db";
import { isTrustedTenantOrigin } from "@/services/storefront/customer-auth";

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
import * as v1StorefrontBusiness from "./api/v1/storefront/[tenant]/business/route";
import * as v1StorefrontCategories from "./api/v1/storefront/[tenant]/categories/route";
import * as v1StorefrontProducts from "./api/v1/storefront/[tenant]/products/route";
import * as v1StorefrontProductBySlug from "./api/v1/storefront/[tenant]/products/[slug]/route";
import * as v1StorefrontExtensions from "./api/v1/storefront/[tenant]/extensions/route";
import * as v1StorefrontAuthRegister from "./api/v1/storefront/[tenant]/auth/register/route";
import * as v1StorefrontAuthLogin from "./api/v1/storefront/[tenant]/auth/login/route";
import * as v1StorefrontAuthLogout from "./api/v1/storefront/[tenant]/auth/logout/route";
import * as v1StorefrontAuthSession from "./api/v1/storefront/[tenant]/auth/session/route";
import * as v1StorefrontAuthForgotPassword from "./api/v1/storefront/[tenant]/auth/forgot-password/route";
import * as v1StorefrontAuthResetPassword from "./api/v1/storefront/[tenant]/auth/reset-password/route";
import * as v1StorefrontAccountProfile from "./api/v1/storefront/[tenant]/account/profile/route";
import * as v1StorefrontAccountOrders from "./api/v1/storefront/[tenant]/account/orders/route";
import * as v1StorefrontAccountFiles from "./api/v1/storefront/[tenant]/account/files/route";
import * as v1StorefrontAccountFileDownload from "./api/v1/storefront/[tenant]/account/files/[id]/download/route";
import * as v1StorefrontAccountFilesUploadUrl from "./api/v1/storefront/[tenant]/account/files/upload-url/route";
import * as v1StorefrontAccountFilesUpload from "./api/v1/storefront/[tenant]/account/files/upload/route";
import * as v1StorefrontPaymentsConfig from "./api/v1/storefront/[tenant]/payments/config/route";
import * as v1StorefrontCheckoutQuote from "./api/v1/storefront/[tenant]/checkout/quote/route";
import * as v1StorefrontCheckoutOrders from "./api/v1/storefront/[tenant]/checkout/orders/route";
import * as v1StorefrontCheckoutOrderByNum from "./api/v1/storefront/[tenant]/checkout/orders/[orderNumber]/route";
import * as v1StorefrontCheckoutOrderVerify from "./api/v1/storefront/[tenant]/checkout/orders/[orderNumber]/verify/route";
import * as v1StorefrontCheckoutOrderRetry from "./api/v1/storefront/[tenant]/checkout/orders/[orderNumber]/retry/route";
import * as v1StorefrontCheckoutOrderCancel from "./api/v1/storefront/[tenant]/checkout/orders/[orderNumber]/cancel/route";
import * as webhooksRazorpay from "./api/webhooks/razorpay/[endpointId]/route";

import * as storeAdminCategories from "./api/store-admin/categories/route";
import * as storeAdminCategoryById from "./api/store-admin/categories/[id]/route";
import * as storeAdminContext from "./api/store-admin/context/route";
import * as storeAdminCustomers from "./api/store-admin/customers/route";
import * as storeAdminCustomerById from "./api/store-admin/customers/[id]/route";
import * as storeAdminOrders from "./api/store-admin/orders/route";
import * as storeAdminOrderById from "./api/store-admin/orders/[id]/route";
import * as storeAdminOrderFulfillment from "./api/store-admin/orders/[id]/fulfillment/route";
import * as storeAdminOrderReconcile from "./api/store-admin/orders/[id]/reconcile/route";
import * as storeAdminPayments from "./api/store-admin/payments/route";
import * as storeAdminPaymentsConfig from "./api/store-admin/payments/config/route";
import * as storeAdminPaymentsConfigTest from "./api/store-admin/payments/config/test/route";
import * as storeAdminPaymentRefund from "./api/store-admin/payments/[id]/refund/route";
import * as storeAdminSalesSummary from "./api/store-admin/sales/summary/route";
import * as storeAdminCustomization from "./api/store-admin/customization/route";
import * as storeAdminInventory from "./api/store-admin/inventory/route";
import * as storeAdminProducts from "./api/store-admin/products/route";
import * as storeAdminProductsBulkImport from "./api/store-admin/products/bulk-import/route";
import * as storeAdminProductsBulkImportVariants from "./api/store-admin/products/bulk-import-variants/route";
import * as storeAdminProductsBulkValidate from "./api/store-admin/products/bulk-validate/route";
import * as storeAdminProductById from "./api/store-admin/products/[id]/route";
import * as storeAdminStaff from "./api/store-admin/staff/route";
import * as storeAdminStaffById from "./api/store-admin/staff/[id]/route";
import * as storeAdminExtensions from "./api/store-admin/extensions/route";
import * as storeAdminExtensionSettings from "./api/store-admin/extensions/[key]/settings/route";
import * as storeAdminCustomFields from "./api/store-admin/extensions/custom-fields/route";
import * as storeAdminCustomFieldById from "./api/store-admin/extensions/custom-fields/[id]/route";
import * as storeAdminMediaFolders from "./api/store-admin/media/folders/route";
import * as storeAdminMediaFiles from "./api/store-admin/media/files/route";
import * as storeAdminMediaFileById from "./api/store-admin/media/files/[id]/route";
import * as storeAdminMediaFileDownload from "./api/store-admin/media/files/[id]/download/route";
import * as storeAdminMediaUploadUrl from "./api/store-admin/media/upload-url/route";
import * as storeAdminMediaUpload from "./api/store-admin/media/upload/route";
import * as storeAdminMediaCleanup from "./api/store-admin/media/cleanup/route";
import * as superAdminStorage from "./api/super-admin/storage/route";

import * as superAdminAuditLogs from "./api/super-admin/audit-logs/route";
import * as superAdminContext from "./api/super-admin/context/route";
import * as superAdminDomains from "./api/super-admin/domains/route";
import * as superAdminDomainById from "./api/super-admin/domains/[id]/route";
import * as superAdminMediaReconcile from "./api/super-admin/media/reconcile/route";
import * as superAdminMemberships from "./api/super-admin/memberships/route";
import * as superAdminOperations from "./api/super-admin/operations/route";
import * as superAdminOverview from "./api/super-admin/overview/route";
import * as superAdminPackages from "./api/super-admin/packages/route";
import * as superAdminSettings from "./api/super-admin/settings/route";
import * as superAdminSubscriptions from "./api/super-admin/subscriptions/route";
import * as superAdminTenants from "./api/super-admin/tenants/route";
import * as superAdminTenantsOnboard from "./api/super-admin/tenants/onboard/route";
import * as superAdminTenantById from "./api/super-admin/tenants/[id]/route";
import * as superAdminUsers from "./api/super-admin/users/route";
import * as superAdminUserById from "./api/super-admin/users/[id]/route";
import * as superAdminExtensions from "./api/super-admin/extensions/route";
import * as superAdminExtensionByKey from "./api/super-admin/extensions/[key]/route";
import * as superAdminExtensionAudit from "./api/super-admin/extensions/[key]/audit/route";
import * as superAdminTenantExtensions from "./api/super-admin/tenants/[id]/extensions/route";
import * as superAdminTenantExtensionByKey from "./api/super-admin/tenants/[id]/extensions/[key]/route";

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
  "/api/store-admin/customers": storeAdminCustomers as RouteModule,
  "/api/store-admin/orders": storeAdminOrders as RouteModule,
  "/api/store-admin/payments": storeAdminPayments as RouteModule,
  "/api/store-admin/payments/config": storeAdminPaymentsConfig as RouteModule,
  "/api/store-admin/payments/config/test": storeAdminPaymentsConfigTest as RouteModule,
  "/api/store-admin/sales/summary": storeAdminSalesSummary as RouteModule,
  "/api/store-admin/customization": storeAdminCustomization as RouteModule,
  "/api/store-admin/inventory": storeAdminInventory as RouteModule,
  "/api/store-admin/products": storeAdminProducts as RouteModule,
  "/api/store-admin/products/bulk-import": storeAdminProductsBulkImport as RouteModule,
  "/api/store-admin/products/bulk-import-variants": storeAdminProductsBulkImportVariants as RouteModule,
  "/api/store-admin/products/bulk-validate": storeAdminProductsBulkValidate as RouteModule,
  "/api/store-admin/staff": storeAdminStaff as RouteModule,
  "/api/store-admin/extensions": storeAdminExtensions as RouteModule,
  "/api/store-admin/extensions/custom-fields": storeAdminCustomFields as RouteModule,
  "/api/store-admin/media/folders": storeAdminMediaFolders as RouteModule,
  "/api/store-admin/media/files": storeAdminMediaFiles as RouteModule,
  "/api/store-admin/media/upload-url": storeAdminMediaUploadUrl as RouteModule,
  "/api/store-admin/media/upload": storeAdminMediaUpload as RouteModule,
  "/api/store-admin/media/cleanup": storeAdminMediaCleanup as RouteModule,
  "/api/super-admin/audit-logs": superAdminAuditLogs as RouteModule,
  "/api/super-admin/context": superAdminContext as RouteModule,
  "/api/super-admin/domains": superAdminDomains as RouteModule,
  "/api/super-admin/media/reconcile": superAdminMediaReconcile as RouteModule,
  "/api/super-admin/storage": superAdminStorage as RouteModule,
  "/api/super-admin/memberships": superAdminMemberships as RouteModule,
  "/api/super-admin/operations": superAdminOperations as RouteModule,
  "/api/super-admin/overview": superAdminOverview as RouteModule,
  "/api/super-admin/packages": superAdminPackages as RouteModule,
  "/api/super-admin/settings": superAdminSettings as RouteModule,
  "/api/super-admin/subscriptions": superAdminSubscriptions as RouteModule,
  "/api/super-admin/tenants": superAdminTenants as RouteModule,
  "/api/super-admin/tenants/onboard": superAdminTenantsOnboard as RouteModule,
  "/api/super-admin/users": superAdminUsers as RouteModule,
  "/api/super-admin/extensions": superAdminExtensions as RouteModule,
};

interface DynamicRouteEntry {
  pattern: RegExp;
  paramNames: string[];
  mod: RouteModule;
}

const DYNAMIC_ROUTES: DynamicRouteEntry[] = [
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/business$/,
    paramNames: ["tenant"],
    mod: v1StorefrontBusiness as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/categories$/,
    paramNames: ["tenant"],
    mod: v1StorefrontCategories as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/products$/,
    paramNames: ["tenant"],
    mod: v1StorefrontProducts as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/products\/([^/]+)$/,
    paramNames: ["tenant", "slug"],
    mod: v1StorefrontProductBySlug as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/extensions$/,
    paramNames: ["tenant"],
    mod: v1StorefrontExtensions as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/files$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAccountFiles as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/files\/upload-url$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAccountFilesUploadUrl as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/files\/upload$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAccountFilesUpload as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/files\/([^/]+)\/download$/,
    paramNames: ["tenant", "id"],
    mod: v1StorefrontAccountFileDownload as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/register$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthRegister as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/login$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthLogin as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/logout$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthLogout as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/session$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthSession as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/forgot-password$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthForgotPassword as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/auth\/reset-password$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAuthResetPassword as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/profile$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAccountProfile as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/account\/orders$/,
    paramNames: ["tenant"],
    mod: v1StorefrontAccountOrders as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/payments\/config$/,
    paramNames: ["tenant"],
    mod: v1StorefrontPaymentsConfig as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/quote$/,
    paramNames: ["tenant"],
    mod: v1StorefrontCheckoutQuote as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/orders$/,
    paramNames: ["tenant"],
    mod: v1StorefrontCheckoutOrders as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/orders\/([^/]+)$/,
    paramNames: ["tenant", "orderNumber"],
    mod: v1StorefrontCheckoutOrderByNum as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/orders\/([^/]+)\/verify$/,
    paramNames: ["tenant", "orderNumber"],
    mod: v1StorefrontCheckoutOrderVerify as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/orders\/([^/]+)\/retry$/,
    paramNames: ["tenant", "orderNumber"],
    mod: v1StorefrontCheckoutOrderRetry as RouteModule,
  },
  {
    pattern: /^\/api\/v1\/storefront\/([^/]+)\/checkout\/orders\/([^/]+)\/cancel$/,
    paramNames: ["tenant", "orderNumber"],
    mod: v1StorefrontCheckoutOrderCancel as RouteModule,
  },
  {
    pattern: /^\/api\/webhooks\/razorpay\/([^/]+)$/,
    paramNames: ["endpointId"],
    mod: webhooksRazorpay as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/orders\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminOrderById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/orders\/([^/]+)\/fulfillment$/,
    paramNames: ["id"],
    mod: storeAdminOrderFulfillment as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/orders\/([^/]+)\/reconcile$/,
    paramNames: ["id"],
    mod: storeAdminOrderReconcile as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/payments\/([^/]+)\/refund$/,
    paramNames: ["id"],
    mod: storeAdminPaymentRefund as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/categories\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminCategoryById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/customers\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminCustomerById as RouteModule,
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
    pattern: /^\/api\/store-admin\/extensions\/custom-fields\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminCustomFieldById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/media\/files\/([^/]+)\/download$/,
    paramNames: ["id"],
    mod: storeAdminMediaFileDownload as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/media\/files\/([^/]+)$/,
    paramNames: ["id"],
    mod: storeAdminMediaFileById as RouteModule,
  },
  {
    pattern: /^\/api\/store-admin\/extensions\/([^/]+)\/settings$/,
    paramNames: ["key"],
    mod: storeAdminExtensionSettings as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/extensions\/([^/]+)\/audit$/,
    paramNames: ["key"],
    mod: superAdminExtensionAudit as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/extensions\/([^/]+)$/,
    paramNames: ["key"],
    mod: superAdminExtensionByKey as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/extensions\/([^/]+)$/,
    paramNames: ["id", "key"],
    mod: superAdminTenantExtensionByKey as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/tenants\/([^/]+)\/extensions$/,
    paramNames: ["id"],
    mod: superAdminTenantExtensions as RouteModule,
  },
  {
    pattern: /^\/api\/super-admin\/domains\/([^/]+)$/,
    paramNames: ["id"],
    mod: superAdminDomainById as RouteModule,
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

async function isAllowedOriginForRequest(
  origin: string,
  request: Request,
  env: Record<string, unknown>
): Promise<boolean> {
  if (isAllowedOrigin(origin, env)) return true;
  try {
    const pathname = new URL(request.url).pathname;
    const match = pathname.match(/^\/api\/v1\/storefront\/([^/]+)\/(?:auth|account|checkout|payments)\//);
    if (!match) return false;
    const tenantSlug = decodeURIComponent(match[1] ?? "");
    if (!tenantSlug) return false;
    return await runWithWorkerContext({ env, request }, async () => {
      const db = await getCloudflareDb();
      return isTrustedTenantOrigin(db, tenantSlug, origin);
    });
  } catch {
    return false;
  }
}

function applyCorsHeaders(
  response: Response,
  request: Request,
  env: Record<string, unknown>,
  allowDynamicTenantOrigin = false
): Response {
  const origin = request.headers.get("origin");
  if (!origin || (!allowDynamicTenantOrigin && !isAllowedOrigin(origin, env))) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-CSRF-Token, X-Requested-With, X-Tenant-Slug"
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
    const reqOrigin = request.headers.get("origin");
    const allowOrigin = reqOrigin
      ? await isAllowedOriginForRequest(reqOrigin, request, env)
      : false;

    if (request.method === "OPTIONS") {
      return applyCorsHeaders(new Response(null, { status: 204 }), request, env, allowOrigin);
    }

    const url = new URL(request.url);
    if (url.pathname === "/health" || url.pathname === "/api/health") {
      return applyCorsHeaders(
        Response.json({ ok: true, service: "webbharari-api" }),
        request,
        env,
        allowOrigin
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

    return applyCorsHeaders(response, request, env, allowOrigin);
  },
};

export default worker;
