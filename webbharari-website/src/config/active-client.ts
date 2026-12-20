/**
 * Active client selection barrel.
 * Default points to "designer-dresses".
 * During client-specific builds (`npm run build:client -- --client=<id>`),
 * scripts/build-client.mjs swaps this export so ONLY that single client's config
 * and catalog are bundled into the deployment artifact.
 */
export { designerDressesClientConfig as activeClientConfig } from "@/clients/designer-dresses/client.config";
