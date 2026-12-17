import { withinDateWindow, type GlobalBiFilters } from "./adminAnalytics";

export type TimeGranularity = "hourly" | "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
export type ForecastHorizon = "24h" | "7d" | "30d" | "90d";

export interface TimeSeriesBucket {
  key: string;
  label: string;
  requests: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  unfulfilled: number;
  gbvInr: number;
  loggedHours: number;
}

export interface ForecastPoint {
  stepLabel: string;
  predicted: number;
  lower80: number;
  upper80: number;
  lower95: number;
  upper95: number;
}

export interface DemandForecastResult {
  horizon: ForecastHorizon;
  modelUsed: "SMA-3" | "SES (alpha=0.35)" | "Holt Trend (alpha=0.35, beta=0.15)" | "Insufficient History";
  dataSufficiency: "strong" | "moderate" | "insufficient";
  insufficientReason?: string;
  sampleBuckets: number;
  mae: number | null;
  rmse: number | null;
  wape: number | null;
  mape: number | null;
  history: Array<{ label: string; actual: number }>;
  points: ForecastPoint[];
  generatedAt: string;
}

export interface SupplyGapRow {
  city: string;
  skillGroup: "Clinical Nursing (GNM/B.Sc)" | "Care & Assistance Saha";
  eligibleSahasCount: number;
  forecastedEligibleHours: number;
  forecastedDemandHours: number;
  supplyGapHours: number;
  status: "Surplus" | "Balanced" | "Potential Shortage" | "Critical Shortage";
}

export interface AnomalyItem {
  id: string;
  metricName: string;
  city: string;
  serviceCategory: string;
  severity: "critical" | "high" | "medium" | "low";
  observedValue: number;
  baselineValue: number;
  deviationPct: number;
  zScore: number | null;
  triggerReason: string;
  recommendedAction: string;
}

function getBucketKeyAndLabel(date: Date, granularity: TimeGranularity): { key: string; label: string } {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const h = date.getHours();

  if (granularity === "hourly") {
    const key = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}`;
    const label = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")} ${String(h).padStart(2, "0")}:00`;
    return { key, label };
  }
  if (granularity === "daily") {
    const key = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const label = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    return { key, label };
  }
  if (granularity === "weekly") {
    const copy = new Date(date);
    const day = copy.getDay();
    const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
    copy.setDate(diff);
    const key = `${copy.getFullYear()}-W${String(copy.getMonth() + 1).padStart(2, "0")}-${String(copy.getDate()).padStart(2, "0")}`;
    const label = `Wk ${copy.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}`;
    return { key, label };
  }
  if (granularity === "monthly") {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const label = date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
    return { key, label };
  }
  if (granularity === "quarterly") {
    const q = Math.floor((m - 1) / 3) + 1;
    const key = `${y}-Q${q}`;
    return { key, label: `Q${q} ${String(y).slice(2)}` };
  }
  return { key: String(y), label: String(y) };
}

