import { getWorkerContext } from "@/utils/worker-context";

export interface GmailConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  emailFrom: string;
  adminNotificationEmail: string;
}

export type EmailSendResult =
  | { ok: true; status: "sent"; messageId?: string }
  | { ok: false; status: "pending_configuration" | "failed"; reason: string };

function readEnvVar(key: string): string {
  const workerEnv = getWorkerContext()?.env as Record<string, unknown> | undefined;
  const fromWorker = workerEnv?.[key];
  if (typeof fromWorker === "string" && fromWorker.trim()) {
    return fromWorker.trim();
  }
  const fromProcess = process.env[key];
  return typeof fromProcess === "string" ? fromProcess.trim() : "";
}

export function getGmailConfig(): GmailConfig {
  return {
    clientId: readEnvVar("GMAIL_CLIENT_ID"),
    clientSecret: readEnvVar("GMAIL_CLIENT_SECRET"),
    refreshToken: readEnvVar("GMAIL_REFRESH_TOKEN"),
    emailFrom: readEnvVar("EMAIL_FROM") || "webbharari@gmail.com",
    adminNotificationEmail: readEnvVar("ADMIN_NOTIFICATION_EMAIL") || "webbharari@gmail.com",
  };
}

function hasCrlfOrControl(value: string): boolean {
  return /[\r\n\0]/.test(value);
}

const STRICT_SINGLE_EMAIL_REGEX =
  /^[^\s@<>()[\]\\,;:\x00-\x1f\x7f]+@[^\s@<>()[\]\\,;:\x00-\x1f\x7f]+\.[^\s@<>()[\]\\,;:\x00-\x1f\x7f]{2,}$/;

function isValidSingleEmailAddress(email: string): boolean {
  return Boolean(email) && !hasCrlfOrControl(email) && STRICT_SINGLE_EMAIL_REGEX.test(email);
}

