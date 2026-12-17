import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({
  // Standard Cloudflare Workers runtime configuration for Phase A.
  // Optional R2 incremental cache can be enabled once a live R2 bucket is provisioned.
});
