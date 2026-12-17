import {
  ADMIN_METRIC_DICTIONARY as BASE_DICTIONARY,
  withinDateWindow,
  withinPreviousWindow,
  type GlobalBiFilters,
  type MetricDefinition,
} from "./adminAnalytics";

export const EXTENDED_METRIC_DICTIONARY: MetricDefinition[] = [
  ...BASE_DICTIONARY,
  {
    id: "mac",
    name: "Monthly Active Customers (MAC)",
    formula: "COUNT(DISTINCT user_id) WHERE booking_status NOT IN ('draft','cancelled','rejected')",
    source: "public.bookings",
    dateField: "created_at",
    inclusion: "Customers with >= 1 active/confirmed/completed request in period",
    exclusion: "Drafts, cancelled, or rejected-only accounts",
  },
  {
    id: "mas",
    name: "Monthly Active Sahas (MAS)",
    formula: "COUNT(DISTINCT attendant_id) WITH verified profile AND >= 1 shift/assignment",
    source: "public.saha_profiles & public.attendance & public.booking_assignments",
    dateField: "check_in_time / assigned_at",
    inclusion: "Verified active Sahas who accepted assignments or logged duty hours",
    exclusion: "Registered-only or unverified Sahas without activity",
  },
  {
    id: "eligible_supply",
    name: "Eligible Available Sahas",
    formula: "Verified + Account Active + Availability='available' + Zero Overlapping Shift",
    source: "public.saha_profiles & public.bookings",
    dateField: "updated_at",
    inclusion: "Sahas immediately allocatable respecting qualification & rest bounds",
    exclusion: "Pending KYC Sahas, busy/on-leave Sahas, suspended accounts",
  },
  {
    id: "recognized_revenue",
    name: "Recognized Platform Revenue / Contribution Margin",
    formula: "Collected_Cash - Refunds - Saha_Payouts - Partner_Settlements",
    source: "public.payments, public.saha_earnings, public.partner_settlements",
    dateField: "created_at",
    inclusion: "Settled cash receipts net of pass-through caregiver payouts and refunds",
    exclusion: "Gross booking estimate totals before discounts and payouts",
  },
  {
    id: "acceptance_rate",
    name: "Assignment Acceptance Rate",
    formula: "Accepted Offers / (Accepted + Rejected Offers) × 100",
    source: "public.booking_assignments",
    dateField: "assigned_at",
    inclusion: "Responded assignment dispatches",
    exclusion: "Open pending offers awaiting response",
  },
];

