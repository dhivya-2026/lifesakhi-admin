import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  IndianRupee,
  ShieldAlert,
  TrendingUp,
  Users,
} from "lucide-react";
import type { AdminNavId } from "../../lib/adminPermissions";
import type { GlobalBiFilters } from "../../lib/adminAnalytics";
import { AdminStatusBadge, MetricInfoTooltip } from "./AdminUi";

export function ExecutiveOverviewModule({
  view,
  adminEmail,
  role,
  analytics,
  marketplace,
  filters,
  bookings,
  sahas,
  orgs,
  incidents,
  complaints,
  attendanceCorrections,
  payments,
  settlements,
  auditLogs,
  socialImpact,
  onNavigate,
}: {
  view: "overview" | "action_centre";
  adminEmail: string;
  role: string;
  analytics: any;
  marketplace?: any;
  filters: GlobalBiFilters;
  bookings: any[];
  sahas: any[];
  orgs: any[];
  incidents: any[];
  complaints: any[];
  attendanceCorrections: any[];
  payments: any[];
  settlements: any[];
  auditLogs: any[];
  socialImpact: any;
  onNavigate: (tab: AdminNavId) => void;
}) {
  const [priorityFilter, setPriorityFilter] = useState("all");

  const pendingSahas = sahas.filter((s) => (s.verification_status || "pending") === "pending");
  const pendingOrgs = orgs.filter((o) => ["pending", "under_review"].includes(o.verification_status || "pending"));
  const unallocatedBookings = bookings.filter(
    (b) => !b.assigned_attendant_id && !["cancelled", "rejected", "completed", "draft"].includes(b.booking_status)
  );
  const pendingCorrections = attendanceCorrections.filter((c) => c.status === "pending");
  const openIncidents = incidents.filter((i) => !["resolved", "closed"].includes(i.status));
  const openComplaints = complaints.filter((c) => !["resolved", "closed"].includes(c.status));
  const failedPayments = payments.filter((p) => p.status === "failed");
  const pendingSettlements = settlements.filter((s) => s.status === "pending");

  const actionItems = useMemo(() => {
    const items: Array<{
      id: string;
      priority: "critical" | "high" | "medium";
      category: string;
      title: string;
      ref: string;
      target: AdminNavId;
      cta: string;
    }> = [];

    for (const inc of openIncidents) {
      items.push({
        id: `inc-${inc.id}`,
        priority: inc.severity === "critical" ? "critical" : "high",
        category: "Safety / SOS",
        title: `${inc.category.replace(/_/g, " ")}: ${inc.description}`,
        ref: inc.incident_code,
        target: "quality_safety",
        cta: "Investigate",
      });
    }
    for (const bk of unallocatedBookings.slice(0, 12)) {
      items.push({
        id: `bk-${bk.booking_id}`,
        priority: bk.clinical_review_required ? "critical" : "high",
        category: "Booking Allocation",
        title: `Unallocated ${bk.service_category} in ${bk.city} (${bk.start_date || "TBD"})`,
        ref: bk.booking_id,
        target: "allocation",
        cta: "Match Saha",
      });
    }
    for (const corr of pendingCorrections) {
      items.push({
        id: `corr-${corr.id}`,
        priority: "medium",
        category: "Attendance Correction",
        title: `${corr.attendant_id} requested ${corr.request_type.replace(/_/g, " ")} correction`,
        ref: corr.booking_id,
        target: "attendance",
        cta: "Review",
      });
    }
    for (const s of pendingSahas.slice(0, 8)) {
      items.push({
        id: `saha-${s.attendant_id}`,
        priority: "medium",
        category: "Saha Verification",
        title: `Verify ${s.full_name} (${s.city || "South India"} · ${s.qualifications || "Caregiver"})`,
        ref: s.attendant_id,
        target: "workforce",
        cta: "Verify Saha",
      });
    }
    for (const o of pendingOrgs.slice(0, 6)) {
      items.push({
        id: `org-${o.id}`,
        priority: "medium",
        category: "Partner Verification",
        title: `Approve Partner Organisation ${o.name} (${o.city || ""})`,
        ref: o.org_code,
        target: "partners",
        cta: "Review Partner",
      });
    }
    for (const cmp of openComplaints) {
      items.push({
        id: `cmp-${cmp.id}`,
        priority: "high",
        category: "Complaint",
        title: `${cmp.category}: ${cmp.details}`,
        ref: cmp.booking_id || String(cmp.id).slice(0, 8),
        target: "quality_safety",
        cta: "Resolve",
      });
    }
    for (const p of failedPayments) {
      items.push({
        id: `pay-${p.id}`,
        priority: "high",
        category: "Failed Payment",
        title: `Payment retry needed (${p.booking_id}) — ₹${Number(p.amount || 0).toLocaleString("en-IN")}`,
        ref: p.payment_ref || String(p.id).slice(0, 8),
        target: "finance",
        cta: "Review Billing",
      });
    }
    for (const stl of pendingSettlements) {
      items.push({
        id: `stl-${stl.id}`,
        priority: "medium",
        category: "Partner Settlement",
        title: `Approve settlement ${stl.settlement_code} (₹${Number(stl.net_settlement_inr || 0).toLocaleString("en-IN")})`,
        ref: stl.settlement_code,
        target: "finance",
        cta: "Approve",
      });
    }

    return items.filter((i) => priorityFilter === "all" || i.priority === priorityFilter);
  }, [
    openIncidents,
    unallocatedBookings,
    pendingCorrections,
    pendingSahas,
    pendingOrgs,
    openComplaints,
    failedPayments,
    pendingSettlements,
    priorityFilter,
  ]);

  const bookingDeltaPct =
    analytics.prevBookingsCount > 0
      ? Math.round(((analytics.filteredBookings.length - analytics.prevBookingsCount) / analytics.prevBookingsCount) * 100)
      : null;

  if (view === "action_centre") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#C46A4E]">Operational Triage</span>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F2B28]">
              Action Centre ({actionItems.length})
            </h2>
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-full border border-[#D8CFC4] bg-white px-4 text-xs font-semibold"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
          </select>
        </div>

        <section className="card-soft p-5 space-y-2.5 text-xs">
          {actionItems.length === 0 ? (
            <div className="p-6 text-center text-[#5B6864] flex flex-col items-center gap-2">
              <CheckCircle2 className="size-8 text-emerald-700" />
              <p className="font-semibold text-[#1F2B28]">Zero pending administrative actions</p>
            </div>
          ) : (
            actionItems.map((item) => (
              <div key={item.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <AdminStatusBadge status={item.priority} />
                    <span className="font-semibold text-[#1F4E46]">{item.category}</span>
                    <span className="font-mono text-[11px] text-[#5B6864]">{item.ref}</span>
                  </div>
                  <p className="font-medium text-[#1F2B28]">{item.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.target)}
                  className="rounded-full bg-[#1F4E46] hover:bg-[#173d36] text-white px-4 py-2 font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  {item.cta} <ArrowRight className="size-3.5" />
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Executive Banner */}
      <section className="rounded-3xl bg-[#1F2B28] text-[#FAF7F2] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#D9A94D]">
            Executive Operations &amp; Intelligence · {role}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            LifeSakhi Command Centre
          </h1>
          <p className="text-xs text-stone-300">
            {adminEmail} · Active Window:{" "}
            <strong>{filters.days === "all" ? "All Time" : `Last ${filters.days} Days`}</strong> ·{" "}
            {filters.city === "all" ? "All South India Clusters" : filters.city}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => onNavigate("action_centre")} className="rounded-full bg-[#C46A4E] text-white px-4 py-2 font-semibold">
            Action Centre ({actionItems.length})
          </button>
          <button type="button" onClick={() => onNavigate("analytics_bi")} className="rounded-full border border-white/25 bg-white/10 text-white px-4 py-2 font-semibold">
            12-Domain BI Suite &rarr;
          </button>
        </div>
      </section>

      {/* 6 Executive KPI Cards with Comparison & Formula Tooltips */}
      <section aria-label="Executive metrics" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5 text-xs">
        <button type="button" onClick={() => onNavigate("bookings")} className="card-soft p-4 text-left hover:border-[#1F4E46]/45">
          <div className="flex items-center justify-between text-[#5B6864]">
            <span className="font-semibold flex items-center gap-1"><CalendarCheck className="size-3.5 text-[#1F4E46]" /> Bookings</span>
            <MetricInfoTooltip title="Non-draft customer bookings inside active filters." />
          </div>
          <div className="font-display text-2xl font-bold text-[#1F2B28] mt-1">{analytics.filteredBookings.length}</div>
          <span className="text-[10px] text-[#5B6864]">
            {bookingDeltaPct !== null ? `${bookingDeltaPct >= 0 ? "+" : ""}${bookingDeltaPct}% vs prev` : `${analytics.unallocatedCount} unallocated`}
          </span>
        </button>

        <button type="button" onClick={() => onNavigate("live_services")} className="card-soft p-4 text-left hover:border-[#1F4E46]/45">
          <div className="flex items-center justify-between text-[#5B6864]">
            <span className="font-semibold flex items-center gap-1"><Activity className="size-3.5 text-sky-700" /> Active Services</span>
            <MetricInfoTooltip title="Confirmed, Saha-accepted, and in-progress services." />
          </div>
          <div className="font-display text-2xl font-bold text-[#1F4E46] mt-1">{analytics.activeServicesCount}</div>
          <span className="text-[10px] text-emerald-700">{analytics.completedCount} completed</span>
        </button>

        <button type="button" onClick={() => onNavigate("workforce")} className="card-soft p-4 text-left hover:border-[#1F4E46]/45">
          <div className="flex items-center justify-between text-[#5B6864]">
            <span className="font-semibold flex items-center gap-1"><Users className="size-3.5 text-emerald-700" /> Verified Avail.</span>
            <MetricInfoTooltip title="Verified active Sahas currently marked Available." />
          </div>
          <div className="font-display text-2xl font-bold text-[#1F2B28] mt-1">{analytics.availableVerifiedSahasCount}</div>
          <span className="text-[10px] text-[#5B6864]">of {analytics.verifiedActiveSahasCount} verified</span>
        </button>

        <button type="button" onClick={() => onNavigate("customers")} className="card-soft p-4 text-left hover:border-[#1F4E46]/45">
          <div className="flex items-center justify-between text-[#5B6864]">
            <span className="font-semibold flex items-center gap-1"><Building2 className="size-3.5 text-[#5B3758]" /> Customers</span>
            <MetricInfoTooltip title="Total registered customers & repeat customer share." />
          </div>
          <div className="font-display text-2xl font-bold text-[#1F2B28] mt-1">{analytics.totalCustomersCount}</div>
          <span className="text-[10px] text-[#5B6864]">{analytics.repeatRatePct}% repeat rate</span>
        </button>

        <button type="button" onClick={() => onNavigate("finance")} className="card-soft p-4 text-left hover:border-[#1F4E46]/45">
          <div className="flex items-center justify-between text-[#5B6864]">
            <span className="font-semibold flex items-center gap-1"><IndianRupee className="size-3.5 text-[#C46A4E]" /> Cash Collected</span>
            <MetricInfoTooltip title="Verified captured payments only (separate from estimates)." />
          </div>
          <div className="font-display text-2xl font-bold text-[#1F4E46] mt-1">₹{analytics.collectedCashInr.toLocaleString("en-IN")}</div>
          <span className="text-[10px] text-[#5B6864]">Gross Est: ₹{analytics.grossBookingValueInr.toLocaleString("en-IN")}</span>
        </button>

        <button type="button" onClick={() => onNavigate("action_centre")} className="card-soft p-4 text-left border-[#C46A4E]/45 hover:border-[#C46A4E]">
          <div className="flex items-center justify-between text-[#C46A4E]">
            <span className="font-semibold flex items-center gap-1"><AlertTriangle className="size-3.5" /> Pending Actions</span>
            <MetricInfoTooltip title="Unallocated bookings, verifications, attendance corrections & open SOS." />
          </div>
          <div className="font-display text-2xl font-bold text-[#C46A4E] mt-1">{actionItems.length}</div>
          <span className="text-[10px] text-[#5B6864]">{openIncidents.length} open safety/SOS</span>
        </button>
      </section>

      {/* Uber-Adapted Care Marketplace KPIs */}
      {marketplace && (
        <section aria-label="Marketplace intelligence pulse" className="card-soft p-5 space-y-3 text-xs bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#1F2B28]">
                Marketplace Liquidity &amp; Unit Economics Pulse
              </h2>
              <p className="text-[11px] text-[#5B6864]">
                Uber-adapted human-care marketplace health: Active cohort liquidity, conflict-free eligible supply, and separated platform contribution margin.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => onNavigate("marketplace_forecast")} className="rounded-full border border-[#1F4E46]/30 px-3 py-1 font-semibold text-[#1F4E46] hover:bg-[#E8F1EE]">
                Forecast &amp; Gaps &rarr;
              </button>
              <button type="button" onClick={() => onNavigate("decision_engine")} className="rounded-full bg-[#1F4E46] text-white px-3 py-1 font-semibold">
                Decision Engine &rarr;
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">Active Customers (MAC)</span>
              <p className="font-display text-xl font-bold text-[#1F2B28] mt-0.5">{marketplace.business.mac}</p>
              <span className="text-[10px] text-[#5B6864]">
                {marketplace.business.bookingsPerActiveCustomer !== null ? `${marketplace.business.bookingsPerActiveCustomer} req/MAC` : "—"}
              </span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">Active Sahas (MAS)</span>
              <p className="font-display text-xl font-bold text-[#1F4E46] mt-0.5">{marketplace.business.mas}</p>
              <span className="text-[10px] text-[#5B6864]">{marketplace.supply.eligibleAvailableSahas} free eligible</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">Active Partners (MAP)</span>
              <p className="font-display text-xl font-bold text-[#1F2B28] mt-0.5">{marketplace.business.map}</p>
              <span className="text-[10px] text-[#5B6864]">{marketplace.supply.partnerSuppliedSahas} partner Sahas</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">First-Match Success</span>
              <p className="font-display text-xl font-bold text-[#1F4E46] mt-0.5">
                {marketplace.matching.firstMatchSuccessPct !== null ? `${marketplace.matching.firstMatchSuccessPct}%` : "Insufficient"}
              </p>
              <span className="text-[10px] text-[#5B6864]">Acceptance: {marketplace.matching.acceptanceRatePct ?? "N/A"}%</span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">Recognized Margin</span>
              <p className="font-display text-xl font-bold text-[#1F2B28] mt-0.5">
                ₹{Math.round(marketplace.business.recognizedRevenueInr).toLocaleString("en-IN")}
              </p>
              <span className="text-[10px] text-[#5B6864]">
                {marketplace.business.contributionMarginPct !== null ? `${marketplace.business.contributionMarginPct}% of cash` : "Separated from GBV"}
              </span>
            </div>
            <div className="rounded-xl bg-[#FAF7F2] p-3">
              <span className="text-[11px] text-[#5B6864]">Continuity Risks</span>
              <p className="font-display text-xl font-bold text-[#C46A4E] mt-0.5">{marketplace.continuityRisks.length}</p>
              <span className="text-[10px] text-[#5B6864]">Care quality: {marketplace.quality.careContinuityPct ?? 100}%</span>
            </div>
          </div>
        </section>
      )}

      {/* Priority Queue + Operations & Social Impact Snapshots */}
      <div className="grid lg:grid-cols-12 gap-6 text-xs">
        <section className="lg:col-span-7 card-soft p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
              <ShieldAlert className="size-4.5 text-[#C46A4E]" /> Priority Operational Action Centre
            </h2>
            <button type="button" onClick={() => onNavigate("action_centre")} className="font-semibold text-[#1F4E46] hover:underline">
              Full Queue &rarr;
            </button>
          </div>
          {actionItems.length === 0 ? (
            <p className="text-[#5B6864]">No unallocated bookings or open escalations right now.</p>
          ) : (
            <div className="space-y-2.5">
              {actionItems.slice(0, 6).map((item) => (
                <div key={item.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <AdminStatusBadge status={item.priority} />
                      <span className="font-semibold text-[#1F4E46]">{item.category}</span>
                      <span className="font-mono text-[11px] text-[#5B6864]">{item.ref}</span>
                    </div>
                    <p className="font-medium text-[#1F2B28] truncate mt-0.5">{item.title}</p>
                  </div>
                  <button type="button" onClick={() => onNavigate(item.target)} className="rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 font-semibold shrink-0">
                    {item.cta}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 card-soft p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
              <TrendingUp className="size-4.5 text-[#1F4E46]" /> Lifecycle Funnel &amp; Impact
            </h2>
            <button type="button" onClick={() => onNavigate("analytics_bi")} className="font-semibold text-[#1F4E46] hover:underline">
              Explore BI &rarr;
            </button>
          </div>

          <div className="space-y-2">
            {analytics.funnel.map((st: any) => (
              <div key={st.stage} className="flex items-center justify-between rounded-xl bg-[#FAF7F2] px-3 py-2">
                <span className="font-medium text-[#1F2B28]">{st.stage}</span>
                <span className="font-bold text-[#1F4E46]">{st.count}</span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#E8F1EE]/70 p-4 border border-[#1F4E46]/20 grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="text-[10px] text-[#5B6864] block">Women Verified</span>
              <span className="font-display text-lg font-bold text-[#1F4E46]">
                {socialImpact?.women_verified ?? analytics.verifiedActiveSahasCount}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-[#5B6864] block">Active Partners</span>
              <span className="font-display text-lg font-bold text-[#1F4E46]">
                {analytics.verifiedPartnersCount}
              </span>
            </div>
            <div>
              <span className="text-[10px] text-[#5B6864] block">Fulfilment Rate</span>
              <span className="font-display text-lg font-bold text-[#1F4E46]">{analytics.fulfilmentRatePct}%</span>
            </div>
          </div>
        </section>
      </div>

      {/* Cross-App Audit Timeline */}
      <section className="card-soft p-6 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
            <Clock className="size-4.5 text-[#5B3758]" /> Ecosystem Activity &amp; Audit Timeline
          </h2>
          <button type="button" onClick={() => onNavigate("administration")} className="font-semibold text-[#1F4E46] hover:underline">
            All Logs &rarr;
          </button>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-[#5B6864]">Administrative, Customer, Partner, and Saha audit events stream here.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {auditLogs.slice(0, 6).map((l) => (
              <div key={l.log_id} className="rounded-xl border border-[#E8E2D9] bg-[#FAF7F2] p-3 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-mono font-bold text-[#1F4E46]">{l.action}</span>
                  <span className="text-[10px] uppercase text-[#5B6864]">{l.actor_role}</span>
                </div>
                <p className="text-[#1F2B28] line-clamp-2">{l.description}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
