export interface GlobalBiFilters {
  days: "all" | "7" | "30" | "90";
  city: string;
  serviceCategory: string;
  bookingStatus: string;
  workforceSource: "all" | "direct" | "partner";
}

export interface MetricDefinition {
  id: string;
  name: string;
  formula: string;
  source: string;
  dateField: string;
  inclusion: string;
  exclusion: string;
}

export const ADMIN_METRIC_DICTIONARY: MetricDefinition[] = [
  {
    id: "total_bookings",
    name: "Total Bookings",
    formula: "COUNT(bookings) excluding drafts",
    source: "public.bookings",
    dateField: "created_at",
    inclusion: "All submitted, active, completed, or cancelled customer bookings",
    exclusion: "Excludes incomplete drafts (booking_status = 'draft') and archived rows",
  },
  {
    id: "fulfilment_rate",
    name: "Service Fulfilment Rate",
    formula: "(Completed + Active Allocated Bookings) / Non-Draft Submitted Bookings × 100",
    source: "public.bookings",
    dateField: "created_at",
    inclusion: "Bookings progressing to assignment, active shift, or completion",
    exclusion: "Drafts",
  },
  {
    id: "collected_revenue",
    name: "Cash Collected Revenue (INR)",
    formula: "SUM(payments.amount) WHERE status IN ('paid', 'captured', 'completed')",
    source: "public.payments",
    dateField: "created_at",
    inclusion: "Verified settled payment gateway or bank receipts",
    exclusion: "Booking estimates, unpaid quotes, pending/failed attempts",
  },
  {
    id: "workforce_utilisation",
    name: "Workforce Utilisation Rate",
    formula: "Logged Attendance Hours / (Verified Active Sahas × Target Period Hours) × 100",
    source: "public.attendance & public.saha_profiles",
    dateField: "check_in_time",
    inclusion: "Verified active Sahas with logged attendance shifts",
    exclusion: "Unverified applicants, suspended accounts",
  },
  {
    id: "repeat_customer_rate",
    name: "Repeat Customer Rate",
    formula: "Customers with >= 2 non-cancelled bookings / Total Customers with >= 1 booking × 100",
    source: "public.bookings & public.customers",
    dateField: "created_at",
    inclusion: "Authenticated customers with verified booking history",
    exclusion: "Cancelled/draft-only bookings",
  },
];

export function withinDateWindow(iso?: string | null, days: GlobalBiFilters["days"] = "all"): boolean {
  if (days === "all" || !iso) return true;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= Number(days) * 24 * 60 * 60 * 1000;
}

export function withinPreviousWindow(iso?: string | null, days: GlobalBiFilters["days"] = "all"): boolean {
  if (days === "all" || !iso) return false;
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  const span = Number(days) * 24 * 60 * 60 * 1000;
  const age = Date.now() - ts;
  return age > span && age <= span * 2;
}

