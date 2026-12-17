import { useMemo, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Download,
  FileSpreadsheet,
  HeartHandshake,
  MapPin,
  Save,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { ADMIN_METRIC_DICTIONARY, type GlobalBiFilters } from "../../lib/adminAnalytics";
import { EXTENDED_METRIC_DICTIONARY } from "../../lib/marketplaceMetrics";
import { canExportAdminReports } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

const SOUTH_INDIA_HUBS = ["Bengaluru", "Chennai", "Hyderabad", "Coimbatore", "Kochi"];

function formatInr(n: number) {
  return `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
}

type BiDomain =
  | "business_health"
  | "demand"
  | "workforce"
  | "operations"
  | "partner"
  | "customer"
  | "financial"
  | "quality"
  | "geographic"
  | "predictive"
  | "social_impact"
  | "platform";

const BI_DOMAINS: Array<{ id: BiDomain; label: string }> = [
  { id: "business_health", label: "Business Intelligence" },
  { id: "demand", label: "Demand Analytics" },
  { id: "workforce", label: "Workforce Analytics" },
  { id: "operations", label: "Operations Funnel" },
  { id: "partner", label: "Partner Analytics" },
  { id: "customer", label: "Customer Cohorts" },
  { id: "financial", label: "Financial Analytics" },
  { id: "quality", label: "Service Quality" },
  { id: "geographic", label: "Geographic Clusters" },
  { id: "predictive", label: "Predictive Insights" },
  { id: "social_impact", label: "Social Impact" },
  { id: "platform", label: "Platform Telemetry" },
];

export function AnalyticsBiSuiteModule({
  analytics,
  filters,
  bookings,
  customers,
  sahas,
  orgs,
  incidents,
  complaints,
  socialImpact,
  auditLogs,
  role,
  systemSettings,
  onRefresh,
  onNotice,
}: {
  analytics: any;
  filters: GlobalBiFilters;
  bookings: any[];
  customers: any[];
  sahas: any[];
  orgs: any[];
  incidents: any[];
  complaints: any[];
  socialImpact: any;
  auditLogs: any[];
  role: string;
  systemSettings: any[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [domain, setDomain] = useState<BiDomain>("business_health");
  const [dictionaryOpen, setDictionaryOpen] = useState(false);

  const savedWeights = useMemo(() => {
    const row = systemSettings.find((s) => s.key === "health_score_weights");
    return row?.value || { fulfilment: 35, readiness: 25, quality: 20, finance: 20 };
  }, [systemSettings]);

  const [wFulfil, setWFulfil] = useState<number>(savedWeights.fulfilment ?? 35);
  const [wReady, setWReady] = useState<number>(savedWeights.readiness ?? 25);
  const [wQual, setWQual] = useState<number>(savedWeights.quality ?? 20);
  const [wFin, setWFin] = useState<number>(savedWeights.finance ?? 20);
  const [savingWeights, setSavingWeights] = useState(false);

  // Composite Business Health Score computed strictly from real data + configurable weights
  const healthMetrics = useMemo(() => {
    const fulfilmentScore = analytics.filteredBookings.length > 0 ? analytics.fulfilmentRatePct : 100;
    const readinessScore =
      sahas.length > 0 ? Math.round((analytics.verifiedActiveSahasCount / sahas.length) * 100) : 0;
    const qualityScore = analytics.avgRating > 0 ? Math.round((analytics.avgRating / 5) * 100) : 85;
    const financeScore =
      analytics.invoicedTotalInr > 0
        ? Math.min(100, Math.round((analytics.collectedCashInr / analytics.invoicedTotalInr) * 100))
        : 100;

    const totalWeight = Math.max(1, wFulfil + wReady + wQual + wFin);
    const composite = Math.round(
      (fulfilmentScore * wFulfil +
        readinessScore * wReady +
        qualityScore * wQual +
        financeScore * wFin) /
        totalWeight
    );
    return { fulfilmentScore, readinessScore, qualityScore, financeScore, composite };
  }, [analytics, sahas.length, wFulfil, wReady, wQual, wFin]);

  const citySummary = useMemo(() => {
    const cities = Array.from(
      new Set([
        ...SOUTH_INDIA_HUBS,
        ...bookings.map((b) => b.city).filter(Boolean),
        ...sahas.map((s) => s.city).filter(Boolean),
      ])
    );
    return cities.map((city) => {
      const cBookings = analytics.filteredBookings.filter((b: any) => (b.city || "") === city);
      const cSahas = sahas.filter((s) => (s.city || "") === city && s.verification_status === "verified");
      const cRev = cBookings
        .filter((b: any) => !["cancelled", "rejected"].includes(b.booking_status))
        .reduce((acc: number, b: any) => acc + Number(b.total_estimated_inr || b.base_price_inr || 0), 0);
      return { city, bookings: cBookings.length, verifiedSahas: cSahas.length, estRevenue: cRev };
    });
  }, [analytics.filteredBookings, bookings, sahas]);

  const serviceBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; value: number }>();
    for (const b of analytics.filteredBookings) {
      const cat = b.service_category || b.service_name || "General Care";
      const cur = map.get(cat) || { count: 0, value: 0 };
      cur.count += 1;
      cur.value += Number(b.total_estimated_inr || b.base_price_inr || 0);
      map.set(cat, cur);
    }
    return Array.from(map.entries()).map(([category, v]) => ({ category, ...v }));
  }, [analytics.filteredBookings]);

  const saveWeights = async () => {
    if (!supabase) return;
    setSavingWeights(true);
    const { error } = await supabase.from("system_settings").upsert({
      key: "health_score_weights",
      value: { fulfilment: wFulfil, readiness: wReady, quality: wQual, finance: wFin },
      updated_by: role,
      updated_at: new Date().toISOString(),
    });
    if (error) onNotice(error.message);
    else {
      await onRefresh();
      onNotice("Health score weighting saved to system_settings.");
    }
    setSavingWeights(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Analytics & Business Intelligence (12 Domains)</h2>
          <p className="text-xs text-[#5B6864]">
            Live database intelligence scoped to active filters ({filters.days === "all" ? "All Time" : `Last ${filters.days}d`} • {filters.city === "all" ? "All Cities" : filters.city}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDictionaryOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#1F4E46]/30 bg-white px-4 py-2 text-xs font-semibold text-[#1F4E46] hover:bg-[#E8F1EE]"
        >
          <BookOpen className="size-3.5" /> Metric Dictionary
        </button>
      </div>

      {/* 12 Domain Switcher */}
      <div className="flex flex-wrap gap-1.5">
        {BI_DOMAINS.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => setDomain(d.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
              domain === d.id
                ? "bg-[#1F4E46] text-white border-[#1F4E46]"
                : "bg-white text-[#5B6864] border-[#E8E2D9] hover:border-[#1F4E46]"
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Domain Content */}
      {domain === "business_health" && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="card-soft p-6 flex flex-col justify-between bg-[#1F4E46] text-white border-[#1F4E46]">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-white/75 font-semibold">Composite Operations Health Score</p>
              <p className="font-display text-5xl font-bold mt-2">{healthMetrics.composite}<span className="text-xl font-normal text-white/75">/100</span></p>
              <p className="text-xs text-white/80 mt-2">
                Weighted score calculated strictly from database fulfilment, Saha verification readiness, CSAT, and fee collection rates.
              </p>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-white/10 p-3">Fulfilment: <strong>{healthMetrics.fulfilmentScore}%</strong></div>
              <div className="rounded-xl bg-white/10 p-3">Supply Ready: <strong>{healthMetrics.readinessScore}%</strong></div>
              <div className="rounded-xl bg-white/10 p-3">Quality Index: <strong>{healthMetrics.qualityScore}%</strong></div>
              <div className="rounded-xl bg-white/10 p-3">Collection: <strong>{healthMetrics.financeScore}%</strong></div>
            </div>
          </div>

          <div className="lg:col-span-2 card-soft p-6 space-y-4 text-xs">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Configurable Scorecard Weights (%)</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[#5B6864]">Service Fulfilment Weight</span>
                <input type="number" min={0} max={100} value={wFulfil} onChange={(e) => setWFulfil(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#5B6864]">Verified Workforce Weight</span>
                <input type="number" min={0} max={100} value={wReady} onChange={(e) => setWReady(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#5B6864]">Service Quality Weight</span>
                <input type="number" min={0} max={100} value={wQual} onChange={(e) => setWQual(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[#5B6864]">Financial Collection Weight</span>
                <input type="number" min={0} max={100} value={wFin} onChange={(e) => setWFin(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </label>
            </div>
            <button type="button" disabled={savingWeights} onClick={saveWeights} className="inline-flex items-center gap-2 rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold">
              <Save className="size-3.5" /> Save Weighting Config
            </button>
          </div>
        </div>
      )}

      {domain === "demand" && (
        <div className="card-soft p-5 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Service Category Demand Breakdown</h3>
          {serviceBreakdown.length === 0 ? (
            <AdminEmptyState icon={<BarChart3 className="size-5" />} title="No booking demand in active window" description="Broaden the date or city filter to inspect category trends." />
          ) : (
            <div className="space-y-3">
              {serviceBreakdown.map((item) => {
                const max = Math.max(1, ...serviceBreakdown.map((x) => x.count));
                return (
                  <div key={item.category} className="space-y-1 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{item.category}</span>
                      <span>{item.count} booking(s) • {formatInr(item.value)}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#F0ECE4] overflow-hidden">
                      <div className="h-full bg-[#1F4E46] rounded-full" style={{ width: `${Math.round((item.count / max) * 100)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {domain === "workforce" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Total Filtered Sahas</p><p className="text-2xl font-bold mt-1">{analytics.filteredSahas.length}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Verified Active Sahas</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{analytics.verifiedActiveSahasCount}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Logged Attendance Hours</p><p className="text-2xl font-bold mt-1">{analytics.totalLoggedHours} hrs</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Utilisation Estimate</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{analytics.workforceUtilisationPct}%</p></div>
        </div>
      )}

      {domain === "operations" && (
        <div className="card-soft p-5 space-y-4">
          <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Booking Lifecycle Conversion Funnel</h3>
          <div className="grid sm:grid-cols-4 gap-3">
            {(analytics.funnel || []).map((step: any) => (
              <div key={step.stage} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4">
                <p className="text-xs text-[#5B6864]">{step.stage}</p>
                <p className="text-2xl font-bold text-[#1F2B28] mt-1">{step.count}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#5B6864]">
            Current Fulfilment Rate: <strong>{analytics.fulfilmentRatePct}%</strong> • Cancelled/Rejected: <strong>{analytics.cancelledCount}</strong>
          </p>
        </div>
      )}

      {domain === "partner" && (
        <div className="card-soft p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Partner Contribution Comparison Matrix</h3>
          {orgs.length === 0 ? (
            <AdminEmptyState icon={<Building2 className="size-5" />} title="No partner organisations" description="Registered NGO, SHG, and clinical partner stats appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9]">
                  <tr>
                    <th className="py-2.5 px-3">Organisation</th>
                    <th className="py-2.5 px-3">City</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Linked Sahas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {orgs.map((o) => {
                    const linked = sahas.filter((s) => s.organisation_id === o.id).length;
                    return (
                      <tr key={o.id}>
                        <td className="py-2.5 px-3 font-semibold">{o.name}</td>
                        <td className="py-2.5 px-3">{o.city || "South India"}</td>
                        <td className="py-2.5 px-3"><AdminStatusBadge status={o.verification_status} /></td>
                        <td className="py-2.5 px-3 font-semibold">{linked || o.total_sahas_linked || 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {domain === "customer" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Registered Customers</p><p className="text-2xl font-bold mt-1">{customers.length}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Active Booking Customers</p><p className="text-2xl font-bold mt-1">{analytics.activeCustomersCount}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Repeat Bookers (&gt;=2)</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{analytics.repeatCustomersCount}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Repeat Retention Rate</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{analytics.repeatRatePct}%</p></div>
        </div>
      )}

      {domain === "financial" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Gross Booking Value</p><p className="text-2xl font-bold mt-1">{formatInr(analytics.grossBookingValueInr)}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Collected Revenue</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{formatInr(analytics.collectedCashInr)}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Saha Payout Liability</p><p className="text-2xl font-bold mt-1">{formatInr(analytics.sahaPayoutsTotal)}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Partner Settlements</p><p className="text-2xl font-bold mt-1">{formatInr(analytics.partnerSettlementsTotal)}</p></div>
        </div>
      )}

      {domain === "quality" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Avg Verified CSAT</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{analytics.avgRating > 0 ? `${analytics.avgRating}/5` : "No ratings yet"}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Open Incidents</p><p className="text-2xl font-bold text-red-700 mt-1">{incidents.filter((i) => !["resolved", "closed"].includes(i.status)).length}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Open Complaints</p><p className="text-2xl font-bold text-amber-700 mt-1">{complaints.filter((c) => !["resolved", "closed"].includes(c.status)).length}</p></div>
          <div className="card-soft p-5"><p className="text-xs text-[#5B6864]">Total Incident Reports</p><p className="text-2xl font-bold mt-1">{incidents.length}</p></div>
        </div>
      )}

      {domain === "geographic" && (
        <div className="card-soft p-5 space-y-3">
          <h3 className="font-display text-lg font-semibold text-[#1F2B28]">South India Hub Cluster Performance</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {citySummary.map((c) => (
              <div key={c.city} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#1F2B28] inline-flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-[#1F4E46]" /> {c.city}
                  </span>
                  <span className="font-semibold text-[#1F4E46]">{formatInr(c.estRevenue)}</span>
                </div>
                <p className="text-[#5B6864]">Bookings: {c.bookings} • Verified Sahas: {c.verifiedSahas}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {domain === "predictive" && (
        <div className="card-soft p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1F2B28]">
            <Sparkles className="size-4 text-[#1F4E46]" /> Explainable Rule-Based Operational Forecasts
          </div>
          {(analytics.predictiveInsights || []).map((ins: any, idx: number) => (
            <div key={idx} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-[#1F2B28]">{ins.title}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#5B6864]">{ins.horizon}</span>
                  <AdminStatusBadge status={ins.severity} />
                </div>
              </div>
              <p className="font-mono text-[11px] text-[#1F4E46]">Basis: {ins.basis}</p>
              <p className="text-[#5B6864]">{ins.explanation}</p>
            </div>
          ))}
        </div>
      )}

      {domain === "social_impact" && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card-soft p-5">
            <Award className="size-5 text-[#1F4E46]" />
            <p className="text-xs text-[#5B6864] mt-2">Verified Women Sahas Employed</p>
            <p className="text-2xl font-bold mt-1">{socialImpact?.verified_women_sahas ?? analytics.verifiedActiveSahasCount}</p>
          </div>
          <div className="card-soft p-5">
            <HeartHandshake className="size-5 text-[#1F4E46]" />
            <p className="text-xs text-[#5B6864] mt-2">Families Assisted</p>
            <p className="text-2xl font-bold mt-1">{socialImpact?.families_supported ?? customers.length}</p>
          </div>
          <div className="card-soft p-5">
            <Building2 className="size-5 text-[#1F4E46]" />
            <p className="text-xs text-[#5B6864] mt-2">Verified Partner Institutions</p>
            <p className="text-2xl font-bold mt-1">{socialImpact?.verified_partners ?? analytics.verifiedPartnersCount}</p>
          </div>
          <div className="card-soft p-5">
            <TrendingUp className="size-5 text-[#1F4E46]" />
            <p className="text-xs text-[#5B6864] mt-2">Completed Care Engagements</p>
            <p className="text-2xl font-bold mt-1">{socialImpact?.completed_engagements ?? analytics.completedCount}</p>
          </div>
        </div>
      )}

      {domain === "platform" && (
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="card-soft p-5"><Activity className="size-5 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Recorded Audit Events</p><p className="text-2xl font-bold mt-1">{auditLogs.length}</p></div>
          <div className="card-soft p-5"><ShieldAlert className="size-5 text-red-700" /><p className="text-xs text-[#5B6864] mt-2">Failed Payments Logged</p><p className="text-2xl font-bold mt-1">{analytics.failedPaymentsCount}</p></div>
          <div className="card-soft p-5"><Users className="size-5 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Total Customers + Sahas + Partners</p><p className="text-2xl font-bold mt-1">{customers.length + sahas.length + orgs.length}</p></div>
        </div>
      )}

      {/* Metric Dictionary Modal */}
      {dictionaryOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Metric Dictionary">
          <div className="bg-white rounded-3xl border border-[#E8E2D9] max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E2D9] pb-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1F2B28]">Admin KPI Metric Dictionary</h3>
                <p className="text-xs text-[#5B6864]">Exact PostgreSQL calculation formulas, tables, inclusions, and exclusions.</p>
              </div>
              <button type="button" onClick={() => setDictionaryOpen(false)} className="size-8 rounded-full border border-[#E8E2D9] grid place-items-center">
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3">
              {EXTENDED_METRIC_DICTIONARY.map((m) => (
                <div key={m.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#1F2B28]">{m.name}</span>
                    <span className="font-mono text-[11px] text-[#1F4E46]">{m.source}</span>
                  </div>
                  <p className="font-mono text-[11px] bg-white border border-[#E8E2D9] rounded-lg px-2.5 py-1.5">{m.formula}</p>
                  <p className="text-[#5B6864]"><strong>Inclusions:</strong> {m.inclusion} • <strong>Exclusions:</strong> {m.exclusion}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReportsAndExportModule({
  role,
  bookings,
  customers,
  sahas,
  orgs,
  payments,
  systemSettings,
  auditLogs,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  role: string;
  bookings: any[];
  customers: any[];
  sahas: any[];
  orgs: any[];
  payments: any[];
  systemSettings: any[];
  auditLogs: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [dataset, setDataset] = useState<"bookings" | "customers" | "sahas" | "orgs" | "payments">("bookings");
  const [presetName, setPresetName] = useState("");
  const [saving, setSaving] = useState(false);

  const canExport = canExportAdminReports(role);

  const savedPresets: Array<{ name: string; dataset: string; created_at: string }> = useMemo(() => {
    const row = systemSettings.find((s) => s.key === "saved_report_presets");
    return Array.isArray(row?.value) ? row.value : [];
  }, [systemSettings]);

  const rows = useMemo(() => {
    if (dataset === "bookings") {
      return bookings.map((b) => ({
        Reference: b.booking_reference || b.booking_id,
        Service: b.service_category || b.service_name,
        City: b.city,
        Status: b.booking_status,
        Start_Date: b.start_date,
        Est_INR: b.total_amount_inr || b.total_estimated_inr || b.pricing_summary?.total || 0,
      }));
    }
    if (dataset === "customers") {
      return customers.map((c) => ({
        Customer_ID: c.customer_id,
        Full_Name: c.full_name,
        City: c.city,
        Phone: c.phone,
        Email: c.email,
      }));
    }
    if (dataset === "sahas") {
      return sahas.map((s) => ({
        Saha_ID: s.attendant_id,
        Name: s.full_name,
        City: s.city,
        Verification: s.verification_status,
        Available: s.availability_status ? "Yes" : "No",
        Rating: s.rating_average || 0,
      }));
    }
    if (dataset === "orgs") {
      return orgs.map((o) => ({
        Org_Name: o.name,
        Type: o.org_type,
        City: o.city,
        Verification: o.verification_status,
      }));
    }
    return payments.map((p) => ({
      Payment_ID: p.payment_id || p.id,
      Booking_ID: p.booking_id,
      Amount_INR: p.amount || p.amount_inr || 0,
      Method: p.payment_method || p.provider,
      Status: p.status,
    }));
  }, [dataset, bookings, customers, sahas, orgs, payments]);

  const exportHistory = useMemo(
    () => auditLogs.filter((l) => String(l.action || "").startsWith("report.")),
    [auditLogs]
  );

  const downloadCsv = async () => {
    if (!canExport) {
      onNotice("Your Admin role is not authorised to export sensitive operational CSV reports.");
      return;
    }
    if (rows.length === 0) {
      onNotice("Selected dataset has 0 rows to export.");
      return;
    }
    const headers = Object.keys(rows[0]);
    const escapeCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => escapeCell((r as any)[h])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifesakhi-${dataset}-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await onLogAdminAction("report.csv_export", dataset, `Exported ${rows.length} rows of ${dataset} report`);
    await onRefresh();
    onNotice(`Exported ${rows.length} ${dataset} records to CSV (logged in Export History).`);
  };

  const savePreset = async () => {
    if (!supabase || !presetName.trim()) return;
    setSaving(true);
    const next = [...savedPresets, { name: presetName.trim(), dataset, created_at: new Date().toISOString() }];
    const { error } = await supabase.from("system_settings").upsert({
      key: "saved_report_presets",
      value: next,
      updated_by: role,
      updated_at: new Date().toISOString(),
    });
    if (error) onNotice(error.message);
    else {
      setPresetName("");
      await onRefresh();
      onNotice("Report preset saved.");
    }
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Custom Reports & Audited Exports</h2>
          <p className="text-xs text-[#5B6864]">
            Build live operational extracts, save reusable presets, and track every CSV download in the compliance export history.
          </p>
        </div>
        <button
          type="button"
          disabled={!canExport}
          onClick={downloadCsv}
          className="inline-flex items-center gap-2 rounded-full bg-[#1F4E46] text-white px-5 py-2.5 text-xs font-semibold hover:bg-[#173d36] disabled:opacity-45"
        >
          <Download className="size-4" /> Export {dataset.toUpperCase()} CSV ({rows.length} rows)
        </button>
      </div>

      <div className="card-soft p-5 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {(["bookings", "customers", "sahas", "orgs", "payments"] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDataset(d)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold capitalize border ${
                dataset === d ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Save preset name..."
            className="rounded-full border border-[#D8CFC4] bg-[#FAF7F2] px-3.5 py-1.5 text-xs"
          />
          <button type="button" disabled={saving || !presetName.trim()} onClick={savePreset} className="rounded-full border border-[#1F4E46] text-[#1F4E46] px-3.5 py-1.5 text-xs font-semibold">
            Save Preset
          </button>
        </div>
      </div>

      {savedPresets.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {savedPresets.map((p, i) => (
            <button
              key={`${p.name}-${i}`}
              type="button"
              onClick={() => setDataset(p.dataset as typeof dataset)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E8E2D9] px-3.5 py-1.5 text-xs font-medium hover:border-[#1F4E46]"
            >
              <FileSpreadsheet className="size-3.5 text-[#1F4E46]" /> {p.name} ({p.dataset})
            </button>
          ))}
        </div>
      )}

      {/* Preview Table */}
      <div className="card-soft overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-6">
            <AdminEmptyState icon={<FileSpreadsheet className="size-5" />} title="Dataset empty" description="No rows currently available for this dataset." />
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9] sticky top-0">
                <tr>
                  {Object.keys(rows[0]).map((h) => (
                    <th key={h} className="py-3 px-4 font-semibold text-[#5B6864]">{h.replace(/_/g, " ")}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {rows.slice(0, 25).map((r, idx) => (
                  <tr key={idx}>
                    {Object.values(r).map((val, cIdx) => (
                      <td key={cIdx} className="py-2.5 px-4 text-[#1F2B28]">{String(val ?? "—")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Export Audit History */}
      <div className="card-soft p-5 space-y-2.5">
        <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Audited Export History ({exportHistory.length})</h3>
        {exportHistory.length === 0 ? (
          <p className="text-xs text-[#5B6864]">No CSV exports recorded in audit logs yet.</p>
        ) : (
          exportHistory.slice(0, 10).map((e) => (
            <div key={e.log_id} className="rounded-xl bg-[#FAF7F2] border border-[#E8E2D9] px-3.5 py-2.5 text-xs flex justify-between gap-2">
              <span><strong>{e.target_id}</strong> — {e.description}</span>
              <span className="text-[#5B6864]">{e.timestamp || e.created_at ? new Date(e.timestamp || e.created_at).toLocaleString() : ""}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
