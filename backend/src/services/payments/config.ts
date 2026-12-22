import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { packageFeatures, subscriptions, tenantPaymentConfigs, tenants } from "@/db/schema";
import { generateSecureToken } from "@/lib/auth/crypto";
import { requireStoreMember, type AuthGuardInput } from "@/lib/auth/guards";
import { recordAuditLog } from "@/lib/auth/session";
import { getWorkerContext } from "@/utils/worker-context";
import {
  maskSecretValue,
  type MaskedPaymentGatewayConfig,
  type PaymentConnectionStatus,
  type PaymentMode,
  type PublicPaymentAvailability,
  type SuperAdminPaymentStatusSummary,
} from "@shared/contracts/payments";
import {
  decryptPaymentSecret,
  encryptPaymentSecret,
  getRazorpayClient,
  isPaymentEncryptionConfigured,
  validateRazorpayKeyIdFormat,
  type RazorpayApiClient,
  type RazorpayCredentials,
} from "./razorpay";

export interface PaymentServiceResult {
  status: number;
  body: Record<string, unknown>;
}

function buildWebhookUrl(endpointId: string, requestUrl?: string): string {
  const workerEnv = (getWorkerContext()?.env ?? {}) as Record<string, unknown>;
  const configuredApi =
    (typeof workerEnv.PUBLIC_API_ORIGIN === "string" && workerEnv.PUBLIC_API_ORIGIN.trim()) ||
    (process.env.PUBLIC_API_ORIGIN ?? "").trim();
  let base = configuredApi.replace(/\/+$/, "");
  if (!base && requestUrl) {
    try {
      const u = new URL(requestUrl);
      base = `${u.protocol}//${u.host}`;
    } catch {
      base = "https://api.webbharari.in";
    }
  }
  if (!base) base = "https://api.webbharari.in";
  return `${base}/api/webhooks/razorpay/${encodeURIComponent(endpointId)}`;
}

export async function isTenantPaymentEligible(
  db: AppDatabase,
  packageId: string
): Promise<boolean> {
  const rows = await db
    .select({ featureKey: packageFeatures.featureKey, enabled: packageFeatures.enabled })
    .from(packageFeatures)
    .where(eq(packageFeatures.packageId, packageId));
  const enabled = new Set(rows.filter((r) => r.enabled).map((r) => r.featureKey));
  return enabled.has("paymentGateway") && enabled.has("orderManagement");
}

function toMaskedConfig(
  row: typeof tenantPaymentConfigs.$inferSelect | undefined,
  eligible: boolean,
  requestUrl?: string
): MaskedPaymentGatewayConfig {
  if (!row) {
    return {
      eligible,
      provider: "razorpay",
      enabled: false,
      mode: "test",
      keyId: "",
      keySecretConfigured: false,
      keySecretMasked: "",
      webhookSecretConfigured: false,
      webhookSecretMasked: "",
      webhookEndpointId: null,
      webhookUrl: null,
      connectionStatus: "not_configured",
      lastVerifiedAt: null,
      lastError: null,
      updatedAt: null,
    };
  }
  return {
    eligible,
    provider: "razorpay",
    enabled: Boolean(row.isEnabled),
    mode: row.mode === "live" ? "live" : "test",
    keyId: row.keyId ?? "",
    keySecretConfigured: Boolean(row.keySecretEncrypted),
    keySecretMasked: row.keySecretMasked ?? "",
    webhookSecretConfigured: Boolean(row.webhookSecretEncrypted),
    webhookSecretMasked: row.webhookSecretMasked ?? "",
    webhookEndpointId: row.webhookEndpointId,
    webhookUrl: buildWebhookUrl(row.webhookEndpointId, requestUrl),
    connectionStatus: (row.connectionStatus || "not_configured") as PaymentConnectionStatus,
    lastVerifiedAt: row.lastVerifiedAt ?? null,
    lastError: row.lastError ?? null,
    updatedAt: row.updatedAt ?? null,
  };
}

/**
 * Internal helper — loads decrypted tenant Razorpay credentials for server-side API calls ONLY.
 * Never return the output of this function to clients.
 */
export async function loadTenantRazorpayCredentials(
  db: AppDatabase,
  tenantId: string,
  options?: { requireEnabled?: boolean; encryptionKey?: string }
): Promise<
  | {
      ok: true;
      config: typeof tenantPaymentConfigs.$inferSelect;
      creds: RazorpayCredentials;
      webhookSecret: string | null;
    }
  | { ok: false; code: string; error: string; status: number }
