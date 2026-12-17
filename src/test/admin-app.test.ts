import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isAuthorizedAdminRole } from "../pages/LoginPage";
import {
  canAccessAdminSection,
  canApproveFinanceActions,
  canExportAdminReports,
  canManageUsersAndConfig,
  canReviewCustomerKyc,
  canVerifyWorkforceOrPartners,
} from "../lib/adminPermissions";
import { ADMIN_METRIC_DICTIONARY, computeFilteredAdminAnalytics } from "../lib/adminAnalytics";

describe("LifeSakhi Admin Security, RBAC & BI Analytics", () => {
  it("authorises operational Admin roles and rejects customer/saha/partner roles", () => {
    expect(isAuthorizedAdminRole("super_admin")).toBe(true);
    expect(isAuthorizedAdminRole("operations_admin")).toBe(true);
    expect(isAuthorizedAdminRole("finance_admin")).toBe(true);
    expect(isAuthorizedAdminRole("support_agent")).toBe(true);
    expect(isAuthorizedAdminRole("customer")).toBe(false);
    expect(isAuthorizedAdminRole("saha")).toBe(false);
    expect(isAuthorizedAdminRole("partner")).toBe(false);
  });

  it("never exposes service-role keys in frontend Admin bundle", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../lib/supabase.ts"), "utf-8");
    expect(src).not.toMatch(/SERVICE_ROLE/i);
  });

  it("enforces role-based permissions inside the single unified Admin app", () => {
    expect(canManageUsersAndConfig("super_admin")).toBe(true);
    expect(canManageUsersAndConfig("operations_admin")).toBe(false);

    expect(canApproveFinanceActions("finance_admin")).toBe(true);
    expect(canApproveFinanceActions("support_agent")).toBe(false);

    expect(canVerifyWorkforceOrPartners("verification_manager")).toBe(true);
    expect(canVerifyWorkforceOrPartners("finance_admin")).toBe(false);

    expect(canAccessAdminSection("finance_admin", "finance")).toBe(true);
    expect(canAccessAdminSection("finance_admin", "vouchers")).toBe(true);
    expect(canAccessAdminSection("finance_admin", "administration")).toBe(false);
    expect(canAccessAdminSection("support_agent", "feedback_centre")).toBe(true);
    expect(canAccessAdminSection("support_agent", "vouchers")).toBe(false);
    expect(canExportAdminReports("operations_admin")).toBe(true);

    // Customer KYC RBAC guard: verification_manager/operations/super_admin allowed; finance_admin & support_agent restricted
    expect(canReviewCustomerKyc("verification_manager")).toBe(true);
    expect(canReviewCustomerKyc("operations_admin")).toBe(true);
    expect(canReviewCustomerKyc("super_admin")).toBe(true);
    expect(canReviewCustomerKyc("finance_admin")).toBe(false);
    expect(canAccessAdminSection("finance_admin", "customer_kyc")).toBe(false);
    expect(canAccessAdminSection("support_agent", "customer_kyc")).toBe(false);
    expect(canAccessAdminSection("verification_manager", "customer_kyc")).toBe(true);
  });

  it("computes real KPI & explainable predictive metrics without hardcoded values", () => {
    const now = new Date().toISOString();
    const res = computeFilteredAdminAnalytics({
      bookings: [
        { booking_id: "B1", customer_id: "C1", city: "Bengaluru", booking_status: "submitted", total_estimated_inr: 1500, created_at: now },
        { booking_id: "B2", customer_id: "C1", city: "Bengaluru", booking_status: "completed", total_estimated_inr: 2500, created_at: now },
        { booking_id: "B3", customer_id: "C2", city: "Chennai", booking_status: "cancelled", total_estimated_inr: 1000, created_at: now },
      ],
      customers: [{ customer_id: "C1" }, { customer_id: "C2" }],
      sahas: [
        { attendant_id: "S1", city: "Bengaluru", verification_status: "verified", availability_status: true },
        { attendant_id: "S2", city: "Chennai", verification_status: "pending", availability_status: false },
      ],
      orgs: [{ id: "O1", verification_status: "verified" }],
      payments: [{ amount: 2500, status: "paid", created_at: now }],
      invoices: [{ total_inr: 2500, tax_inr: 381, created_at: now }],
      sahaEarnings: [{ net_payout: 1800 }],
      partnerSettlements: [{ net_settlement_inr: 500 }],
      attendanceRows: [],
      feedbackRows: [{ rating: 5 }],
      incidents: [{ status: "open" }],
      complaints: [{ status: "resolved" }],
      filters: { days: "all", city: "all", serviceCategory: "all", bookingStatus: "all", workforceSource: "all" },
    });

    expect(res.filteredBookings).toHaveLength(3);
    expect(res.collectedCashInr).toBe(2500);
    expect(res.repeatCustomersCount).toBe(1);
    expect(res.avgRating).toBe(5);
    expect(res.openIncidentsCount).toBe(1);
    expect(res.openComplaintsCount).toBe(0);
    expect(res.predictiveInsights.length).toBeGreaterThan(0);
    expect(ADMIN_METRIC_DICTIONARY.length).toBeGreaterThanOrEqual(5);
  });
});
