import { eq } from "drizzle-orm";
import { hashPassword, generateSecureToken } from "@/lib/auth/crypto";
import { recordAuditLog } from "@/lib/auth/session";
import { requirePlatformSuperAdmin, type AuthGuardInput } from "@/lib/auth/guards";
import { normalizeStrictHostname } from "@/middleware/host-classifier";
import { buildDefaultTenantHostname } from "@/middleware/tenant-url";
import {
  domains,
  memberships,
  packages,
  subscriptions,
  tenants,
  tenantSettings,
  users,
} from "@/db/schema";

export interface OnboardingResult {
  status: number;
  body: Record<string, unknown>;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function onboardSuperAdminClient(
  guardInput: AuthGuardInput,
  payload: Record<string, unknown>
): Promise<OnboardingResult> {
  const guard = await requirePlatformSuperAdmin(guardInput);
  if (!guard.ok) {
    return { status: guard.status, body: { error: guard.message, code: guard.code } };
  }

  const businessName = typeof payload.businessName === "string" ? payload.businessName.trim() : "";
  const ownerName = typeof payload.ownerName === "string" ? payload.ownerName.trim() : "";
  const ownerEmail = typeof payload.ownerEmail === "string" ? payload.ownerEmail.trim().toLowerCase() : "";
  const mobile = typeof payload.mobile === "string" ? payload.mobile.trim() : "";
  const whatsapp = typeof payload.whatsapp === "string" ? payload.whatsapp.trim() : mobile;
  const address = typeof payload.address === "string" ? payload.address.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const industryType =
    typeof payload.industryType === "string" && payload.industryType.trim()
      ? payload.industryType.trim()
      : "clothing";
  const packageId = typeof payload.packageId === "string" ? payload.packageId.trim() : "basic";
  const templateId = typeof payload.templateId === "string" ? payload.templateId.trim() : "";
  const templateVersion = typeof payload.templateVersion === "string" ? payload.templateVersion.trim() : "";
  const themeId = typeof payload.themeId === "string" ? payload.themeId.trim() : "";
  const logoUrl = typeof payload.logoUrl === "string" ? payload.logoUrl.trim() : "";
  const primaryColor = typeof payload.primaryColor === "string" ? payload.primaryColor.trim() : "#541522";
  const secondaryColor = typeof payload.secondaryColor === "string" ? payload.secondaryColor.trim() : "#C5A059";
  const backgroundColor = typeof payload.backgroundColor === "string" ? payload.backgroundColor.trim() : "#FFF8EC";
  const defaultLocale = payload.defaultLocale === "mr" ? "mr" : "en";
  const enableMarathi = Boolean(payload.enableMarathi);
  const instagramUrl = typeof payload.instagramUrl === "string" ? payload.instagramUrl.trim() : "";
  const rawSlug = typeof payload.slug === "string" && payload.slug.trim() ? payload.slug : businessName;
  const slug = slugify(rawSlug);
  const domainType = payload.domainType === "custom_domain" ? "custom_domain" : "platform_subdomain";
  const rawHostname = typeof payload.hostname === "string" ? payload.hostname.trim() : "";
  const ownerPassword = typeof payload.ownerPassword === "string" ? payload.ownerPassword : "";
  const accountMode = payload.accountMode === "invite" ? "invite" : "create";

  // Server-side validation
  if (businessName.length < 2) {
    return { status: 400, body: { error: "Business name must be at least 2 characters." } };
  }
  if (!slug) {
    return { status: 400, body: { error: "A valid unique tenant slug is required." } };
  }
  if (ownerName.length < 2) {
    return { status: 400, body: { error: "Owner name is required." } };
  }
  if (!isValidEmail(ownerEmail)) {
    return { status: 400, body: { error: "A valid owner email address is required." } };
  }
  if (accountMode === "create" && ownerPassword.length < 8) {
    return { status: 400, body: { error: "Owner password must be at least 8 characters." } };
  }

  const normalizedHost = rawHostname
    ? normalizeStrictHostname(rawHostname)
    : buildDefaultTenantHostname(slug);
  if (!normalizedHost || !normalizedHost.includes(".")) {
    return { status: 400, body: { error: "A valid domain or subdomain hostname is required." } };
  }

  const pkgRow = (
    await guardInput.db.select().from(packages).where(eq(packages.id, packageId)).limit(1)
  )[0];
  if (!pkgRow) {
    return { status: 400, body: { error: `Unknown package '${packageId}'.` } };
  }

  const resolvedTemplateId = templateId || null;
  const resolvedTemplateVersion = templateVersion || null;
  const resolvedThemeId = themeId || null;

  // Duplicate checks before writes
  const existingTenant = (
    await guardInput.db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug)).limit(1)
  )[0];
  if (existingTenant) {
    return { status: 409, body: { error: `Tenant slug '${slug}' is already in use.` } };
  }

  const existingDomain = (
    await guardInput.db
      .select({ id: domains.id })
      .from(domains)
      .where(eq(domains.hostname, normalizedHost))
      .limit(1)
  )[0];
  if (existingDomain) {
    return { status: 409, body: { error: `Domain '${normalizedHost}' is already registered.` } };
  }

  const existingUser = (
    await guardInput.db
      .select({ id: users.id, email: users.email, status: users.status })
      .from(users)
      .where(eq(users.email, ownerEmail))
      .limit(1)
  )[0];

  const supportedLocales = enableMarathi ? ["en", "mr"] : ["en"];
  const tenantId = `ten_${generateSecureToken(10)}`;
  const subscriptionId = `sub_${generateSecureToken(10)}`;
  const domainId = `dom_${generateSecureToken(10)}`;
  const settingsId = `tset_${generateSecureToken(10)}`;
  const membershipId = `mem_${generateSecureToken(10)}`;
  let userId = existingUser?.id ?? `usr_${generateSecureToken(10)}`;
  const createdNewUser = !existingUser;

  const hostingStart = new Date();
  const freeEnd = new Date(hostingStart);
  const freeMonths = Math.max(0, pkgRow.freeHostingMonths ?? 3);
  freeEnd.setMonth(freeEnd.getMonth() + freeMonths);
  const hostingStartedAt = hostingStart.toISOString();
  const freeHostingEndsAt = freeEnd.toISOString();

  try {
    // 1. Create tenant with status = "onboarding" (never mark unprovisioned website as live)
    await guardInput.db.insert(tenants).values({
      id: tenantId,
      slug,
      businessName,
      industryType,
      packageId,
      status: "onboarding",
      templateId: resolvedTemplateId,
      templateVersion: resolvedTemplateVersion,
      themeId: resolvedThemeId,
      defaultLocale,
      supportedLocalesJson: JSON.stringify(supportedLocales),
      devStatus: "onboarding",
    });

    // 2. Save website settings
    await guardInput.db.insert(tenantSettings).values({
      id: settingsId,
      tenantId,
      brandJson: JSON.stringify({
        businessName,
        description,
        logoUrl,
        themeId: resolvedThemeId,
        colors: {
          primary: primaryColor,
          secondary: secondaryColor,
          background: backgroundColor,
        },
        defaultLocale,
        supportedLocales,
      }),
      contactJson: JSON.stringify({
        ownerName,
        email: ownerEmail,
        phoneNumber: mobile,
        whatsappNumber: whatsapp || mobile,
        whatsappDigits: (() => {
          const d = (whatsapp || mobile).replace(/[^\d]/g, "");
          return d.length === 10 ? `91${d}` : d;
        })(),
        address,
        locationLabel: address,
        social: {
          instagramUrl,
        },
      }),
      homepageJson: JSON.stringify({
        themeId: resolvedThemeId,
        templateId: resolvedTemplateId,
      }),
      seoJson: JSON.stringify({
        title: businessName,
        description: description || `${businessName} — Powered by WebBharari`,
      }),
      policiesJson: JSON.stringify({}),
      overrideBindingsJson: "{}",
    });

    // 3. Create subscription with free hosting & next billing dates
    await guardInput.db.insert(subscriptions).values({
      id: subscriptionId,
      tenantId,
      packageId,
      status: "active",
      setupFeePaidInr: 0,
      monthlyFeeInr: pkgRow.monthlyPriceInr,
      hostingStartedAt,
      freeHostingEndsAt,
      nextBillingDate: freeHostingEndsAt,
      notes: `Onboarded with ${freeMonths} months free hosting.`,
    });

    // 4. Register pending domain configuration (Cloudflare provisioning stays pending)
    await guardInput.db.insert(domains).values({
      id: domainId,
      tenantId,
      hostname: normalizedHost,
      domainType,
      isPrimary: true,
      verificationStatus: "pending",
      verificationToken: `wb-verify-${generateSecureToken(12)}`,
      sslStatus: "pending",
    });

    // 5. Create or link Store Owner user account (never store plaintext passwords)
    if (createdNewUser) {
      const passwordToHash =
        accountMode === "create"
          ? ownerPassword
          : generateSecureToken(24);
      const passwordHash = await hashPassword(passwordToHash);
      await guardInput.db.insert(users).values({
        id: userId,
        email: ownerEmail,
        fullName: ownerName,
        passwordHash,
        status: "active",
        isPlatformAdmin: false,
      });
    }

    // 6. Assign store_owner membership to this tenant
    await guardInput.db.insert(memberships).values({
      id: membershipId,
      userId,
      tenantId,
      roleId: "store_owner",
      status: createdNewUser && accountMode === "invite" ? "invited" : "active",
      invitedByUserId: guard.user.id,
    });

    // 7. Record audit log
    await recordAuditLog(guardInput.db, {
      actorUserId: guard.user.id,
      tenantId,
      scope: "platform",
      action: "tenant.onboarded",
      targetType: "tenant",
      targetId: tenantId,
      host: guard.trustedHostname,
      metadata: {
        businessName,
        slug,
        industryType,
        packageId,
        templateId: resolvedTemplateId,
        themeId: resolvedThemeId,
        hostname: normalizedHost,
        domainType,
        ownerEmail,
        createdNewUser,
        accountMode,
        freeHostingMonths: freeMonths,
      },
    });
  } catch (err) {
    // Best-effort cleanup of partial tenant records on failure (FK cascades clean child rows)
    try {
      await guardInput.db.delete(tenants).where(eq(tenants.id, tenantId));
      if (createdNewUser) {
        await guardInput.db.delete(users).where(eq(users.id, userId));
      }
    } catch {
      // Ignore cleanup error
    }
    const msg = err instanceof Error ? err.message : "Failed to onboard client.";
    return { status: 500, body: { error: msg } };
  }

  return {
    status: 201,
    body: {
      ok: true,
      tenant: {
        id: tenantId,
        slug,
        businessName,
        status: "onboarding",
        packageId,
        hostname: normalizedHost,
      },
      owner: {
        userId,
        email: ownerEmail,
        createdNewUser,
        accountMode,
      },
      subscription: {
        id: subscriptionId,
        setupFeeInr: pkgRow.oneTimePriceInr,
        monthlyFeeInr: pkgRow.monthlyPriceInr,
        freeHostingMonths: freeMonths,
        hostingStartedAt,
        freeHostingEndsAt,
        nextBillingDate: freeHostingEndsAt,
      },
    },
  };
}
