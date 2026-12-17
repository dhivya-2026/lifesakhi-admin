export type AdminNavId =
  | "overview"
  | "action_centre"
  | "marketplace_demand"
  | "marketplace_supply"
  | "marketplace_forecast"
  | "marketplace_geo"
  | "marketplace_anomalies"
  | "matching_intel"
  | "decision_engine"
  | "bookings"
  | "allocation"
  | "live_services"
  | "customers"
  | "customer_kyc"
  | "feedback_centre"
  | "vouchers"
  | "engagement"
  | "workforce"
  | "attendance"
  | "partners"
  | "demand_supply"
  | "finance"
  | "quality_safety"
  | "analytics_bi"
  | "reports"
  | "administration";

export function canAccessAdminSection(role: string, section: AdminNavId): boolean {
  const r = (role || "").toLowerCase();
  if (r === "super_admin" || r === "operations_admin" || r === "city_admin") return true;
  if (r === "finance_admin") {
    return ["overview", "bookings", "finance", "vouchers", "engagement", "analytics_bi", "reports"].includes(section);
  }
  if (r === "verification_manager") {
    return [
      "overview",
      "action_centre",
      "marketplace_supply",
      "customer_kyc",
      "workforce",
      "attendance",
      "partners",
      "feedback_centre",
      "analytics_bi",
    ].includes(section);
  }
  if (r === "recruitment_manager") {
    return ["overview", "action_centre", "marketplace_supply", "workforce", "attendance", "partners", "feedback_centre", "analytics_bi"].includes(section);
  }
  if (r === "support_agent") {
    return ["overview", "action_centre", "bookings", "customers", "feedback_centre", "quality_safety"].includes(section);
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

export function canReviewCustomerKyc(role: string): boolean {
  const r = (role || "").toLowerCase();
  return ["super_admin", "operations_admin", "verification_manager", "city_admin"].includes(r);
}

export function canExportAdminReports(role: string): boolean {
  const r = (role || "").toLowerCase();
  return ["super_admin", "operations_admin", "finance_admin", "city_admin"].includes(r);
}
