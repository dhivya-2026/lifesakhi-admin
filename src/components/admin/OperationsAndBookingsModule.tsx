import { useMemo, useState } from "react";
import { CalendarCheck, CheckCircle2, Eye, Search, Sparkles, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { AdminEmptyState, AdminStatusBadge, ConfirmDialog } from "./AdminUi";

export function OperationsAndBookingsModule({
  initialSubTab = "all",
  bookings,
  sahas,
  attendanceRows,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  initialSubTab?: "all" | "allocation" | "live" | "cancelled";
  bookings: any[];
  sahas: any[];
  attendanceRows: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<string>(initialSubTab);
  const [search, setSearch] = useState("");
  const [selectedSahaByBooking, setSelectedSahaByBooking] = useState<Record<string, string>>({});
  const [matchingBookingId, setMatchingBookingId] = useState<string | null>(null);
  const [matchingResult, setMatchingResult] = useState<any>(null);
  const [matchingLoading, setMatchingLoading] = useState(false);
  const [detailBooking, setDetailBooking] = useState<any | null>(null);
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);

  const verifiedSahas = sahas.filter((s) => s.verification_status === "verified" && s.account_status === "active");

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      const st = String(b.booking_status || "").toLowerCase();
      let matchTab = true;
      if (statusFilter === "allocation") matchTab = !b.assigned_attendant_id && !["cancelled", "rejected", "completed", "draft"].includes(st);
      else if (statusFilter === "live") matchTab = ["assigned", "saha_accepted", "confirmed", "in_progress"].includes(st);
      else if (statusFilter === "cancelled") matchTab = ["cancelled", "rejected"].includes(st);
      else if (statusFilter === "completed") matchTab = st === "completed";

      const q = search.trim().toLowerCase();
      const matchQ =
        !q ||
        `${b.booking_id} ${b.customer_name || ""} ${b.service_category || ""} ${b.city || ""} ${b.assigned_attendant_name || ""}`
          .toLowerCase()
          .includes(q);
      return matchTab && matchQ;
    });
  }, [bookings, statusFilter, search]);

  async function runRecommendations(bookingId: string) {
    if (!supabase) return;
    setMatchingBookingId(bookingId);
    setMatchingLoading(true);
    setMatchingResult(null);
    try {
      const { data, error } = await supabase.rpc("generate_saha_recommendations", {
        p_booking_id: bookingId,
        p_trigger_reason: "admin_command_centre",
      });
      if (error) onNotice(`Recommendation Error: ${error.message}`);
      else setMatchingResult(data);
    } finally {
      setMatchingLoading(false);
    }
  }

  async function assignSaha(bookingId: string, attendantOverride?: string) {
    const attendantId = attendantOverride || selectedSahaByBooking[bookingId];
    if (!supabase || !attendantId) {
      onNotice("Select a verified Saha first.");
      return;
    }
    const { data, error } = await supabase.rpc("assign_saha_with_checks", {
      p_booking_id: bookingId,
      p_attendant_id: attendantId,
    });
    if (error) onNotice(`Allocation Blocked: ${error.message}`);
    else {
      await onLogAdminAction("saha_assigned", bookingId, `Assigned Saha ${attendantId} to ${bookingId}`);
      onNotice(`Assigned ${attendantId} to ${bookingId} (${data?.assignment_id || "ok"}).`);
      setMatchingBookingId(null);
      await onRefresh();
    }
  }

  async function transitionStatus(bookingId: string, nextStatus: string) {
    if (!supabase) return;
    const { error: rpcErr } = await supabase.rpc("transition_booking_status", {
      p_booking_id: bookingId,
      p_next_status: nextStatus,
    });
    if (!rpcErr) {
      onNotice(`Booking ${bookingId} updated to ${nextStatus}.`);
      await onRefresh();
      return;
    }
    const { error } = await supabase
      .from("bookings")
      .update({ booking_status: nextStatus, updated_at: new Date().toISOString() })
      .eq("booking_id", bookingId);
    if (error) onNotice(`Error: ${error.message}`);
    else {
      await onLogAdminAction("booking_status_updated", bookingId, `Updated booking ${bookingId} to ${nextStatus}`);
      onNotice(`Booking ${bookingId} updated to ${nextStatus}.`);
      await onRefresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#C46A4E]">Operations Control</span>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F2B28]">
            Booking Registry, Smart Matching &amp; Live Services ({filteredBookings.length})
          </h2>
        </div>

        <div className="relative w-full sm:w-72 text-xs">
          <Search className="size-3.5 text-[#5B6864] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, customer, service, city, Saha..."
            className="w-full h-9 rounded-full border border-[#D8CFC4] bg-white pl-8 pr-3"
          />
        </div>
      </div>

      {/* Sub-view Tabs */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {[
          { id: "all", label: "All Bookings" },
          { id: "allocation", label: "Awaiting Allocation" },
          { id: "live", label: "Live & Active Services" },
          { id: "completed", label: "Service History" },
          { id: "cancelled", label: "Cancellations" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusFilter(t.id)}
            className={`rounded-full px-3.5 py-1.5 font-semibold border ${
              statusFilter === t.id ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white border-[#D8CFC4]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section className="card-soft p-5 overflow-x-auto text-xs">
        {filteredBookings.length === 0 ? (
          <AdminEmptyState
            icon={<CalendarCheck className="size-6" />}
            title="No bookings match this operational filter"
            description="Customer bookings and dynamic requirements appear here immediately upon submission."
          />
        ) : (
          <table className="w-full text-left">
            <thead className="border-b border-[#E8E2D9] text-[#5B6864]">
              <tr>
                <th className="py-2.5 pr-3">Booking</th>
                <th className="pr-3">Customer / City</th>
                <th className="pr-3">Service &amp; Date</th>
                <th className="pr-3">Status</th>
                <th className="pr-3">Smart Allocation</th>
                <th>Lifecycle Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredBookings.map((b) => (
                <tr key={b.booking_id} className="border-b border-[#F2ECE4] hover:bg-[#FAF7F2]/60">
                  <td className="py-3 pr-3 font-mono font-semibold text-[#1F4E46]">
                    {b.booking_id}
                    {b.clinical_review_required && (
                      <span className="block text-[10px] font-sans text-amber-800 font-bold">Nurse Scope</span>
                    )}
                  </td>
                  <td className="pr-3">
                    <p className="font-semibold text-[#1F2B28]">{b.customer_name || "Customer"}</p>
                    <p className="text-[11px] text-[#5B6864]">{b.city}</p>
                  </td>
                  <td className="pr-3">
                    <p>{b.service_category}</p>
                    <p className="text-[11px] text-[#5B6864]">{b.start_date} · {b.duration || "1 unit"}</p>
                  </td>
                  <td className="pr-3">
                    <AdminStatusBadge status={b.booking_status} />
                    {b.assigned_attendant_name && (
                      <p className="text-[11px] font-semibold text-[#1F4E46] mt-0.5">{b.assigned_attendant_name}</p>
                    )}
                  </td>
                  <td className="pr-3">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => runRecommendations(b.booking_id)}
                        className="px-2.5 h-8 rounded-lg bg-[#C46A4E] text-white font-semibold whitespace-nowrap inline-flex items-center gap-1"
                      >
                        <Sparkles className="size-3" /> Recommend
                      </button>
                      <select
                        value={selectedSahaByBooking[b.booking_id] || b.assigned_attendant_id || ""}
                        onChange={(e) => setSelectedSahaByBooking((prev) => ({ ...prev, [b.booking_id]: e.target.value }))}
                        className="h-8 rounded-lg border border-[#D8CFC4] px-2 bg-white max-w-[140px]"
                      >
                        <option value="">Pick Saha...</option>
                        {verifiedSahas.map((s) => (
                          <option key={s.attendant_id} value={s.attendant_id}>{s.full_name} ({s.city})</option>
                        ))}
                      </select>
                      <button type="button" onClick={() => assignSaha(b.booking_id)} className="px-3 h-8 rounded-lg bg-[#1F4E46] text-white font-semibold">
                        Assign
                      </button>
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => setDetailBooking(b)} className="px-2.5 py-1 rounded-lg border border-[#D8CFC4] bg-white font-semibold inline-flex items-center gap-1">
                        <Eye className="size-3" /> Inspect
                      </button>
                      <button type="button" onClick={() => transitionStatus(b.booking_id, "confirmed")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">
                        Confirm
                      </button>
                      <button type="button" onClick={() => transitionStatus(b.booking_id, "completed")} className="px-2.5 py-1 rounded-lg bg-[#EDE0D4] text-[#1F2B28] font-semibold">
                        Complete
                      </button>
                      <button type="button" onClick={() => setRejectTargetId(b.booking_id)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Explainable Smart Matching Panel */}
      {matchingBookingId && (
        <section className="card-soft p-6 space-y-4 border-[#1F4E46]/30 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C46A4E]">
                Recommendation Engine · {matchingResult?.algorithm_version || "v1.0"}
              </span>
              <h3 className="font-display text-lg font-semibold">Saha Eligibility &amp; Weighted Scoring — {matchingBookingId}</h3>
            </div>
            <button type="button" onClick={() => setMatchingBookingId(null)} className="text-[#5B6864] hover:underline">
              Close
            </button>
          </div>
          {matchingLoading ? (
            <p className="text-[#5B6864]">Running clinical scope checks, conflict guards, and skill weighting...</p>
          ) : (
            matchingResult && (
              <div className="space-y-3">
                <p className="text-[#5B6864]">
                  Eligible: <strong className="text-[#1F4E46]">{matchingResult.eligible_count}</strong> · Excluded:{" "}
                  <strong>{matchingResult.excluded_count ?? 0}</strong>
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  {(matchingResult.candidates || []).map((c: any) => (
                    <div
                      key={c.attendant_id}
                      className={`rounded-2xl border p-4 space-y-2 ${
                        c.is_eligible ? "border-[#1F4E46]/35 bg-[#E8F1EE]/30" : "border-red-200 bg-red-50/40"
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-sm">{c.full_name} ({c.attendant_id})</span>
                        {c.is_eligible ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#1F4E46] text-white text-[10px] font-bold">
                            Rank #{c.rank_position} · Score {c.total_score}/100
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">Excluded</span>
                        )}
                      </div>
                      <p className="text-[#5B6864]">
                        {c.city} · {c.qualifications || "Caregiver"}
                        {typeof c.estimated_travel_minutes === "number" ? ` · ~${c.estimated_travel_minutes}m transit` : ""}
                        {typeof c.recent_7d_hours === "number" ? ` · ${c.recent_7d_hours}h in 7d` : ""}
                      </p>
                      {c.is_eligible ? (
                        <div className="space-y-2">
                          <p className="text-[11px] text-[#1F4E46]">{c.explanation}</p>
                          <button type="button" onClick={() => assignSaha(matchingBookingId, c.attendant_id)} className="rounded-full bg-[#1F4E46] text-white px-4 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="size-3.5" /> Allocate Recommended Saha
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-red-700 font-medium">
                          Exclusion Reasons: {(c.exclusion_reasons || []).join("; ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Booking Inspection Modal */}
      {detailBooking && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-3xl border border-[#E8E2D9] max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b border-[#F2ECE4] pb-3">
              <div>
                <span className="font-mono font-bold text-[#1F4E46]">{detailBooking.booking_id}</span>
                <h3 className="font-display text-xl font-semibold">{detailBooking.service_category}</h3>
              </div>
              <button type="button" onClick={() => setDetailBooking(null)}><X className="size-4" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#FAF7F2] p-4 space-y-1">
                <p><strong>Customer:</strong> {detailBooking.customer_name}</p>
                <p><strong>City / Location:</strong> {detailBooking.city} · {detailBooking.service_location}</p>
                <p><strong>Schedule:</strong> {detailBooking.start_date} {detailBooking.start_time || ""}</p>
              </div>
              <div className="rounded-2xl bg-[#E8F1EE]/50 p-4 space-y-1">
                <p><strong>Status:</strong> {detailBooking.booking_status}</p>
                <p><strong>Payment:</strong> {detailBooking.payment_status} (₹{Number(detailBooking.total_amount_inr || detailBooking.pricing_summary?.total || 0).toLocaleString("en-IN")})</p>
                <p><strong>Attendance Logs:</strong> {attendanceRows.filter((a) => a.booking_id === detailBooking.booking_id).length}</p>
              </div>
            </div>
            {detailBooking.responses && (
              <div className="rounded-2xl border border-[#E8E2D9] p-4">
                <p className="font-bold uppercase text-[#5B6864] mb-2">Service Requirements</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {Object.entries(detailBooking.responses)
                    .filter(([k]) => !k.startsWith("_"))
                    .map(([k, v]) => (
                      <div key={k} className="bg-[#FAF7F2] rounded-xl p-2">
                        <span className="text-[10px] uppercase font-bold text-[#5B6864] block">{k.replace(/_/g, " ")}</span>
                        <span>{Array.isArray(v) ? v.join(", ") : String(v || "—")}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTargetId)}
        title={`Reject Booking ${rejectTargetId || ""}?`}
        message="Rejecting cancels allocation workflow and records an entry in Audit Logs."
        confirmLabel="Confirm Reject"
        onCancel={() => setRejectTargetId(null)}
        onConfirm={async () => {
          if (rejectTargetId) {
            await transitionStatus(rejectTargetId, "rejected");
            setRejectTargetId(null);
          }
        }}
      />
    </div>
  );
}
