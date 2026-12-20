import { generateSecureToken } from "@/lib/auth/crypto";
import { normalizeStrictHostname } from "@/lib/routing/host-classifier";

export interface CustomHostnameProvisionResult {
  providerMode: "dry_run" | "cloudflare_for_saas";
  cloudflareHostnameId: string;
  verificationTxtName: string;
  verificationTxtValue: string;
  verificationStatus: "pending" | "verified" | "failed";
  sslStatus: "pending" | "active" | "error";
}

export interface CustomHostnameStatusResult {
  providerMode: "dry_run" | "cloudflare_for_saas";
  verificationStatus: "pending" | "verified" | "failed";
  sslStatus: "pending" | "active" | "error";
}

export interface CloudflareCustomHostnameAdapter {
  provisionHostname(hostname: string): Promise<CustomHostnameProvisionResult>;
  verifyHostname(params: {
    hostname: string;
    expectedToken: string;
    submittedProofToken?: string;
    cloudflareHostnameId?: string | null;
  }): Promise<CustomHostnameStatusResult>;
  deprovisionHostname(cloudflareHostnameId: string | null): Promise<void>;
}

/**
 * Phase F Cloudflare for SaaS / Custom Hostnames adapter.
 * Defaults strictly to safe local dry-run mode so paid Cloudflare custom hostnames
 * are never provisioned automatically without explicit production configuration.
 */
export function createCustomHostnameAdapter(env?: {
  zoneId?: string;
  apiToken?: string;
  enableLive?: string;
}): CloudflareCustomHostnameAdapter {
  const isLiveEnabled =
    env?.enableLive === "true" && Boolean(env.zoneId) && Boolean(env.apiToken);

  return {
    async provisionHostname(rawHostname: string): Promise<CustomHostnameProvisionResult> {
      const hostname = normalizeStrictHostname(rawHostname);
      if (!hostname) {
        throw new Error("Invalid hostname for Custom Hostname provisioning.");
      }

      const txtToken = `webbharari-verify=${generateSecureToken(18)}`;

      // Live Cloudflare API call stays gated behind explicit environment flag + zone/token secrets
      if (isLiveEnabled && env?.zoneId && env?.apiToken) {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(env.zoneId)}/custom_hostnames`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${env.apiToken}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              hostname,
              ssl: { method: "txt", type: "dv" },
            }),
          }
        );

        if (res.ok) {
          const data = (await res.json()) as {
            result?: { id?: string; ssl?: { status?: string }; status?: string };
          };
          return {
            providerMode: "cloudflare_for_saas",
            cloudflareHostnameId: data.result?.id ?? `cf_${generateSecureToken(10)}`,
            verificationTxtName: `_webbharari-verify.${hostname}`,
            verificationTxtValue: txtToken,
            verificationStatus: "pending",
            sslStatus: "pending",
          };
        }
      }

      return {
        providerMode: "dry_run",
        cloudflareHostnameId: `cf_dry_${generateSecureToken(10)}`,
        verificationTxtName: `_webbharari-verify.${hostname}`,
        verificationTxtValue: txtToken,
        verificationStatus: "pending",
        sslStatus: "pending",
      };
    },

    async verifyHostname(params): Promise<CustomHostnameStatusResult> {
      if (isLiveEnabled && env?.zoneId && env?.apiToken && params.cloudflareHostnameId) {
        const res = await fetch(
          `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(env.zoneId)}/custom_hostnames/${encodeURIComponent(params.cloudflareHostnameId)}`,
          {
            headers: { authorization: `Bearer ${env.apiToken}` },
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            result?: { status?: string; ssl?: { status?: string } };
          };
          const active = data.result?.status === "active";
          const sslActive = data.result?.ssl?.status === "active";
          return {
            providerMode: "cloudflare_for_saas",
            verificationStatus: active ? "verified" : "pending",
            sslStatus: sslActive ? "active" : "pending",
          };
        }
      }

      // Safe verification workflow: requires exact proof token match before activating domain
      const verified =
        Boolean(params.expectedToken) &&
        Boolean(params.submittedProofToken) &&
        params.submittedProofToken!.trim() === params.expectedToken;

      return {
        providerMode: "dry_run",
        verificationStatus: verified ? "verified" : "failed",
        sslStatus: verified ? "active" : "pending",
      };
    },

    async deprovisionHostname(cloudflareHostnameId: string | null) {
      if (
        isLiveEnabled &&
        env?.zoneId &&
        env?.apiToken &&
        cloudflareHostnameId &&
        !cloudflareHostnameId.startsWith("cf_dry_")
      ) {
        await fetch(
          `https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(env.zoneId)}/custom_hostnames/${encodeURIComponent(cloudflareHostnameId)}`,
          {
            method: "DELETE",
            headers: { authorization: `Bearer ${env.apiToken}` },
          }
        );
      }
    },
  };
}
