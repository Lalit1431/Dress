export type SuperAdminTab =
  | "overview"
  | "tenants"
  | "websites"
  | "domains"
  | "change_requests"
  | "templates"
  | "packages"
  | "features"
  | "deployments"
  | "media"
  | "subscriptions"
  | "payments"
  | "invoices"
  | "users"
  | "roles"
  | "tickets"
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
