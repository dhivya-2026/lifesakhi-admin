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
import { computeMarketplaceIntelligence, EXTENDED_METRIC_DICTIONARY } from "../lib/marketplaceMetrics";
import {
  buildTimeSeriesBuckets,
  computeSupplyDemandGapBySkillCity,
  detectOperationalAnomalies,
  forecastDemandSeries,
} from "../lib/timeSeriesForecast";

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

  it("computes Uber-adapted marketplace KPIs, time-series forecasting with MAE/WAPE, and skill-partitioned supply gaps cleanly", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = Date.now();
    const bookings = Array.from({ length: 10 }, (_, idx) => ({
      booking_id: `BK-${idx + 1}`,
      user_id: `CUS-${(idx % 3) + 1}`,
      city: idx % 2 === 0 ? "Chennai" : "Bengaluru",
      service_category: idx < 4 ? "Nursing Services" : "Elderly Care",
      service_type: idx < 4 ? "nursing-services" : "elderly-care",
      clinical_review_required: idx < 4,
      booking_status: idx < 6 && idx !== 0 && idx !== 2 ? "completed" : "submitted",
      assigned_attendant_id: idx < 6 && idx !== 0 && idx !== 2 ? "SAHA-1" : null,
      total_amount_inr: 2000,
      created_at: new Date(now - (10 - idx) * dayMs).toISOString(),
    }));
    const sahas = [
      { attendant_id: "SAHA-1", city: "Bengaluru", qualifications: "Caregiver", verification_status: "verified", account_status: "active", availability_status: "available" },
      { attendant_id: "SAHA-2", city: "Chennai", qualifications: "Caregiver", verification_status: "pending", account_status: "active", availability_status: "available" },
    ];
    const filters = { days: "all" as const, city: "all", serviceCategory: "all", bookingStatus: "all", workforceSource: "all" as const };

    const mkt = computeMarketplaceIntelligence({
      bookings,
      customers: [{ customer_id: "CUS-1" }, { customer_id: "CUS-2" }, { customer_id: "CUS-3" }],
      sahas,
      orgs: [{ id: "ORG-1", name: "Chennai Care NGO", city: "Chennai", verification_status: "verified" }],
      assignments: [{ booking_id: "BK-1", attendant_id: "SAHA-1", assignment_status: "accepted" }],
      attendanceRows: [{ attendant_id: "SAHA-1", check_in_time: new Date(now - dayMs).toISOString(), working_hours: 8 }],
      payments: [{ status: "captured", amount: 12000, created_at: new Date(now - dayMs).toISOString() }],
      sahaEarnings: [{ net_payout: 7000, created_at: new Date(now - dayMs).toISOString() }],
      partnerSettlements: [{ net_settlement_inr: 1000, created_at: new Date(now - dayMs).toISOString() }],
      feedbackRows: [{ rating: 5 }],
      incidents: [],
      complaints: [],
      filters,
    });

    // Strict separation: registered != verified != eligible; GBV separated from Recognized Margin
    expect(mkt.business.mac).toBe(3);
    expect(mkt.supply.registeredSahas).toBe(2);
    expect(mkt.supply.verifiedSahas).toBe(1);
    expect(mkt.business.gbvInr).toBe(20000);
    expect(mkt.business.recognizedRevenueInr).toBe(4000);
    expect(mkt.business.clvSufficient).toBe(false);
    expect(EXTENDED_METRIC_DICTIONARY.length).toBeGreaterThanOrEqual(10);

    // Time-series & Forecast Backtesting + Sparse 90d protection
    const buckets = buildTimeSeriesBuckets({ bookings, attendanceRows: [], filters, granularity: "daily" });
    expect(buckets.length).toBeGreaterThanOrEqual(7);
    const fc7 = forecastDemandSeries(buckets, "7d");
    expect(fc7.dataSufficiency).not.toBe("insufficient");
    expect(fc7.points).toHaveLength(7);
    expect(fc7.mae).not.toBeNull();

    const fc90Sparse = forecastDemandSeries(buckets, "90d");
    expect(fc90Sparse.dataSufficiency).toBe("insufficient");

    // Non-nurse Saha must NEVER be counted as clinical nursing supply
    const gaps = computeSupplyDemandGapBySkillCity({ bookings, sahas, sahaSkills: [], horizonDays: 7 });
    const chennaiNursing = gaps.find((g) => g.city === "Chennai" && g.skillGroup === "Clinical Nursing (GNM/B.Sc)")!;
    expect(chennaiNursing.eligibleSahasCount).toBe(0);
    expect(chennaiNursing.status).toBe("Critical Shortage");

    const anomalies = detectOperationalAnomalies({
      buckets,
      bookings,
      assignments: [],
      incidents: [],
      complaints: [],
      supplyGaps: gaps,
    });
    expect(anomalies.some((a) => a.city === "Chennai" && a.severity === "critical")).toBe(true);
  });
});
