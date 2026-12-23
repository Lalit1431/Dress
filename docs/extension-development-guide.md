# WebBharari Custom Extension Development Guide

## Overview
WebBharari separates **Standard Package Features** (`packages` / `package_features`), **Optional Reusable Extensions** (`extension_registry` / `tenant_extensions`), and **Tenant Business Data** (e.g., `custom_field_definitions`, `custom_field_values`).

All extension modules are registered statically in TypeScript code. Database records (`extension_registry`, `tenant_extensions`) never store executable JavaScript, arbitrary import paths, or dynamic template code.

---

## Architecture & Contracts
1. **Shared Types (`shared/extensions/types.ts` & `shared/extensions/contracts.ts`):**
   - `ExtensionManifest`: immutable metadata (`key`, `name`, `description`, `version`, `category`, `requiredPermissions`, `requiredFeatures`, `dependencies`, `configSchemaVersion`, `supportedCapabilities`, `storeAdminNav`, `publicCapabilities`).
   - `EffectiveExtensionAvailability`: resolved runtime state (`globalStatus`, `assigned`, `tenantEnabled`, `dependenciesSatisfied`, `configValid`, `effectiveEnabled`, `reasonCode`).
2. **Backend Registry (`backend/src/extensions/registry.ts`):**
   - `TRUSTED_MODULES` holds every registered `RegisteredExtensionModule`.
   - `detectExtensionDependencyCycles()` runs on resolution to fail closed on cycles or missing dependencies.
3. **Fail-Closed Resolution (`backend/src/extensions/resolver.ts` & `middleware.ts`):**
   - `requireTenantExtension(db, ctx, extensionKey)` enforces:
     1. Active tenant status (`TENANT_INACTIVE`)
     2. Global registry status === `"active"` (`EXTENSION_NOT_AVAILABLE`)
     3. Explicit tenant assignment (`EXTENSION_NOT_ASSIGNED`)
     4. Tenant-level enablement (`EXTENSION_DISABLED`)
     5. Dependency satisfaction (`EXTENSION_DEPENDENCY_MISSING`)
     6. Valid configuration (`EXTENSION_CONFIGURATION_INVALID`)
     7. Package feature & RBAC permission checks (`FEATURE_NOT_ENABLED` / `FORBIDDEN`)
4. **Store Admin UI Registry (`store-admin/src/extensions/registry.ts`):**
   - Maps `tabKey` (from `storeAdminNav`) to a static React component.
   - Sidebar renders extension navigation items only when `effectiveEnabled === true`.

---

## Example: Registering a New Extension (`appointment-booking`)
Below is a minimal non-production example showing how to register a future **Appointment Booking** extension cleanly without modifying core tenant routing.

### 1. Define Backend Manifest & Config Validator
```ts
// backend/src/extensions/appointments/manifest.ts
import type { RegisteredExtensionModule } from "../contracts";

export const appointmentBookingModule: RegisteredExtensionModule = {
  manifest: {
    key: "appointment-booking",
    name: "Appointment Booking",
    description: "Allow shoppers to request showroom or video-call styling appointments.",
    version: "1.0.0",
    category: "operations",
    requiredPermissions: ["store:read", "store:write"],
    requiredFeatures: [],
    dependencies: [],
    configSchemaVersion: 1,
    supportedCapabilities: ["store_admin_panel", "public_booking_form"],
    storeAdminNav: {
      tabKey: "ext:appointment-booking",
      label: "Appointments",
      labelMr: "अपॉइंटमेंट्स",
      icon: "calendar",
      order: 60,
      requiredPermission: "store:read",
    },
    publicCapabilities: ["appointment_booking"],
  },
  validateConfig(raw) {
    const slotMinutes = Number(raw.slotDurationMinutes ?? 30);
    if (!Number.isInteger(slotMinutes) || slotMinutes < 15 || slotMinutes > 180) {
      return {
        ok: false,
        normalizedConfig: {},
        errors: ["slotDurationMinutes must be an integer between 15 and 180."],
      };
    }
    return {
      ok: true,
      normalizedConfig: { slotDurationMinutes: slotMinutes },
      errors: [],
    };
  },
};
```

### 2. Register in `backend/src/extensions/registry.ts`
Add `appointmentBookingModule` to `TRUSTED_MODULES`. `syncExtensionRegistryRows(db)` automatically syncs its metadata row into `extension_registry` (defaulting `global_status` to `'available'` for new non-seeded modules).

### 3. Protect Backend Routes with `requireTenantExtension`
```ts
const extGuard = await requireTenantExtension(db, {
  tenantId: auth.tenant.id,
  tenantStatus: auth.tenant.status,
  packageId: auth.tenant.packageId,
  userPermissions: auth.permissions,
}, "appointment-booking");

if (!extGuard.ok) {
  return jsonError(extGuard.status, extGuard.message, extGuard.code);
}
```

### 4. Register Store Admin Component (`store-admin/src/extensions/registry.ts`)
Map `"ext:appointment-booking"` to your static Store Admin panel component.

---

## Security Checklist for New Extensions
- Never store or execute JS/HTML/CSS from D1 or R2.
- Always scope D1 queries by `tenant_id` from the verified session or resolved public tenant.
- Redact secret-like config keys in `scripts/lib/clone-client-core.ts` (`SECRET_CONFIG_KEY_PATTERN`).
- Record Super Admin assignment/toggle mutations via `recordAuditLog`.