export function computeFilteredAdminAnalytics({
  bookings,
  customers,
  sahas,
  orgs,
  payments,
  invoices,
  sahaEarnings,
  partnerSettlements,
  attendanceRows,
  feedbackRows,
  incidents,
  complaints,
  filters,
}: {
  bookings: any[];
  customers: any[];
  sahas: any[];
  orgs: any[];
  payments: any[];
  invoices: any[];
  sahaEarnings: any[];
  partnerSettlements: any[];
  attendanceRows: any[];
  feedbackRows: any[];
  incidents: any[];
  complaints: any[];
  filters: GlobalBiFilters;
}) {
  const nonDraftBookings = bookings.filter((b) => b.booking_status !== "draft");
  const filteredBookings = nonDraftBookings.filter((b) => {
    const cityOk = filters.city === "all" || (b.city || "") === filters.city;
    const svcOk = filters.serviceCategory === "all" || (b.service_category || "") === filters.serviceCategory;
    const stOk = filters.bookingStatus === "all" || (b.booking_status || "") === filters.bookingStatus;
    const dateOk = withinDateWindow(b.created_at, filters.days);
    return cityOk && svcOk && stOk && dateOk;
  });

  const prevBookingsCount = nonDraftBookings.filter((b) => {
    const cityOk = filters.city === "all" || (b.city || "") === filters.city;
    const svcOk = filters.serviceCategory === "all" || (b.service_category || "") === filters.serviceCategory;
    return cityOk && svcOk && withinPreviousWindow(b.created_at, filters.days);
  }).length;

  const filteredSahas = sahas.filter((s) => {
    const cityOk = filters.city === "all" || (s.city || "") === filters.city;
    const isPartner = s.work_source === "partner" || Boolean(s.organisation_id);
    const srcOk =
      filters.workforceSource === "all" ||
      (filters.workforceSource === "partner" ? isPartner : !isPartner);
    return cityOk && srcOk;
  });

  const filteredPayments = payments.filter((p) => withinDateWindow(p.created_at, filters.days));
  const collectedCashInr = filteredPayments
    .filter((p) => ["paid", "captured", "completed"].includes(String(p.status || "").toLowerCase()))
    .reduce((acc, p) => acc + Number(p.amount || p.amount_inr || 0), 0);

  const failedPaymentsCount = filteredPayments.filter(
    (p) => String(p.status || "").toLowerCase() === "failed"
  ).length;

  const refundedInr = filteredPayments
    .filter((p) => String(p.status || "").toLowerCase() === "refunded")
    .reduce((acc, p) => acc + Number(p.amount || p.amount_inr || 0), 0);

  const grossBookingValueInr = filteredBookings
    .filter((b) => !["cancelled", "rejected"].includes(b.booking_status))
    .reduce((acc, b) => acc + Number(b.total_amount_inr || b.total_estimated_inr || b.pricing_summary?.total || 0), 0);

  const invoicedTotalInr = invoices
    .filter((i) => withinDateWindow(i.issued_at || i.created_at, filters.days))
    .reduce((acc, i) => acc + Number(i.total_amount || i.total_inr || 0), 0);

  const gstTotalInr = invoices
    .filter((i) => withinDateWindow(i.issued_at || i.created_at, filters.days))
    .reduce((acc, i) => acc + Number(i.gst_amount || i.tax_inr || 0), 0);

  const sahaPayoutsTotal = sahaEarnings
    .filter((e) => withinDateWindow(e.created_at, filters.days))
    .reduce((acc, e) => acc + Number(e.net_payout || 0), 0);

  const partnerSettlementsTotal = partnerSettlements
    .filter((s) => withinDateWindow(s.created_at, filters.days))
    .reduce((acc, s) => acc + Number(s.net_settlement_inr || 0), 0);

  const activeServicesCount = filteredBookings.filter((b) =>
    ["assigned", "saha_accepted", "confirmed", "in_progress"].includes(b.booking_status)
  ).length;
  const completedCount = filteredBookings.filter((b) => b.booking_status === "completed").length;
  const cancelledCount = filteredBookings.filter((b) =>
    ["cancelled", "rejected"].includes(b.booking_status)
  ).length;
  const unallocatedCount = filteredBookings.filter(
    (b) => !b.assigned_attendant_id && !["cancelled", "rejected", "completed"].includes(b.booking_status)
  ).length;

  const fulfilmentRatePct =
    filteredBookings.length > 0
      ? Math.round(((completedCount + activeServicesCount) / filteredBookings.length) * 100)
      : 0;

  // Customer Cohort & Repeat metrics
  const bookingsPerCustomer = new Map<string, number>();
  for (const b of filteredBookings) {
    const cid = b.customer_id || b.user_id;
    if (!["cancelled", "rejected"].includes(b.booking_status) && cid) {
      bookingsPerCustomer.set(cid, (bookingsPerCustomer.get(cid) || 0) + 1);
    }
  }
  const activeCustomersCount = bookingsPerCustomer.size;
  const repeatCustomersCount = Array.from(bookingsPerCustomer.values()).filter((n) => n >= 2).length;
  const repeatRatePct =
    activeCustomersCount > 0 ? Math.round((repeatCustomersCount / activeCustomersCount) * 100) : 0;

  // Quality & CSAT
  const avgRating =
    feedbackRows.length > 0
      ? Number(
          (
            feedbackRows.reduce((acc, f) => acc + Number(f.rating || 0), 0) / feedbackRows.length
          ).toFixed(2)
        )
      : null;

  // Logged hours & workforce utilisation
  const verifiedActiveSahas = filteredSahas.filter(
    (s) => s.verification_status === "verified" && s.account_status === "active"
  );
  const availableVerifiedSahas = verifiedActiveSahas.filter(
    (s) => s.availability_status === "available"
  );
  const totalLoggedHours = attendanceRows
    .filter((a) => withinDateWindow(a.check_in_time, filters.days))
    .reduce((acc, a) => acc + Number(a.working_hours || 0), 0);

  const periodDaysNum = filters.days === "all" ? 30 : Number(filters.days);
  const targetCapacityHours = Math.max(1, verifiedActiveSahas.length * periodDaysNum * 6);
  const workforceUtilisationPct =
    verifiedActiveSahas.length > 0
      ? Math.min(100, Math.round((totalLoggedHours / targetCapacityHours) * 100))
      : 0;

  // Funnel stages
  const funnel = [
    { stage: "Requests Submitted", count: filteredBookings.length },
    {
      stage: "Clinical / Ops Reviewed",
      count: filteredBookings.filter((b) => b.booking_status !== "submitted").length,
    },
    {
      stage: "Saha Allocated",
      count: filteredBookings.filter((b) => Boolean(b.assigned_attendant_id)).length,
    },
    {
      stage: "Confirmed / Active",
      count: filteredBookings.filter((b) =>
        ["saha_accepted", "confirmed", "in_progress", "completed"].includes(b.booking_status)
      ).length,
    },
    { stage: "Completed", count: completedCount },
  ];

  // Explainable Predictive Insights (rule-based, zero fake AI)
  const predictiveInsights: Array<{
    title: string;
    horizon: string;
    basis: string;
    explanation: string;
    severity: "high" | "medium" | "low";
  }> = [];

  if (unallocatedCount > availableVerifiedSahas.length) {
    predictiveInsights.push({
      title: "Short-Term Capacity Gap Alert",
      horizon: "Next 7 Days",
      basis: `${unallocatedCount} unallocated booking(s) vs ${availableVerifiedSahas.length} available verified Saha(s)`,
      explanation:
        "Unallocated active demand exceeds immediately available verified workforce. Dispatch a Partner Workforce Request or expedite pending verifications.",
      severity: "high",
    });
  }
  const pendingSahas = filteredSahas.filter((s) => (s.verification_status || "pending") === "pending").length;
  if (pendingSahas > 0) {
    predictiveInsights.push({
      title: "Verification Pipeline Unlock Opportunity",
      horizon: "Immediate",
      basis: `${pendingSahas} onboarded Saha(s) awaiting credential verification`,
      explanation:
        "Completing background and qualification reviews expands allocatable supply without new recruitment cost.",
      severity: "medium",
    });
  }
  const highCancelRatio =
    filteredBookings.length >= 4 && cancelledCount / filteredBookings.length >= 0.25;
  if (highCancelRatio) {
    predictiveInsights.push({
      title: "Elevated Cancellation Risk Trend",
      horizon: "Current Period",
      basis: `${cancelledCount} of ${filteredBookings.length} bookings cancelled/rejected`,
      explanation:
        "Review allocation turnaround SLA and customer rescheduling friction in affected city clusters.",
      severity: "high",
    });
  }
  if (predictiveInsights.length === 0) {
    predictiveInsights.push({
      title: "Balanced Operational Capacity",
      horizon: "Current Window",
      basis: `${availableVerifiedSahas.length} verified available Sahas against ${unallocatedCount} unallocated booking(s)`,
      explanation: "Supply covers active queue within healthy allocation thresholds.",
      severity: "low",
    });
  }

  return {
    filteredBookings,
    prevBookingsCount,
    filteredSahas,
    verifiedActiveSahasCount: verifiedActiveSahas.length,
    availableVerifiedSahasCount: availableVerifiedSahas.length,
    totalCustomersCount: customers.length,
    activeCustomersCount,
    repeatCustomersCount,
    repeatRatePct,
    activeServicesCount,
    completedCount,
    cancelledCount,
    unallocatedCount,
    fulfilmentRatePct,
    grossBookingValueInr,
    invoicedTotalInr,
    gstTotalInr,
    collectedCashInr,
    refundedInr,
    outstandingReceivablesInr: Math.max(0, invoicedTotalInr - collectedCashInr),
    sahaPayoutsTotal,
    partnerSettlementsTotal,
    failedPaymentsCount,
    avgRating,
    totalLoggedHours,
    workforceUtilisationPct,
    verifiedPartnersCount: orgs.filter((o) => o.verification_status === "verified").length,
    pendingPartnersCount: orgs.filter((o) => (o.verification_status || "pending") === "pending").length,
    openIncidentsCount: incidents.filter((i) => !["resolved", "closed"].includes(i.status)).length,
    openComplaintsCount: complaints.filter((c) => !["resolved", "closed"].includes(c.status)).length,
    funnel,
    predictiveInsights,
  };
}
