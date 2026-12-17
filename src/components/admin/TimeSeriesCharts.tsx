import { useState, type ReactNode } from "react";
import { AlertTriangle, BarChart3, Clock, Database, Info, Loader2 } from "lucide-react";
import type { DemandForecastResult, TimeSeriesBucket } from "../../lib/timeSeriesForecast";

export function ChartFrame({
  title,
  unit,
  timeRange,
  dataSource,
  lastUpdated,
  loading = false,
  error = null,
  empty = false,
  emptyMessage = "No operational events recorded in the selected window.",
  children,
}: {
  title: string;
  unit: string;
  timeRange: string;
  dataSource: string;
  lastUpdated?: string;
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
}) {
  return (
    <div className="card-soft p-5 space-y-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F0ECE4] pb-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#1F2B28]">{title}</h3>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5B6864] mt-0.5">
            <span className="inline-flex items-center gap-1">
              <Database className="size-3 text-[#1F4E46]" /> Source: {dataSource}
            </span>
            <span>Unit: {unit}</span>
            <span>Window: {timeRange}</span>
          </div>
        </div>
        {lastUpdated && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E8E2D9] text-[#5B6864]">
            <Clock className="size-3" /> Updated {new Date(lastUpdated).toLocaleTimeString("en-IN")}
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-52 flex items-center justify-center text-[#5B6864] gap-2">
          <Loader2 className="size-4 animate-spin text-[#1F4E46]" /> Computing time-series...
        </div>
      ) : error ? (
        <div className="h-52 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-red-800 gap-2 p-4">
          <AlertTriangle className="size-4 shrink-0" /> {error}
        </div>
      ) : empty ? (
        <div className="h-52 rounded-2xl bg-[#FAF7F2] border border-dashed border-[#D8CFC4] flex flex-col items-center justify-center text-center p-4 space-y-1.5">
          <BarChart3 className="size-6 text-[#5B6864]" />
          <p className="font-semibold text-[#1F2B28]">No Data Available</p>
          <p className="text-[#5B6864] max-w-md">{emptyMessage}</p>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function TimeSeriesTrendChart({
  title,
  timeRange,
  dataSource,
  buckets,
  lastUpdated,
}: {
  title: string;
  timeRange: string;
  dataSource: string;
  buckets: TimeSeriesBucket[];
  lastUpdated?: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const sliced = buckets.slice(-18);
  const maxVal = Math.max(1, ...sliced.map((b) => Math.max(b.requests, b.confirmed, b.completed)));

  const width = 680;
  const height = 210;
  const padL = 34;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xPos = (i: number) =>
    sliced.length <= 1 ? padL + plotW / 2 : padL + (i / (sliced.length - 1)) * plotW;
  const yPos = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const reqPath = sliced.map((b, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(b.requests)}`).join(" ");
  const confPath = sliced.map((b, i) => `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(b.confirmed)}`).join(" ");
  const hovered = hoverIdx !== null ? sliced[hoverIdx] : null;

  return (
    <ChartFrame
      title={title}
      unit="Bookings / Period"
      timeRange={timeRange}
      dataSource={dataSource}
      lastUpdated={lastUpdated}
      empty={sliced.length === 0}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2B28]">
              <span className="w-3 h-1 rounded-full bg-[#1F4E46]" /> Total Requests
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#C46A4E]">
              <span className="w-3 h-1 rounded-full bg-[#C46A4E]" /> Confirmed / Active
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#5B6864]">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 border border-emerald-400" /> Completed Bars
            </span>
          </div>
          {hovered && (
            <div className="rounded-full bg-[#FAF7F2] border border-[#D8CFC4] px-3 py-0.5 font-mono text-[11px] text-[#1F2B28]">
              {hovered.label}: Req {hovered.requests} · Conf {hovered.confirmed} · Comp {hovered.completed} · Canc {hovered.cancelled}
            </div>
          )}
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
          {[0, 0.5, 1].map((f) => {
            const y = padT + plotH * (1 - f);
            const val = Math.round(maxVal * f);
            return (
              <g key={f}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#ECE4D9" strokeDasharray="3 3" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-[#5B6864] text-[10px]">
                  {val}
                </text>
              </g>
            );
          })}

          {sliced.map((b, i) => {
            const x = xPos(i);
            const barH = (b.completed / maxVal) * plotH;
            return (
              <rect
                key={`bar-${b.key}`}
                x={x - 7}
                y={padT + plotH - barH}
                width={14}
                height={Math.max(0, barH)}
                rx={3}
                className="fill-emerald-200/80"
              />
            );
          })}

          {sliced.length > 1 && <path d={reqPath} fill="none" stroke="#1F4E46" strokeWidth={2.5} />}
          {sliced.length > 1 && <path d={confPath} fill="none" stroke="#C46A4E" strokeWidth={2} strokeDasharray="4 2" />}

          {sliced.map((b, i) => {
            const x = xPos(i);
            return (
              <g
                key={b.key}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-pointer"
              >
                <circle cx={x} cy={yPos(b.requests)} r={4} className="fill-[#1F4E46] stroke-white stroke-[1.5]" />
                <circle cx={x} cy={yPos(b.confirmed)} r={3.5} className="fill-[#C46A4E] stroke-white stroke-[1.5]" />
                {(sliced.length <= 10 || i % 2 === 0 || i === sliced.length - 1) && (
                  <text x={x} y={height - 6} textAnchor="middle" className="fill-[#5B6864] text-[10px]">
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </ChartFrame>
  );
}

export function ForecastBandChart({
  title,
  timeRange,
  forecast,
}: {
  title: string;
  timeRange: string;
  forecast: DemandForecastResult;
}) {
  if (forecast.dataSufficiency === "insufficient") {
    return (
      <ChartFrame
        title={title}
        unit="Requests"
        timeRange={timeRange}
        dataSource="public.bookings (backtested chronological validation)"
        lastUpdated={forecast.generatedAt}
        empty={false}
      >
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-amber-950">
          <div className="flex items-center gap-2 font-bold">
            <Info className="size-4 text-amber-700" /> Data Insufficient for Statistical Forecasting ({forecast.sampleBuckets} bucket(s))
          </div>
          <p className="leading-relaxed">{forecast.insufficientReason}</p>
          <p className="text-[11px] text-amber-900">
            LifeSakhi suppresses speculative curves until chronological holdout error (MAE / RMSE / WAPE) can be verified against real historical data.
          </p>
        </div>
      </ChartFrame>
    );
  }

  const combined = [
    ...forecast.history.slice(-12).map((h) => ({
      label: h.label,
      actual: h.actual as number | null,
      predicted: null as number | null,
      low: null as number | null,
      high: null as number | null,
    })),
    ...forecast.points.map((p) => ({
      label: p.stepLabel,
      actual: null as number | null,
      predicted: p.predicted,
      low: p.lower80,
      high: p.upper80,
    })),
  ];

  const maxVal = Math.max(
    1,
    ...combined.map((c) => Math.max(c.actual ?? 0, c.high ?? 0, c.predicted ?? 0))
  );

  const width = 680;
  const height = 210;
  const padL = 34;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const xPos = (i: number) =>
    combined.length <= 1 ? padL + plotW / 2 : padL + (i / (combined.length - 1)) * plotW;
  const yPos = (v: number) => padT + plotH - (v / maxVal) * plotH;

  const histIdx = combined.filter((c) => c.actual !== null).length;
  const actualPath = combined
    .map((c, i) => (c.actual !== null ? `${i === 0 ? "M" : "L"} ${xPos(i)} ${yPos(c.actual)}` : ""))
    .filter(Boolean)
    .join(" ");

  const fcItems = combined
    .map((c, i) => ({ ...c, i }))
    .filter((c) => c.predicted !== null);
  const fcPath = fcItems
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${xPos(c.i)} ${yPos(c.predicted!)}`)
    .join(" ");
  const bandPoly =
    fcItems.length >= 2
      ? [
          ...fcItems.map((c) => `${xPos(c.i)},${yPos(c.high!)}`),
          ...[...fcItems].reverse().map((c) => `${xPos(c.i)},${yPos(c.low!)}`),
        ].join(" ")
      : "";

  return (
    <ChartFrame
      title={title}
      unit="Requests (80% CI)"
      timeRange={`${timeRange} → ${forecast.horizon}`}
      dataSource={`Chronological Backtest (${forecast.modelUsed})`}
      lastUpdated={forecast.generatedAt}
      empty={combined.length === 0}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="px-2.5 py-0.5 rounded-full bg-[#E8F1EE] text-[#1F4E46] font-semibold">
            Model: {forecast.modelUsed}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9] font-mono">
            MAE: {forecast.mae} · RMSE: {forecast.rmse} · WAPE: {forecast.wape}%
            {forecast.mape !== null ? ` · MAPE: ${forecast.mape}%` : ""}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 capitalize font-semibold">
            Confidence: {forecast.dataSufficiency}
          </span>
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 overflow-visible">
          {[0, 0.5, 1].map((f) => {
            const y = padT + plotH * (1 - f);
            return (
              <g key={f}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#ECE4D9" strokeDasharray="3 3" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-[#5B6864] text-[10px]">
                  {Math.round(maxVal * f)}
                </text>
              </g>
            );
          })}

          {histIdx > 0 && histIdx < combined.length && (
            <line
              x1={xPos(histIdx - 1)}
              x2={xPos(histIdx - 1)}
              y1={padT}
              y2={padT + plotH}
              stroke="#5B6864"
              strokeDasharray="2 3"
            />
          )}

          {bandPoly && <polygon points={bandPoly} fill="#C46A4E" fillOpacity={0.18} />}
          {actualPath && <path d={actualPath} fill="none" stroke="#1F4E46" strokeWidth={2.5} />}
          {fcPath && <path d={fcPath} fill="none" stroke="#C46A4E" strokeWidth={2.5} strokeDasharray="5 3" />}

          {combined.map((c, i) => (
            <g key={`${c.label}-${i}`}>
              {c.actual !== null && <circle cx={xPos(i)} cy={yPos(c.actual)} r={3.5} className="fill-[#1F4E46]" />}
              {c.predicted !== null && <circle cx={xPos(i)} cy={yPos(c.predicted)} r={3.5} className="fill-[#C46A4E]" />}
              {(combined.length <= 12 || i % 2 === 0 || i === combined.length - 1) && (
                <text x={xPos(i)} y={height - 6} textAnchor="middle" className="fill-[#5B6864] text-[10px]">
                  {c.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </ChartFrame>
  );
}