function encodeBase64Utf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeBase64UrlUtf8(input: string): string {
  return encodeBase64Utf8(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function encodeRfc2047Subject(subject: string): string {
  return `=?UTF-8?B?${encodeBase64Utf8(subject)}?=`;
}

async function fetchGmailAccessToken(config: GmailConfig): Promise<string | null> {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json().catch(() => ({}))) as { access_token?: string };
  return typeof data.access_token === "string" && data.access_token ? data.access_token : null;
}

export async function sendGmailMessage(params: {
  to: string;
  subject: string;
  htmlBody: string;
  textBody: string;
}): Promise<EmailSendResult> {
  const toClean = typeof params.to === "string" ? params.to.trim() : "";
  const subjectRaw = typeof params.subject === "string" ? params.subject.trim() : "";

  if (!isValidSingleEmailAddress(toClean) || !subjectRaw || hasCrlfOrControl(subjectRaw)) {
    return {
      ok: false,
      status: "failed",
      reason: "Invalid email header or recipient address.",
    };
  }

  const config = getGmailConfig();
  if (!isValidSingleEmailAddress(config.emailFrom)) {
    return {
      ok: false,
      status: "failed",
      reason: "Invalid configured sender email address.",
    };
  }

  if (!config.clientId || !config.clientSecret || !config.refreshToken) {
    return {
      ok: false,
      status: "pending_configuration",
      reason: "Gmail OAuth 2.0 credentials (GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN) are not configured.",
    };
  }

  try {
    const accessToken = await fetchGmailAccessToken(config);
    if (!accessToken) {
      return {
        ok: false,
        status: "failed",
        reason: "Unable to exchange Gmail OAuth refresh token for access token.",
      };
    }

    const boundary = `wb_${Date.now().toString(36)}`;
    const mime = [
      `From: WebBharari <${config.emailFrom}>`,
      `To: ${toClean}`,
      `Subject: ${encodeRfc2047Subject(subjectRaw)}`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=utf-8",
      "",
      params.textBody,
      "",
      `--${boundary}`,
      "Content-Type: text/html; charset=utf-8",
      "",
      params.htmlBody,
      "",
      `--${boundary}--`,
    ].join("\r\n");

    const sendRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ raw: encodeBase64UrlUtf8(mime) }),
    });

    if (!sendRes.ok) {
      return {
        ok: false,
        status: "failed",
        reason: `Gmail API send failed with HTTP ${sendRes.status}.`,
      };
    }

    const sent = (await sendRes.json().catch(() => ({}))) as { id?: string };
    return { ok: true, status: "sent", messageId: sent.id };
  } catch (err) {
    return {
      ok: false,
      status: "failed",
      reason: err instanceof Error ? err.message : "Unexpected Gmail API error.",
    };
  }
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  resetUrl: string;
  accountLabel: "Super Admin" | "Store Admin";
  expiresMinutes?: number;
}): Promise<EmailSendResult> {
  const mins = params.expiresMinutes ?? 15;
  const subject = `WebBharari ${params.accountLabel} Password Reset`;
  const textBody = [
    `Hello,`,
    ``,
    `We received a request to reset your WebBharari ${params.accountLabel} password.`,
    `Use the single-use link below within ${mins} minutes:`,
    params.resetUrl,
    ``,
    `If you did not request this, you can safely ignore this email.`,
  ].join("\n");

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0F172A;">WebBharari ${params.accountLabel} Password Reset</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        We received a request to reset your WebBharari ${params.accountLabel} password. This single-use link expires in <strong>${mins} minutes</strong>.
      </p>
      <p style="margin:20px 0;">
        <a href="${params.resetUrl}" style="display:inline-block;padding:12px 20px;background:#F97316;color:#FFFFFF;text-decoration:none;font-weight:600;border-radius:8px;">
          Reset Password
        </a>
      </p>
      <p style="margin:16px 0 0;font-size:12px;color:#64748B;">
        If you did not request this change, no action is required.
      </p>
    </div>
  `.trim();

  return sendGmailMessage({
    to: params.toEmail,
    subject,
    textBody,
    htmlBody,
  });
}

export async function sendAdminResetNotificationEmail(params: {
  storeOwnerEmail: string;
  storeNames: string[];
  requestedAtIso: string;
}): Promise<EmailSendResult> {
  const config = getGmailConfig();
  const storesText = params.storeNames.length > 0 ? params.storeNames.join(", ") : "Assigned Store";
  const subject = `[WebBharari Security] Store Owner Password Reset Requested`;
  const textBody = [
    `Store Owner password reset was requested.`,
    `Account Email: ${params.storeOwnerEmail}`,
    `Stores: ${storesText}`,
    `Requested At (UTC): ${params.requestedAtIso}`,
    `Note: Reset link was sent directly to the registered Store Owner email. No tokens are included in this notice.`,
  ].join("\n");

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
      <h3 style="margin:0 0 12px;color:#0F172A;">Store Owner Password Reset Notification</h3>
      <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Account:</strong> ${params.storeOwnerEmail}</p>
      <p style="margin:0 0 8px;font-size:14px;color:#334155;"><strong>Stores:</strong> ${storesText}</p>
      <p style="margin:0 0 12px;font-size:14px;color:#334155;"><strong>Requested At:</strong> ${params.requestedAtIso}</p>
      <p style="margin:0;font-size:12px;color:#64748B;">Automated security notice. No reset tokens or credentials are included.</p>
    </div>
  `.trim();

  return sendGmailMessage({
    to: config.adminNotificationEmail,
    subject,
    textBody,
    htmlBody,
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendCustomerPasswordResetEmail(params: {
  toEmail: string;
  businessName: string;
  resetUrl: string;
  expiresMinutes?: number;
}): Promise<EmailSendResult> {
  const mins = params.expiresMinutes ?? 15;
  const safeName = params.businessName.replace(/[\r\n\0]/g, "").trim() || "Store";
  const subject = `${safeName} — Password Reset`;
  const textBody = [
    `Hello,`,
    ``,
    `We received a request to reset your ${safeName} customer account password.`,
    `Use the single-use link below within ${mins} minutes:`,
    params.resetUrl,
    ``,
    `If you did not request this password reset, you can safely ignore this email.`,
  ].join("\n");

  const htmlBody = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0F172A;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#0F172A;">${escapeHtml(safeName)} Password Reset</h2>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        We received a request to reset your customer account password. This single-use link expires in <strong>${mins} minutes</strong>.
      </p>
      <p style="margin:20px 0;">
        <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;padding:12px 20px;background:#0F172A;color:#FFFFFF;text-decoration:none;font-weight:600;border-radius:8px;">
          Reset Password
        </a>
      </p>
      <p style="margin:16px 0 0;font-size:12px;color:#64748B;">
        If you did not request this change, no action is required.
      </p>
    </div>
  `.trim();

  return sendGmailMessage({
    to: params.toEmail,
    subject,
    textBody,
    htmlBody,
  });
}
