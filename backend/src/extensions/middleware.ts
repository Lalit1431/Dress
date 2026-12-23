import {
  requireStoreMember,
  requireTenantMembership,
  type AuthGuardInput,
} from "@/lib/auth/guards";
import { getPackageEntitlements } from "@/db/tenant";
import type { PackageType } from "@/types/platform";
import type { EffectiveExtensionAvailability } from "@shared/extensions/types";
import { resolveExtensionAvailability } from "./resolver";

export interface ExtensionSessionContext {
  user: {
    id: string;
    email: string;
    fullName: string;
  };
  activeTenant: {
    id: string;
    slug: string;
    businessName: string;
    packageId: string;
    status: string;
  };
  permissions: ReadonlySet<string>;
}

export type ExtensionAccessResult =
  | {
      ok: true;
      session: ExtensionSessionContext;
      extension: EffectiveExtensionAvailability;
    }
  | {
      ok: false;
      status: number;
      body: { error: string; code: string };
    };

function mapReasonToStatus(reasonCode: EffectiveExtensionAvailability["reasonCode"]): {
  status: number;
  error: string;
  code: string;
} {
  switch (reasonCode) {
    case "TENANT_INACTIVE":
      return { status: 403, error: "Tenant account is not active.", code: "TENANT_INACTIVE" };
    case "EXTENSION_NOT_AVAILABLE":
      return {
        status: 403,
        error: "This extension is currently unavailable.",
        code: "EXTENSION_NOT_AVAILABLE",
      };
    case "EXTENSION_NOT_ASSIGNED":
      return {
        status: 403,
        error: "This extension is not assigned to your store.",
        code: "EXTENSION_NOT_ASSIGNED",
      };
    case "EXTENSION_DISABLED":
      return {
        status: 403,
        error: "This extension is currently disabled for your store.",
        code: "EXTENSION_DISABLED",
      };
    case "EXTENSION_DEPENDENCY_MISSING":
      return {
        status: 403,
        error: "Required extension dependencies are not satisfied.",
        code: "EXTENSION_DEPENDENCY_MISSING",
      };
    case "EXTENSION_CONFIGURATION_INVALID":
      return {
        status: 400,
        error: "Extension configuration is invalid.",
        code: "EXTENSION_CONFIGURATION_INVALID",
      };
    case "FEATURE_NOT_ENABLED":
      return {
        status: 403,
        error: "Current package plan does not include required prerequisites for this extension.",
        code: "FEATURE_NOT_ENABLED",
      };
    case "FORBIDDEN":
    default:
      return {
        status: 403,
        error: "You do not have permission to access this extension.",
        code: "FORBIDDEN",
      };
  }
}

export async function requireExtensionAccess(
  input: AuthGuardInput,
  extensionKey: string,
  requiredPermission?: string
): Promise<ExtensionAccessResult> {
  const auth = requiredPermission
    ? await requireStoreMember(input, requiredPermission)
    : await requireTenantMembership(input);

  if (!auth.ok) {
    return {
      ok: false,
      status: auth.status,
      body: { error: auth.message, code: auth.code },
    };
  }

  const enabledFeatures = await getPackageEntitlements(
    input.db,
    auth.tenant.packageId as PackageType
  );

  const availability = await resolveExtensionAvailability(
    input.db,
    {
      tenantId: auth.tenant.id,
      tenantStatus: auth.tenant.status,
      packageId: auth.tenant.packageId,
      enabledFeatures,
      userPermissions: auth.permissions,
    },
    extensionKey
  );

  if (!availability) {
    return {
      ok: false,
      status: 404,
      body: { error: "Extension not found in registry.", code: "EXTENSION_NOT_AVAILABLE" },
    };
  }

  if (!availability.effectiveEnabled) {
    const mapped = mapReasonToStatus(availability.reasonCode);
    return {
      ok: false,
      status: mapped.status,
      body: { error: mapped.error, code: mapped.code },
    };
  }

  return {
    ok: true,
    session: {
      user: {
        id: auth.user.id,
        email: auth.user.email,
        fullName: auth.user.fullName,
      },
      activeTenant: {
        id: auth.tenant.id,
        slug: auth.tenant.slug,
        businessName: auth.tenant.businessName,
        packageId: auth.tenant.packageId,
        status: auth.tenant.status,
      },
      permissions: auth.permissions,
    },
    extension: availability,
  };
}
