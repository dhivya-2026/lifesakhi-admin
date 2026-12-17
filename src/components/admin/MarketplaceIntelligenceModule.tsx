import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Compass,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { ADMIN_APP_CONFIG, supabase } from "../../lib/supabase";
import type { GlobalBiFilters } from "../../lib/adminAnalytics";
import type { MarketplaceIntelligenceBundle } from "../../lib/marketplaceMetrics";
import {
  analyzeSeasonality,
  buildTimeSeriesBuckets,
  computeDataReadiness,
  computeSupplyDemandGapBySkillCity,
  detectOperationalAnomalies,
  forecastDemandSeries,
  type ForecastHorizon,
  type TimeGranularity,
} from "../../lib/timeSeriesForecast";
import { ForecastBandChart, TimeSeriesTrendChart } from "./TimeSeriesCharts";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

const SOUTH_INDIA_HUB_COORDS: Record<string, { lat: number; lng: number; x: number; y: number; avgTravelMins: number }> = {
  Hyderabad: { lat: 17.385, lng: 78.4867, x: 205, y: 78, avgTravelMins: 28 },
  Bengaluru: { lat: 12.9716, lng: 77.5946, x: 182, y: 185, avgTravelMins: 32 },
  Chennai: { lat: 13.0827, lng: 80.2707, x: 286, y: 182, avgTravelMins: 26 },
  Coimbatore: { lat: 11.0168, lng: 76.9558, x: 158, y: 245, avgTravelMins: 21 },
};

export type MarketplaceTabMode = "demand" | "supply" | "forecasting" | "geo" | "anomalies";

