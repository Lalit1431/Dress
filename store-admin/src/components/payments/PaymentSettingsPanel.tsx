"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { MaskedPaymentGatewayConfig, PaymentMode } from "@shared/contracts/payments";
import { adminApiFetch } from "@/components/clientApi";
import { adminTheme } from "@/components/ui/admin-theme";
import { UPGRADE_CONTACT_EMAIL, type DashboardLang } from "@/components/dashboard/types";

interface PaymentSettingsPanelProps {
  lang: DashboardLang;
  canWrite: boolean;
  isOwner: boolean;
}

export function PaymentSettingsPanel({ lang, canWrite, isOwner }: PaymentSettingsPanelProps) {
  const [config, setConfig] = useState<MaskedPaymentGatewayConfig | null>(null);
  const [encryptionConfigured, setEncryptionConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [mode, setMode] = useState<PaymentMode>("test");
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void adminApiFetch<{
      ok?: boolean;
      config?: MaskedPaymentGatewayConfig;
      encryptionConfigured?: boolean;
      error?: string;
    }>("/api/store-admin/payments/config").then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.ok || !res.data.config) {
        setError(res.data.error || "Unable to load payment settings.");
        return;
      }
      setConfig(res.data.config);
      setEncryptionConfigured(res.data.encryptionConfigured !== false);
      setMode(res.data.config.mode);
      setKeyId(res.data.config.keyId);
      setEnabled(res.data.config.enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    const res = await adminApiFetch<{
      ok?: boolean;
      config?: MaskedPaymentGatewayConfig;
      error?: string;
    }>("/api/store-admin/payments/config", {
      method: "PUT",
      body: JSON.stringify({
        mode,
        keyId: keyId.trim(),
        ...(keySecret.trim() ? { keySecret: keySecret.trim() } : {}),
        ...(webhookSecret.trim() ? { webhookSecret: webhookSecret.trim() } : {}),
        enabled,
      }),
    });
    setSaving(false);
    if (!res.ok || !res.data.config) {
      setError(res.data.error || "Unable to save payment configuration.");
      return;
    }
    setConfig(res.data.config);
    setKeySecret("");
    setWebhookSecret("");
    setNotice("Razorpay settings saved securely. Secrets are encrypted at rest and never returned.");
  };

  const handleTest = async () => {
    setError(null);
    setNotice(null);
    setTesting(true);
    const res = await adminApiFetch<{
      ok?: boolean;
      config?: MaskedPaymentGatewayConfig;
      message?: string;
      error?: string;
    }>("/api/store-admin/payments/config/test", { method: "POST" });
    setTesting(false);
    if (res.data.config) setConfig(res.data.config);
    if (!res.ok) {
      setError(res.data.error || "Razorpay connection verification failed.");
      return;
    }
    setNotice(res.data.message || "Razorpay credentials verified.");
  };

  const copyWebhookUrl = async () => {
    if (!config?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(config.webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading) {
    return (
      <div className={adminTheme.cardPadded}>
        <p className={adminTheme.mutedText}>Loading payment gateway settings...</p>
      </div>
    );
  }

  if (config && !config.eligible) {
    return (
      <div className={adminTheme.cardPadded}>
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[#FFEDD5] text-[#EA580C]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h2 className={adminTheme.pageHeading}>
              {lang === "mr" ? "पेमेंट गेटवे (प्रीमियम पॅकेज)" : "Razorpay Payment Gateway"}
            </h2>
            <p className={adminTheme.mutedText}>
              Online Razorpay checkout, merchant key management, order management, and refunds are
              available exclusively on the <strong>Premium</strong> package.
            </p>
            <p className="text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              Contact{" "}
              <a
                href={`mailto:${UPGRADE_CONTACT_EMAIL}`}
                className="font-semibold text-[#F97316] underline"
              >
                {UPGRADE_CONTACT_EMAIL}
              </a>{" "}
              to upgrade your store plan.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const editable = canWrite && isOwner;

  return (
    <div className="space-y-4">
      <div className={`${adminTheme.cardPadded} flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#FFEDD5] text-[#EA580C] dark:bg-[#F97316]/20 dark:text-[#FDBA74]">
            <CreditCard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className={adminTheme.pageHeading}>
              {lang === "mr" ? "रेझरपे पेमेंट सेटिंग्ज" : "Razorpay Payment Settings"}
            </h2>
            <p className={`${adminTheme.mutedText} mt-0.5`}>
              Connect your own Razorpay merchant account. Customer payments settle directly to your
              merchant bank account.
            </p>
          </div>
        </div>
        {config ? (
          <span
            className={
              config.connectionStatus === "verified"
                ? adminTheme.badgeSuccess
                : config.connectionStatus === "error"
                  ? adminTheme.badgeDanger
                  : config.connectionStatus === "configured"
                    ? adminTheme.badgeWarning
                    : adminTheme.badgeNeutral
            }
          >
            {config.connectionStatus === "verified"
              ? "Verified"
              : config.connectionStatus === "error"
                ? "Verification Error"
                : config.connectionStatus === "configured"
                  ? "Configured (Unverified)"
                  : "Not Configured"}
          </span>
        ) : null}
      </div>

      {!encryptionConfigured ? (
        <div className={adminTheme.alertError}>
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Server <code>PAYMENT_ENCRYPTION_KEY</code> is not configured. Saving merchant secrets
              is disabled (fail-closed) until configured in backend secrets.
            </span>
          </div>
        </div>
      ) : null}

      {error ? <div className={adminTheme.alertError}>{error}</div> : null}
      {notice ? <div className={adminTheme.alertSuccess}>{notice}</div> : null}

      {config?.lastError ? (
        <div className={adminTheme.alertInfo}>
          <strong>Last verification error:</strong> {config.lastError}
        </div>
      ) : null}

      {!editable ? (
        <div className={adminTheme.alertInfo}>
          Only the <strong>Store Owner</strong> may update Razorpay merchant credentials.
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSave(e)} className={`${adminTheme.cardPadded} space-y-5`}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminTheme.label}>Mode</label>
            <select
              value={mode}
              disabled={!editable}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
              className={adminTheme.select}
            >
              <option value="test">Test Mode (rzp_test_...)</option>
              <option value="live">Live Mode (rzp_live_...)</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] font-medium">
              <input
                type="checkbox"
                checked={enabled}
                disabled={!editable}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#F97316]"
              />
              <span>Enable Online Checkout on Storefront</span>
            </label>
          </div>
        </div>

        <div>
          <label className={adminTheme.label}>Razorpay Key ID</label>
          <input
            type="text"
            value={keyId}
            disabled={!editable}
            onChange={(e) => setKeyId(e.target.value)}
            placeholder={mode === "live" ? "rzp_live_xxxxxxxxxxxx" : "rzp_test_xxxxxxxxxxxx"}
            className={`${adminTheme.input} font-mono`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={adminTheme.label}>
              Key Secret {config?.keySecretConfigured ? `(Saved: ${config.keySecretMasked})` : ""}
            </label>
            <input
              type="password"
              value={keySecret}
              disabled={!editable}
              autoComplete="new-password"
              onChange={(e) => setKeySecret(e.target.value)}
              placeholder={
                config?.keySecretConfigured
                  ? "Leave blank to keep existing secret"
                  : "Enter Razorpay Key Secret"
              }
              className={`${adminTheme.input} font-mono`}
            />
          </div>

          <div>
            <label className={adminTheme.label}>
              Webhook Secret{" "}
              {config?.webhookSecretConfigured ? `(Saved: ${config.webhookSecretMasked})` : ""}
            </label>
            <input
              type="password"
              value={webhookSecret}
              disabled={!editable}
              autoComplete="new-password"
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder={
                config?.webhookSecretConfigured
                  ? "Leave blank to keep existing secret"
                  : "Enter Razorpay Webhook Secret"
              }
              className={`${adminTheme.input} font-mono`}
            />
          </div>
        </div>

        {config?.lastVerifiedAt ? (
          <p className="flex items-center gap-1.5 text-[12px] text-[#16A34A]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Last verified: {new Date(config.lastVerifiedAt).toLocaleString("en-IN")}
            </span>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {editable ? (
            <button type="submit" disabled={saving || !encryptionConfigured} className={adminTheme.primaryButton}>
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? "Saving..." : "Save Configuration"}</span>
            </button>
          ) : null}
          {editable && config?.keySecretConfigured ? (
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTest()}
              className={adminTheme.secondaryButton}
            >
              <RefreshCw className={`h-4 w-4 ${testing ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{testing ? "Testing..." : "Test Connection"}</span>
            </button>
          ) : null}
        </div>
      </form>

      {/* Tenant-specific Webhook Setup Card */}
      <div className={`${adminTheme.cardPadded} space-y-3`}>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
          <h3 className={adminTheme.sectionHeading}>Webhook Setup Instructions</h3>
        </div>
        {config?.webhookUrl ? (
          <div className="space-y-2">
            <label className={adminTheme.label}>Tenant-Specific Webhook URL</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                readOnly
                value={config.webhookUrl}
                className={`${adminTheme.input} flex-1 font-mono text-[12px]`}
              />
              <button type="button" onClick={() => void copyWebhookUrl()} className={adminTheme.secondaryButton}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{copiedWebhook ? "Copied" : "Copy URL"}</span>
              </button>
            </div>
            <ol className="list-decimal space-y-1 pl-5 text-[12px] text-[#64748B] dark:text-[#94A3B8]">
              <li>Open your Razorpay Dashboard → <strong>Account &amp; Settings → Webhooks</strong>.</li>
              <li>Click <strong>Add New Webhook</strong> and paste the URL above.</li>
              <li>Generate a strong secret and save the same secret in <strong>Webhook Secret</strong> above.</li>
              <li>
                Subscribe to: <code>payment.authorized</code>, <code>payment.captured</code>,{" "}
                <code>payment.failed</code>, <code>order.paid</code>, <code>refund.created</code>,{" "}
                <code>refund.processed</code>, <code>refund.failed</code>.
              </li>
            </ol>
          </div>
        ) : (
          <p className={adminTheme.mutedText}>
            Save your Razorpay configuration above to generate your unique tenant webhook URL.
          </p>
        )}
      </div>
    </div>
  );
}
