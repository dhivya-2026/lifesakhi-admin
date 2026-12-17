import { useMemo, useState } from "react";
import {
  AlertOctagon,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Lock,
  MessageSquareWarning,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCog,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { canApproveFinanceActions, canManageUsersAndConfig } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge, ConfirmDialog } from "./AdminUi";

function formatInr(val: number) {
  return `₹${Math.round(val || 0).toLocaleString("en-IN")}`;
}

export function FinanceModule({
  role,
  analytics,
  marketplace,
  payments,
  invoices,
  sahaEarnings,
  partnerSettlements,
  sahas,
  orgs,
  onRefresh,
  onNotice,
}: {
  role: string;
  analytics: any;
  marketplace?: any;
  payments: any[];
  invoices: any[];
  sahaEarnings: any[];
  partnerSettlements: any[];
  sahas: any[];
  orgs: any[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"overview" | "payments" | "invoices" | "saha_payouts" | "settlements">("overview");
  const [busyId, setBusyId] = useState<string | null>(null);
  const canApproveFinance = canApproveFinanceActions(role);

  const sahaMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sahas) m.set(s.attendant_id, s.full_name || s.attendant_id);
    return m;
  }, [sahas]);

  const orgMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orgs) m.set(o.id, o.name);
    return m;
  }, [orgs]);

  const updateFinanceStatus = async (
    kind: "partner_settlement" | "saha_earning",
    recordId: string,
    nextStatus: string
  ) => {
    if (!supabase) return;
    if (!canApproveFinance) {
      onNotice("Finance Admin or Super Admin role required to settle payouts.");
      return;
    }
    let ref: string | null = null;
    if (nextStatus === "paid") {
      ref = window.prompt("Enter NEFT / UPI / Bank reference number (optional):", "") || null;
    }
    setBusyId(recordId);
    const { error } = await supabase.rpc("admin_update_finance_status", {
      p_kind: kind,
      p_record_id: recordId,
      p_next_status: nextStatus,
      p_reference: ref,
    });
    if (error) {
      onNotice(`Finance status update failed: ${error.message}`);
    } else {
      await onRefresh();
      onNotice(`Updated ${kind.replace("_", " ")} status to ${nextStatus}.`);
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Finance, Payments & Settlements</h2>
          <p className="text-xs text-[#5B6864]">
            Reconcile gross booking value against invoiced GST, collected receipts, Saha payouts, and Partner settlements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "overview", label: "Summary" },
            { id: "payments", label: `Payments (${payments.length})` },
            { id: "invoices", label: `Invoices (${invoices.length})` },
            { id: "saha_payouts", label: `Saha Payouts (${sahaEarnings.length})` },
            { id: "settlements", label: `Partner Settlements (${partnerSettlements.length})` },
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

      {/* 6 Reconciliation Metrics */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="card-soft p-5">
          <p className="text-xs text-[#5B6864]">Gross Booking Value (Non-Cancelled)</p>
          <p className="text-2xl font-bold text-[#1F2B28] mt-1">{formatInr(analytics.grossBookingValueInr)}</p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs text-[#5B6864]">Invoiced Total (incl. GST {formatInr(analytics.gstTotalInr)})</p>
          <p className="text-2xl font-bold text-[#1F2B28] mt-1">{formatInr(analytics.invoicedTotalInr)}</p>
        </div>
        <div className="card-soft p-5 border-[#1F4E46]/30 bg-[#E8F1EE]/40">
          <p className="text-xs text-[#1F4E46] font-semibold">Cash Collected Revenue</p>
          <p className="text-2xl font-bold text-[#1F4E46] mt-1">{formatInr(analytics.collectedCashInr)}</p>
          <p className="text-[11px] text-[#5B6864] mt-1">Outstanding Receivables: {formatInr(analytics.outstandingReceivablesInr)}</p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs text-[#5B6864]">Total Saha Payouts Ledger</p>
          <p className="text-2xl font-bold text-[#1F2B28] mt-1">{formatInr(analytics.sahaPayoutsTotal)}</p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs text-[#5B6864]">Partner Settlements Net Payable</p>
          <p className="text-2xl font-bold text-[#1F2B28] mt-1">{formatInr(analytics.partnerSettlementsTotal)}</p>
        </div>
        <div className="card-soft p-5">
          <p className="text-xs text-[#5B6864]">Refunds & Failed Attempts</p>
          <p className="text-2xl font-bold text-[#1F2B28] mt-1">{formatInr(analytics.refundedInr)}</p>
          <p className="text-[11px] text-red-700 mt-1">{analytics.failedPaymentsCount} failed payment attempt(s)</p>
        </div>
      </div>

      {marketplace && (
        <div className="card-soft p-5 grid sm:grid-cols-3 gap-4 border-[#1F4E46]/25 bg-[#FAF7F2] text-xs">
          <div>
            <p className="text-[#5B6864] font-semibold">Recognized Platform Contribution Margin</p>
            <p className="font-display text-2xl font-bold text-[#1F4E46] mt-1">
              {formatInr(marketplace.business.recognizedRevenueInr)}
            </p>
            <p className="text-[11px] text-[#5B6864]">
              Collected Cash minus Refunds, Saha Payouts &amp; Partner Settlements (strictly separated from GBV).
            </p>
          </div>
          <div>
            <p className="text-[#5B6864] font-semibold">Promotional Discounts &amp; Rewards Applied</p>
            <p className="font-display text-2xl font-bold text-[#C46A4E] mt-1">
              {formatInr(marketplace.business.discountsInr)}
            </p>
            <p className="text-[11px] text-[#5B6864]">Voucher + Reward wallet credits applied pre-GST.</p>
          </div>
          <div>
            <p className="text-[#5B6864] font-semibold">Estimated CLV per Active Customer</p>
            <p className="font-display text-2xl font-bold text-[#1F2B28] mt-1">
              {marketplace.business.clvSufficient && marketplace.business.clvInr !== null
                ? formatInr(marketplace.business.clvInr)
                : "Data Insufficient (<5 MAC)"}
            </p>
            <p className="text-[11px] text-[#5B6864]">Reported only when sample threshold &ge; 5 active customers.</p>
          </div>
        </div>
      )}

      {subTab === "payments" && (
        <div className="card-soft p-5 space-y-3">
          {payments.length === 0 ? (
            <AdminEmptyState icon={<CreditCard className="size-5" />} title="No payment transactions yet" description="Settled, pending, and refunded customer payments will appear here." />
          ) : (
            payments.map((p) => (
              <div key={p.id || p.payment_id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">
                    {formatInr(Number(p.amount || p.amount_inr || 0))} • {p.booking_id || "General"}
                  </p>
                  <p className="text-[#5B6864]">
                    Method: {p.payment_method || p.provider || "Razorpay"} • Ref: {p.transaction_ref || p.gateway_reference || p.payment_id || p.id}
                  </p>
                </div>
                <AdminStatusBadge status={p.status || "pending"} />
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "invoices" && (
        <div className="card-soft p-5 space-y-3">
          {invoices.length === 0 ? (
            <AdminEmptyState icon={<FileSpreadsheet className="size-5" />} title="No GST invoices generated" description="Customer invoices appear automatically once issued." />
          ) : (
            invoices.map((inv) => (
              <div key={inv.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">{inv.invoice_number || inv.id} • {inv.booking_id}</p>
                  <p className="text-[#5B6864]">
                    Subtotal: {formatInr(Number(inv.subtotal_inr || 0))} • GST: {formatInr(Number(inv.tax_inr || 0))} • Total: {formatInr(Number(inv.total_inr || 0))}
                  </p>
                </div>
                <AdminStatusBadge status={inv.status || "issued"} />
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "saha_payouts" && (
        <div className="card-soft p-5 space-y-3">
          {sahaEarnings.length === 0 ? (
            <AdminEmptyState icon={<Banknote className="size-5" />} title="No Saha earnings records" description="Payout ledgers appear as Saha shifts complete." />
          ) : (
            sahaEarnings.map((se) => (
              <div key={se.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">
                    {sahaMap.get(se.attendant_id) || se.attendant_id} • Net {formatInr(Number(se.net_payout || 0))}
                  </p>
                  <p className="text-[#5B6864]">
                    Booking: {se.booking_id || "—"} • Gross: {formatInr(Number(se.gross_amount || 0))} • Deductions: {formatInr(Number(se.deductions || 0))}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AdminStatusBadge status={se.payout_status || "pending"} />
                  {canApproveFinance && se.payout_status !== "paid" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === se.id}
                        onClick={() => updateFinanceStatus("saha_earning", se.id, "approved")}
                        className="rounded-full border border-[#1F4E46] text-[#1F4E46] px-3 py-1 font-semibold hover:bg-[#E8F1EE]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === se.id}
                        onClick={() => updateFinanceStatus("saha_earning", se.id, "paid")}
                        className="rounded-full bg-[#1F4E46] text-white px-3 py-1 font-semibold hover:bg-[#173d36]"
                      >
                        Mark Paid
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "settlements" && (
        <div className="card-soft p-5 space-y-3">
          {partnerSettlements.length === 0 ? (
            <AdminEmptyState icon={<Banknote className="size-5" />} title="No partner settlements yet" description="Partner settlement cycles appear once partner-contributed shifts settle." />
          ) : (
            partnerSettlements.map((ps) => (
              <div key={ps.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">
                    {ps.settlement_code || ps.id} • {orgMap.get(ps.organisation_id) || "Partner"} • {formatInr(Number(ps.net_settlement_inr || 0))}
                  </p>
                  <p className="text-[#5B6864]">
                    Period: {ps.period_label || "Cycle"} • Assignments: {ps.total_assignments ?? 0} {ps.reference_number ? `• Ref: ${ps.reference_number}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AdminStatusBadge status={ps.status || "pending"} />
                  {canApproveFinance && ps.status !== "paid" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === ps.id}
                        onClick={() => updateFinanceStatus("partner_settlement", ps.id, "approved")}
                        className="rounded-full border border-[#1F4E46] text-[#1F4E46] px-3 py-1 font-semibold hover:bg-[#E8F1EE]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ps.id}
                        onClick={() => updateFinanceStatus("partner_settlement", ps.id, "paid")}
                        className="rounded-full bg-[#1F4E46] text-white px-3 py-1 font-semibold hover:bg-[#173d36]"
                      >
                        Record Settlement Paid
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function QualityAndSafetyModule({
  incidents,
  complaints,
  escalations,
  supportTickets,
  feedbackRows,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  incidents: any[];
  complaints: any[];
  escalations: any[];
  supportTickets: any[];
  feedbackRows: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"incidents" | "complaints" | "escalations" | "tickets" | "feedback">("incidents");
  const [busyId, setBusyId] = useState<string | null>(null);

  const resolveIncident = async (incidentId: string) => {
    if (!supabase) return;
    const note = window.prompt("Enter mandatory Admin resolution summary (audit-recorded):", "");
    if (!note || !note.trim()) {
      onNotice("Incident resolution requires a written Admin note before closing.");
      return;
    }
    setBusyId(incidentId);
    const { error } = await supabase
      .from("incidents")
      .update({
        status: "resolved",
        resolution_notes: note.trim(),
        resolved_at: new Date().toISOString(),
      })
      .eq("id", incidentId);
    if (error) {
      onNotice(`Failed to resolve incident: ${error.message}`);
    } else {
      await onLogAdminAction("incident.resolved", incidentId, note.trim());
      await onRefresh();
      onNotice("Incident resolved and logged.");
    }
    setBusyId(null);
  };

  const resolveComplaint = async (complaintId: string, nextStatus: "in_review" | "resolved") => {
    if (!supabase) return;
    setBusyId(complaintId);
    const { error } = await supabase.from("complaints").update({ status: nextStatus }).eq("id", complaintId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`complaint.${nextStatus}`, complaintId, `Complaint marked ${nextStatus}`);
      await onRefresh();
      onNotice(`Complaint updated to ${nextStatus}.`);
    }
    setBusyId(null);
  };

  const resolveEscalation = async (escalationId: string) => {
    if (!supabase) return;
    setBusyId(escalationId);
    const { error } = await supabase
      .from("escalations")
      .update({ status: "resolved", resolved_at: new Date().toISOString() })
      .eq("id", escalationId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("escalation.resolved", escalationId, "Escalation resolved by Admin");
      await onRefresh();
      onNotice("Escalation resolved.");
    }
    setBusyId(null);
  };

  const updateTicketStatus = async (ticketId: string, status: "in_progress" | "resolved") => {
    if (!supabase) return;
    setBusyId(ticketId);
    const { error } = await supabase.from("support_tickets").update({ status }).eq("id", ticketId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`support_ticket.${status}`, ticketId, `Support ticket marked ${status}`);
      await onRefresh();
      onNotice(`Support ticket marked ${status}.`);
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Quality, Safety & Grievance Command</h2>
          <p className="text-xs text-[#5B6864]">
            Manage safety incidents (resolution notes required), customer complaints, escalations, help desk tickets, and CSAT feedback.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "incidents", label: `Safety Incidents (${incidents.length})` },
            { id: "complaints", label: `Complaints (${complaints.length})` },
            { id: "escalations", label: `Escalations (${escalations.length})` },
            { id: "tickets", label: `Support Tickets (${supportTickets.length})` },
            { id: "feedback", label: `CSAT Feedback (${feedbackRows.length})` },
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

      {subTab === "incidents" && (
        <div className="card-soft p-5 space-y-3">
          {incidents.length === 0 ? (
            <AdminEmptyState icon={<ShieldCheck className="size-5" />} title="No safety incidents logged" description="Active shifts currently have zero open safety incidents." />
          ) : (
            incidents.map((inc) => (
              <div key={inc.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-[#1F2B28]">{inc.title || inc.incident_type || "Safety Incident"}</span>
                    <AdminStatusBadge status={inc.severity || "high"} />
                    <AdminStatusBadge status={inc.status || "open"} />
                  </div>
                  <p className="text-[#5B6864]">Booking: {inc.booking_id || "—"} • {inc.description || "No additional details"}</p>
                  {inc.resolution_notes && <p className="text-emerald-800 font-medium">Resolution: {inc.resolution_notes}</p>}
                </div>
                {!["resolved", "closed"].includes(inc.status) && (
                  <button
                    type="button"
                    disabled={busyId === inc.id}
                    onClick={() => resolveIncident(inc.id)}
                    className="rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold hover:bg-[#173d36]"
                  >
                    Resolve with Note
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "complaints" && (
        <div className="card-soft p-5 space-y-3">
          {complaints.length === 0 ? (
            <AdminEmptyState icon={<MessageSquareWarning className="size-5" />} title="No complaints" description="Customer complaints will appear here with SLA tracking." />
          ) : (
            complaints.map((c) => (
              <div key={c.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#1F2B28]">{c.category || "Service Complaint"}</span>
                    <AdminStatusBadge status={c.status || "open"} />
                  </div>
                  <p className="text-[#5B6864] mt-0.5">Booking: {c.booking_id || "—"} • {c.details}</p>
                </div>
                {c.status !== "resolved" && (
                  <div className="flex gap-2">
                    <button type="button" disabled={busyId === c.id} onClick={() => resolveComplaint(c.id, "in_review")} className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1.5 font-semibold">Mark Review</button>
                    <button type="button" disabled={busyId === c.id} onClick={() => resolveComplaint(c.id, "resolved")} className="rounded-full bg-[#1F4E46] text-white px-3 py-1.5 font-semibold">Resolve</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "escalations" && (
        <div className="card-soft p-5 space-y-3">
          {escalations.length === 0 ? (
            <AdminEmptyState icon={<AlertOctagon className="size-5" />} title="No active escalations" description="High-severity escalations from Care Desk or partners appear here." />
          ) : (
            escalations.map((e) => (
              <div key={e.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#1F2B28]">{e.summary}</span>
                    <AdminStatusBadge status={e.severity || "high"} />
                    <AdminStatusBadge status={e.status || "open"} />
                  </div>
                  <p className="text-[#5B6864] mt-0.5">Booking: {e.booking_id || "—"}</p>
                </div>
                {e.status !== "resolved" && (
                  <button type="button" disabled={busyId === e.id} onClick={() => resolveEscalation(e.id)} className="rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 font-semibold">
                    Mark Resolved
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "tickets" && (
        <div className="card-soft p-5 space-y-3">
          {supportTickets.length === 0 ? (
            <AdminEmptyState icon={<ShieldAlert className="size-5" />} title="No support tickets" description="Help desk tickets submitted by Customers, Sahas, and Partners appear here." />
          ) : (
            supportTickets.map((t) => (
              <div key={t.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#1F2B28]">{t.ticket_code || t.id} — {t.subject}</span>
                    <AdminStatusBadge status={t.status || "open"} />
                  </div>
                  <p className="text-[#5B6864] mt-0.5">{t.message || t.category || "Support enquiry"}</p>
                </div>
                {t.status !== "resolved" && (
                  <div className="flex gap-2">
                    <button type="button" disabled={busyId === t.id} onClick={() => updateTicketStatus(t.id, "in_progress")} className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1.5 font-semibold">Start</button>
                    <button type="button" disabled={busyId === t.id} onClick={() => updateTicketStatus(t.id, "resolved")} className="rounded-full bg-[#1F4E46] text-white px-3 py-1.5 font-semibold">Resolve</button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {subTab === "feedback" && (
        <div className="card-soft p-5 space-y-3">
          {feedbackRows.length === 0 ? (
            <AdminEmptyState icon={<CheckCircle2 className="size-5" />} title="No customer ratings yet" description="Post-service ratings and comments appear here." />
          ) : (
            feedbackRows.map((f) => (
              <div key={f.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">Rating: {f.rating}/5 • Booking {f.booking_id || "—"}</p>
                  <p className="text-[#5B6864] mt-0.5">{f.comments || "No written comments"}</p>
                </div>
                <span className="text-[11px] text-[#5B6864]">{f.created_at ? new Date(f.created_at).toLocaleDateString() : ""}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function AdministrationModule({
  role,
  profiles,
  userRoles,
  services,
  systemSettings,
  auditLogs,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  role: string;
  profiles: any[];
  userRoles: any[];
  services: any[];
  systemSettings: any[];
  auditLogs: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"users" | "services" | "policies" | "audit">("users");
  const [auditSearch, setAuditSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmUser, setConfirmUser] = useState<{ profileId: string; nextActive: boolean; name: string } | null>(null);

  const canManage = canManageUsersAndConfig(role);

  const rolesByProfile = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const ur of userRoles) {
      if (!ur.profile_id) continue;
      const list = m.get(ur.profile_id) || [];
      if (ur.role_name) list.push(ur.role_name);
      m.set(ur.profile_id, list);
    }
    return m;
  }, [userRoles]);

  const existingThresholds = useMemo(() => {
    const found = systemSettings.find((s) => s.key === "bi_alert_thresholds");
    return found?.value || { max_unallocated_hours: 4, min_rating_threshold: 4.0, max_cancellation_pct: 20 };
  }, [systemSettings]);

  const [maxUnallocatedHours, setMaxUnallocatedHours] = useState<number>(existingThresholds.max_unallocated_hours ?? 4);
  const [minRatingThreshold, setMinRatingThreshold] = useState<number>(existingThresholds.min_rating_threshold ?? 4.0);
  const [maxCancelPct, setMaxCancelPct] = useState<number>(existingThresholds.max_cancellation_pct ?? 20);

  const assignUserRole = async (profileId: string, nextRole: string) => {
    if (!supabase) return;
    if (!canManage) {
      onNotice("Only Super Admin can change user RBAC roles.");
      return;
    }
    setBusyId(profileId);
    const { error } = await supabase
      .from("user_roles")
      .upsert({ profile_id: profileId, role_name: nextRole }, { onConflict: "profile_id,role_name" });
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("user.role_updated", profileId, `Granted role ${nextRole}`);
      await onRefresh();
      onNotice(`Role "${nextRole}" granted.`);
    }
    setBusyId(null);
  };

  const toggleUserActive = async (profileId: string, isActive: boolean) => {
    if (!supabase || !canManage) return;
    setBusyId(profileId);
    const nextStatus = isActive ? "active" : "suspended";
    const { error } = await supabase
      .from("profiles")
      .update({ account_status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", profileId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("user.status_toggled", profileId, `Account status set to ${nextStatus}`);
      await onRefresh();
      onNotice(`User account ${nextStatus}.`);
    }
    setBusyId(null);
    setConfirmUser(null);
  };

  const toggleServiceActive = async (srv: any) => {
    if (!supabase) return;
    if (!canManage) {
      onNotice("Only Super Admin can modify service catalogue status.");
      return;
    }
    const srvId = srv.service_id || srv.id;
    const isCurrentlyActive = (srv.operational_status || (srv.is_active ? "operational" : "paused")) === "operational";
    const nextStatus = isCurrentlyActive ? "paused" : "operational";
    setBusyId(srvId);
    const { error } = await supabase
      .from("services")
      .update({ operational_status: nextStatus })
      .eq("service_id", srvId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("service.toggled", srvId, `${srv.title || srv.service_name} status set to ${nextStatus}`);
      await onRefresh();
      onNotice(`${srv.title || srv.service_name} set to ${nextStatus}.`);
    }
    setBusyId(null);
  };

  const savePolicyThresholds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (!canManage) {
      onNotice("Only Super Admin can modify operational policy thresholds.");
      return;
    }
    setBusyId("policies");
    const payload = {
      max_unallocated_hours: maxUnallocatedHours,
      min_rating_threshold: minRatingThreshold,
      max_cancellation_pct: maxCancelPct,
    };
    const { error } = await supabase.from("system_settings").upsert({
      key: "bi_alert_thresholds",
      value: payload,
      updated_by: role,
      updated_at: new Date().toISOString(),
    });
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("system_settings.updated", "bi_alert_thresholds", JSON.stringify(payload));
      await onRefresh();
      onNotice("Operational alert thresholds saved to system_settings.");
    }
    setBusyId(null);
  };

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.action || ""} ${l.actor_role || ""} ${l.target_id || ""} ${l.description || ""}`.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Platform Administration & Governance</h2>
          <p className="text-xs text-[#5B6864]">
            Unified RBAC management (single Admin portal with permission scoping), service catalogue control, policy thresholds, and audit trails.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "users", label: `User Accounts (${profiles.length})` },
            { id: "services", label: `Service Catalogue (${services.length})` },
            { id: "policies", label: "Policy Thresholds" },
            { id: "audit", label: `Audit Logs (${auditLogs.length})` },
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

      {!canManage && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="size-4 shrink-0" />
          <span>
            Read-only Governance View: Your current Admin role (<strong>{role}</strong>) can inspect policies and audit logs. Role changes and service pricing modifications require <strong>super_admin</strong>.
          </span>
        </div>
      )}

      {subTab === "users" && (
        <div className="card-soft p-5 space-y-3">
          {profiles.map((p) => {
            const pRoles = rolesByProfile.get(p.id) || ["customer"];
            const primaryRole = pRoles[0] || "customer";
            const isActive = (p.account_status || "active") === "active";
            return (
              <div key={p.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-sm text-[#1F2B28]">
                    <UserCog className="size-3.5 inline mr-1.5 text-[#1F4E46]" />
                    {p.full_name || p.email || p.id}
                  </p>
                  <p className="text-[#5B6864]">{p.email || "No email"} • {p.phone || "No phone"} • Roles: {pRoles.join(", ")}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    disabled={!canManage || busyId === p.id}
                    value={primaryRole}
                    onChange={(e) => assignUserRole(p.id, e.target.value)}
                    className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1.5 font-semibold"
                  >
                    {[
                      "super_admin",
                      "operations_admin",
                      "city_admin",
                      "finance_admin",
                      "verification_manager",
                      "recruitment_manager",
                      "support_agent",
                      "customer",
                      "saha",
                      "partner",
                    ].map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <AdminStatusBadge status={isActive ? "active" : "suspended"} />
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setConfirmUser({ profileId: p.id, nextActive: !isActive, name: p.full_name || p.email || p.id })}
                      className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1.5 font-semibold hover:border-[#1F4E46]"
                    >
                      {isActive ? "Suspend" : "Activate"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === "services" && (
        <div className="card-soft p-5 space-y-3">
          {services.map((srv) => {
            const srvKey = srv.service_id || srv.id;
            const opStatus = srv.operational_status || (srv.is_active ? "active" : "paused");
            return (
              <div key={srvKey} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#1F2B28]">{srv.title || srv.service_name}</span>
                    <AdminStatusBadge status={opStatus} />
                  </div>
                  <p className="text-[#5B6864] mt-0.5">
                    Category: {srv.category} • Starting {formatInr(Number(srv.starting_price || srv.starting_price_inr || 0))} / {srv.pricing_unit || "shift"}
                  </p>
                </div>
                {canManage && (
                  <button
                    type="button"
                    disabled={busyId === srvKey}
                    onClick={() => toggleServiceActive(srv)}
                    className="rounded-full border border-[#1F4E46]/30 bg-white text-[#1F4E46] px-3.5 py-1.5 font-semibold hover:bg-[#E8F1EE]"
                  >
                    {opStatus === "active" ? "Pause Service" : "Activate Service"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === "policies" && (
        <form onSubmit={savePolicyThresholds} className="card-soft p-6 max-w-2xl space-y-4 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1F2B28]">
            <Sliders className="size-4 text-[#1F4E46]" /> Automated Alert Thresholds (persisted in `system_settings`)
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="space-y-1">
              <span className="text-[#5B6864] font-medium">Unallocated Booking SLA (hrs)</span>
              <input type="number" min={1} max={72} disabled={!canManage} value={maxUnallocatedHours} onChange={(e) => setMaxUnallocatedHours(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="text-[#5B6864] font-medium">Minimum CSAT Rating Alert</span>
              <input type="number" step="0.1" min={1} max={5} disabled={!canManage} value={minRatingThreshold} onChange={(e) => setMinRatingThreshold(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
            </label>
            <label className="space-y-1">
              <span className="text-[#5B6864] font-medium">Max Cancellation Rate (%)</span>
              <input type="number" min={5} max={80} disabled={!canManage} value={maxCancelPct} onChange={(e) => setMaxCancelPct(Number(e.target.value))} className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
            </label>
          </div>
          {canManage && (
            <button type="submit" disabled={busyId === "policies"} className="inline-flex items-center gap-2 rounded-full bg-[#1F4E46] text-white px-5 py-2.5 font-semibold hover:bg-[#173d36]">
              <Settings className="size-3.5" /> Save Alert Policies
            </button>
          )}
        </form>
      )}

      {subTab === "audit" && (
        <div className="card-soft p-5 space-y-4">
          <input
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Filter audit trail by action, role, target ID, or description..."
            className="w-full rounded-full border border-[#D8CFC4] bg-[#FAF7F2] px-4 py-2 text-xs"
          />
          {filteredAudit.length === 0 ? (
            <p className="text-xs text-[#5B6864]">No audit entries matching your filter.</p>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredAudit.map((l) => (
                <div key={l.log_id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#1F2B28]">
                      <span className="font-mono text-[#1F4E46]">{l.action}</span> • {l.target_id || "system"}
                    </p>
                    <p className="text-[#5B6864] mt-0.5">{l.description}</p>
                  </div>
                  <div className="text-right text-[11px] text-[#5B6864]">
                    <p className="font-medium uppercase">{l.actor_role || "admin"}</p>
                    <p>{l.timestamp || l.created_at ? new Date(l.timestamp || l.created_at).toLocaleString() : ""}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmUser}
        title={`${confirmUser?.nextActive ? "Reactivate" : "Suspend"} User Access`}
        message={`Confirm changing account access for ${confirmUser?.name} to ${confirmUser?.nextActive ? "Active" : "Suspended"}.`}
        confirmLabel="Confirm Change"
        busy={!!busyId}
        onCancel={() => setConfirmUser(null)}
        onConfirm={() => {
          if (confirmUser) void toggleUserActive(confirmUser.profileId, confirmUser.nextActive);
        }}
      />
    </div>
  );
}