export function buildTimeSeriesBuckets(params: {
  bookings: any[];
  attendanceRows: any[];
  filters: GlobalBiFilters;
  granularity: TimeGranularity;
}): TimeSeriesBucket[] {
  const { bookings, attendanceRows, filters, granularity } = params;
  const map = new Map<string, TimeSeriesBucket>();

  for (const b of bookings) {
    if (b.booking_status === "draft") continue;
    if (filters.city !== "all" && (b.city || "") !== filters.city) continue;
    if (filters.serviceCategory !== "all" && (b.service_category || "") !== filters.serviceCategory) continue;
    if (!withinDateWindow(b.created_at, filters.days)) continue;
    if (!b.created_at) continue;
    const dt = new Date(b.created_at);
    if (Number.isNaN(dt.getTime())) continue;

    const { key, label } = getBucketKeyAndLabel(dt, granularity);
    const cur = map.get(key) || {
      key,
      label,
      requests: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      unfulfilled: 0,
      gbvInr: 0,
      loggedHours: 0,
    };
    cur.requests += 1;
    if (["confirmed", "assigned", "saha_accepted", "in_progress", "completed"].includes(b.booking_status)) {
      cur.confirmed += 1;
    }
    if (b.booking_status === "completed") cur.completed += 1;
    if (["cancelled", "rejected"].includes(b.booking_status)) cur.cancelled += 1;
    else cur.gbvInr += Number(b.total_amount_inr || b.total_estimated_inr || 0);
    if (!b.assigned_attendant_id && !["cancelled", "rejected", "completed"].includes(b.booking_status)) {
      cur.unfulfilled += 1;
    }
    map.set(key, cur);
  }

  for (const a of attendanceRows) {
    if (!a.check_in_time || !withinDateWindow(a.check_in_time, filters.days)) continue;
    const dt = new Date(a.check_in_time);
    if (Number.isNaN(dt.getTime())) continue;
    const { key, label } = getBucketKeyAndLabel(dt, granularity);
    const cur = map.get(key) || {
      key,
      label,
      requests: 0,
      confirmed: 0,
      completed: 0,
      cancelled: 0,
      unfulfilled: 0,
      gbvInr: 0,
      loggedHours: 0,
    };
    cur.loggedHours += Number(a.working_hours || 0);
    map.set(key, cur);
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

function smaPredict(train: number[], steps: number, window = 3): number[] {
  const buf = [...train];
  const out: number[] = [];
  for (let i = 0; i < steps; i++) {
    const slice = buf.slice(-Math.min(window, buf.length));
    const next = slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
    out.push(Math.max(0, next));
    buf.push(next);
  }
  return out;
}

function sesPredict(train: number[], steps: number, alpha = 0.35): number[] {
  let level = train[0] ?? 0;
  for (let i = 1; i < train.length; i++) {
    level = alpha * train[i] + (1 - alpha) * level;
  }
  return Array.from({ length: steps }, () => Math.max(0, level));
}

function holtPredict(train: number[], steps: number, alpha = 0.35, beta = 0.15): number[] {
  if (train.length < 2) return sesPredict(train, steps, alpha);
  let level = train[0];
  let trend = train[1] - train[0];
  for (let i = 1; i < train.length; i++) {
    const prevLevel = level;
    level = alpha * train[i] + (1 - alpha) * (level + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
  }
  return Array.from({ length: steps }, (_, k) => Math.max(0, level + (k + 1) * trend));
}

export function forecastDemandSeries(buckets: TimeSeriesBucket[], horizon: ForecastHorizon): DemandForecastResult {
  const values = buckets.map((b) => b.requests);
  const history = buckets.map((b) => ({ label: b.label, actual: b.requests }));
  const nowIso = new Date().toISOString();
  const steps = horizon === "24h" ? 6 : horizon === "7d" ? 7 : horizon === "30d" ? 14 : 12;

  if (values.length < 4) {
    return {
      horizon,
      modelUsed: "Insufficient History",
      dataSufficiency: "insufficient",
      insufficientReason: `Only ${values.length} historical bucket(s) present. At least 4 chronological periods (7+ recommended) are required for backtested forecasting.`,
      sampleBuckets: values.length,
      mae: null,
      rmse: null,
      wape: null,
      mape: null,
      history,
      points: [],
      generatedAt: nowIso,
    };
  }

  if (horizon === "90d" && values.length < 14) {
    return {
      horizon,
      modelUsed: "Insufficient History",
      dataSufficiency: "insufficient",
      insufficientReason: `90-day long-horizon projection requires >= 14 historical buckets (currently ${values.length}). Use 7d or 30d horizon until more operational history accumulates.`,
      sampleBuckets: values.length,
      mae: null,
      rmse: null,
      wape: null,
      mape: null,
      history,
      points: [],
      generatedAt: nowIso,
    };
  }

  const holdoutSize = Math.max(2, Math.min(4, Math.floor(values.length / 3)));
  const train = values.slice(0, values.length - holdoutSize);
  const test = values.slice(values.length - holdoutSize);

  const candidates: Array<{
    name: "SMA-3" | "SES (alpha=0.35)" | "Holt Trend (alpha=0.35, beta=0.15)";
    fn: (arr: number[], k: number) => number[];
  }> = [
    { name: "SMA-3", fn: (arr, k) => smaPredict(arr, k, 3) },
    { name: "SES (alpha=0.35)", fn: (arr, k) => sesPredict(arr, k, 0.35) },
    { name: "Holt Trend (alpha=0.35, beta=0.15)", fn: (arr, k) => holtPredict(arr, k, 0.35, 0.15) },
  ];

  let best = {
    name: candidates[0].name,
    mae: Infinity,
    rmse: Infinity,
    wape: Infinity,
    mape: null as number | null,
    preds: [] as number[],
  };

  for (const cand of candidates) {
    const preds = cand.fn(train, test.length);
    const errors = test.map((act, idx) => Math.abs(act - preds[idx]));
    const sqErrors = test.map((act, idx) => Math.pow(act - preds[idx], 2));
    const mae = errors.reduce((a, b) => a + b, 0) / test.length;
    const rmse = Math.sqrt(sqErrors.reduce((a, b) => a + b, 0) / test.length);
    const totalActual = test.reduce((a, b) => a + b, 0);
    const wape = totalActual > 0 ? (errors.reduce((a, b) => a + b, 0) / totalActual) * 100 : 0;
    const allPositive = test.every((v) => v > 0);
    const mape = allPositive
      ? (test.reduce((acc, act, idx) => acc + Math.abs(act - preds[idx]) / act, 0) / test.length) * 100
      : null;

    if (mae < best.mae) {
      best = { name: cand.name, mae, rmse, wape, mape, preds };
    }
  }

  const chosenCand = candidates.find((c) => c.name === best.name)!;
  const fullPreds = chosenCand.fn(values, steps);
  const stdErr = Math.max(0.5, best.rmse);

  const unitPrefix = horizon === "24h" ? "+4h×" : horizon === "90d" ? "Wk +" : "Day +";
  const points: ForecastPoint[] = fullPreds.map((pred, idx) => {
    const spread = stdErr * Math.sqrt(1 + idx * 0.18);
    return {
      stepLabel: `${unitPrefix}${idx + 1}`,
      predicted: Number(pred.toFixed(1)),
      lower80: Number(Math.max(0, pred - 1.28 * spread).toFixed(1)),
      upper80: Number((pred + 1.28 * spread).toFixed(1)),
      lower95: Number(Math.max(0, pred - 1.96 * spread).toFixed(1)),
      upper95: Number((pred + 1.96 * spread).toFixed(1)),
    };
  });

  return {
    horizon,
    modelUsed: best.name,
    dataSufficiency: values.length >= 14 ? "strong" : "moderate",
    sampleBuckets: values.length,
    mae: Number(best.mae.toFixed(2)),
    rmse: Number(best.rmse.toFixed(2)),
    wape: Number(best.wape.toFixed(1)),
    mape: best.mape !== null ? Number(best.mape.toFixed(1)) : null,
    history,
    points,
    generatedAt: nowIso,
  };
}

export function computeSupplyDemandGapBySkillCity(params: {
  bookings: any[];
  sahas: any[];
  sahaSkills: any[];
  partnerCapacity?: any[];
  horizonDays?: number;
}): SupplyGapRow[] {
  const { bookings, sahas, sahaSkills, partnerCapacity = [], horizonDays = 7 } = params;
  const cities = Array.from(
    new Set([
      "Bengaluru",
      "Chennai",
      "Hyderabad",
      "Coimbatore",
      ...bookings.map((b) => b.city).filter(Boolean),
      ...sahas.map((s) => s.city).filter(Boolean),
    ])
  );

  const nurseSkillIds = new Set(
    sahaSkills
      .filter((sk) => sk.skill_code === "clinical-nursing" && sk.verification_status === "verified")
      .map((sk) => sk.attendant_id)
  );

  const rows: SupplyGapRow[] = [];
  const skillGroups: Array<{ label: SupplyGapRow["skillGroup"]; isClinical: boolean }> = [
    { label: "Clinical Nursing (GNM/B.Sc)", isClinical: true },
    { label: "Care & Assistance Saha", isClinical: false },
  ];

  for (const city of cities) {
    for (const grp of skillGroups) {
      // Eligible supply STRICTLY partitioned by clinical nursing vs non-clinical care
      const eligibleSahas = sahas.filter((s) => {
        if ((s.city || "") !== city) return false;
        if (s.verification_status !== "verified" || s.account_status !== "active") return false;
        if (!["available", "busy"].includes(s.availability_status || "")) return false;
        const isNurse =
          nurseSkillIds.has(s.attendant_id) || /(gnm|b\.?sc|nurse|rn)/i.test(String(s.qualifications || ""));
        return grp.isClinical ? isNurse : !isNurse;
      });

      const partnerExtraSlots = partnerCapacity
        .filter((p) => (p.city || "") === city && p.status === "active")
        .filter((p) => (grp.isClinical ? p.service_id === "nursing-services" : p.service_id !== "nursing-services"))
        .reduce((acc, p) => acc + Number(p.eligible_count || 0), 0);

      // Assume 8 productive care hours/day/eligible Saha minus currently busy shift hours
      const freeRatio = eligibleSahas.filter((s) => s.availability_status === "available").length;
      const busyCount = eligibleSahas.length - freeRatio;
      const eligibleHours = (freeRatio * 8 + busyCount * 2 + partnerExtraSlots * 8) * horizonDays;

      const activeDemandBookings = bookings.filter((b) => {
        if (b.city !== city || ["draft", "cancelled", "rejected", "completed"].includes(b.booking_status)) return false;
        const isClinBooking = Boolean(b.clinical_review_required || b.service_type === "nursing-services");
        return grp.isClinical ? isClinBooking : !isClinBooking;
      });

      const demandHours = activeDemandBookings.length * 10 * Math.min(horizonDays, 7);
      const gap = eligibleHours - demandHours;
      const status: SupplyGapRow["status"] =
        gap < -16
          ? "Critical Shortage"
          : gap < 0
            ? "Potential Shortage"
            : gap <= 24
              ? "Balanced"
              : "Surplus";

      rows.push({
        city,
        skillGroup: grp.label,
        eligibleSahasCount: eligibleSahas.length,
        forecastedEligibleHours: Math.round(eligibleHours),
        forecastedDemandHours: Math.round(demandHours),
        supplyGapHours: Math.round(gap),
        status,
      });
    }
  }
  return rows;
}

export function analyzeSeasonality(bookings: any[]) {
  const valid = bookings.filter((b) => b.booking_status !== "draft" && b.created_at);
  let weekday = 0;
  let weekend = 0;
  const partOfDay = { morning: 0, afternoon: 0, evening: 0, night: 0 };

  for (const b of valid) {
    const dt = new Date(b.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const dow = dt.getDay();
    if (dow === 0 || dow === 6) weekend += 1;
    else weekday += 1;

    const hr = dt.getHours();
    if (hr >= 6 && hr < 12) partOfDay.morning += 1;
    else if (hr >= 12 && hr < 17) partOfDay.afternoon += 1;
    else if (hr >= 17 && hr < 22) partOfDay.evening += 1;
    else partOfDay.night += 1;
  }

  return { weekday, weekend, total: valid.length, partOfDay };
}

export function detectOperationalAnomalies(params: {
  buckets: TimeSeriesBucket[];
  bookings: any[];
  assignments: any[];
  incidents: any[];
  complaints: any[];
  supplyGaps: SupplyGapRow[];
}): AnomalyItem[] {
  const { buckets, bookings, assignments, incidents, complaints, supplyGaps } = params;
  const alerts: AnomalyItem[] = [];

  // 1. Demand Spike / Drop Z-Score on latest completed bucket vs baseline
  if (buckets.length >= 4) {
    const counts = buckets.slice(0, -1).map((b) => b.requests);
    const latest = buckets[buckets.length - 1];
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    const variance = counts.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / counts.length;
    const std = Math.sqrt(variance);
    if (std > 0) {
      const z = (latest.requests - mean) / std;
      if (Math.abs(z) >= 1.8) {
        alerts.push({
          id: `anom-demand-${latest.key}`,
          metricName: z > 0 ? "Booking Request Surge" : "Demand Drop",
          city: "All",
          serviceCategory: "All",
          severity: Math.abs(z) >= 2.5 ? "high" : "medium",
          observedValue: latest.requests,
          baselineValue: Number(mean.toFixed(1)),
          deviationPct: mean > 0 ? Number((((latest.requests - mean) / mean) * 100).toFixed(1)) : 0,
          zScore: Number(z.toFixed(2)),
          triggerReason: `${latest.label} recorded ${latest.requests} requests vs baseline ${mean.toFixed(1)} (z=${z.toFixed(2)}).`,
          recommendedAction: z > 0 ? "Pre-warm partner capacity and review allocation queues." : "Inspect digital presence funnel & city availability.",
        });
      }
    }
  }

  // 2. Skill-specific Shortage Alerts
  for (const g of supplyGaps) {
    if (g.status === "Critical Shortage" || g.status === "Potential Shortage") {
      alerts.push({
        id: `anom-gap-${g.city}-${g.skillGroup}`,
        metricName: `${g.skillGroup} Capacity Gap`,
        city: g.city,
        serviceCategory: g.skillGroup,
        severity: g.status === "Critical Shortage" ? "critical" : "high",
        observedValue: g.forecastedEligibleHours,
        baselineValue: g.forecastedDemandHours,
        deviationPct:
          g.forecastedDemandHours > 0
            ? Number(((g.supplyGapHours / g.forecastedDemandHours) * 100).toFixed(1))
            : -100,
        zScore: null,
        triggerReason: `${g.city} ${g.skillGroup}: ${g.forecastedEligibleHours}h eligible capacity vs ${g.forecastedDemandHours}h demand (${g.supplyGapHours}h gap).`,
        recommendedAction:
          g.skillGroup.includes("Nursing")
            ? `Issue GNM/B.Sc Nursing Partner Workforce Request in ${g.city} & expedite pending nurse KYC.`
            : `Rebalance underutilized Sahas or open partner shift capacity in ${g.city}.`,
      });
    }
  }

  // 3. Elevated Cancellation Rate Alert
  const nonDraft = bookings.filter((b) => b.booking_status !== "draft");
  const cancelled = nonDraft.filter((b) => ["cancelled", "rejected"].includes(b.booking_status)).length;
  if (nonDraft.length >= 4 && cancelled / nonDraft.length >= 0.25) {
    alerts.push({
      id: "anom-cancellations",
      metricName: "Booking Cancellation Rate",
      city: "All",
      serviceCategory: "All",
      severity: "high",
      observedValue: Number(((cancelled / nonDraft.length) * 100).toFixed(1)),
      baselineValue: 15,
      deviationPct: Number((((cancelled / nonDraft.length) * 100 - 15) / 15 * 100).toFixed(1)),
      zScore: null,
      triggerReason: `${cancelled} of ${nonDraft.length} bookings cancelled/rejected (${Math.round((cancelled / nonDraft.length) * 100)}%).`,
      recommendedAction: "Inspect locality-wise cancellation reasons and reduce time-to-first-match SLA.",
    });
  }

  // 4. Assignment Rejection Alert
  const rej = assignments.filter((a) => a.assignment_status === "rejected").length;
  const dec = assignments.filter((a) => ["accepted", "rejected"].includes(a.assignment_status)).length;
  if (dec >= 4 && rej / dec >= 0.3) {
    alerts.push({
      id: "anom-rejections",
      metricName: "Saha Assignment Rejection Rate",
      city: "All",
      serviceCategory: "All",
      severity: "medium",
      observedValue: Math.round((rej / dec) * 100),
      baselineValue: 15,
      deviationPct: 100,
      zScore: null,
      triggerReason: `${rej} of ${dec} assignment offers declined by Sahas.`,
      recommendedAction: "Check shift travel distance weights and verify Saha availability freshness.",
    });
  }

  // 5. Open SOS / Critical Safety Incidents + Complaints
  const openSos = incidents.filter((i) => !["resolved", "closed"].includes(i.status));
  if (openSos.length > 0) {
    alerts.push({
      id: "anom-sos-open",
      metricName: "Open Safety / SOS Incidents",
      city: "All",
      serviceCategory: "Safety",
      severity: "critical",
      observedValue: openSos.length,
      baselineValue: 0,
      deviationPct: 100,
      zScore: null,
      triggerReason: `${openSos.length} active safety/incident ticket(s) require immediate coordinator triage.`,
      recommendedAction: "Open Quality & Safety triage immediately and contact assigned beneficiary/Saha.",
    });
  }

  const openCmps = complaints.filter((c) => !["resolved", "closed"].includes(c.status));
  if (openCmps.length >= 2) {
    alerts.push({
      id: "anom-complaints-spike",
      metricName: "Unresolved Customer Complaints",
      city: "All",
      serviceCategory: "Care Quality",
      severity: "high",
      observedValue: openCmps.length,
      baselineValue: 1,
      deviationPct: (openCmps.length - 1) * 100,
      zScore: null,
      triggerReason: `${openCmps.length} open customer complaints pending resolution.`,
      recommendedAction: "Assign support investigation & review affected Saha assignments for continuity risk.",
    });
  }

  return alerts;
}

export function computeDataReadiness(bookings: any[], attendanceRows: any[], assignments: any[]) {
  const nonDraft = bookings.filter((b) => b.booking_status !== "draft");
  const missingCity = nonDraft.filter((b) => !b.city).length;
  const missingTs = nonDraft.filter((b) => !b.created_at).length;
  const missingStatus = nonDraft.filter((b) => !b.booking_status).length;
  const distinctDays = new Set(
    nonDraft.map((b) => (b.created_at ? String(b.created_at).slice(0, 10) : "")).filter(Boolean)
  ).size;

  const status: "Strong" | "Moderate" | "Bootstrap" =
    distinctDays >= 14 && nonDraft.length >= 20
      ? "Strong"
      : distinctDays >= 4 && nonDraft.length >= 5
        ? "Moderate"
        : "Bootstrap";

  return {
    status,
    bookingCount: nonDraft.length,
    distinctDays,
    attendanceCount: attendanceRows.length,
    assignmentCount: assignments.length,
    completenessIssues: missingCity + missingTs + missingStatus,
    missingCity,
    missingTs,
  };
}