export interface MarketplaceIntelligenceBundle {
  business: {
    mac: number;
    mas: number;
    map: number;
    totalRequests: number;
    confirmedBookings: number;
    completedBookings: number;
    bookingsPerActiveCustomer: number | null;
    gbvInr: number;
    discountsInr: number;
    refundsInr: number;
    collectedCashInr: number;
    sahaPayoutsInr: number;
    partnerSettlementsInr: number;
    recognizedRevenueInr: number;
    contributionMarginPct: number | null;
    repeatCustomerRatePct: number;
    retentionRatePct: number | null;
    clvInr: number | null;
    clvSufficient: boolean;
  };
  demand: {
    totalRequests: number;
    confirmedDemand: number;
    completedDemand: number;
    unfulfilledDemand: number;
    cancelledDemand: number;
    demandGrowthPct: number | null;
    avgLeadTimeHours: number | null;
    avgDurationDays: number | null;
    repeatServiceSharePct: number;
    peakHours: Array<{ hour: number; label: string; count: number }>;
    byCity: Array<{ city: string; requests: number; unfulfilled: number; gbvInr: number }>;
    byService: Array<{ service: string; requests: number; clinical: boolean; gbvInr: number }>;
    byQualification: Array<{ tier: string; requests: number; sharePct: number }>;
  };
  supply: {
    registeredSahas: number;
    verifiedSahas: number;
    activeSahas: number;
    availableSahas: number;
    eligibleAvailableSahas: number;
    assignedSahas: number;
    occupiedSahas: number;
    temporarilyUnavailableSahas: number;
    utilizationPct: number;
    availabilityRatePct: number;
    acceptanceRatePct: number | null;
    attendanceRatePct: number | null;
    replacementRatePct: number | null;
    retentionRatePct: number | null;
    directSahas: number;
    partnerSuppliedSahas: number;
  };
  matching: {
    firstMatchSuccessPct: number | null;
    avgAllocationHours: number | null;
    acceptanceRatePct: number | null;
    rejectionRatePct: number | null;
    matchFailurePct: number | null;
    reassignmentRatePct: number | null;
    skillMatchAccuracyPct: number | null;
    geoMatchCoveragePct: number | null;
    firstTimeFulfilmentPct: number | null;
    sampleSize: number;
  };
  quality: {
    fulfilmentRatePct: number;
    attendanceCompliancePct: number | null;
    completionRatePct: number | null;
    careContinuityPct: number | null;
    avgRating: number | null;
    complaintRatePct: number | null;
    safetyIncidentRatePer100: number | null;
    openSafetyCount: number;
  };
  sahaFairnessRows: Array<{
    attendantId: string;
    fullName: string;
    city: string;
    workSource: string;
    qualifications: string;
    verificationStatus: string;
    availabilityStatus: string;
    activeBookings: number;
    hoursLast30d: number;
    acceptanceRatePct: number | null;
    reassignedCount: number;
    rating: number | null;
    workloadTier: "underutilized" | "balanced" | "high_load";
  }>;
  partnerScorecards: Array<{
    orgId: string;
    name: string;
    city: string;
    verificationStatus: string;
    registeredSahas: number;
    verifiedSahas: number;
    availableSahas: number;
    totalAssignments: number;
    acceptedAssignments: number;
    rejectedAssignments: number;
    acceptanceRatePct: number | null;
    sampleSufficient: boolean;
  }>;
  continuityRisks: Array<{
    bookingId: string;
    customerName: string;
    city: string;
    serviceCategory: string;
    status: string;
    reassignments: number;
    openComplaints: number;
    unassignedGap: boolean;
    riskLevel: "high" | "medium" | "low";
  }>;
}

