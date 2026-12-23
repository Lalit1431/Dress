import type React from "react";
import { SlidersHorizontal } from "lucide-react";
import type { EffectiveExtensionAvailability } from "@shared/extensions/types";
import type { DashboardLang } from "@/components/dashboard/types";
import { CustomProductFieldsPanel } from "./components/CustomProductFieldsPanel";

export interface StoreAdminExtensionPanelProps {
  lang: DashboardLang;
  canWrite: boolean;
  extension: EffectiveExtensionAvailability;
  onStatusNotice: (msg: string | null) => void;
  onContextRefresh: () => Promise<void>;
}

export interface RegisteredStoreAdminExtensionUI {
  readonly tabKey: string;
  readonly icon: React.ComponentType<{ className?: string }>;
  readonly component: React.ComponentType<StoreAdminExtensionPanelProps>;
}

const REGISTRY: Record<string, RegisteredStoreAdminExtensionUI> = {
  "ext:custom-product-fields": {
    tabKey: "ext:custom-product-fields",
    icon: SlidersHorizontal,
    component: CustomProductFieldsPanel,
  },
};

export function resolveStoreAdminExtensionUI(
  tabKey: string
): RegisteredStoreAdminExtensionUI | null {
  return REGISTRY[tabKey] ?? null;
}
