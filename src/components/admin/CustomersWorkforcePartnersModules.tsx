import { useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  HeartHandshake,
  MapPin,
  Phone,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { canVerifyWorkforceOrPartners } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge, ConfirmDialog } from "./AdminUi";

const SAHA_SKILLS_OPTIONS = [
  "Elderly Care",
  "Hospital Assistance",
  "Post-Natal Care",
  "Nursing Support",
  "Newborn Care",
  "Assisted Travel",
  "Physiotherapy Support",
];

function formatInr(amount: number) {
  return `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;
}

export function CustomersCrmModule({
  customers,
  familyMembers,
  bookings,
  payments,
  feedbackRows,
  complaints,
  bookingLeads,
  onRefresh,
  onLogAdminAction,
  onNotice,
}: {
  customers: any[];
  familyMembers: any[];
  bookings: any[];
  payments: any[];
  feedbackRows: any[];
  complaints: any[];
  bookingLeads: any[];
  onRefresh: () => Promise<void>;
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"directory" | "beneficiaries" | "leads">("directory");
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const cities = useMemo(
    () => Array.from(new Set(customers.map((c) => c.city).filter(Boolean))).sort(),
    [customers]
  );

  const customerStatsMap = useMemo(() => {
    const map = new Map<string, { bookings: number; active: number; spend: number }>();
    for (const b of bookings) {
      const cid = b.customer_id || b.user_id;
      if (!cid) continue;
      const cur = map.get(cid) || { bookings: 0, active: 0, spend: 0 };
      cur.bookings += 1;
      if (["submitted", "confirmed", "assigned", "saha_accepted", "in_progress"].includes(b.booking_status)) {
        cur.active += 1;
      }
      if (!["cancelled", "rejected"].includes(b.booking_status)) {
        cur.spend += Number(b.total_amount_inr || b.total_estimated_inr || b.base_price_inr || 0);
      }
      map.set(cid, cur);
    }
    return map;
  }, [bookings]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (cityFilter !== "all" && (c.city || "") !== cityFilter) return false;
      if (!q) return true;
      return `${c.full_name || ""} ${c.phone || ""} ${c.email || ""} ${c.city || ""} ${c.customer_id || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [customers, search, cityFilter]);

  const customer360Data = useMemo(() => {
    if (!selectedCustomer) return null;
    const cid = selectedCustomer.customer_id;
    const cBookings = bookings.filter((b) => (b.customer_id || b.user_id) === cid);
    const cBookingIds = new Set(cBookings.map((b) => b.booking_id));
    const cBeneficiaries = familyMembers.filter((m) => (m.customer_id || m.user_id) === cid);
    const cPayments = payments.filter((p) => cBookingIds.has(p.booking_id));
    const cFeedback = feedbackRows.filter((f) => f.customer_id === cid || cBookingIds.has(f.booking_id));
    const cComplaints = complaints.filter((c) => cBookingIds.has(c.booking_id));
    return { cBookings, cBeneficiaries, cPayments, cFeedback, cComplaints };
  }, [selectedCustomer, bookings, familyMembers, payments, feedbackRows, complaints]);

  const updateLeadStatus = async (leadId: string, nextStatus: string) => {
    if (!supabase) return;
    setBusyId(leadId);
    const { error } = await supabase.from("booking_leads").update({ status: nextStatus }).eq("id", leadId);
    if (error) {
      onNotice(`Could not update enquiry status: ${error.message}`);
    } else {
      await onLogAdminAction(`lead.${nextStatus}`, leadId, `Updated customer enquiry status to ${nextStatus}`);
      await onRefresh();
      onNotice(`Enquiry marked ${nextStatus}.`);
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Customers, Beneficiaries & CRM</h2>
          <p className="text-xs text-[#5B6864]">
            360-degree view of registered families, dependent beneficiaries, booking history, and pre-auth enquiries.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "directory", label: `Customers (${customers.length})` },
            { id: "beneficiaries", label: `Beneficiaries (${familyMembers.length})` },
            { id: "leads", label: `Enquiries & Leads (${bookingLeads.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition ${
                subTab === t.id ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9] hover:border-[#1F4E46]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === "directory" && (
        <div className="space-y-4">
          <div className="card-soft p-4 flex flex-wrap gap-3 items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="size-4 text-[#5B6864] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer by name, phone, email, or customer ID..."
                className="w-full rounded-full border border-[#D8CFC4] bg-[#FAF7F2] pl-9 pr-4 py-2 text-xs"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-2 text-xs font-medium"
            >
              <option value="all">All Cities ({cities.length})</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {filteredCustomers.length === 0 ? (
            <AdminEmptyState
              icon={<Users className="size-5" />}
              title="No matching customers"
              description="Try clearing your city filter or search terms."
            />
          ) : (
            <div className="card-soft overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] text-[#5B6864] border-b border-[#E8E2D9]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Contact & City</th>
                      <th className="py-3 px-4 font-semibold">Bookings</th>
                      <th className="py-3 px-4 font-semibold">Family Circle</th>
                      <th className="py-3 px-4 font-semibold">Est. Value</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {filteredCustomers.map((c) => {
                      const st = customerStatsMap.get(c.customer_id) || { bookings: 0, active: 0, spend: 0 };
                      const famCount = familyMembers.filter((m) => (m.customer_id || m.user_id) === c.customer_id).length;
                      return (
                        <tr key={c.customer_id} className="hover:bg-[#FAF7F2]/60">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#1F2B28]">{c.full_name || "Registered Customer"}</p>
                            <p className="text-[11px] font-mono text-[#5B6864]">{c.customer_id}</p>
                          </td>
                          <td className="py-3 px-4 text-[#5B6864]">
                            <p>{c.phone || c.email || "—"}</p>
                            <p className="text-[11px]">{c.city || "South India"}</p>
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-[#1F2B28]">{st.bookings}</span>
                            {st.bookings >= 2 && (
                              <span className="ml-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold">
                                Repeat
                              </span>
                            )}
                            {st.active > 0 && (
                              <p className="text-[11px] text-[#1F4E46]">{st.active} active</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-[#5B6864]">{famCount} member(s)</td>
                          <td className="py-3 px-4 font-semibold text-[#1F2B28]">{formatInr(st.spend)}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedCustomer(c)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#1F4E46]/30 text-[#1F4E46] px-3 py-1.5 text-[11px] font-semibold hover:bg-[#E8F1EE]"
                            >
                              <Eye className="size-3.5" /> Customer 360°
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === "beneficiaries" && (
        <div className="card-soft p-5">
          {familyMembers.length === 0 ? (
            <AdminEmptyState
              icon={<HeartHandshake className="size-5" />}
              title="No beneficiaries recorded"
              description="Family beneficiary profiles added via the Customer App will appear here."
            />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {familyMembers.map((m) => (
                <div key={m.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#1F2B28]">{m.full_name || m.name || "Beneficiary"}</p>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-[#E8E2D9] font-semibold text-[#1F4E46]">
                      {m.relationship || "Family"}
                    </span>
                  </div>
                  <p className="text-xs text-[#5B6864]">
                    {m.age ? `Age ${m.age}` : "Age n/a"} • {m.gender || "Unspecified"} • {m.mobility_level || "Standard support"}
                  </p>
                  <p className="text-[11px] font-mono text-[#5B6864]">Customer ID: {m.customer_id}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === "leads" && (
        <div className="card-soft p-5 space-y-3">
          {bookingLeads.length === 0 ? (
            <AdminEmptyState
              icon={<Phone className="size-5" />}
              title="No pre-booking enquiries"
              description="Visitor callback requests and leads captured on apna-care.vercel.app will appear here."
            />
          ) : (
            bookingLeads.map((l) => (
              <div key={l.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm text-[#1F2B28]">{l.full_name || l.name || "Enquiry"}</p>
                    <AdminStatusBadge status={l.status || "new"} />
                  </div>
                  <p className="text-xs text-[#5B6864] mt-0.5">
                    {l.phone || l.email || "No contact"} • {l.city || "City unspecified"} • {l.service_interest || l.service_name || "General Care"}
                  </p>
                  {l.notes && <p className="text-xs text-[#1F2B28] mt-1">{l.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["contacted", "converted", "closed"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={busyId === l.id || l.status === st}
                      onClick={() => updateLeadStatus(l.id, st)}
                      className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 text-[11px] font-semibold capitalize hover:border-[#1F4E46] disabled:opacity-45"
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Customer 360 Drawer/Modal */}
      {selectedCustomer && customer360Data && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Customer 360">
          <div className="bg-white rounded-3xl border border-[#E8E2D9] max-w-3xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E8E2D9] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1F4E46]">Customer 360° Profile</p>
                <h3 className="font-display text-2xl font-semibold text-[#1F2B28]">{selectedCustomer.full_name}</h3>
                <p className="text-xs text-[#5B6864] mt-0.5">
                  {selectedCustomer.phone || "No phone"} • {selectedCustomer.email || "No email"} • {selectedCustomer.city || "South India"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="size-9 rounded-full border border-[#E8E2D9] grid place-items-center text-[#5B6864]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3">
                <p className="text-[11px] text-[#5B6864]">Bookings</p>
                <p className="text-xl font-bold text-[#1F2B28]">{customer360Data.cBookings.length}</p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3">
                <p className="text-[11px] text-[#5B6864]">Beneficiaries</p>
                <p className="text-xl font-bold text-[#1F2B28]">{customer360Data.cBeneficiaries.length}</p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3">
                <p className="text-[11px] text-[#5B6864]">Payments</p>
                <p className="text-xl font-bold text-[#1F2B28]">{customer360Data.cPayments.length}</p>
              </div>
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3">
                <p className="text-[11px] text-[#5B6864]">Complaints</p>
                <p className="text-xl font-bold text-[#1F2B28]">{customer360Data.cComplaints.length}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5B6864]">Recent Bookings</h4>
              {customer360Data.cBookings.length === 0 ? (
                <p className="text-xs text-[#5B6864]">No bookings created yet.</p>
              ) : (
                customer360Data.cBookings.slice(0, 6).map((b) => (
                  <div key={b.booking_id} className="rounded-2xl border border-[#E8E2D9] p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{b.booking_reference} • {b.service_name || b.service_category}</p>
                      <p className="text-[#5B6864]">{b.city} • Start: {b.start_date || "Flexible"}</p>
                    </div>
                    <AdminStatusBadge status={b.booking_status} />
                  </div>
                ))
              )}
            </div>

            {customer360Data.cFeedback.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#5B6864]">Verified Customer Feedback</h4>
                {customer360Data.cFeedback.map((f) => (
                  <div key={f.id} className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-3 text-xs">
                    <span className="font-semibold text-[#1F4E46]">Rating: {f.rating || "—"}/5</span>
                    {f.comments && <p className="text-[#5B6864] mt-1">{f.comments}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function WorkforceAndAttendanceModule({
  initialSubTab = "directory",
  role,
  sahas,
  orgs,
  sahaSkills,
  locationUpdates,
  attendanceRows,
  attendanceCorrections,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  initialSubTab?: "directory" | "attendance" | "locations";
  role: string;
  sahas: any[];
  orgs: any[];
  sahaSkills: any[];
  locationUpdates: any[];
  attendanceRows: any[];
  attendanceCorrections: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"directory" | "attendance" | "locations">(initialSubTab);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "direct" | "partner">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<{
    sahaId: string;
    name: string;
    nextStatus: "rejected" | "suspended";
  } | null>(null);

  const canVerify = canVerifyWorkforceOrPartners(role);
  const orgNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orgs) m.set(o.id, o.name);
    return m;
  }, [orgs]);

  const sahaNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sahas) m.set(s.attendant_id, s.full_name || s.attendant_id);
    return m;
  }, [sahas]);

  const filteredSahas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sahas.filter((s) => {
      const status = s.verification_status || "pending";
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (sourceFilter === "direct" && s.organisation_id) return false;
      if (sourceFilter === "partner" && !s.organisation_id) return false;
      if (!q) return true;
      return `${s.full_name || ""} ${s.city || ""} ${s.phone || ""} ${s.attendant_id || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [sahas, search, statusFilter, sourceFilter]);

  const updateSahaVerification = async (
    attendantId: string,
    status: "verified" | "rejected" | "suspended"
  ) => {
    if (!supabase) return;
    if (!canVerify) {
      onNotice("Your Admin role does not include Saha verification permissions.");
      return;
    }
    setBusyId(attendantId);
    const { error } = await supabase
      .from("saha_profiles")
      .update({
        verification_status: status,
        availability_status: status === "verified",
      })
      .eq("attendant_id", attendantId);

    if (error) {
      onNotice(`Saha update failed: ${error.message}`);
    } else {
      await onLogAdminAction(
        `saha.${status}`,
        attendantId,
        `Updated Saha verification status to ${status}`
      );
      await onRefresh();
      onNotice(`Saha ${attendantId} marked ${status}.`);
    }
    setBusyId(null);
    setConfirmState(null);
  };

  const reviewCorrection = async (correctionId: string, decision: "approved" | "rejected") => {
    if (!supabase) return;
    setBusyId(correctionId);
    const notes = window.prompt(
      decision === "approved"
        ? "Optional approval note for Saha attendance record:"
        : "Reason for rejecting attendance correction:"
    );
    if (decision === "rejected" && (!notes || !notes.trim())) {
      onNotice("A short note is required when rejecting an attendance correction.");
      setBusyId(null);
      return;
    }

    const { error } = await supabase.rpc("review_attendance_correction", {
      p_correction_id: correctionId,
      p_decision: decision,
      p_review_notes: notes?.trim() || null,
    });

    if (error) {
      onNotice(`Could not process attendance correction: ${error.message}`);
    } else {
      await onRefresh();
      onNotice(`Attendance correction ${decision}.`);
    }
    setBusyId(null);
  };

  const pendingCorrections = attendanceCorrections.filter((c) => c.status === "pending");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Workforce, Verification & Attendance</h2>
          <p className="text-xs text-[#5B6864]">
            Single central Saha registry across direct applicants and partner-contributed Sahas, plus shift attendance & consented GPS logs.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("directory")}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
              subTab === "directory" ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
            }`}
          >
            Saha Registry ({sahas.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("attendance")}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
              subTab === "attendance" ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
            }`}
          >
            Attendance & Corrections ({pendingCorrections.length} pending)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("locations")}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
              subTab === "locations" ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
            }`}
          >
            Consented Locations ({locationUpdates.length})
          </button>
        </div>
      </div>

      {subTab === "directory" && (
        <div className="space-y-4">
          <div className="card-soft p-4 flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="size-4 text-[#5B6864] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Saha by name, city, phone, or Saha ID..."
                className="w-full rounded-full border border-[#D8CFC4] bg-[#FAF7F2] pl-9 pr-4 py-2 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-2 text-xs font-medium"
            >
              <option value="all">All Verification Statuses</option>
              <option value="pending">Pending Review</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
              className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-2 text-xs font-medium"
            >
              <option value="all">All Sources (Direct & Partner)</option>
              <option value="direct">Direct LifeSakhi Sahas</option>
              <option value="partner">Partner-Affiliated Sahas</option>
            </select>
          </div>

          {filteredSahas.length === 0 ? (
            <AdminEmptyState
              icon={<UserCheck className="size-5" />}
              title="No matching Saha profiles"
              description="Adjust your filters to view registered Sahas."
            />
          ) : (
            <div className="space-y-3">
              {filteredSahas.map((s) => {
                const skills = sahaSkills.filter((sk) => sk.attendant_id === s.attendant_id);
                const partnerName = s.organisation_id ? orgNameMap.get(s.organisation_id) : null;
                return (
                  <div key={s.attendant_id} className="card-soft p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-base text-[#1F2B28]">{s.full_name || s.attendant_id}</p>
                        <AdminStatusBadge status={s.verification_status || "pending"} />
                        {s.availability_status && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8F1EE] text-[#1F4E46] font-semibold">
                            Available for shifts
                          </span>
                        )}
                        {partnerName ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                            Partner: {partnerName}
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-semibold">
                            Direct Onboarding
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5B6864]">
                        {s.attendant_id} • {s.city || "City n/a"} • {s.phone || "No phone"} • Exp: {s.experience_years ?? 0} yr(s) • Rating: {Number(s.rating_average || 0).toFixed(1)}
                      </p>
                      {skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {skills.map((sk) => (
                            <span key={sk.id} className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9] text-[#1F2B28]">
                              {sk.skill_name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {canVerify && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === s.attendant_id}
                          onClick={() => updateSahaVerification(s.attendant_id, "verified")}
                          className="inline-flex items-center gap-1 rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-[#173d36] disabled:opacity-50"
                        >
                          <CheckCircle2 className="size-3.5" /> Verify & Activate
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.attendant_id}
                          onClick={() =>
                            setConfirmState({
                              sahaId: s.attendant_id,
                              name: s.full_name || s.attendant_id,
                              nextStatus: "rejected",
                            })
                          }
                          className="rounded-full border border-red-200 text-red-700 px-3 py-1.5 text-xs font-semibold hover:bg-red-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.attendant_id}
                          onClick={() =>
                            setConfirmState({
                              sahaId: s.attendant_id,
                              name: s.full_name || s.attendant_id,
                              nextStatus: "suspended",
                            })
                          }
                          className="rounded-full border border-amber-300 text-amber-800 px-3 py-1.5 text-xs font-semibold hover:bg-amber-50"
                        >
                          Suspend
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === "attendance" && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">
              Pending Attendance Corrections ({pendingCorrections.length})
            </h3>
            {attendanceCorrections.length === 0 ? (
              <AdminEmptyState
                icon={<Clock className="size-5" />}
                title="No attendance corrections"
                description="Corrections raised by Sahas from the Saha App appear here for audited approval."
              />
            ) : (
              attendanceCorrections.map((c) => (
                <div key={c.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#1F2B28]">
                      {sahaNameMap.get(c.attendant_id) || c.attendant_id} • {c.booking_id}
                    </p>
                    <AdminStatusBadge status={c.status} />
                  </div>
                  <p className="text-xs text-[#5B6864]">Reason: {c.reason}</p>
                  <p className="text-[11px] text-[#5B6864]">
                    Requested Check-in: {c.requested_check_in ? new Date(c.requested_check_in).toLocaleString() : "—"} | Check-out:{" "}
                    {c.requested_check_out ? new Date(c.requested_check_out).toLocaleString() : "—"}
                  </p>
                  {c.status === "pending" && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => reviewCorrection(c.id, "approved")}
                        className="rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 text-[11px] font-semibold"
                      >
                        Approve & Update Shift
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => reviewCorrection(c.id, "rejected")}
                        className="rounded-full border border-red-200 text-red-700 px-3.5 py-1.5 text-[11px] font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">
              Recent Attendance Logs ({attendanceRows.length})
            </h3>
            {attendanceRows.length === 0 ? (
              <AdminEmptyState
                icon={<Activity className="size-5" />}
                title="No attendance shifts logged yet"
                description="Shift check-ins and check-outs from the Saha App appear in real time."
              />
            ) : (
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {attendanceRows.slice(0, 30).map((a) => (
                  <div key={a.attendance_id} className="rounded-2xl border border-[#E8E2D9] bg-white p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1F2B28]">
                        {sahaNameMap.get(a.attendant_id) || a.attendant_id} • {a.booking_id}
                      </span>
                      <AdminStatusBadge status={a.attendance_status} />
                    </div>
                    <p className="text-[#5B6864]">
                      In: {a.check_in_time ? new Date(a.check_in_time).toLocaleString() : "—"}
                      {a.check_out_time ? ` • Out: ${new Date(a.check_out_time).toLocaleString()}` : " • Active shift"}
                    </p>
                    {a.check_in_location && <p className="text-[11px] text-[#5B6864]">Location: {a.check_in_location}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "locations" && (
        <div className="card-soft p-5 space-y-4">
          <div className="rounded-2xl bg-[#E8F1EE] border border-[#1F4E46]/20 p-3.5 flex items-center gap-2.5 text-xs text-[#1F4E46]">
            <ShieldCheck className="size-4 shrink-0" />
            <span>
              Privacy Guardrail: Only explicit consented shift check-ins and duty check-points are displayed. Passive background tracking is disabled across LifeSakhi.
            </span>
          </div>
          {locationUpdates.length === 0 ? (
            <AdminEmptyState
              icon={<MapPin className="size-5" />}
              title="No consented location updates yet"
              description="Saha consented duty check-ins will appear here with city and timestamp."
            />
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {locationUpdates.map((loc) => (
                <div key={loc.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1F2B28]">
                      {sahaNameMap.get(loc.attendant_id) || loc.attendant_id}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                      Consented
                    </span>
                  </div>
                  <p className="text-[#5B6864]">{loc.city || "South India"} • {loc.area_label || "Check-in ping"}</p>
                  <p className="font-mono text-[11px] text-[#5B6864]">
                    {loc.latitude && loc.longitude ? `${Number(loc.latitude).toFixed(4)}, ${Number(loc.longitude).toFixed(4)}` : "City-level precision"}
                  </p>
                  <p className="text-[11px] text-[#5B6864]">{loc.recorded_at ? new Date(loc.recorded_at).toLocaleString() : ""}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmState}
        title={`${confirmState?.nextStatus === "suspended" ? "Suspend" : "Reject"} Saha Account`}
        message={`Are you sure you want to mark ${confirmState?.name} as ${confirmState?.nextStatus}? Active allocation eligibility will be disabled immediately.`}
        confirmLabel={confirmState?.nextStatus === "suspended" ? "Suspend Saha" : "Reject Applicant"}
        busy={!!busyId}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (confirmState) void updateSahaVerification(confirmState.sahaId, confirmState.nextStatus);
        }}
      />
    </div>
  );
}

export function PartnersAndDemandModule({
  initialSubTab = "orgs",
  role,
  orgs,
  instRequests,
  partnerRequests,
  partnerSubmissions,
  demandSupply,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  initialSubTab?: "orgs" | "demand";
  role: string;
  orgs: any[];
  instRequests: any[];
  partnerRequests: any[];
  partnerSubmissions: any[];
  demandSupply: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"orgs" | "demand">(initialSubTab);
  const [reqTitle, setReqTitle] = useState("");
  const [reqCity, setReqCity] = useState("Bengaluru");
  const [reqSkill, setReqSkill] = useState("Elderly Care");
  const [reqCount, setReqCount] = useState(2);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmOrg, setConfirmOrg] = useState<{ id: string; name: string; status: "rejected" | "suspended" } | null>(null);

  const canVerify = canVerifyWorkforceOrPartners(role);
  const orgMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of orgs) m.set(o.id, o.name);
    return m;
  }, [orgs]);

  const updateOrgStatus = async (orgId: string, status: "verified" | "rejected" | "suspended") => {
    if (!supabase) return;
    if (!canVerify) {
      onNotice("Your Admin role does not permit partner verification updates.");
      return;
    }
    setBusyId(orgId);
    const { error } = await supabase.from("organisations").update({ verification_status: status }).eq("id", orgId);
    if (error) {
      onNotice(`Partner update failed: ${error.message}`);
    } else {
      await onLogAdminAction(`partner.${status}`, orgId, `Updated partner organisation verification status to ${status}`);
      await onRefresh();
      onNotice(`Partner organisation marked ${status}.`);
    }
    setBusyId(null);
    setConfirmOrg(null);
  };

  const updateInstRequest = async (id: string, status: "approved" | "rejected") => {
    if (!supabase) return;
    setBusyId(id);
    const { error } = await supabase.from("institutional_requests").update({ status }).eq("id", id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`institutional.${status}`, id, `Institutional request ${status}`);
      await onRefresh();
      onNotice(`Institutional request marked ${status}.`);
    }
    setBusyId(null);
  };

  const reviewPartnerSubmission = async (id: string, status: "selected" | "rejected") => {
    if (!supabase) return;
    setBusyId(id);
    const { error } = await supabase.from("partner_workforce_submissions").update({ review_status: status }).eq("id", id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction(`partner_submission.${status}`, id, `Partner workforce candidate ${status}`);
      await onRefresh();
      onNotice(`Partner candidate proposal ${status}.`);
    }
    setBusyId(null);
  };

  const createWorkforceRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !reqTitle.trim()) return;
    setBusyId("create_wf_req");
    const code = `PWR-${Date.now().toString(36).toUpperCase()}`;
    const { error } = await supabase.from("partner_workforce_requests").insert({
      request_code: code,
      city: reqCity,
      service_id: reqSkill.toLowerCase().includes("nurs") ? "nursing-services" : "elderly-care",
      required_skill: reqSkill,
      shift_slot: "morning",
      needed_from: new Date().toISOString().slice(0, 10),
      required_headcount: Number(reqCount) || 1,
      description: reqTitle.trim(),
      status: "open",
    });
    if (error) {
      onNotice(`Workforce dispatch failed: ${error.message}`);
    } else {
      await onLogAdminAction("partner_request.created", code, `Requested ${reqCount} ${reqSkill} Saha(s) in ${reqCity}`);
      setReqTitle("");
      await onRefresh();
      onNotice(`Workforce requirement ${code} broadcast to verified Partner organisations.`);
    }
    setBusyId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Partner Network & Workforce Supply</h2>
          <p className="text-xs text-[#5B6864]">
            Manage NGOs, SHGs, nursing institutions, candidate proposals, and live regional demand vs capacity gaps.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab("orgs")}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
              subTab === "orgs" ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
            }`}
          >
            Organisations & Requests ({orgs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("demand")}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border ${
              subTab === "demand" ? "bg-[#1F4E46] text-white border-[#1F4E46]" : "bg-white text-[#5B6864] border-[#E8E2D9]"
            }`}
          >
            Demand vs Supply ({demandSupply.length})
          </button>
        </div>
      </div>

      {subTab === "orgs" && (
        <div className="space-y-6">
          {/* Partner Organisations */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Registered Partner Organisations ({orgs.length})</h3>
            {orgs.length === 0 ? (
              <AdminEmptyState icon={<Building2 className="size-5" />} title="No partner organisations yet" description="Partner organisations onboarding through lifesakhi-partner.vercel.app will appear here." />
            ) : (
              orgs.map((o) => (
                <div key={o.id} className="card-soft p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-base text-[#1F2B28]">{o.name}</p>
                      <AdminStatusBadge status={o.verification_status || "pending"} />
                      {o.org_type && <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9]">{o.org_type}</span>}
                    </div>
                    <p className="text-xs text-[#5B6864]">
                      {o.city || "South India"} • Contact: {o.contact_person || o.contact_email || "—"} • Staff Pool: {o.total_sahas_linked ?? 0}
                    </p>
                  </div>
                  {canVerify && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => updateOrgStatus(o.id, "verified")}
                        className="rounded-full bg-[#1F4E46] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-[#173d36]"
                      >
                        Verify Partner
                      </button>
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => setConfirmOrg({ id: o.id, name: o.name, status: "rejected" })}
                        className="rounded-full border border-red-200 text-red-700 px-3 py-1.5 text-xs font-semibold hover:bg-red-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => setConfirmOrg({ id: o.id, name: o.name, status: "suspended" })}
                        className="rounded-full border border-amber-300 text-amber-800 px-3 py-1.5 text-xs font-semibold hover:bg-amber-50"
                      >
                        Suspend
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            {/* Institutional Requests */}
            <div className="card-soft p-5 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Institutional Collaboration Requests ({instRequests.length})</h3>
              {instRequests.length === 0 ? (
                <p className="text-xs text-[#5B6864]">No institutional requests submitted yet.</p>
              ) : (
                instRequests.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{r.title || r.service_category || "Collaboration Request"}</p>
                      <p className="text-[#5B6864]">{orgMap.get(r.organisation_id) || "Partner"} • {r.city || "South India"} • Staff: {r.headcount_required ?? 1}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AdminStatusBadge status={r.status || "submitted"} />
                      <button type="button" onClick={() => updateInstRequest(r.id, "approved")} className="rounded-full bg-[#1F4E46] text-white px-2.5 py-1 text-[11px] font-semibold">Approve</button>
                      <button type="button" onClick={() => updateInstRequest(r.id, "rejected")} className="rounded-full border border-red-200 text-red-700 px-2.5 py-1 text-[11px] font-semibold">Reject</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Candidate Submissions from Partners */}
            <div className="card-soft p-5 space-y-3">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Partner Candidate Proposals ({partnerSubmissions.length})</h3>
              {partnerSubmissions.length === 0 ? (
                <p className="text-xs text-[#5B6864]">No candidate proposals pending from partners.</p>
              ) : (
                partnerSubmissions.map((sub) => (
                  <div key={sub.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{sub.candidate_name || sub.attendant_id || "Saha Candidate"}</p>
                      <p className="text-[#5B6864]">{orgMap.get(sub.organisation_id) || "Partner Org"} • {sub.city || "South India"}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <AdminStatusBadge status={sub.review_status || sub.status || "pending"} />
                      {(sub.review_status || sub.status) !== "selected" && (
                        <>
                          <button type="button" onClick={() => reviewPartnerSubmission(sub.id, "selected")} className="rounded-full bg-[#1F4E46] text-white px-2.5 py-1 text-[11px] font-semibold">
                            Approve
                          </button>
                          <button type="button" onClick={() => reviewPartnerSubmission(sub.id, "rejected")} className="rounded-full border border-red-200 text-red-700 px-2.5 py-1 text-[11px] font-semibold">
                            <XCircle className="size-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === "demand" && (
        <div className="grid lg:grid-cols-5 gap-5">
          <div className="lg:col-span-3 card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Demand vs Verified Capacity (v_demand_vs_capacity)</h3>
            {demandSupply.length === 0 ? (
              <AdminEmptyState icon={<Activity className="size-5" />} title="No regional demand rows yet" description="Bookings and Saha capacity metrics populate automatically." />
            ) : (
              <div className="space-y-3">
                {demandSupply.map((d, idx) => {
                  const openReq = Number(d.open_bookings || 0);
                  const supply = Number(d.available_verified_sahas || 0);
                  const gap = Math.max(0, openReq - supply);
                  return (
                    <div key={`${d.city}-${d.service_category}-${idx}`} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-sm text-[#1F2B28]">{d.city || "All Cities"} — {d.service_category || "Care"}</p>
                        <p className="text-[#5B6864] mt-0.5">Open Bookings: {openReq} • Verified Available Sahas: {supply}</p>
                      </div>
                      <span className={`px-3 py-1 rounded-full font-semibold ${gap > 0 ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {gap > 0 ? `Deficit: -${gap} Saha(s)` : "Covered"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 card-soft p-5 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Broadcast Workforce Request to Partners</h3>
            <form onSubmit={createWorkforceRequest} className="space-y-3 text-xs">
              <input
                required
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="e.g. Weekend Post-Natal Sahas for Chennai"
                className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3.5 py-2.5"
              />
              <div className="grid grid-cols-2 gap-2">
                <select value={reqCity} onChange={(e) => setReqCity(e.target.value)} className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2.5">
                  {["Bengaluru", "Chennai", "Hyderabad", "Coimbatore", "Kochi"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <input type="number" min={1} max={50} value={reqCount} onChange={(e) => setReqCount(Number(e.target.value))} className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2.5" />
              </div>
              <select value={reqSkill} onChange={(e) => setReqSkill(e.target.value)} className="w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2.5">
                {SAHA_SKILLS_OPTIONS.map((sk) => (
                  <option key={sk}>{sk}</option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busyId === "create_wf_req"}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1F4E46] text-white px-4 py-2.5 font-semibold hover:bg-[#173d36]"
              >
                <Send className="size-3.5" /> Dispatch Partner Request
              </button>
            </form>

            {partnerRequests.length > 0 && (
              <div className="pt-3 border-t border-[#E8E2D9] space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6864]">Active Dispatches ({partnerRequests.length})</p>
                {partnerRequests.slice(0, 4).map((pr) => (
                  <div key={pr.id} className="rounded-xl bg-[#FAF7F2] p-2.5 text-[11px] flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#1F2B28]">{pr.request_code || pr.description || pr.title} ({pr.city})</span>
                    <AdminStatusBadge status={pr.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmOrg}
        title={`${confirmOrg?.status === "suspended" ? "Suspend" : "Reject"} Partner Organisation`}
        message={`Confirm setting ${confirmOrg?.name} to ${confirmOrg?.status}. New workforce submissions from this partner will be paused.`}
        confirmLabel="Confirm Action"
        busy={!!busyId}
        onCancel={() => setConfirmOrg(null)}
        onConfirm={() => {
          if (confirmOrg) void updateOrgStatus(confirmOrg.id, confirmOrg.status);
        }}
      />
    </div>
  );
}