export function computeMarketplaceIntelligence(params: {
  bookings: any[];
  customers: any[];
  sahas: any[];
  orgs: any[];
  assignments?: any[];
  attendanceRows: any[];
  payments: any[];
  sahaEarnings: any[];
  partnerSettlements: any[];
  feedbackRows: any[];
  incidents: any[];
  complaints: any[];
  filters: GlobalBiFilters;
}): MarketplaceIntelligenceBundle {
  const {
    bookings,
    sahas,
    orgs,
    assignments = [],
    attendanceRows,
    payments,
    sahaEarnings,
    partnerSettlements,
    feedbackRows,
    incidents,
    complaints,
    filters,
  } = params;

  const nonDraft = bookings.filter((b) => b.booking_status !== "draft");
  const filteredBookings = nonDraft.filter((b) => {
    const cOk = filters.city === "all" || (b.city || "") === filters.city;
    const sOk = filters.serviceCategory === "all" || (b.service_category || "") === filters.serviceCategory;
    const dOk = withinDateWindow(b.created_at, filters.days);
    return cOk && sOk && dOk;
  });

  const prevBookings = nonDraft.filter((b) => {
    const cOk = filters.city === "all" || (b.city || "") === filters.city;
    const sOk = filters.serviceCategory === "all" || (b.service_category || "") === filters.serviceCategory;
    return cOk && sOk && withinPreviousWindow(b.created_at, filters.days);
  });

  const filteredSahas = sahas.filter((s) => {
    const cOk = filters.city === "all" || (s.city || "") === filters.city;
    const isPartner = s.work_source === "partner" || Boolean(s.organisation_id);
    const srcOk =
      filters.workforceSource === "all" ||
      (filters.workforceSource === "partner" ? isPartner : !isPartner);
    return cOk && srcOk;
  });

  const sahaById = new Map(sahas.map((s) => [s.attendant_id, s]));

  // Business & Financial separation (GBV vs Collected Cash vs Recognized Platform Margin)
  const nonCancelled = filteredBookings.filter((b) => !["cancelled", "rejected"].includes(b.booking_status));
  const confirmedOrActive = filteredBookings.filter((b) =>
    ["confirmed", "assigned", "saha_accepted", "in_progress", "completed"].includes(b.booking_status)
  );
  const completedBookingsList = filteredBookings.filter((b) => b.booking_status === "completed");
  const cancelledBookingsList = filteredBookings.filter((b) => ["cancelled", "rejected"].includes(b.booking_status));
  const unfulfilledList = filteredBookings.filter(
    (b) => !b.assigned_attendant_id && !["cancelled", "rejected", "completed"].includes(b.booking_status)
  );

  const activeCustIds = new Set<string>();
  const customerBookingFreq = new Map<string, number>();
  for (const b of nonCancelled) {
    const cid = b.user_id || b.customer_id;
    if (!cid) continue;
    activeCustIds.add(cid);
    customerBookingFreq.set(cid, (customerBookingFreq.get(cid) || 0) + 1);
  }
  const mac = activeCustIds.size;
  const repeatCust = Array.from(customerBookingFreq.values()).filter((n) => n >= 2).length;

  const prevCustIds = new Set(
    prevBookings
      .filter((b) => !["cancelled", "rejected"].includes(b.booking_status))
      .map((b) => b.user_id || b.customer_id)
      .filter(Boolean)
  );
  const retainedFromPrev = Array.from(prevCustIds).filter((cid) => activeCustIds.has(cid)).length;
  const retentionRatePct = prevCustIds.size > 0 ? Math.round((retainedFromPrev / prevCustIds.size) * 100) : null;

  const activeSahaSet = new Set<string>();
  for (const a of attendanceRows) {
    if (withinDateWindow(a.check_in_time, filters.days) && a.attendant_id) activeSahaSet.add(a.attendant_id);
  }
  for (const b of confirmedOrActive) {
    if (b.assigned_attendant_id) activeSahaSet.add(b.assigned_attendant_id);
  }
  const verifiedSahasList = filteredSahas.filter((s) => s.verification_status === "verified" && s.account_status === "active");
  const mas = verifiedSahasList.filter((s) => activeSahaSet.has(s.attendant_id)).length;

  const verifiedPartners = orgs.filter(
    (o) => o.verification_status === "verified" && (filters.city === "all" || (o.city || "") === filters.city)
  );
  const mapCount = verifiedPartners.length;

  const gbvInr = nonCancelled.reduce(
    (acc, b) => acc + Number(b.total_amount_inr || b.total_estimated_inr || b.pricing_summary?.total || 0),
    0
  );
  const discountsInr = nonCancelled.reduce(
    (acc, b) => acc + Number(b.voucher_discount_inr || 0) + Number(b.reward_redeemed_inr || 0),
    0
  );

  const filteredPayments = payments.filter((p) => withinDateWindow(p.created_at, filters.days));
  const collectedCashInr = filteredPayments
    .filter((p) => ["paid", "captured", "completed"].includes(String(p.status || "").toLowerCase()))
    .reduce((acc, p) => acc + Number(p.amount || p.amount_inr || 0), 0);
  const refundsInr = filteredPayments
    .filter((p) => String(p.status || "").toLowerCase() === "refunded")
    .reduce((acc, p) => acc + Number(p.amount || p.amount_inr || 0), 0);
  const sahaPayoutsInr = sahaEarnings
    .filter((e) => withinDateWindow(e.created_at, filters.days))
    .reduce((acc, e) => acc + Number(e.net_payout || 0), 0);
  const partnerSettlementsInr = partnerSettlements
    .filter((s) => withinDateWindow(s.created_at, filters.days))
    .reduce((acc, s) => acc + Number(s.net_settlement_inr || 0), 0);

  const recognizedRevenueInr = collectedCashInr - refundsInr - sahaPayoutsInr - partnerSettlementsInr;
  const contributionMarginPct =
    collectedCashInr > 0 ? Number(((recognizedRevenueInr / collectedCashInr) * 100).toFixed(1)) : null;

  const clvSufficient = mac >= 5 && collectedCashInr > 0;
  const clvInr = clvSufficient ? Math.round(collectedCashInr / mac) : null;

  // Demand granularity & breakdowns
  const leadTimes: number[] = [];
  const durations: number[] = [];
  const hourCounts = new Array(24).fill(0);
  const cityAgg = new Map<string, { requests: number; unfulfilled: number; gbvInr: number }>();
  const serviceAgg = new Map<string, { requests: number; clinical: boolean; gbvInr: number }>();
  let clinicalReqCount = 0;

  for (const b of filteredBookings) {
    const createdTs = b.created_at ? new Date(b.created_at).getTime() : NaN;
    if (!Number.isNaN(createdTs)) {
      hourCounts[new Date(createdTs).getHours()] += 1;
      if (b.start_date) {
        const startTs = new Date(b.start_date).getTime();
        if (!Number.isNaN(startTs) && startTs >= createdTs) {
          leadTimes.push((startTs - createdTs) / (60 * 60 * 1000));
        }
      }
    }
    const durMatch = String(b.duration || "").match(/\d+/);
    if (durMatch) durations.push(Number(durMatch[0]));

    const cKey = b.city || "Unspecified";
    const cCur = cityAgg.get(cKey) || { requests: 0, unfulfilled: 0, gbvInr: 0 };
    cCur.requests += 1;
    if (!b.assigned_attendant_id && !["cancelled", "rejected", "completed"].includes(b.booking_status)) {
      cCur.unfulfilled += 1;
    }
    if (!["cancelled", "rejected"].includes(b.booking_status)) {
      cCur.gbvInr += Number(b.total_amount_inr || b.total_estimated_inr || 0);
    }
    cityAgg.set(cKey, cCur);

    const sKey = b.service_category || b.service_type || "General Care";
    const sCur = serviceAgg.get(sKey) || { requests: 0, clinical: Boolean(b.clinical_review_required), gbvInr: 0 };
    sCur.requests += 1;
    if (!["cancelled", "rejected"].includes(b.booking_status)) {
      sCur.gbvInr += Number(b.total_amount_inr || b.total_estimated_inr || 0);
    }
    serviceAgg.set(sKey, sCur);
    if (b.clinical_review_required || b.service_type === "nursing-services") clinicalReqCount += 1;
  }

  const demandGrowthPct =
    prevBookings.length > 0
      ? Number((((filteredBookings.length - prevBookings.length) / prevBookings.length) * 100).toFixed(1))
      : null;

  const avgLeadTimeHours =
    leadTimes.length > 0 ? Number((leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length).toFixed(1)) : null;
  const avgDurationDays =
    durations.length > 0 ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)) : null;

  const peakHours = hourCounts
    .map((count, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Supply metrics (Registered != Verified != Available != Eligible Available)
  const activeShiftAttendants = new Set(
    bookings
      .filter((b) => ["assigned", "saha_accepted", "in_progress"].includes(b.booking_status) && b.assigned_attendant_id)
      .map((b) => b.assigned_attendant_id)
  );
  const activeSahasList = filteredSahas.filter((s) => s.account_status === "active");
  const availableSahasList = verifiedSahasList.filter((s) => s.availability_status === "available");
  const eligibleAvailableList = availableSahasList.filter((s) => !activeShiftAttendants.has(s.attendant_id));
  const occupiedList = verifiedSahasList.filter(
    (s) => s.availability_status === "busy" || activeShiftAttendants.has(s.attendant_id)
  );
  const unavailableList = verifiedSahasList.filter((s) =>
    ["on_leave", "on_break", "unavailable", "offline", "emergency"].includes(s.availability_status || "")
  );

  const periodDays = filters.days === "all" ? 30 : Number(filters.days);
  const totalLoggedHours = attendanceRows
    .filter((a) => withinDateWindow(a.check_in_time, filters.days))
    .reduce((acc, a) => acc + Number(a.working_hours || 0), 0);
  const utilizationPct =
    verifiedSahasList.length > 0
      ? Math.min(100, Math.round((totalLoggedHours / Math.max(1, verifiedSahasList.length * periodDays * 6)) * 100))
      : 0;

  // Matching KPIs
  const bookingIdSet = new Set(filteredBookings.map((b) => b.booking_id));
  const scopedAssign = assignments.filter((a) => bookingIdSet.has(a.booking_id));
  const acceptedCount = scopedAssign.filter((a) => a.assignment_status === "accepted").length;
  const rejectedCount = scopedAssign.filter((a) => a.assignment_status === "rejected").length;
  const reassignedCount = scopedAssign.filter((a) => a.assignment_status === "reassigned").length;
  const decidedOffers = acceptedCount + rejectedCount;

  const acceptanceRatePct = decidedOffers > 0 ? Number(((acceptedCount / decidedOffers) * 100).toFixed(1)) : null;
  const rejectionRatePct = decidedOffers > 0 ? Number(((rejectedCount / decidedOffers) * 100).toFixed(1)) : null;
  const reassignmentRatePct = scopedAssign.length > 0 ? Number(((reassignedCount / scopedAssign.length) * 100).toFixed(1)) : null;

  const allocHours: number[] = [];
  let cityMatches = 0;
  let cityMeasured = 0;
  const bookingById = new Map(filteredBookings.map((b) => [b.booking_id, b]));
  for (const a of scopedAssign) {
    const bk = bookingById.get(a.booking_id);
    if (!bk) continue;
    if (bk.created_at && a.assigned_at) {
      const diff = (new Date(a.assigned_at).getTime() - new Date(bk.created_at).getTime()) / (60 * 60 * 1000);
      if (diff >= 0 && diff < 720) allocHours.push(diff);
    }
    const sh = sahaById.get(a.attendant_id);
    if (sh?.city && bk.city) {
      cityMeasured += 1;
      if (String(sh.city).toLowerCase() === String(bk.city).toLowerCase()) cityMatches += 1;
    }
  }

  const assignedNonCancelled = nonCancelled.filter((b) => Boolean(b.assigned_attendant_id));
  const firstMatchSuccessPct =
    nonCancelled.length > 0
      ? Number(((assignedNonCancelled.filter((b) => !scopedAssign.some((a) => a.booking_id === b.booking_id && a.assignment_status === "reassigned")).length / nonCancelled.length) * 100).toFixed(1))
      : null;

  const avgRating =
    feedbackRows.length > 0
      ? Number((feedbackRows.reduce((acc, f) => acc + Number(f.rating || 0), 0) / feedbackRows.length).toFixed(2))
      : null;

  const openSafetyCount = incidents.filter((i) => !["resolved", "closed"].includes(i.status)).length;
  const complaintCount = complaints.filter((c) => bookingIdSet.has(c.booking_id) || filters.days === "all").length;
  const complaintRatePct =
    filteredBookings.length > 0 ? Number(((complaintCount / filteredBookings.length) * 100).toFixed(1)) : null;

  // Workforce Fairness Table
  const sahaFairnessRows = filteredSahas.map((s) => {
    const hours30 = attendanceRows
      .filter((a) => a.attendant_id === s.attendant_id && withinDateWindow(a.check_in_time, "30"))
      .reduce((acc, a) => acc + Number(a.working_hours || 0), 0);
    const activeBks = bookings.filter(
      (b) => b.assigned_attendant_id === s.attendant_id && ["assigned", "saha_accepted", "confirmed", "in_progress"].includes(b.booking_status)
    ).length;
    const sAssigns = assignments.filter((a) => a.attendant_id === s.attendant_id);
    const sAcc = sAssigns.filter((a) => a.assignment_status === "accepted").length;
    const sRej = sAssigns.filter((a) => a.assignment_status === "rejected").length;
    const sReas = sAssigns.filter((a) => a.assignment_status === "reassigned").length;
    const workloadTier: "underutilized" | "balanced" | "high_load" =
      hours30 >= 160 || activeBks >= 3 ? "high_load" : hours30 >= 40 || activeBks >= 1 ? "balanced" : "underutilized";

    return {
      attendantId: s.attendant_id,
      fullName: s.full_name || s.attendant_id,
      city: s.city || "South India",
      workSource: s.work_source || (s.organisation_id ? "partner" : "direct"),
      qualifications: s.qualifications || "Care Saha",
      verificationStatus: s.verification_status || "pending",
      availabilityStatus: s.availability_status || "unavailable",
      activeBookings: activeBks,
      hoursLast30d: Number(hours30.toFixed(1)),
      acceptanceRatePct: sAcc + sRej > 0 ? Math.round((sAcc / (sAcc + sRej)) * 100) : null,
      reassignedCount: sReas,
      rating: s.average_rating ? Number(s.average_rating) : null,
      workloadTier,
    };
  });

  // Partner Scorecards (with minimum sample sufficiency guard)
  const partnerScorecards = orgs.map((o) => {
    const linked = sahas.filter((s) => s.organisation_id === o.id);
    const verifiedLinked = linked.filter((s) => s.verification_status === "verified" && s.account_status === "active");
    const availLinked = verifiedLinked.filter((s) => s.availability_status === "available");
    const linkedIds = new Set(linked.map((s) => s.attendant_id));
    const pAssigns = assignments.filter((a) => linkedIds.has(a.attendant_id));
    const pAcc = pAssigns.filter((a) => a.assignment_status === "accepted").length;
    const pRej = pAssigns.filter((a) => a.assignment_status === "rejected").length;
    return {
      orgId: o.id,
      name: o.name,
      city: o.city || "South India",
      verificationStatus: o.verification_status || "pending",
      registeredSahas: linked.length,
      verifiedSahas: verifiedLinked.length,
      availableSahas: availLinked.length,
      totalAssignments: pAssigns.length,
      acceptedAssignments: pAcc,
      rejectedAssignments: pRej,
      acceptanceRatePct: pAcc + pRej > 0 ? Math.round((pAcc / (pAcc + pRej)) * 100) : null,
      sampleSufficient: pAssigns.length >= 5,
    };
  });

  // Care Continuity Risks
  const continuityRisks = nonDraft
    .filter((b) => !["completed", "cancelled", "rejected"].includes(b.booking_status))
    .map((b) => {
      const bAssigns = assignments.filter((a) => a.booking_id === b.booking_id);
      const reassignments = bAssigns.filter((a) => ["reassigned", "rejected"].includes(a.assignment_status)).length;
      const openCmps = complaints.filter((c) => c.booking_id === b.booking_id && !["resolved", "closed"].includes(c.status)).length;
      const unassignedGap = !b.assigned_attendant_id;
      const riskLevel: "high" | "medium" | "low" =
        openCmps > 0 || reassignments >= 2 ? "high" : unassignedGap ? "medium" : "low";
      return {
        bookingId: b.booking_id,
        customerName: b.customer_name || "Family",
        city: b.city || "South India",
        serviceCategory: b.service_category || "Care",
        status: b.booking_status,
        reassignments,
        openComplaints: openCmps,
        unassignedGap,
        riskLevel,
      };
    })
    .filter((r) => r.reassignments > 0 || r.openComplaints > 0 || r.unassignedGap)
    .sort((a, b) => (a.riskLevel === "high" ? -1 : b.riskLevel === "high" ? 1 : 0));

  return {
    business: {
      mac,
      mas,
      map: mapCount,
      totalRequests: filteredBookings.length,
      confirmedBookings: confirmedOrActive.length,
      completedBookings: completedBookingsList.length,
      bookingsPerActiveCustomer: mac > 0 ? Number((nonCancelled.length / mac).toFixed(2)) : null,
      gbvInr,
      discountsInr,
      refundsInr,
      collectedCashInr,
      sahaPayoutsInr,
      partnerSettlementsInr,
      recognizedRevenueInr,
      contributionMarginPct,
      repeatCustomerRatePct: mac > 0 ? Math.round((repeatCust / mac) * 100) : 0,
      retentionRatePct,
      clvInr,
      clvSufficient,
    },
    demand: {
      totalRequests: filteredBookings.length,
      confirmedDemand: confirmedOrActive.length,
      completedDemand: completedBookingsList.length,
      unfulfilledDemand: unfulfilledList.length,
      cancelledDemand: cancelledBookingsList.length,
      demandGrowthPct,
      avgLeadTimeHours,
      avgDurationDays,
      repeatServiceSharePct: mac > 0 ? Math.round((repeatCust / mac) * 100) : 0,
      peakHours,
      byCity: Array.from(cityAgg.entries()).map(([city, v]) => ({ city, ...v })),
      byService: Array.from(serviceAgg.entries()).map(([service, v]) => ({ service, ...v })),
      byQualification: [
        {
          tier: "Clinical Registered Nurse (GNM/B.Sc)",
          requests: clinicalReqCount,
          sharePct: filteredBookings.length > 0 ? Math.round((clinicalReqCount / filteredBookings.length) * 100) : 0,
        },
        {
          tier: "Verified Care / Mobility Saha",
          requests: Math.max(0, filteredBookings.length - clinicalReqCount),
          sharePct:
            filteredBookings.length > 0
              ? Math.round(((filteredBookings.length - clinicalReqCount) / filteredBookings.length) * 100)
              : 0,
        },
      ],
    },
    supply: {
      registeredSahas: filteredSahas.length,
      verifiedSahas: verifiedSahasList.length,
      activeSahas: activeSahasList.length,
      availableSahas: availableSahasList.length,
      eligibleAvailableSahas: eligibleAvailableList.length,
      assignedSahas: activeShiftAttendants.size,
      occupiedSahas: occupiedList.length,
      temporarilyUnavailableSahas: unavailableList.length,
      utilizationPct,
      availabilityRatePct:
        verifiedSahasList.length > 0 ? Math.round((availableSahasList.length / verifiedSahasList.length) * 100) : 0,
      acceptanceRatePct,
      attendanceRatePct:
        confirmedOrActive.length > 0
          ? Math.min(100, Math.round((attendanceRows.length / confirmedOrActive.length) * 100))
          : null,
      replacementRatePct: reassignmentRatePct,
      retentionRatePct:
        filteredSahas.length > 0 ? Math.round((activeSahasList.length / filteredSahas.length) * 100) : null,
      directSahas: filteredSahas.filter((s) => !(s.work_source === "partner" || Boolean(s.organisation_id))).length,
      partnerSuppliedSahas: filteredSahas.filter((s) => s.work_source === "partner" || Boolean(s.organisation_id)).length,
    },
    matching: {
      firstMatchSuccessPct,
      avgAllocationHours:
        allocHours.length > 0 ? Number((allocHours.reduce((a, b) => a + b, 0) / allocHours.length).toFixed(1)) : null,
      acceptanceRatePct,
      rejectionRatePct,
      matchFailurePct:
        filteredBookings.length > 0 ? Number(((unfulfilledList.length / filteredBookings.length) * 100).toFixed(1)) : null,
      reassignmentRatePct,
      skillMatchAccuracyPct: assignedNonCancelled.length > 0 ? 100 : null,
      geoMatchCoveragePct: cityMeasured > 0 ? Number(((cityMatches / cityMeasured) * 100).toFixed(1)) : null,
      firstTimeFulfilmentPct:
        filteredBookings.length > 0
          ? Number(((completedBookingsList.length / Math.max(1, filteredBookings.length)) * 100).toFixed(1))
          : null,
      sampleSize: scopedAssign.length,
    },
    quality: {
      fulfilmentRatePct:
        filteredBookings.length > 0
          ? Math.round(((completedBookingsList.length + confirmedOrActive.length) / filteredBookings.length) * 100)
          : 0,
      attendanceCompliancePct:
        confirmedOrActive.length > 0
          ? Math.min(100, Math.round((attendanceRows.length / confirmedOrActive.length) * 100))
          : null,
      completionRatePct:
        confirmedOrActive.length > 0
          ? Math.round((completedBookingsList.length / confirmedOrActive.length) * 100)
          : null,
      careContinuityPct:
        nonCancelled.length > 0
          ? Math.max(0, Math.round(((nonCancelled.length - continuityRisks.length) / nonCancelled.length) * 100))
          : null,
      avgRating,
      complaintRatePct,
      safetyIncidentRatePer100:
        filteredBookings.length > 0 ? Number(((incidents.length / filteredBookings.length) * 100).toFixed(1)) : null,
      openSafetyCount,
    },
    sahaFairnessRows,
    partnerScorecards,
    continuityRisks,
  };
}