> {
  const rows = await db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, tenantId))
    .limit(1);
  const cfg = rows[0];
  if (!cfg || !cfg.keyId || !cfg.keySecretEncrypted) {
    return {
      ok: false,
      status: 503,
      code: "GATEWAY_NOT_CONFIGURED",
      error: "Online payment gateway is not configured for this store.",
    };
  }
  if (options?.requireEnabled !== false && !cfg.isEnabled) {
    return {
      ok: false,
      status: 503,
      code: "GATEWAY_DISABLED",
      error: "Online payments are currently disabled for this store.",
    };
  }
  if (!isPaymentEncryptionConfigured(options?.encryptionKey)) {
    return {
      ok: false,
      status: 503,
      code: "ENCRYPTION_KEY_MISSING",
      error: "Payment credential encryption key is not configured on the server.",
    };
  }
  try {
    const keySecret = await decryptPaymentSecret(cfg.keySecretEncrypted, options?.encryptionKey);
    const webhookSecret = cfg.webhookSecretEncrypted
      ? await decryptPaymentSecret(cfg.webhookSecretEncrypted, options?.encryptionKey)
      : null;
    return {
      ok: true,
      config: cfg,
      creds: { keyId: cfg.keyId, keySecret },
      webhookSecret,
    };
  } catch {
    return {
      ok: false,
      status: 500,
      code: "CREDENTIAL_DECRYPT_FAILED",
      error: "Unable to read encrypted payment credentials. Please rotate keys.",
    };
  }
}

export async function getPublicPaymentAvailability(
  db: AppDatabase,
  tenantSlug: string
): Promise<PaymentServiceResult> {
  const slug = tenantSlug.trim().toLowerCase();
  const rows = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
  const tenant = rows[0];
  if (!tenant || tenant.status !== "active") {
    return {
      status: 404,
      body: { error: "Storefront not found.", code: "TENANT_NOT_FOUND" },
    };
  }
  const subRows = await db
    .select({ status: subscriptions.status })
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenant.id))
    .limit(1);
  if (subRows[0]?.status === "cancelled") {
    return {
      status: 200,
      body: { ok: true, available: false, provider: "razorpay", mode: null, keyId: null } satisfies { ok: true } & PublicPaymentAvailability,
    };
  }
  if (tenant.businessMode === "catalogue_only") {
    return {
      status: 200,
      body: { ok: true, available: false, provider: "razorpay", mode: null, keyId: null } satisfies { ok: true } & PublicPaymentAvailability,
    };
  }
  const eligible = await isTenantPaymentEligible(db, tenant.packageId);
  if (!eligible) {
    return {
      status: 200,
      body: { ok: true, available: false, provider: "razorpay", mode: null, keyId: null } satisfies { ok: true } & PublicPaymentAvailability,
    };
  }
  const cfgRows = await db
    .select({
      isEnabled: tenantPaymentConfigs.isEnabled,
      mode: tenantPaymentConfigs.mode,
      keyId: tenantPaymentConfigs.keyId,
      keySecretEncrypted: tenantPaymentConfigs.keySecretEncrypted,
    })
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, tenant.id))
    .limit(1);
  const cfg = cfgRows[0];
  const ready = Boolean(cfg && cfg.isEnabled && cfg.keyId && cfg.keySecretEncrypted);
  return {
    status: 200,
    body: {
      ok: true,
      available: ready,
      provider: "razorpay",
      mode: ready ? (cfg!.mode === "live" ? "live" : "test") : null,
      keyId: ready ? cfg!.keyId : null,
    },
  };
}

export async function getStoreAdminPaymentConfig(
  guardInput: AuthGuardInput
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:settings:read");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const eligible = await isTenantPaymentEligible(guardInput.db, member.tenant.packageId);
  const rows = await guardInput.db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, member.tenant.id))
    .limit(1);

  return {
    status: 200,
    body: {
      ok: true,
      config: toMaskedConfig(rows[0], eligible, guardInput.requestUrl),
      encryptionConfigured: isPaymentEncryptionConfigured(),
    },
  };
}

