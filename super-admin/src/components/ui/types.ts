export type SuperAdminTab =
  | "overview"
  | "tenants"
  | "websites"
  | "domains"
  | "packages"
  | "features"
  | "extensions"
  | "media"
  | "subscriptions"
  | "payments"
  | "invoices"
  | "users"
  | "roles"
  | "analytics"
  | "db_explorer"
  | "audit"
  | "system_health"
  | "settings";

export interface AdminNavNotification {
  id: string;
  title: string;
  subtitle: string;
  tone: "info" | "warning" | "error" | "success";
  targetTab: SuperAdminTab;
}
