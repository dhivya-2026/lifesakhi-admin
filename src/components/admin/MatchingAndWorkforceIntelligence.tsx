import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import type { AdminNavId } from "../../lib/adminPermissions";
import type { MarketplaceIntelligenceBundle } from "../../lib/marketplaceMetrics";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

export function MatchingAndWorkforceIntelligence({
  initialSection = "matching",
  marketplace,
  onNavigate,
}: {
  initialSection?: "matching" | "fairness" | "partners" | "continuity";
  marketplace: MarketplaceIntelligenceBundle;
  onNavigate: (nav: AdminNavId) => void;
}) {
  const [section, setSection] = useState<"matching" | "fairness" | "partners" | "continuity">(initialSection);
  const [tierFilter, setTierFilter] = useState<"all" | "underutilized" | "balanced" | "high_load">("all");

  const filteredFairness = useMemo(
    () =>
      marketplace.sahaFairnessRows.filter(
        (r) => tierFilter === "all" || r.workloadTier === tierFilter
      ),
    [marketplace.sahaFairnessRows, tierFilter]
  );

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#C46A4E]">
            Matching, Workforce Fairness &amp; Partner Reliability
          </span>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">
            Allocation Intelligence, Fair Distribution &amp; Care Continuity
          </h2>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("allocation")}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold"
        >
          Open Smart Booking Allocation <ArrowRight className="size-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "matching" as const, label: "Match Performance KPIs", icon: Sparkles },
          { id: "fairness" as const, label: `Workforce Fairness (${marketplace.sahaFairnessRows.length})`, icon: UserCheck },
          { id: "partners" as const, label: `Partner Scorecards (${marketplace.partnerScorecards.length})`, icon: Building2 },
          { id: "continuity" as const, label: `Continuity Risks (${marketplace.continuityRisks.length})`, icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full font-semibold border transition ${
                section === t.id
                  ? "bg-[#1F4E46] text-white border-[#1F4E46]"
                  : "bg-white text-[#5B6864] border-[#E8E2D9] hover:border-[#1F4E46]"
              }`}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {section === "matching" && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#E8F1EE] border border-[#1F4E46]/25 p-4 flex items-center gap-2.5 text-[#1F4E46]">
            <ShieldCheck className="size-4 shrink-0" />
            <span>
              Matching Engine <strong>v2.0</strong> enforces mandatory qualification (GNM/B.Sc clinical nursing guardrails), zero schedule conflict, verified active identity, hub travel-time estimate, and fair workload balancing prior to Coordinator approval.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: "First-Match Success", val: marketplace.matching.firstMatchSuccessPct !== null ? `${marketplace.matching.firstMatchSuccessPct}%` : "Insufficient Data" },
              { label: "Avg Allocation SLA", val: marketplace.matching.avgAllocationHours !== null ? `${marketplace.matching.avgAllocationHours}h` : "Insufficient Data" },
              { label: "Assignment Acceptance", val: marketplace.matching.acceptanceRatePct !== null ? `${marketplace.matching.acceptanceRatePct}%` : "No Decided Offers" },
              { label: "Assignment Rejection", val: marketplace.matching.rejectionRatePct !== null ? `${marketplace.matching.rejectionRatePct}%` : "No Decided Offers" },
              { label: "Match Failure (Unalloc)", val: marketplace.matching.matchFailurePct !== null ? `${marketplace.matching.matchFailurePct}%` : "0%" },
              { label: "Reassignment Rate", val: marketplace.matching.reassignmentRatePct !== null ? `${marketplace.matching.reassignmentRatePct}%` : "0%" },
              { label: "Skill Match Accuracy", val: marketplace.matching.skillMatchAccuracyPct !== null ? `${marketplace.matching.skillMatchAccuracyPct}%` : "Insufficient Data" },
              { label: "Geo Match Coverage", val: marketplace.matching.geoMatchCoveragePct !== null ? `${marketplace.matching.geoMatchCoveragePct}%` : "Insufficient Data" },
              { label: "First-Time Fulfilment", val: marketplace.matching.firstTimeFulfilmentPct !== null ? `${marketplace.matching.firstTimeFulfilmentPct}%` : "0%" },
              { label: "Assignment Sample Size", val: `${marketplace.matching.sampleSize} offers` },
            ].map((k) => (
              <div key={k.label} className="card-soft p-4">
                <p className="text-[#5B6864]">{k.label}</p>
                <p className="font-display text-xl font-bold text-[#1F2B28] mt-1">{k.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === "fairness" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[#5B6864]">
              Prevents caregiver burnout (weekly hour cap &amp; rest protection) while surfacing underutilized verified Sahas for fair earning opportunities.
            </p>
            <div className="flex gap-1.5">
              {(["all", "underutilized", "balanced", "high_load"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTierFilter(t)}
                  className={`px-3 py-1 rounded-full font-semibold border capitalize ${
                    tierFilter === t ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white border-[#D8CFC4]"
                  }`}
                >
                  {t.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="card-soft overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9] text-[#5B6864]">
                <tr>
                  <th className="py-3 px-4">Saha</th>
                  <th className="py-3 px-4">City &amp; Source</th>
                  <th className="py-3 px-4">Verification / Avail.</th>
                  <th className="py-3 px-4">Active Shifts</th>
                  <th className="py-3 px-4">30d Hours</th>
                  <th className="py-3 px-4">Acceptance</th>
                  <th className="py-3 px-4">Rating</th>
                  <th className="py-3 px-4">Workload Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {filteredFairness.map((row) => (
                  <tr key={row.attendantId} className="hover:bg-[#FAF7F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#1F2B28]">{row.fullName}</p>
                      <p className="text-[11px] text-[#5B6864]">{row.qualifications}</p>
                    </td>
                    <td className="py-3 px-4">
                      {row.city} &middot; <span className="capitalize">{row.workSource}</span>
                    </td>
                    <td className="py-3 px-4">
                      <AdminStatusBadge status={row.verificationStatus} />{" "}
                      <span className="text-[11px] capitalize text-[#5B6864]">({row.availabilityStatus})</span>
                    </td>
                    <td className="py-3 px-4 font-semibold">{row.activeBookings}</td>
                    <td className="py-3 px-4">{row.hoursLast30d}h</td>
                    <td className="py-3 px-4">{row.acceptanceRatePct !== null ? `${row.acceptanceRatePct}%` : "N/A"}</td>
                    <td className="py-3 px-4">{row.rating !== null ? `${row.rating}/5` : "—"}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${
                          row.workloadTier === "high_load"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : row.workloadTier === "underutilized"
                              ? "bg-amber-50 text-amber-800 border-amber-200"
                              : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {row.workloadTier.replace(/_/g, " ")}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {section === "partners" && (
        <div className="card-soft overflow-x-auto">
          {marketplace.partnerScorecards.length === 0 ? (
            <div className="p-6">
              <AdminEmptyState
                icon={<Building2 className="size-5" />}
                title="No partner organisations registered"
                description="Partner scorecards populate once verified NGOs, SHGs, or nursing institutions register."
              />
            </div>
          ) : (
            <table className="w-full text-left">
              <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9] text-[#5B6864]">
                <tr>
                  <th className="py-3 px-4">Partner Organisation</th>
                  <th className="py-3 px-4">City &amp; Status</th>
                  <th className="py-3 px-4">Registered / Verified / Avail.</th>
                  <th className="py-3 px-4">Assignments</th>
                  <th className="py-3 px-4">Acceptance Rate</th>
                  <th className="py-3 px-4">Sample Reliability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {marketplace.partnerScorecards.map((p) => (
                  <tr key={p.orgId}>
                    <td className="py-3 px-4 font-semibold text-[#1F2B28]">{p.name}</td>
                    <td className="py-3 px-4">
                      {p.city} <AdminStatusBadge status={p.verificationStatus} />
                    </td>
                    <td className="py-3 px-4">
                      {p.registeredSahas} / {p.verifiedSahas} / <strong className="text-[#1F4E46]">{p.availableSahas}</strong>
                    </td>
                    <td className="py-3 px-4">{p.totalAssignments}</td>
                    <td className="py-3 px-4">{p.acceptanceRatePct !== null ? `${p.acceptanceRatePct}%` : "No Offers"}</td>
                    <td className="py-3 px-4">
                      {p.sampleSufficient ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                          Sufficient (&ge; 5)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200">
                          Small Sample (&lt; 5)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === "continuity" && (
        <div className="space-y-3">
          {marketplace.continuityRisks.length === 0 ? (
            <AdminEmptyState
              icon={<CheckCircle2 className="size-5" />}
              title="All active care bookings have stable continuity"
              description="No repeated Saha replacements, open complaints, or unassigned active shifts detected."
            />
          ) : (
            marketplace.continuityRisks.map((r) => (
              <div key={r.bookingId} className="card-soft p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <AdminStatusBadge status={r.riskLevel} />
                    <span className="font-mono font-bold text-[#1F4E46]">{r.bookingId}</span>
                    <span className="font-semibold text-[#1F2B28]">{r.serviceCategory} · {r.city}</span>
                  </div>
                  <p className="text-[#5B6864]">
                    Customer: {r.customerName} · Reassignments: {r.reassignments} · Open Complaints: {r.openComplaints}
                    {r.unassignedGap ? " · Unassigned Saha Gap" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("allocation")}
                  className="rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold"
                >
                  Stabilize Assignment
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