export async function saveStoreAdminPaymentConfig(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>,
  explicitEncryptionKey?: string
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:settings:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  if (member.membership.roleId !== "store_owner") {
    return {
      status: 403,
      body: {
        error: "Only the Store Owner can modify payment gateway credentials.",
        code: "OWNER_REQUIRED",
      },
    };
  }
  const eligible = await isTenantPaymentEligible(guardInput.db, member.tenant.packageId);
  if (!eligible) {
    return {
      status: 403,
      body: {
        error: "Razorpay Payment Gateway requires the Premium package.",
        code: "FEATURE_NOT_ENABLED",
      },
    };
  }
  if (!isPaymentEncryptionConfigured(explicitEncryptionKey)) {
    return {
      status: 503,
      body: {
        error: "Server PAYMENT_ENCRYPTION_KEY is not configured. Refusing to store secrets unencrypted.",
        code: "ENCRYPTION_KEY_MISSING",
      },
    };
  }

  const mode: PaymentMode = payload.mode === "live" ? "live" : "test";
  const keyId = typeof payload.keyId === "string" ? payload.keyId.trim() : "";
  const rawKeySecret = typeof payload.keySecret === "string" ? payload.keySecret.trim() : "";
  const rawWebhookSecret =
    typeof payload.webhookSecret === "string" ? payload.webhookSecret.trim() : "";
  const wantsEnabled = payload.enabled === true;

  const existingRows = await guardInput.db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, member.tenant.id))
    .limit(1);
  const existing = existingRows[0];

  if (keyId) {
    const keyErr = validateRazorpayKeyIdFormat(keyId, mode);
    if (keyErr) {
      return { status: 400, body: { error: keyErr, code: "INVALID_KEY_ID" } };
    }
  } else if (wantsEnabled) {
    return {
      status: 400,
      body: { error: "Razorpay Key ID is required to enable payments.", code: "INVALID_KEY_ID" },
    };
  }

  const nextKeySecretEncrypted = rawKeySecret
    ? await encryptPaymentSecret(rawKeySecret, explicitEncryptionKey)
    : existing?.keySecretEncrypted ?? null;
  const nextKeySecretMasked = rawKeySecret
    ? maskSecretValue(rawKeySecret)
    : existing?.keySecretMasked ?? "";

  const nextWebhookSecretEncrypted = rawWebhookSecret
    ? await encryptPaymentSecret(rawWebhookSecret, explicitEncryptionKey)
    : existing?.webhookSecretEncrypted ?? null;
  const nextWebhookSecretMasked = rawWebhookSecret
    ? maskSecretValue(rawWebhookSecret)
    : existing?.webhookSecretMasked ?? "";

  if (wantsEnabled && (!keyId || !nextKeySecretEncrypted)) {
    return {
      status: 400,
      body: {
        error: "Both Key ID and Key Secret are required before enabling Razorpay.",
        code: "MISSING_CREDENTIALS",
      },
    };
  }

  const nowIso = new Date().toISOString();
  const credentialsChanged =
    !existing ||
    existing.keyId !== keyId ||
    existing.mode !== mode ||
    Boolean(rawKeySecret);
  const connectionStatus: PaymentConnectionStatus =
    keyId && nextKeySecretEncrypted
      ? credentialsChanged
        ? "configured"
        : ((existing?.connectionStatus as PaymentConnectionStatus) || "configured")
      : "not_configured";

  if (existing) {
    await guardInput.db
      .update(tenantPaymentConfigs)
      .set({
        mode,
        isEnabled: wantsEnabled,
        keyId,
        keySecretEncrypted: nextKeySecretEncrypted,
        keySecretMasked: nextKeySecretMasked,
        webhookSecretEncrypted: nextWebhookSecretEncrypted,
        webhookSecretMasked: nextWebhookSecretMasked,
        connectionStatus,
        lastVerifiedAt: credentialsChanged ? null : existing.lastVerifiedAt,
        lastError: credentialsChanged ? null : existing.lastError,
        updatedByUserId: member.user.id,
        updatedAt: nowIso,
      })
      .where(and(eq(tenantPaymentConfigs.id, existing.id), eq(tenantPaymentConfigs.tenantId, member.tenant.id)));
  } else {
    const endpointId = `wh_${generateSecureToken(18)}`;
    await guardInput.db.insert(tenantPaymentConfigs).values({
      id: `tpc_${generateSecureToken(12)}`,
      tenantId: member.tenant.id,
      provider: "razorpay",
      mode,
      isEnabled: wantsEnabled,
      keyId,
      keySecretEncrypted: nextKeySecretEncrypted,
      keySecretMasked: nextKeySecretMasked,
      webhookSecretEncrypted: nextWebhookSecretEncrypted,
      webhookSecretMasked: nextWebhookSecretMasked,
      webhookEndpointId: endpointId,
      connectionStatus,
      updatedByUserId: member.user.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: "payments.config_updated",
    targetType: "tenant_payment_config",
    targetId: member.tenant.id,
    host: member.trustedHostname,
    metadata: {
      mode,
      enabled: wantsEnabled,
      keySecretRotated: Boolean(rawKeySecret),
      webhookSecretRotated: Boolean(rawWebhookSecret),
    },
  });

  const savedRows = await guardInput.db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, member.tenant.id))
    .limit(1);

  return {
    status: 200,
    body: {
      ok: true,
      config: toMaskedConfig(savedRows[0], eligible, guardInput.requestUrl),
    },
  };
}

