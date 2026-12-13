import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Gift,
  Lock,
  MessageSquareHeart,
  PauseCircle,
  PlayCircle,
  Plus,
  ShieldAlert,
  Star,
  Ticket,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { canApproveFinanceActions, canManageUsersAndConfig } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

function formatInr(n: number) {
  return `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
}

export function AdminFeedbackManagementModule({
  feedbackRows,
  internalNotes,
  bookings,
  sahas,
  onRefresh,
  onNotice,
}: {
  feedbackRows: any[];
  internalNotes: any[];
  bookings: any[];
  sahas: any[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [activeFeedback, setActiveFeedback] = useState<any | null>(null);
  const [nextStatus, setNextStatus] = useState("under_review");
  const [internalNote, setInternalNote] = useState("");
  const [correctiveAction, setCorrectiveAction] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const bookingMap = useMemo(() => new Map(bookings.map((b) => [b.booking_id, b])), [bookings]);
  const sahaMap = useMemo(() => new Map(sahas.map((s) => [s.attendant_id, s])), [sahas]);

  const stats = useMemo(() => {
    const count = feedbackRows.length;
    const avg = (sel: (f: any) => number) =>
      count > 0 ? (feedbackRows.reduce((a, f) => a + Number(sel(f) || f.rating || 0), 0) / count).toFixed(2) : "—";
    const escalated = feedbackRows.filter((f) => f.feedback_status === "escalated" || f.rating <= 2).length;
    const pending = feedbackRows.filter((f) => ["submitted", "under_review", "escalated"].includes(f.feedback_status || "submitted")).length;
    const resolved = feedbackRows.filter((f) => ["resolved", "closed"].includes(f.feedback_status)).length;
    return {
      count,
      avgOverall: avg((f) => f.rating),
      avgSaha: avg((f) => f.saha_overall_rating || f.rating),
      avgService: avg((f) => f.service_overall_rating || f.rating),
      avgCoord: avg((f) => f.coordination_overall_rating || f.rating),
      escalated,
      pending,
      resolved,
    };
  }, [feedbackRows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feedbackRows.filter((f) => {
      const st = f.feedback_status || "submitted";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (ratingFilter === "low" && f.rating > 2) return false;
      if (ratingFilter === "mid" && f.rating !== 3) return false;
      if (ratingFilter === "high" && f.rating < 4) return false;
      if (!q) return true;
      const bk = bookingMap.get(f.booking_id);
      const saha = f.attendant_id ? sahaMap.get(f.attendant_id) : null;
      return `${f.booking_id} ${bk?.city || ""} ${bk?.service_category || ""} ${saha?.full_name || ""} ${f.comments || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [feedbackRows, statusFilter, ratingFilter, search, bookingMap, sahaMap]);

  async function saveInvestigation(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !activeFeedback) return;
    setBusy(true);
    const { error } = await supabase.rpc("admin_manage_feedback", {
      p_feedback_id: activeFeedback.id,
      p_next_status: nextStatus,
      p_internal_note: internalNote.trim() || null,
      p_corrective_action: correctiveAction.trim() || null,
      p_resolution_notes: resolutionNotes.trim() || null,
    });
    if (error) {
      onNotice(`Feedback update failed: ${error.message}`);
    } else {
      setInternalNote("");
      setActiveFeedback(null);
      await onRefresh();
      onNotice(`Feedback updated to ${nextStatus} and logged to Audit Trail.`);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Customer Feedback &amp; Quality Resolution</h2>
        <p className="text-xs text-[#5B6864]">
          Investigate Saha, Service, and Coordination ratings. Low ratings trigger priority Admin review without automatic Saha penalties; internal notes stay strictly private.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <div className="card-soft p-4"><p className="text-[#5B6864]">Total Feedback</p><p className="text-2xl font-bold mt-1">{stats.count}</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Overall Avg</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{stats.avgOverall}/5</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Saha Avg</p><p className="text-2xl font-bold mt-1">{stats.avgSaha}/5</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Service / Coord</p><p className="text-lg font-bold mt-1">{stats.avgService} / {stats.avgCoord}</p></div>
        <div className="card-soft p-4 bg-red-50/70 border-red-200"><p className="text-red-800">Priority Reviews (≤2★)</p><p className="text-2xl font-bold text-red-700 mt-1">{stats.escalated}</p></div>
        <div className="card-soft p-4 bg-emerald-50/70 border-emerald-200"><p className="text-emerald-800">Open / Resolved</p><p className="text-xl font-bold text-emerald-900 mt-1">{stats.pending} / {stats.resolved}</p></div>
      </div>

      {/* Filters */}
      <div className="card-soft p-4 flex flex-wrap gap-3 items-center text-xs">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search booking ID, city, Saha name, or comments..."
          className="flex-1 min-w-[200px] rounded-full border border-[#D8CFC4] bg-[#FAF7F2] px-4 py-2"
        />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-2 font-medium">
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="under_review">Under Review</option>
          <option value="escalated">Escalated</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value)} className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-2 font-medium">
          <option value="all">All Ratings</option>
          <option value="low">1–2 Stars (Priority Admin)</option>
          <option value="mid">3 Stars (Improvement)</option>
          <option value="high">4–5 Stars (Positive)</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <AdminEmptyState icon={<MessageSquareHeart className="size-5" />} title="No feedback matching filters" description="Customer feedback records from bookings will appear here." />
      ) : (
        <div className="space-y-3">
          {filtered.map((f) => {
            const bk = bookingMap.get(f.booking_id);
            const saha = f.attendant_id ? sahaMap.get(f.attendant_id) : null;
            return (
              <div key={f.id} className="card-soft p-5 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-[#1F4E46]">{f.booking_id}</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-bold text-amber-800">
                      <Star className="size-3.5 fill-amber-400 text-amber-500" /> {f.rating}/5
                    </span>
                    <AdminStatusBadge status={f.feedback_status || "submitted"} />
                    {f.escalation_priority === "priority_admin" && (
                      <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-semibold">Priority Review</span>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9]">
                      {f.is_public_testimonial ? (f.is_anonymous_public ? "Consent: Anonymous Testimonial" : "Consent: Public") : "Private Feedback"}
                    </span>
                  </div>
                  <p className="text-[#5B6864]">
                    {bk?.service_category || "Care Service"} · {bk?.city || "South India"} · Saha: <strong>{saha?.full_name || f.attendant_id || "Unassigned"}</strong>
                  </p>
                  <p className="text-[#5B6864]">
                    Breakdown — Saha: <strong>{f.saha_overall_rating || f.rating}</strong> · Service: <strong>{f.service_overall_rating || f.rating}</strong> · Coordination: <strong>{f.coordination_overall_rating || f.rating}</strong>
                  </p>
                  {f.comments && <p className="text-[#1F2B28] italic">"{f.comments}"</p>}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFeedback(f);
                    setNextStatus(f.feedback_status === "escalated" ? "under_review" : f.feedback_status || "under_review");
                    setCorrectiveAction(f.corrective_action || "");
                    setResolutionNotes(f.resolution_notes || "");
                  }}
                  className="rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold shrink-0 hover:bg-[#173d36]"
                >
                  Investigate / Resolve
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Admin Investigation Drawer / Modal */}
      {activeFeedback && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Investigate Feedback">
          <form onSubmit={saveInvestigation} className="bg-white rounded-3xl border border-[#E8E2D9] max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-start justify-between border-b border-[#E8E2D9] pb-3">
              <div>
                <p className="font-mono text-[#1F4E46] font-bold">{activeFeedback.booking_id}</p>
                <h3 className="font-display text-xl font-semibold text-[#1F2B28]">Quality Investigation Case</h3>
              </div>
              <button type="button" onClick={() => setActiveFeedback(null)} className="size-8 rounded-full border border-[#E8E2D9] grid place-items-center">
                <X className="size-4" />
              </button>
            </div>

            {activeFeedback.comments && (
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3.5">
                <p className="font-semibold text-[#5B6864] mb-1">Customer Comment:</p>
                <p className="text-[#1F2B28]">{activeFeedback.comments}</p>
              </div>
            )}

            {/* Existing Private Internal Notes */}
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-1.5">
              <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                <Lock className="size-3.5" /> Private Admin Notes (Never visible to Saha or Customer)
              </p>
              {internalNotes.filter((n) => n.feedback_id === activeFeedback.id).length === 0 ? (
                <p className="text-amber-800/80">No internal notes recorded yet.</p>
              ) : (
                internalNotes
                  .filter((n) => n.feedback_id === activeFeedback.id)
                  .map((n) => (
                    <div key={n.id} className="bg-white rounded-xl p-2 border border-amber-200 text-[#1F2B28]">
                      <span>{n.note}</span>
                      <span className="block text-[10px] text-[#5B6864] mt-0.5">{new Date(n.created_at).toLocaleString()}</span>
                    </div>
                  ))
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-[#1F2B28]">Case Status</span>
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                  <option value="submitted">Submitted</option>
                  <option value="under_review">Under Review</option>
                  <option value="escalated">Escalated</option>
                  <option value="resolved">Resolved (Customer notified)</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-[#1F2B28]">Constructive Guidance (Shared with Saha if needed)</span>
                <input
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  placeholder="e.g. Review arrival checklist timing"
                  className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-[#1F2B28]">Add Private Investigation Note</span>
              <textarea rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} placeholder="Internal coordination findings..." className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] p-3" />
            </label>

            <label className="block space-y-1">
              <span className="font-semibold text-[#1F2B28]">Customer-Facing Resolution Summary</span>
              <textarea rows={2} value={resolutionNotes} onChange={(e) => setResolutionNotes(e.target.value)} placeholder="Visible to customer when marked Resolved..." className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] p-3" />
            </label>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveFeedback(null)} className="rounded-full border border-[#D8CFC4] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-full bg-[#1F4E46] text-white px-5 py-2 font-semibold">
                {busy ? "Saving..." : "Save Case Update"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminVouchersCampaignsModule({
  role,
  campaigns,
  redemptions,
  bookings,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  role: string;
  campaigns: any[];
  redemptions: any[];
  bookings: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: "",
    name: "",
    description: "",
    category: "festival_seasonal",
    discount_type: "fixed",
    discount_value: 200,
    min_booking_value: 1500,
    max_discount_inr: 250,
    min_duration_days: 1,
    per_customer_limit: 1,
    customer_segment: "all",
    estimated_gross_margin_pct: 28,
    valid_until: "",
    terms_conditions: "",
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  const canEdit = canApproveFinanceActions(role) || canManageUsersAndConfig(role);

  const kpis = useMemo(() => {
    const active = campaigns.filter((c) => c.status === "active").length;
    const draftSched = campaigns.filter((c) => ["draft", "scheduled", "paused"].includes(c.status)).length;
    const totalDiscount = redemptions.filter((r) => r.status === "applied").reduce((a, r) => a + Number(r.discount_inr || 0), 0);
    const nonDraftBookings = bookings.filter((b) => b.booking_status !== "draft").length;
    const convPct = nonDraftBookings > 0 ? ((redemptions.length / nonDraftBookings) * 100).toFixed(1) : "0";
    return { total: campaigns.length, active, draftSched, redemptions: redemptions.length, totalDiscount, convPct };
  }, [campaigns, redemptions, bookings]);

  // Margin guardrail validation: effective discount % + 2% Razorpay fee must leave >= 5% net contribution
  const marginCheck = (c: { discount_type: string; discount_value: number; min_booking_value: number; estimated_gross_margin_pct?: number }) => {
    const grossMargin = Number(c.estimated_gross_margin_pct || 28);
    const effectiveDiscPct =
      c.discount_type === "percentage"
        ? Number(c.discount_value)
        : c.min_booking_value > 0
        ? (Number(c.discount_value) / Number(c.min_booking_value)) * 100
        : 100;
    const netMarginAfterDiscountAndFee = grossMargin - effectiveDiscPct - 2;
    return { effectiveDiscPct: Number(effectiveDiscPct.toFixed(1)), netMargin: Number(netMarginAfterDiscountAndFee.toFixed(1)), safe: netMarginAfterDiscountAndFee >= 5 };
  };

  async function saveCampaign(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !canEdit) return;
    setBusyId("save_campaign");
    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      min_booking_value: Number(form.min_booking_value),
      max_discount_inr: form.max_discount_inr ? Number(form.max_discount_inr) : null,
      min_duration_days: Number(form.min_duration_days) || 1,
      per_customer_limit: Number(form.per_customer_limit) || 1,
      customer_segment: form.customer_segment,
      estimated_gross_margin_pct: Number(form.estimated_gross_margin_pct) || 28,
      valid_until: form.valid_until ? new Date(form.valid_until).toISOString() : null,
      terms_conditions: form.terms_conditions.trim() || null,
      status: editingId ? undefined : "draft",
      updated_at: new Date().toISOString(),
    };

    const res = editingId
      ? await supabase.from("voucher_campaigns").update(payload).eq("id", editingId)
      : await supabase.from("voucher_campaigns").insert(payload);

    if (res.error) onNotice(res.error.message);
    else {
      await onLogAdminAction(editingId ? "voucher.updated" : "voucher.created", payload.code, `Saved campaign ${payload.code} (draft/reviewed)`);
      setShowForm(false);
      setEditingId(null);
      await onRefresh();
      onNotice(`Campaign ${payload.code} saved.`);
    }
    setBusyId(null);
  }

  async function toggleStatus(c: any, nextStatus: "active" | "paused" | "archived") {
    if (!supabase || !canEdit) return;
    if (nextStatus === "active") {
      const check = marginCheck(c);
      if (!check.safe) {
        onNotice(`Blocked Activation for ${c.code}: Discount (${check.effectiveDiscPct}%) + 2% gateway fee leaves only ${check.netMargin}% net margin (<5% safety floor). Raise min booking value or lower discount first.`);
        return;
      }
    }
    setBusyId(c.id);
    const { error } = await supabase
      .from("voucher_campaigns")
      .update({
        status: nextStatus,
        archived_at: nextStatus === "archived" ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", c.id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`voucher.${nextStatus}`, c.code, `Changed voucher campaign ${c.code} status to ${nextStatus}`);
      await onRefresh();
      onNotice(`${c.code} marked ${nextStatus}.`);
    }
    setBusyId(null);
  }

  function exportVoucherReportCsv() {
    const csv = [
      "Code,Name,Category,Type,Value,Min_Booking,Redemptions,Budget_Spent_INR,Status",
      ...campaigns.map((c) =>
        [c.code, `"${c.name}"`, c.category, c.discount_type, c.discount_value, c.min_booking_value, c.current_redemptions, c.spent_budget_inr, c.status].join(",")
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifesakhi-vouchers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const formCheck = marginCheck(form);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Marketing &amp; Promotions — Voucher Management</h2>
          <p className="text-xs text-[#5B6864]">
            Configure promotional campaigns, enforce unit-margin guardrails before activation, and monitor redemptions.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportVoucherReportCsv} className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC4] bg-white px-4 py-2 text-xs font-semibold">
            <Download className="size-3.5" /> Export CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setShowForm((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] text-white px-4 py-2 text-xs font-semibold"
            >
              <Plus className="size-3.5" /> New Voucher Campaign
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="card-soft p-4"><p className="text-[#5B6864]">Total Campaigns</p><p className="text-2xl font-bold mt-1">{kpis.total}</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Active</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{kpis.active}</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Draft / Paused</p><p className="text-2xl font-bold mt-1">{kpis.draftSched}</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Redemptions ({kpis.convPct}%)</p><p className="text-2xl font-bold mt-1">{kpis.redemptions}</p></div>
        <div className="card-soft p-4"><p className="text-[#5B6864]">Total Discount Value</p><p className="text-2xl font-bold text-[#C85A3F] mt-1">{formatInr(kpis.totalDiscount)}</p></div>
      </div>

      {showForm && (
        <div className="grid lg:grid-cols-3 gap-5">
          <form onSubmit={saveCampaign} className="lg:col-span-2 card-soft p-6 space-y-3 text-xs">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">{editingId ? "Edit Voucher Campaign" : "Create Campaign (Starts in Draft)"}</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required disabled={Boolean(editingId)} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="Code (e.g. ONAMCARE)" className="rounded-xl border border-[#D8CFC4] px-3 py-2 font-mono" />
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Campaign Title" className="rounded-xl border border-[#D8CFC4] px-3 py-2" />
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                <option value="welcome">Welcome</option>
                <option value="long_term">Long-Term Care</option>
                <option value="referral">Referral</option>
                <option value="service_specific">Service-Specific</option>
                <option value="repeat_customer">Repeat Customer</option>
                <option value="festival_seasonal">Festival / Seasonal</option>
                <option value="abandoned_booking">Abandoned Booking Recovery</option>
              </select>
              <select value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })} className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                <option value="fixed">Fixed INR Off</option>
                <option value="percentage">Percentage Off (%)</option>
              </select>
              <label className="space-y-1"><span>Discount Value</span><input type="number" min={1} value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" /></label>
              <label className="space-y-1"><span>Min Booking INR</span><input type="number" min={0} value={form.min_booking_value} onChange={(e) => setForm({ ...form, min_booking_value: Number(e.target.value) })} className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" /></label>
              <label className="space-y-1"><span>Max Discount INR</span><input type="number" min={0} value={form.max_discount_inr} onChange={(e) => setForm({ ...form, max_discount_inr: Number(e.target.value) })} className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" /></label>
              <label className="space-y-1"><span>Gross Service Margin (%)</span><input type="number" min={5} max={80} value={form.estimated_gross_margin_pct} onChange={(e) => setForm({ ...form, estimated_gross_margin_pct: Number(e.target.value) })} className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" /></label>
            </div>
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Customer-facing description..." className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" />
            <div className={`rounded-xl p-3 border ${formCheck.safe ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-red-50 border-red-200 text-red-900"}`}>
              <strong>Unit Margin Validator:</strong> Effective Discount {formCheck.effectiveDiscPct}% + 2% Gateway Fee &rarr; Est. Net Contribution: <strong>{formCheck.netMargin}%</strong> {formCheck.safe ? "(Commercial Check Passed)" : "(Below 5% Margin Floor)"}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="rounded-full border border-[#D8CFC4] px-4 py-2 font-semibold">Cancel</button>
              <button type="submit" disabled={busyId === "save_campaign"} className="rounded-full bg-[#1F4E46] text-white px-5 py-2 font-semibold">Save Campaign</button>
            </div>
          </form>

          {/* Live Customer Voucher Preview */}
          <div className="card-soft p-5 space-y-3 bg-[#FAF7F2]">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6864]">Customer Voucher Card Preview</p>
            <div className="rounded-2xl bg-white border border-[#D9A94D]/50 p-4 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="font-mono font-bold px-3 py-1 rounded-full bg-[#1F4E46] text-white">{form.code || "CODE"}</span>
                <span className="font-bold text-[#C85A3F]">{form.discount_type === "percentage" ? `${form.discount_value}% OFF` : `₹${form.discount_value} OFF`}</span>
              </div>
              <p className="font-display text-base font-semibold text-[#1F2B28]">{form.name || "Campaign Title"}</p>
              <p className="text-[#5B6864]">{form.description || "Offer details preview..."}</p>
              <p className="text-[11px] text-[#5B6864]">Min order ₹{form.min_booking_value}</p>
            </div>
          </div>
        </div>
      )}

      {/* Campaign List */}
      <div className="space-y-3">
        {campaigns.map((c) => {
          const check = marginCheck(c);
          return (
            <div key={c.id} className="card-soft p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-[#1F4E46] bg-[#E8F1EE] px-2.5 py-0.5 rounded-full">{c.code}</span>
                  <span className="font-semibold text-sm text-[#1F2B28]">{c.name}</span>
                  <AdminStatusBadge status={c.status} />
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9]">{c.category}</span>
                </div>
                <p className="text-[#5B6864]">
                  {c.discount_type === "percentage" ? `${c.discount_value}% off` : `₹${c.discount_value} off`} (Max ₹{c.max_discount_inr || c.discount_value}) · Min Booking ₹{c.min_booking_value} · Redemptions: <strong>{c.current_redemptions}</strong> · Net Margin Est: <strong>{check.netMargin}%</strong>
                </p>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-1.5">
                  {c.status !== "active" && (
                    <button type="button" disabled={busyId === c.id} onClick={() => toggleStatus(c, "active")} className="inline-flex items-center gap-1 rounded-full bg-[#1F4E46] text-white px-3 py-1.5 font-semibold">
                      <PlayCircle className="size-3.5" /> Activate
                    </button>
                  )}
                  {c.status === "active" && (
                    <button type="button" disabled={busyId === c.id} onClick={() => toggleStatus(c, "paused")} className="inline-flex items-center gap-1 rounded-full border border-amber-300 text-amber-800 px-3 py-1.5 font-semibold">
                      <PauseCircle className="size-3.5" /> Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(c.id);
                      setForm({
                        code: c.code,
                        name: c.name,
                        description: c.description || "",
                        category: c.category,
                        discount_type: c.discount_type,
                        discount_value: Number(c.discount_value),
                        min_booking_value: Number(c.min_booking_value || 0),
                        max_discount_inr: Number(c.max_discount_inr || 0),
                        min_duration_days: Number(c.min_duration_days || 1),
                        per_customer_limit: Number(c.per_customer_limit || 1),
                        customer_segment: c.customer_segment || "all",
                        estimated_gross_margin_pct: Number(c.estimated_gross_margin_pct || 28),
                        valid_until: c.valid_until ? c.valid_until.slice(0, 10) : "",
                        terms_conditions: c.terms_conditions || "",
                      });
                      setShowForm(true);
                    }}
                    className="rounded-full border border-[#D8CFC4] px-3 py-1.5 font-semibold"
                  >
                    Edit
                  </button>
                  {c.status !== "archived" && (
                    <button type="button" disabled={busyId === c.id} onClick={() => toggleStatus(c, "archived")} className="rounded-full border border-red-200 text-red-700 px-3 py-1.5 font-semibold">
                      Archive
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminRewardsReferralsEngagementModule({
  role,
  wallets,
  rewardTransactions,
  rewardRules,
  referralPrograms,
  referrals,
  membershipPlans,
  bookings,
  customers,
  payments,
  campaigns,
  redemptions,
  feedbackRows,
  onRefresh,
  onNotice,
}: {
  role: string;
  wallets: any[];
  rewardTransactions: any[];
  rewardRules: any[];
  referralPrograms: any[];
  referrals: any[];
  membershipPlans: any[];
  bookings: any[];
  customers: any[];
  payments: any[];
  campaigns: any[];
  redemptions: any[];
  feedbackRows: any[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"analytics" | "rewards" | "referrals" | "membership">("analytics");
  const [adjCustomerId, setAdjCustomerId] = useState("");
  const [adjAmount, setAdjAmount] = useState(100);
  const [adjReason, setAdjReason] = useState("");
  const [busy, setBusy] = useState(false);

  const canFinance = canApproveFinanceActions(role);
  const canSuper = canManageUsersAndConfig(role);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.customer_id, c])), [customers]);

  // Real DB Engagement Financial Analytics (Gross vs Discount vs Net vs Refunds)
  const engagementMetrics = useMemo(() => {
    const validBookings = bookings.filter((b) => !["draft", "cancelled", "rejected"].includes(b.booking_status));
    const grossBookingInr = validBookings.reduce((a, b) => a + Number(b.subtotal_inr || b.total_amount_inr || b.pricing_summary?.subtotal || 0), 0);
    const totalVoucherDisc = validBookings.reduce((a, b) => a + Number(b.voucher_discount_inr || 0), 0);
    const totalRewardDisc = validBookings.reduce((a, b) => a + Number(b.reward_redeemed_inr || 0), 0);
    const totalDiscounts = totalVoucherDisc + totalRewardDisc;
    const netBookingInr = Math.max(0, grossBookingInr - totalDiscounts);
    const refundsInr = payments.filter((p) => p.status === "refunded").reduce((a, p) => a + Number(p.amount || 0), 0);
    const totalWalletBal = wallets.reduce((a, w) => a + Number(w.available_balance || 0), 0);
    const rewardedRefCount = referrals.filter((r) => r.status === "rewarded").length;
    const refConvPct = referrals.length > 0 ? Math.round((rewardedRefCount / referrals.length) * 100) : 0;

    return {
      grossBookingInr,
      totalDiscounts,
      netBookingInr,
      refundsInr,
      totalWalletBal,
      rewardedRefCount,
      refConvPct,
      redemptionsCount: redemptions.length,
    };
  }, [bookings, payments, wallets, referrals, redemptions]);

  async function handleManualRewardAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !canFinance) return;
    if (!adjCustomerId || !adjReason.trim()) {
      onNotice("Customer ID and written audit reason are required.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("admin_adjust_reward_wallet", {
      p_customer_id: adjCustomerId,
      p_amount: Number(adjAmount),
      p_reason: adjReason.trim(),
    });
    if (error) onNotice(error.message);
    else {
      setAdjReason("");
      await onRefresh();
      onNotice(`Manual reward ledger adjustment applied & logged to audit_logs.`);
    }
    setBusy(false);
  }

  async function toggleMembershipCommercialStatus(plan: any) {
    if (!supabase || !canSuper) {
      onNotice("Only Super Admin can change commercial Membership status after commercial approval.");
      return;
    }
    const nextActive = !plan.is_active;
    const { error } = await supabase
      .from("membership_plans")
      .update({
        is_active: nextActive,
        approval_status: nextActive ? "approved" : "proposed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", plan.id);
    if (error) onNotice(error.message);
    else {
      await onRefresh();
      onNotice(`${plan.name} is now ${nextActive ? "APPROVED & ACTIVE" : "PROPOSED (Hidden from customers)"}.`);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Customer Engagement, Rewards, Referrals &amp; Memberships</h2>
          <p className="text-xs text-[#5B6864]">
            Unified acquisition, retention, loyalty ledger governance, referral attribution, and commercial membership config.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "analytics", label: "Engagement Analytics" },
            { id: "rewards", label: `Rewards Ledger (${rewardTransactions.length})` },
            { id: "referrals", label: `Referrals (${referrals.length})` },
            { id: "membership", label: "Membership Config" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
                subTab === t.id ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === "analytics" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="card-soft p-5"><p className="text-[#5B6864]">Gross Booking Value</p><p className="text-2xl font-bold mt-1">{formatInr(engagementMetrics.grossBookingInr)}</p></div>
            <div className="card-soft p-5"><p className="text-[#5B6864]">Voucher &amp; Loyalty Discounts</p><p className="text-2xl font-bold text-[#C85A3F] mt-1">-{formatInr(engagementMetrics.totalDiscounts)}</p></div>
            <div className="card-soft p-5 bg-[#E8F1EE]/40 border-[#1F4E46]/30"><p className="text-[#1F4E46] font-semibold">Net Taxable Contribution</p><p className="text-2xl font-bold text-[#1F4E46] mt-1">{formatInr(engagementMetrics.netBookingInr)}</p></div>
            <div className="card-soft p-5"><p className="text-[#5B6864]">Refunds / Outstanding Wallet Liability</p><p className="text-lg font-bold mt-1">{formatInr(engagementMetrics.refundsInr)} / {formatInr(engagementMetrics.totalWalletBal)}</p></div>
          </div>

          <div className="grid lg:grid-cols-3 gap-4 text-xs">
            <div className="card-soft p-5 space-y-2">
              <p className="font-semibold text-sm text-[#1F2B28] inline-flex items-center gap-1.5"><Ticket className="size-4 text-[#1F4E46]" /> Campaign Conversion</p>
              <p className="text-[#5B6864]">Active Campaigns: <strong>{campaigns.filter((c) => c.status === "active").length}</strong> / {campaigns.length}</p>
              <p className="text-[#5B6864]">Total Redemptions Recorded: <strong>{engagementMetrics.redemptionsCount}</strong></p>
            </div>
            <div className="card-soft p-5 space-y-2">
              <p className="font-semibold text-sm text-[#1F2B28] inline-flex items-center gap-1.5"><Gift className="size-4 text-[#C85A3F]" /> Referral Performance</p>
              <p className="text-[#5B6864]">Attributed Referrals: <strong>{referrals.length}</strong></p>
              <p className="text-[#5B6864]">Successful Conversions: <strong>{engagementMetrics.rewardedRefCount}</strong> ({engagementMetrics.refConvPct}%)</p>
            </div>
            <div className="card-soft p-5 space-y-2">
              <p className="font-semibold text-sm text-[#1F2B28] inline-flex items-center gap-1.5"><BarChart3 className="size-4 text-[#1F4E46]" /> Service Quality Signals</p>
              <p className="text-[#5B6864]">Total Customer Reviews: <strong>{feedbackRows.length}</strong></p>
              <p className="text-[#5B6864]">Escalated Cases (&le;2★): <strong>{feedbackRows.filter((f) => f.feedback_status === "escalated").length}</strong></p>
            </div>
          </div>
        </div>
      )}

      {subTab === "rewards" && (
        <div className="grid lg:grid-cols-3 gap-5 text-xs">
          <div className="lg:col-span-2 card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Customer Reward Transactions ({rewardTransactions.length})</h3>
            {rewardTransactions.length === 0 ? (
              <AdminEmptyState icon={<Wallet className="size-5" />} title="No loyalty transactions yet" description="Earned booking rewards, referral credits, redemptions, and reversals appear here." />
            ) : (
              rewardTransactions.slice(0, 25).map((tx) => (
                <div key={tx.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1F2B28]">{customerMap.get(tx.customer_id)?.full_name || tx.customer_id} · {tx.tx_type}</p>
                    <p className="text-[#5B6864]">{tx.reason}</p>
                  </div>
                  <div className="text-right">
                    <span className={`font-bold text-sm ${Number(tx.amount) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {Number(tx.amount) >= 0 ? "+" : ""}₹{tx.amount}
                    </span>
                    <div className="mt-0.5"><AdminStatusBadge status={tx.status} /></div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="card-soft p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Audited Wallet Adjustment</h3>
            <form onSubmit={handleManualRewardAdjustment} className="space-y-3">
              <select required value={adjCustomerId} onChange={(e) => setAdjCustomerId(e.target.value)} className="w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                <option value="">Select Customer...</option>
                {customers.map((c) => (
                  <option key={c.customer_id} value={c.customer_id}>{c.full_name} ({c.customer_id})</option>
                ))}
              </select>
              <input type="number" value={adjAmount} onChange={(e) => setAdjAmount(Number(e.target.value))} placeholder="Amount (+ credit / - reversal)" className="w-full rounded-xl border border-[#D8CFC4] px-3 py-2" />
              <textarea rows={2} required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Mandatory audit reason..." className="w-full rounded-xl border border-[#D8CFC4] p-3" />
              <button type="submit" disabled={!canFinance || busy} className="w-full rounded-full bg-[#1F4E46] text-white px-4 py-2.5 font-semibold disabled:opacity-45">
                Record Audited Adjustment
              </button>
            </form>

            {rewardRules.length > 0 && (
              <div className="pt-3 border-t border-[#E8E2D9] space-y-1.5">
                <p className="font-semibold uppercase text-[#5B6864]">Active Earning Rules</p>
                {rewardRules.map((r) => (
                  <div key={r.id} className="rounded-xl bg-[#FAF7F2] p-2 flex justify-between">
                    <span>{r.name}</span>
                    <strong>{r.reward_type === "percentage" ? `${r.reward_value}%` : `₹${r.reward_value}`}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "referrals" && (
        <div className="card-soft p-5 space-y-4 text-xs">
          {referralPrograms.map((p) => (
            <div key={p.id} className="rounded-2xl bg-[#E8F1EE] border border-[#1F4E46]/25 p-4 flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-semibold text-sm text-[#1F4E46]">{p.name} ({p.program_code})</p>
                <p className="text-[#1F2B28]">Referrer: ₹{p.referrer_reward_inr} · Referee: ₹{p.referee_reward_inr} · Min Booking: ₹{p.min_qualifying_booking_inr}</p>
              </div>
              <AdminStatusBadge status={p.is_active ? "active" : "paused"} />
            </div>
          ))}
          {referrals.length === 0 ? (
            <AdminEmptyState icon={<Users className="size-5" />} title="No customer referrals yet" description="Attributed customer referrals and reward triggers appear here." />
          ) : (
            referrals.map((r) => (
              <div key={r.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 flex justify-between items-center">
                <div>
                  <p className="font-semibold text-[#1F2B28]">Referrer {r.referrer_customer_id} &rarr; Referred {r.referred_customer_id}</p>
                  <p className="text-[#5B6864]">Code: {r.referral_code_used} {r.qualifying_booking_id ? `· Booking: ${r.qualifying_booking_id}` : ""}</p>
                </div>
                <AdminStatusBadge status={r.status} />
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "membership" && (
        <div className="card-soft p-5 space-y-4 text-xs">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-2 text-amber-950">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Commercial Gate: Proposed plans stay hidden from Customer Portal until payment, benefit fulfilment, and Super Admin commercial approval are completed.
            </span>
          </div>
          {membershipPlans.map((m) => (
            <div key={m.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="size-4 text-[#1F4E46]" />
                  <span className="font-semibold text-sm text-[#1F2B28]">{m.name}</span>
                  <AdminStatusBadge status={m.is_active ? "approved" : "pending"} />
                </div>
                <p className="text-[#5B6864] mt-0.5">₹{m.price_inr} / {m.duration_days} days · Discount: {m.discount_pct}%</p>
              </div>
              {canSuper && (
                <button
                  type="button"
                  onClick={() => toggleMembershipCommercialStatus(m)}
                  className="rounded-full border border-[#1F4E46] text-[#1F4E46] px-4 py-1.5 font-semibold hover:bg-[#E8F1EE]"
                >
                  {m.is_active ? "Revert to Proposed (Hide)" : "Approve & Activate"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
