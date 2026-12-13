export type AdminNavId =
  | "overview"
  | "action_centre"
  | "bookings"
  | "allocation"
  | "live_services"
  | "customers"
  | "workforce"
  | "attendance"
  | "partners"
  | "demand_supply"
  | "finance"
  | "quality_safety"
  | "vouchers_campaigns"
  | "engagement_analytics"
  | "analytics_bi"
  | "reports"
  | "administration";

export function canAccessAdminSection(role: string, section: AdminNavId): boolean {
  const r = (role || "").toLowerCase();
  if (r === "super_admin" || r === "operations_admin" || r === "city_admin") return true;
  if (r === "finance_admin") {
    return ["overview", "bookings", "finance", "vouchers_campaigns", "engagement_analytics", "analytics_bi", "reports"].includes(section);
  }
  if (r === "verification_manager" || r === "recruitment_manager") {
    return ["overview", "action_centre", "workforce", "attendance", "partners", "analytics_bi"].includes(section);
  }
  if (r === "support_agent") {
    return ["overview", "action_centre", "bookings", "customers", "quality_safety", "engagement_analytics"].includes(section);
  }
  return ["overview"].includes(section);
}

export function canManageUsersAndConfig(role: string): boolean {
  return (role || "").toLowerCase() === "super_admin";
}

export function canApproveFinanceActions(role: string): boolean {
  const r = (role || "").toLowerCase();
  return r === "super_admin" || r === "finance_admin";
}

export function canVerifyWorkforceOrPartners(role: string): boolean {
  const r = (role || "").toLowerCase();
  return ["super_admin", "operations_admin", "verification_manager", "recruitment_manager", "city_admin"].includes(r);
}

export function canExportAdminReports(role: string): boolean {
  const r = (role || "").toLowerCase();
  return ["super_admin", "operations_admin", "finance_admin", "city_admin"].includes(r);
}