export async function testStoreAdminPaymentConnection(
  guardInput: AuthGuardInput,
  options?: { client?: RazorpayApiClient; encryptionKey?: string }
): Promise<PaymentServiceResult> {
  const member = await requireStoreMember(guardInput, "store:settings:write");
  if (!member.ok) {
    return { status: member.status, body: { error: member.message, code: member.code } };
  }
  const eligible = await isTenantPaymentEligible(guardInput.db, member.tenant.packageId);
  if (!eligible) {
    return {
      status: 403,
      body: {
        error: "Razorpay Payment Gateway requires the Premium package.",
        code: "FEATURE_NOT_ENABLED",
      },
    };
  }

  const loaded = await loadTenantRazorpayCredentials(guardInput.db, member.tenant.id, {
    requireEnabled: false,
    encryptionKey: options?.encryptionKey,
  });
  if (!loaded.ok) {
    return { status: loaded.status, body: { error: loaded.error, code: loaded.code } };
  }

  const client = getRazorpayClient(options?.client);
  const check = await client.verifyCredentials(loaded.creds);
  const nowIso = new Date().toISOString();

  await guardInput.db
    .update(tenantPaymentConfigs)
    .set({
      connectionStatus: check.ok ? "verified" : "error",
      lastVerifiedAt: check.ok ? nowIso : loaded.config.lastVerifiedAt,
      lastError: check.ok ? null : check.error.slice(0, 240),
      updatedAt: nowIso,
    })
    .where(eq(tenantPaymentConfigs.id, loaded.config.id));

  await recordAuditLog(guardInput.db, {
    actorUserId: member.user.id,
    tenantId: member.tenant.id,
    scope: "tenant",
    action: check.ok ? "payments.connection_verified" : "payments.connection_failed",
    targetType: "tenant_payment_config",
    targetId: member.tenant.id,
    host: member.trustedHostname,
    metadata: { ok: check.ok },
  });

  const savedRows = await guardInput.db
    .select()
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, member.tenant.id))
    .limit(1);

  return {
    status: check.ok ? 200 : 400,
    body: {
      ok: check.ok,
      ...(check.ok ? { message: "Razorpay credentials verified." } : { error: check.error }),
      config: toMaskedConfig(savedRows[0], eligible, guardInput.requestUrl),
    },
  };
}

/**
 * Super Admin read-only payment status summary (NEVER exposes secrets or enables refund control).
 */
export async function getSuperAdminPaymentStatus(
  db: AppDatabase,
  tenantId: string,
  packageId: string
): Promise<SuperAdminPaymentStatusSummary> {
  const eligible = await isTenantPaymentEligible(db, packageId);
  const rows = await db
    .select({
      isEnabled: tenantPaymentConfigs.isEnabled,
      mode: tenantPaymentConfigs.mode,
      keyId: tenantPaymentConfigs.keyId,
      keySecretEncrypted: tenantPaymentConfigs.keySecretEncrypted,
      connectionStatus: tenantPaymentConfigs.connectionStatus,
      lastVerifiedAt: tenantPaymentConfigs.lastVerifiedAt,
    })
    .from(tenantPaymentConfigs)
    .where(eq(tenantPaymentConfigs.tenantId, tenantId))
    .limit(1);
  const cfg = rows[0];
  const configured = Boolean(cfg && cfg.keyId && cfg.keySecretEncrypted);
  return {
    eligible,
    configured,
    enabled: Boolean(cfg?.isEnabled),
    mode: configured ? (cfg!.mode === "live" ? "live" : "test") : null,
    connectionStatus: (cfg?.connectionStatus || "not_configured") as PaymentConnectionStatus,
    lastVerifiedAt: cfg?.lastVerifiedAt ?? null,
  };
}