export function MarketplaceIntelligenceModule({
  initialMode = "demand",
  marketplace,
  filters,
  bookings,
  sahas,
  sahaSkills,
  orgs,
  assignments,
  attendanceRows,
  incidents,
  complaints,
  partnerCapacity,
  persistedAnomalies,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  initialMode?: MarketplaceTabMode;
  marketplace: MarketplaceIntelligenceBundle;
  filters: GlobalBiFilters;
  bookings: any[];
  sahas: any[];
  sahaSkills: any[];
  orgs: any[];
  assignments: any[];
  attendanceRows: any[];
  incidents: any[];
  complaints: any[];
  partnerCapacity: any[];
  persistedAnomalies: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [mode, setMode] = useState<MarketplaceTabMode>(initialMode);
  const [granularity, setGranularity] = useState<TimeGranularity>("daily");
  const [horizon, setHorizon] = useState<ForecastHorizon>("7d");
  const [selectedGeoCity, setSelectedGeoCity] = useState<string>("Bengaluru");
  const [syncing, setSyncing] = useState(false);

  const buckets = useMemo(
    () => buildTimeSeriesBuckets({ bookings, attendanceRows, filters, granularity }),
    [bookings, attendanceRows, filters, granularity]
  );

  const forecast = useMemo(() => forecastDemandSeries(buckets, horizon), [buckets, horizon]);
  const horizonDays = horizon === "24h" ? 1 : horizon === "7d" ? 7 : horizon === "30d" ? 30 : 90;

  const supplyGaps = useMemo(
    () => computeSupplyDemandGapBySkillCity({ bookings, sahas, sahaSkills, partnerCapacity, horizonDays }),
    [bookings, sahas, sahaSkills, partnerCapacity, horizonDays]
  );

  const seasonality = useMemo(() => analyzeSeasonality(bookings), [bookings]);
  const readiness = useMemo(
    () => computeDataReadiness(bookings, attendanceRows, assignments),
    [bookings, attendanceRows, assignments]
  );

  const liveAnomalies = useMemo(
    () =>
      detectOperationalAnomalies({
        buckets,
        bookings,
        assignments,
        incidents,
        complaints,
        supplyGaps,
      }),
    [buckets, bookings, assignments, incidents, complaints, supplyGaps]
  );

  // Locality clusters extracted strictly from real booking locations
  const localityClusters = useMemo(() => {
    const map = new Map<string, { city: string; locality: string; requests: number; unallocated: number }>();
    for (const b of bookings) {
      if (b.booking_status === "draft") continue;
      if (b.city && b.city !== selectedGeoCity) continue;
      const locRaw = String(b.service_location || "Central Hub").split(",")[0].trim().slice(0, 32);
      const key = `${b.city || selectedGeoCity}::${locRaw}`;
      const cur = map.get(key) || {
        city: b.city || selectedGeoCity,
        locality: locRaw || "Central Hub",
        requests: 0,
        unallocated: 0,
      };
      cur.requests += 1;
      if (!b.assigned_attendant_id && !["cancelled", "rejected", "completed"].includes(b.booking_status)) {
        cur.unallocated += 1;
      }
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.requests - a.requests);
  }, [bookings, selectedGeoCity]);

  async function runIntelligenceSync() {
    if (!supabase) return;
    setSyncing(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      let synced = false;
      if (ADMIN_APP_CONFIG.supabaseUrl && session?.access_token) {
        try {
          const res = await fetch(`${ADMIN_APP_CONFIG.supabaseUrl}/functions/v1/marketplace-intelligence-sync`, {
            method: "POST",
            headers: { Authorization: `Bearer ${session.access_token}` },
          });
          if (res.ok) synced = true;
        } catch {
          // fallback RPC
        }
      }
      if (!synced) {
        const { error } = await supabase.rpc("refresh_marketplace_intelligence");
        if (error) {
          onNotice(`Intelligence sync skipped/failed: ${error.message}`);
          return;
        }
      }
      await onLogAdminAction("marketplace.intelligence_synced", "global", "Refreshed time-series snapshots & anomalies");
      await onRefresh();
      onNotice("Marketplace snapshots, anomalies & predictive recommendations refreshed from live data.");
    } finally {
      setSyncing(false);
    }
  }

  async function updatePersistedAnomalyStatus(id: string, status: "acknowledged" | "resolved" | "dismissed") {
    if (!supabase) return;
    const { error } = await supabase
      .from("marketplace_anomalies")
      .update({
        status,
        resolved_at: status === "resolved" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`anomaly.${status}`, id, `Updated marketplace anomaly to ${status}`);
      await onRefresh();
      onNotice(`Anomaly marked ${status}.`);
    }
  }

  const timeRangeLabel = filters.days === "all" ? "All Available History" : `Last ${filters.days} Days`;

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1F4E46]">
            Care Marketplace Intelligence Engine
          </span>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">
            Demand, Supply, Time-Series Forecasting &amp; Geospatial Coverage
          </h2>
          <p className="text-xs text-[#5B6864]">
            Readiness: <strong className="text-[#1F2B28]">{readiness.status}</strong> ({readiness.bookingCount} bookings across {readiness.distinctDays} day(s) · {readiness.completenessIssues} metadata warning(s))
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={runIntelligenceSync}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] hover:bg-[#163a34] text-white px-4 py-2 text-xs font-semibold disabled:opacity-60"
        >
          <RefreshCw className={`size-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync Live Intelligence"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: "demand" as const, label: "Demand & Seasonality", icon: TrendingUp },
          { id: "supply" as const, label: "Supply & Eligibility Funnel", icon: Users },
          { id: "forecasting" as const, label: "Demand vs Supply Forecast", icon: Sparkles },
          { id: "geo" as const, label: "Geospatial Hub Coverage", icon: Compass },
          { id: "anomalies" as const, label: `Anomaly Detection (${liveAnomalies.length + persistedAnomalies.filter((a) => a.status === "open").length})`, icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition ${
                mode === t.id
                  ? "bg-[#1F4E46] text-white border-[#1F4E46]"
                  : "bg-white text-[#5B6864] border-[#E8E2D9] hover:border-[#1F4E46]"
              }`}
            >
              <Icon className="size-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. DEMAND & TIME-SERIES */}
      {mode === "demand" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
            <div className="card-soft p-4">
              <p className="text-[#5B6864]">Total Requests</p>
              <p className="font-display text-2xl font-bold mt-1">{marketplace.demand.totalRequests}</p>
              <span className="text-[10px] text-[#5B6864]">
                {marketplace.demand.demandGrowthPct !== null ? `${marketplace.demand.demandGrowthPct >= 0 ? "+" : ""}${marketplace.demand.demandGrowthPct}% vs prev` : "No prior comparison"}
              </span>
            </div>
            <div className="card-soft p-4">
              <p className="text-[#5B6864]">Confirmed Demand</p>
              <p className="font-display text-2xl font-bold text-[#1F4E46] mt-1">{marketplace.demand.confirmedDemand}</p>
            </div>
            <div className="card-soft p-4">
              <p className="text-[#5B6864]">Completed</p>
              <p className="font-display text-2xl font-bold text-emerald-700 mt-1">{marketplace.demand.completedDemand}</p>
            </div>
            <div className="card-soft p-4 border-amber-200">
              <p className="text-[#5B6864]">Unfulfilled Queue</p>
              <p className="font-display text-2xl font-bold text-[#C46A4E] mt-1">{marketplace.demand.unfulfilledDemand}</p>
            </div>
            <div className="card-soft p-4">
              <p className="text-[#5B6864]">Avg Booking Lead</p>
              <p className="font-display text-2xl font-bold mt-1">
                {marketplace.demand.avgLeadTimeHours !== null ? `${marketplace.demand.avgLeadTimeHours}h` : "N/A"}
              </p>
            </div>
            <div className="card-soft p-4">
              <p className="text-[#5B6864]">Avg Duration</p>
              <p className="font-display text-2xl font-bold mt-1">
                {marketplace.demand.avgDurationDays !== null ? `${marketplace.demand.avgDurationDays}d` : "N/A"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#5B6864]">Time-Series Granularity:</span>
            <div className="flex flex-wrap gap-1.5">
              {(["hourly", "daily", "weekly", "monthly", "quarterly", "yearly"] as TimeGranularity[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGranularity(g)}
                  className={`px-3 py-1 rounded-full font-semibold border capitalize ${
                    granularity === g ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white border-[#D8CFC4]"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <TimeSeriesTrendChart
            title={`Historical Care Demand Trend (${granularity.toUpperCase()})`}
            timeRange={timeRangeLabel}
            dataSource="public.bookings (timestamped created_at)"
            buckets={buckets}
            lastUpdated={new Date().toISOString()}
          />

          <div className="grid lg:grid-cols-2 gap-5 text-xs">
            <div className="card-soft p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#1F2B28]">Seasonality &amp; Intraday Patterns</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#FAF7F2] p-3">
                  <p className="text-[#5B6864]">Weekday Share</p>
                  <p className="font-display text-xl font-bold text-[#1F2B28]">
                    {seasonality.total > 0 ? `${Math.round((seasonality.weekday / seasonality.total) * 100)}%` : "0%"}
                  </p>
                  <span className="text-[11px] text-[#5B6864]">{seasonality.weekday} booking(s)</span>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] p-3">
                  <p className="text-[#5B6864]">Weekend Share</p>
                  <p className="font-display text-xl font-bold text-[#1F4E46]">
                    {seasonality.total > 0 ? `${Math.round((seasonality.weekend / seasonality.total) * 100)}%` : "0%"}
                  </p>
                  <span className="text-[11px] text-[#5B6864]">{seasonality.weekend} booking(s)</span>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                {[
                  { label: "Morning (6–12)", val: seasonality.partOfDay.morning },
                  { label: "Afternoon (12–17)", val: seasonality.partOfDay.afternoon },
                  { label: "Evening (17–22)", val: seasonality.partOfDay.evening },
                  { label: "Night (22–6)", val: seasonality.partOfDay.night },
                ].map((slot) => (
                  <div key={slot.label} className="rounded-xl border border-[#E8E2D9] p-2.5">
                    <p className="text-[10px] text-[#5B6864]">{slot.label}</p>
                    <p className="font-bold text-sm text-[#1F2B28] mt-0.5">{slot.val}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="card-soft p-5 space-y-3">
              <h3 className="font-display text-base font-semibold text-[#1F2B28]">Demand by Required Qualification Tier</h3>
              <div className="space-y-2.5">
                {marketplace.demand.byQualification.map((q) => (
                  <div key={q.tier} className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{q.tier}</span>
                      <span>{q.requests} ({q.sharePct}%)</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#F0ECE4] overflow-hidden">
                      <div className="h-full bg-[#1F4E46] rounded-full" style={{ width: `${q.sharePct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-[#5B6864]">
                Mandatory Clinical Guardrail: Clinical Nursing demand is matched exclusively against verified GNM / B.Sc nurses.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 2. SUPPLY & ELIGIBILITY FUNNEL */}
      {mode === "supply" && (
        <div className="space-y-5 text-xs">
          <div className="rounded-2xl bg-[#E8F1EE] border border-[#1F4E46]/25 p-4 flex items-center gap-2.5 text-[#1F4E46]">
            <ShieldCheck className="size-4 shrink-0" />
            <span>
              Strict Supply Separation: <strong>{marketplace.supply.registeredSahas}</strong> registered Sahas vs{" "}
              <strong>{marketplace.supply.verifiedSahas}</strong> verified vs{" "}
              <strong>{marketplace.supply.eligibleAvailableSahas}</strong> genuinely eligible &amp; free of active shift overlap.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Registered Sahas", val: marketplace.supply.registeredSahas },
              { label: "Verified Active", val: marketplace.supply.verifiedSahas },
              { label: "Marked Available", val: marketplace.supply.availableSahas },
              { label: "Eligible (Conflict-Free)", val: marketplace.supply.eligibleAvailableSahas, highlight: true },
              { label: "Occupied / On Shift", val: marketplace.supply.occupiedSahas },
              { label: "Temp. Unavailable / Leave", val: marketplace.supply.temporarilyUnavailableSahas },
              { label: "Utilisation Rate", val: `${marketplace.supply.utilizationPct}%` },
              { label: "Direct vs Partner Split", val: `${marketplace.supply.directSahas} / ${marketplace.supply.partnerSuppliedSahas}` },
            ].map((k) => (
              <div key={k.label} className={`card-soft p-4 ${k.highlight ? "border-[#1F4E46] bg-[#E8F1EE]/40" : ""}`}>
                <p className="text-[#5B6864]">{k.label}</p>
                <p className="font-display text-2xl font-bold text-[#1F2B28] mt-1">{k.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. DEMAND VS SUPPLY FORECASTING */}
      {mode === "forecasting" && (
        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["24h", "7d", "30d", "90d"] as ForecastHorizon[]).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizon(h)}
                  className={`px-3.5 py-1.5 rounded-full font-semibold border ${
                    horizon === h ? "bg-[#C46A4E] text-white border-[#C46A4E]" : "bg-white border-[#D8CFC4]"
                  }`}
                >
                  Horizon: {h}
                </button>
              ))}
            </div>
            <span className="text-[#5B6864]">Chronological backtesting selects lowest MAE among SMA, SES &amp; Holt Trend</span>
          </div>

          <ForecastBandChart
            title={`Demand Forecast (${horizon} Horizon)`}
            timeRange={timeRangeLabel}
            forecast={forecast}
          />

          <div className="card-soft p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#1F2B28]">
                  Skill-Partitioned Supply vs Demand Capacity Forecast ({horizonDays}d Window)
                </h3>
                <p className="text-[#5B6864]">
                  Supply Gap = Forecasted Eligible Service Hours − Forecasted Demand Hours (never pooling nurses with non-clinical Sahas).
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9] text-[#5B6864]">
                  <tr>
                    <th className="py-2.5 px-3">City</th>
                    <th className="py-2.5 px-3">Compatible Skill Pool</th>
                    <th className="py-2.5 px-3">Eligible Sahas</th>
                    <th className="py-2.5 px-3">Forecast Supply (Hrs)</th>
                    <th className="py-2.5 px-3">Forecast Demand (Hrs)</th>
                    <th className="py-2.5 px-3">Supply Gap (Hrs)</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {supplyGaps.map((g) => (
                    <tr key={`${g.city}-${g.skillGroup}`}>
                      <td className="py-2.5 px-3 font-semibold text-[#1F2B28]">{g.city}</td>
                      <td className="py-2.5 px-3">{g.skillGroup}</td>
                      <td className="py-2.5 px-3">{g.eligibleSahasCount}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#1F4E46]">{g.forecastedEligibleHours}h</td>
                      <td className="py-2.5 px-3">{g.forecastedDemandHours}h</td>
                      <td className={`py-2.5 px-3 font-bold ${g.supplyGapHours < 0 ? "text-red-700" : "text-emerald-700"}`}>
                        {g.supplyGapHours >= 0 ? `+${g.supplyGapHours}h` : `${g.supplyGapHours}h`}
                      </td>
                      <td className="py-2.5 px-3">
                        <AdminStatusBadge
                          status={
                            g.status === "Critical Shortage"
                              ? "critical"
                              : g.status === "Potential Shortage"
                                ? "high"
                                : g.status === "Surplus"
                                  ? "active"
                                  : "verified"
                          }
                        />
                        <span className="ml-1.5 text-[11px] font-medium">{g.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. GEOSPATIAL MARKETPLACE INTELLIGENCE */}
      {mode === "geo" && (
        <div className="grid lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 card-soft p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">South India Hub Demand &amp; Supply Map</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8F1EE] text-[#1F4E46] font-semibold">
                Privacy-Safe Aggregation
              </span>
            </div>

            <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-4">
              <svg viewBox="0 0 380 310" className="w-full h-64">
                <polygon
                  points="85,35 280,42 325,160 225,295 145,285 95,180"
                  fill="#EDE5D8"
                  stroke="#D3C6B4"
                  strokeWidth={2}
                />
                {Object.entries(SOUTH_INDIA_HUB_COORDS).map(([city, pt]) => {
                  const reqs = marketplace.demand.byCity.find((c) => c.city === city)?.requests || 0;
                  const gap = supplyGaps.filter((g) => g.city === city).reduce((a, b) => a + b.supplyGapHours, 0);
                  const isSelected = selectedGeoCity === city;
                  const heatRadius = Math.min(34, 14 + reqs * 2.5);
                  return (
                    <g
                      key={city}
                      onClick={() => setSelectedGeoCity(city)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={heatRadius}
                        fill={gap < 0 ? "#C46A4E" : "#1F4E46"}
                        fillOpacity={isSelected ? 0.35 : 0.18}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected ? 9 : 7}
                        fill={gap < 0 ? "#C46A4E" : "#1F4E46"}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <text x={pt.x} y={pt.y - 12} textAnchor="middle" className="fill-[#1F2B28] font-bold text-[11px]">
                        {city} ({reqs})
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <p className="text-[11px] text-[#5B6864]">
              Click a hub to inspect locality demand heat, verified Sahas, partner hubs, and estimated intra-city transit SLA. No raw private Saha GPS trails are displayed.
            </p>
          </div>

          <div className="lg:col-span-7 card-soft p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">
                {selectedGeoCity} Hub — Locality Coverage &amp; Travel Intelligence
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F2] border border-[#E8E2D9] px-3 py-1 font-semibold">
                <CalendarClock className="size-3.5 text-[#1F4E46]" /> Avg Est. Hub Transit:{" "}
                {SOUTH_INDIA_HUB_COORDS[selectedGeoCity]?.avgTravelMins || 25} mins
              </span>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <p className="text-[#5B6864]">Verified Available Sahas</p>
                <p className="font-display text-xl font-bold text-[#1F4E46]">
                  {sahas.filter((s) => s.city === selectedGeoCity && s.verification_status === "verified" && s.availability_status === "available").length}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <p className="text-[#5B6864]">Partner Orgs in Hub</p>
                <p className="font-display text-xl font-bold text-[#1F2B28]">
                  {orgs.filter((o) => o.city === selectedGeoCity && o.verification_status === "verified").length}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] p-3">
                <p className="text-[#5B6864]">Locality Demand Hotspots</p>
                <p className="font-display text-xl font-bold text-[#C46A4E]">{localityClusters.length}</p>
              </div>
            </div>

            {localityClusters.length === 0 ? (
              <AdminEmptyState
                icon={<MapPin className="size-5" />}
                title={`No localized bookings recorded in ${selectedGeoCity}`}
                description="Customer bookings with service addresses in this hub will populate locality demand heat automatically."
              />
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {localityClusters.map((loc) => (
                  <div key={loc.locality} className="rounded-xl border border-[#E8E2D9] bg-[#FAF7F2] p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{loc.locality}</p>
                      <p className="text-[11px] text-[#5B6864]">{loc.city} Cluster</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#1F4E46]">{loc.requests} booking(s)</span>
                      {loc.unallocated > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold">
                          {loc.unallocated} unallocated
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. ANOMALY DETECTION */}
      {mode === "anomalies" && (
        <div className="space-y-4 text-xs">
          {liveAnomalies.length === 0 && persistedAnomalies.length === 0 ? (
            <AdminEmptyState
              icon={<CheckCircle2 className="size-5" />}
              title="No active operational anomalies detected"
              description="Demand, cancellation rates, assignment rejections, and safety indicators are operating within baseline tolerances."
            />
          ) : (
            <div className="space-y-3">
              {liveAnomalies.map((a) => (
                <div key={a.id} className="card-soft p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-l-[#C46A4E]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AdminStatusBadge status={a.severity} />
                      <span className="font-semibold text-sm text-[#1F2B28]">{a.metricName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9]">{a.city} · {a.serviceCategory}</span>
                    </div>
                    <p className="text-[#1F2B28]">{a.triggerReason}</p>
                    <p className="text-[#1F4E46] font-medium">Recommended Investigation: {a.recommendedAction}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-sm text-[#C46A4E]">{a.observedValue} vs {a.baselineValue}</p>
                    <p className="text-[11px] text-[#5B6864]">{a.zScore !== null ? `z-score ${a.zScore}` : `${a.deviationPct}% dev.`}</p>
                  </div>
                </div>
              ))}

              {persistedAnomalies.map((pa) => (
                <div key={pa.id} className="card-soft p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <AdminStatusBadge status={pa.severity} />
                      <AdminStatusBadge status={pa.status} />
                      <span className="font-semibold text-[#1F2B28]">{pa.metric_name}</span>
                      <span className="text-[#5B6864]">{pa.city}</span>
                    </div>
                    <p className="text-[#5B6864]">{pa.trigger_reason}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {pa.status === "open" && (
                      <button type="button" onClick={() => updatePersistedAnomalyStatus(pa.id, "acknowledged")} className="rounded-full border border-[#D8CFC4] px-3 py-1 font-semibold">
                        Acknowledge
                      </button>
                    )}
                    {pa.status !== "resolved" && (
                      <button type="button" onClick={() => updatePersistedAnomalyStatus(pa.id, "resolved")} className="rounded-full bg-[#1F4E46] text-white px-3 py-1 font-semibold">
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
