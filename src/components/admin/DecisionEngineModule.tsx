import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { MarketplaceIntelligenceBundle } from "../../lib/marketplaceMetrics";
import { computeSupplyDemandGapBySkillCity } from "../../lib/timeSeriesForecast";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

export function DecisionEngineModule({
  marketplace,
  bookings,
  sahas,
  sahaSkills,
  partnerCapacity,
  persistedRecommendations,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  marketplace: MarketplaceIntelligenceBundle;
  bookings: any[];
  sahas: any[];
  sahaSkills: any[];
  partnerCapacity: any[];
  persistedRecommendations: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [outcomeNotesMap, setOutcomeNotesMap] = useState<Record<string, string>>({});

  // Live 5-Scenario Triggers derived directly from database metrics
  const liveScenarios = useMemo(() => {
    const list: Array<{
      key: string;
      scenario: string;
      title: string;
      trigger: string;
      supporting: string;
      severity: "critical" | "high" | "medium";
      impact: string;
      action: string;
    }> = [];

    const gaps = computeSupplyDemandGapBySkillCity({ bookings, sahas, sahaSkills, partnerCapacity, horizonDays: 7 });
    for (const g of gaps.filter((x) => x.status === "Critical Shortage" || x.status === "Potential Shortage")) {
      list.push({
        key: `sc-short-${g.city}-${g.skillGroup}`,
        scenario: g.skillGroup.includes("Nursing") ? "Scenario 1: Nursing Shortage" : "Scenario 1B: Care Saha Shortage",
        title: `${g.skillGroup} Capacity Gap in ${g.city}`,
        trigger: `7-day demand (${g.forecastedDemandHours}h) exceeds eligible capacity (${g.forecastedEligibleHours}h).`,
        supporting: `${g.eligibleSahasCount} eligible Sahas · Deficit: ${g.supplyGapHours}h`,
        severity: g.status === "Critical Shortage" ? "critical" : "high",
        impact: "Prevents unallocated customer cancellations and emergency shift delays.",
        action: `Broadcast Partner Workforce Request in ${g.city} & expedite pending credential verifications.`,
      });
    }

    if (marketplace.demand.totalRequests >= 4 && marketplace.demand.cancelledDemand / marketplace.demand.totalRequests >= 0.25) {
      list.push({
        key: "sc-cancels",
        scenario: "Scenario 2: High Cancellations",
        title: "Elevated Cancellation Rate Across Care Requests",
        trigger: `${marketplace.demand.cancelledDemand} of ${marketplace.demand.totalRequests} requests cancelled/rejected.`,
        supporting: `Avg allocation SLA: ${marketplace.matching.avgAllocationHours ?? "N/A"}h`,
        severity: "high",
        impact: "Improves conversion retention and reduces customer churn.",
        action: "Audit city-level cancellation reasons and prioritize faster first-match assignment.",
      });
    }

    const busyOrLeaveActive = bookings.filter((b) => {
      if (!b.assigned_attendant_id || ["completed", "cancelled", "rejected", "draft"].includes(b.booking_status)) return false;
      const sh = sahas.find((s) => s.attendant_id === b.assigned_attendant_id);
      return sh && ["on_leave", "unavailable", "offline", "emergency"].includes(sh.availability_status || "");
    });
    if (busyOrLeaveActive.length > 0) {
      list.push({
        key: "sc-saha-unavail",
        scenario: "Scenario 3: Saha Unavailability",
        title: `${busyOrLeaveActive.length} Active Booking(s) Impacted by Saha Unavailability`,
        trigger: `Assigned Saha marked on_leave, unavailable, or emergency during active care window.`,
        supporting: `Bookings: ${busyOrLeaveActive.map((b) => b.booking_id).slice(0, 4).join(", ")}`,
        severity: "critical",
        impact: "Avoids missed care shifts for vulnerable elderly or post-operative beneficiaries.",
        action: "Trigger Smart Replacement Engine (v2.0) and escalate if no compatible replacement is free.",
      });
    }

    const weakPartners = marketplace.partnerScorecards.filter((p) => p.verificationStatus === "verified" && p.availableSahas === 0 && p.registeredSahas > 0);
    if (weakPartners.length > 0) {
      list.push({
        key: "sc-partner-cap",
        scenario: "Scenario 4: Partner Capacity Drop",
        title: `${weakPartners.length} Verified Partner(s) Have Zero Available Sahas`,
        trigger: `Verified partner institutions currently show 0 available slots despite linked rosters.`,
        supporting: `Partners: ${weakPartners.map((p) => p.name).slice(0, 3).join(", ")}`,
        severity: "medium",
        impact: "Protects partner fulfilment SLAs and diversifies regional supply sources.",
        action: "Follow up with partner coordinators or route requests to alternative regional hubs.",
      });
    }

    const highCont = marketplace.continuityRisks.filter((c) => c.riskLevel === "high");
    if (highCont.length > 0) {
      list.push({
        key: "sc-continuity",
        scenario: "Scenario 5: Care Continuity Risk",
        title: `${highCont.length} High-Risk Multi-Day Continuity Booking(s)`,
        trigger: `Repeated reassignments or open complaints flagged on ongoing care plans.`,
        supporting: `Flagged: ${highCont.map((c) => c.bookingId).slice(0, 4).join(", ")}`,
        severity: "critical",
        impact: "Protects beneficiary comfort, clinical safety, and family trust.",
        action: "Assign dedicated Coordinator review and lock primary + backup Saha continuity pair.",
      });
    }

    return list;
  }, [bookings, sahas, sahaSkills, partnerCapacity, marketplace]);

  async function syncToLedger() {
    if (!supabase) return;
    setBusyId("sync");
    try {
      const { error } = await supabase.rpc("refresh_marketplace_intelligence");
      if (error) onNotice(`Sync error: ${error.message}`);
      else {
        await onLogAdminAction("decision_engine.synced", "global", "Persisted live predictive recommendations to ledger");
        await onRefresh();
        onNotice("Decision recommendations synchronized with live database triggers.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function updateDecision(
    id: string,
    updates: { approval_status?: string; execution_status?: string }
  ) {
    if (!supabase) return;
    setBusyId(id);
    try {
      const { error } = await supabase.rpc("admin_manage_decision_recommendation", {
        p_id: id,
        p_approval_status: updates.approval_status || null,
        p_execution_status: updates.execution_status || null,
        p_outcome_notes: outcomeNotesMap[id] || null,
      });
      if (error) onNotice(error.message);
      else {
        await onRefresh();
        onNotice("Decision recommendation status updated & audited.");
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1F4E46]">
            Predictive Decision &amp; Intervention Engine
          </span>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">
            Actionable Operational Recommendations &amp; Outcome Tracking
          </h2>
          <p className="text-[#5B6864]">
            Evaluates Shortage, Cancellation, Saha Unavailability, Partner Capacity, and Continuity Risk scenarios with explicit Admin approval &amp; execution tracking.
          </p>
        </div>

        <button
          type="button"
          disabled={busyId === "sync"}
          onClick={syncToLedger}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold disabled:opacity-50"
        >
          <RefreshCw className={`size-3.5 ${busyId === "sync" ? "animate-spin" : ""}`} />
          Sync Recommendations to Audit Ledger
        </button>
      </div>

      {/* Live Triggered Scenarios */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
          <Sparkles className="size-4 text-[#C46A4E]" /> Live Evaluated Operational Scenarios ({liveScenarios.length})
        </h3>

        {liveScenarios.length === 0 ? (
          <AdminEmptyState
            icon={<CheckCircle2 className="size-6" />}
            title="Zero critical operational interventions triggered"
            description="All 5 predictive monitors (shortage, cancellation surge, Saha availability, partner capacity, care continuity) are within healthy thresholds."
          />
        ) : (
          <div className="grid gap-3">
            {liveScenarios.map((sc) => (
              <div key={sc.key} className="card-soft p-5 space-y-2 border-l-4 border-l-[#1F4E46]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <AdminStatusBadge status={sc.severity} />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#1F4E46]">{sc.scenario}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#5B6864]">{sc.supporting}</span>
                </div>
                <p className="font-display text-base font-semibold text-[#1F2B28]">{sc.title}</p>
                <p className="text-[#5B6864]"><strong>Trigger:</strong> {sc.trigger}</p>
                <p className="text-[#5B6864]"><strong>Expected Impact:</strong> {sc.impact}</p>
                <p className="text-[#1F4E46] font-semibold">Recommended Action: {sc.action}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Persisted Decision Ledger (Approval -> Execution -> Outcome Verification) */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
          <ClipboardCheck className="size-4 text-[#1F4E46]" /> Audited Decision Execution Ledger ({persistedRecommendations.length})
        </h3>

        {persistedRecommendations.length === 0 ? (
          <div className="card-soft p-5 text-[#5B6864]">
            Click <strong>Sync Recommendations to Audit Ledger</strong> above to persist live scenarios for team approval, execution tracking, and outcome measurement.
          </div>
        ) : (
          <div className="space-y-3">
            {persistedRecommendations.map((rec) => (
              <div key={rec.id} className="card-soft p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AdminStatusBadge status={rec.severity} />
                      <AdminStatusBadge status={rec.approval_status} />
                      <AdminStatusBadge status={rec.execution_status} />
                      <span className="text-[#5B6864]">{rec.city} · {rec.scenario_type}</span>
                    </div>
                    <p className="font-display text-base font-semibold text-[#1F2B28]">{rec.title}</p>
                    <p className="text-[#5B6864]">{rec.trigger_summary}</p>
                    <p className="text-[#1F4E46] font-medium">Action: {rec.recommended_action}</p>
                  </div>
                </div>

                <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-center pt-2 border-t border-[#F0ECE4]">
                  <input
                    value={outcomeNotesMap[rec.id] ?? rec.outcome_notes ?? ""}
                    onChange={(e) => setOutcomeNotesMap((m) => ({ ...m, [rec.id]: e.target.value }))}
                    placeholder="Record measured operational outcome (e.g., Fulfilled 3 nursing bookings after partner broadcast)..."
                    className="h-9 rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {rec.approval_status === "pending" && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => updateDecision(rec.id, { approval_status: "approved", execution_status: "in_progress" })}
                          className="inline-flex items-center gap-1 rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 font-semibold"
                        >
                          <CheckCircle2 className="size-3.5" /> Approve &amp; Start
                        </button>
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => updateDecision(rec.id, { approval_status: "rejected" })}
                          className="inline-flex items-center gap-1 rounded-full border border-red-200 text-red-700 px-3 py-1.5 font-semibold"
                        >
                          <XCircle className="size-3.5" /> Dismiss
                        </button>
                      </>
                    )}
                    {rec.approval_status === "approved" && rec.execution_status !== "verified" && (
                      <button
                        type="button"
                        disabled={busyId === rec.id}
                        onClick={() =>
                          updateDecision(rec.id, {
                            execution_status: rec.execution_status === "executed" ? "verified" : "executed",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-700 text-white px-3.5 py-1.5 font-semibold"
                      >
                        <Activity className="size-3.5" />
                        {rec.execution_status === "executed" ? "Verify Outcome" : "Mark Executed"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
