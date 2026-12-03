// Central page-access rules shared by the dashboard layout and dashboard page.
// Owner: always everything.
// Configured user (admin saved Access Control for them): ONLY the ticked pages,
// even when none are ticked.
// Legacy user (never configured): falls back to the old role defaults.

export type AccessUser = {
  role?: string | null;
  page_access?: string[] | null;
  page_access_set?: boolean | null;
};

const ALL = ["owner", "manager", "accountant", "designer"];
const OM = ["owner", "manager"];

const LEGACY_ROLES: Record<string, string[]> = {
  dashboard: ALL,
  clients: ["owner", "manager", "designer"],
  services: ["owner", "manager", "designer"],
  projects: ["owner", "manager", "designer"],
  proposals: ["owner", "manager", "designer"],
  quotations: OM,
  invoices: ["owner", "manager", "accountant"],
  portfolio: OM,
  payments: ["owner", "manager", "accountant"],
  pending_users: OM,
  enquiries: ALL,
  history: ALL,
  notifications: ALL,
  settings: ["owner", "manager", "accountant"],
  access_control: OM,
};

export function isRestricted(user: AccessUser): boolean {
  if (user.role === "owner") return false;
  return !!user.page_access_set || (user.page_access?.length ?? 0) > 0;
}

export function canAccessKey(user: AccessUser, key: string): boolean {
  if (user.role === "owner") return true;
  if (isRestricted(user)) return (user.page_access ?? []).includes(key);
  if (key.startsWith("web_cms_")) return !!user.role && OM.includes(user.role);
  const roles = LEGACY_ROLES[key];
  return !roles || (!!user.role && roles.includes(user.role));
}
