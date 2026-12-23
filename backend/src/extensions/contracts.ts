import type { ExtensionManifest } from "@shared/extensions/types";

export interface ExtensionConfigValidationResult {
  valid: boolean;
  sanitizedConfig: Record<string, unknown>;
  errors: string[];
}

export interface RegisteredExtensionModule {
  manifest: ExtensionManifest;
  validateConfig: (rawConfig: unknown) => ExtensionConfigValidationResult;
  defaultConfig: () => Record<string, unknown>;
}
