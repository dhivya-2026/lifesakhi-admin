import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, CalendarCheck, Users, Building2, AlertTriangle, Layers, FileSearch, LogOut } from "lucide-react";
import { supabase } from "../lib/supabase";
import { isAuthorizedAdminRole } from "./LoginPage";

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState("");
  const [bookings, setBookings] = useState<any[]>([]);
  const [sahas, setSahas] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [bulkRequests, setBulkRequests] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [selectedSahaByBooking, setSelectedSahaByBooking] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"bookings" | "saha" | "partners" | "incidents" | "catalogue" | "audit">("bookings");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    if (!supabase) return;
    const client = supabase;
    const [{ data: b }, { data: s }, { data: o }, { data: br }, { data: inc }, { data: svc }, { data: a }] = await Promise.all([
      client.from("bookings").select("*").order("created_at", { ascending: false }).limit(50),
      client.from("saha_profiles").select("*").order("created_at", { ascending: false }).limit(50),
      client.from("organisations").select("*").order("created_at", { ascending: false }).limit(50),
      client.from("institutional_requests").select("*").order("created_at", { ascending: false }).limit(50),
      client.from("incidents").select("*").order("created_at", { ascending: false }).limit(50),
      client.from("services").select("*").order("title"),
      client.from("audit_logs").select("*").order("timestamp", { ascending: false }).limit(50),
    ]);
    setBookings(b || []);
    setSahas(s || []);
    setOrgs(o || []);
    setBulkRequests(br || []);
    setIncidents(inc || []);
    setServices(svc || []);
    setAuditLogs(a || []);
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const client = supabase;
    (async () => {
      const { data: sessionData } = await client.auth.getSession();
      const user = sessionData.session?.user;
      const appRole = String(user?.app_metadata?.role || "");
      if (!user || !isAuthorizedAdminRole(appRole)) {
        navigate("/login");
        return;
      }
      setRole(appRole);
      await loadAll();
      setLoading(false);
    })();
  }, [navigate]);

  async function handleBookingStatus(bookingId: string, nextStatus: string) {
    if (!supabase) return;
    setNotice(null);
    const { error } = await supabase
      .from("bookings")
      .update({ booking_status: nextStatus, updated_at: new Date().toISOString() })
      .eq("booking_id", bookingId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      setNotice(`Booking ${bookingId} updated to ${nextStatus}.`);
      await loadAll();
    }
  }

  async function handleAssignSaha(bookingId: string) {
    const attendantId = selectedSahaByBooking[bookingId];
    if (!supabase || !attendantId) {
      setNotice("Please select a verified Saha first.");
      return;
    }
    setNotice(null);
    const { data, error } = await supabase.rpc("assign_saha_with_checks", {
      p_booking_id: bookingId,
      p_attendant_id: attendantId,
    });
    if (error) setNotice(`Allocation Blocked: ${error.message}`);
    else {
      setNotice(`Assigned ${attendantId} to ${bookingId} (${data?.assignment_id || "ok"}).`);
      await loadAll();
    }
  }

  async function handleSahaVerify(attendantId: string, status: "verified" | "rejected") {
    if (!supabase) return;
    const { error } = await supabase
      .from("saha_profiles")
      .update({ verification_status: status, updated_at: new Date().toISOString() })
      .eq("attendant_id", attendantId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      setNotice(`Saha ${attendantId} marked as ${status}.`);
      await loadAll();
    }
  }

  async function handlePartnerVerify(orgId: string, status: "verified" | "rejected") {
    if (!supabase) return;
    const { error } = await supabase
      .from("organisations")
      .update({ verification_status: status, updated_at: new Date().toISOString() })
      .eq("id", orgId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      setNotice(`Organisation marked as ${status}.`);
      await loadAll();
    }
  }

  async function handleResolveIncident(id: string) {
    if (!supabase) return;
    const { error } = await supabase
      .from("incidents")
      .update({ status: "resolved", resolved_at: new Date().toISOString() })
      .eq("id", id);
    if (!error) {
      setNotice("Incident marked resolved.");
      await loadAll();
    }
  }

  async function handleServiceStatus(serviceId: string, operationalStatus: string) {
    if (!supabase) return;
    const { error } = await supabase
      .from("services")
      .update({ operational_status: operationalStatus })
      .eq("service_id", serviceId);
    if (!error) {
      setNotice(`Service ${serviceId} status updated to ${operationalStatus}.`);
      await loadAll();
    }
  }

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    navigate("/login");
  }

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Loading Command Centre...</div>;

  const verifiedSahas = sahas.filter((s) => s.verification_status === "verified");

  return (
    <div className="min-h-screen">
      <header className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="size-5 text-amber-400" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-300">LifeSakhi Admin · {role}</div>
            <h1 className="text-base font-bold">Central Operations Command Centre</h1>
          </div>
        </div>
        <button onClick={handleSignOut} className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg">
          <LogOut className="size-3.5" /> Sign Out
        </button>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-6">
        {notice && <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">{notice}</div>}

        <div className="grid sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><CalendarCheck className="size-4 text-emerald-700" /> Bookings</div>
            <div className="text-2xl font-bold mt-1">{bookings.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Users className="size-4 text-emerald-700" /> Verified Sahas</div>
            <div className="text-2xl font-bold mt-1">{verifiedSahas.length} / {sahas.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Building2 className="size-4 text-sky-700" /> Partners &amp; Bulk Req</div>
            <div className="text-2xl font-bold mt-1">{orgs.length} / {bulkRequests.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><AlertTriangle className="size-4 text-red-600" /> Open Incidents</div>
            <div className="text-2xl font-bold mt-1">{incidents.filter((i) => i.status !== "resolved" && i.status !== "closed").length}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["bookings", "saha", "partners", "incidents", "catalogue", "audit"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize ${tab === t ? "bg-slate-900 text-white" : "bg-white border border-stone-200 text-slate-700"}`}>
              {t === "audit" ? "Audit Logs" : t}
            </button>
          ))}
        </div>

        <section className="bg-white rounded-2xl border border-stone-200 p-6 overflow-x-auto">
          {tab === "bookings" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Bookings &amp; Saha Allocation ({bookings.length})</h2>
              {bookings.length === 0 ? <p className="text-xs text-slate-500">No bookings yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500">
                    <tr><th className="py-2 pr-3">ID</th><th className="pr-3">Customer</th><th className="pr-3">Service</th><th className="pr-3">Date</th><th className="pr-3">Status</th><th className="pr-3">Allocate Saha</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.booking_id} className="border-b border-stone-100">
                        <td className="py-2.5 pr-3 font-mono font-semibold">{b.booking_id}</td>
                        <td className="pr-3">{b.customer_name} ({b.city})</td>
                        <td className="pr-3">{b.service_category}</td>
                        <td className="pr-3">{b.start_date}</td>
                        <td className="pr-3 capitalize font-semibold text-emerald-800">{b.booking_status}</td>
                        <td className="pr-3">
                          <div className="flex gap-1">
                            <select
                              value={selectedSahaByBooking[b.booking_id] || b.assigned_attendant_id || ""}
                              onChange={(e) => setSelectedSahaByBooking((prev) => ({ ...prev, [b.booking_id]: e.target.value }))}
                              className="h-8 rounded-lg border border-stone-300 px-2 text-xs"
                            >
                              <option value="">Select Saha...</option>
                              {verifiedSahas.map((s) => (
                                <option key={s.attendant_id} value={s.attendant_id}>{s.full_name} ({s.city})</option>
                              ))}
                            </select>
                            <button onClick={() => handleAssignSaha(b.booking_id)} className="px-2.5 h-8 rounded-lg bg-emerald-700 text-white font-semibold">Assign</button>
                          </div>
                        </td>
                        <td>
                          <div className="flex gap-1.5">
                            <button onClick={() => handleBookingStatus(b.booking_id, "confirmed")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold">Confirm</button>
                            <button onClick={() => handleBookingStatus(b.booking_id, "completed")} className="px-2 py-1 rounded bg-slate-100 text-slate-800 font-semibold">Complete</button>
                            <button onClick={() => handleBookingStatus(b.booking_id, "rejected")} className="px-2 py-1 rounded bg-red-50 text-red-700 font-semibold">Reject</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === "saha" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Saha Workforce Verification ({sahas.length})</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b text-slate-500"><tr><th className="py-2">ID</th><th>Name</th><th>City</th><th>Qualifications</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {sahas.map((s) => (
                    <tr key={s.attendant_id} className="border-b border-stone-100">
                      <td className="py-2 font-mono">{s.attendant_id}</td>
                      <td>{s.full_name}</td>
                      <td>{s.city}</td>
                      <td>{s.qualifications || "—"}</td>
                      <td className="capitalize font-semibold">{s.verification_status}</td>
                      <td className="space-x-2">
                        <button onClick={() => handleSahaVerify(s.attendant_id, "verified")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold">Approve</button>
                        <button onClick={() => handleSahaVerify(s.attendant_id, "rejected")} className="px-2 py-1 rounded bg-red-50 text-red-700 font-semibold">Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "partners" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-sm font-bold mb-2">Partner Organisations ({orgs.length})</h2>
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">Code</th><th>Name</th><th>Category</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {orgs.map((o) => (
                      <tr key={o.id} className="border-b border-stone-100">
                        <td className="py-2 font-mono">{o.org_code}</td>
                        <td>{o.name}</td>
                        <td>{o.category}</td>
                        <td className="capitalize font-semibold">{o.verification_status}</td>
                        <td className="space-x-2">
                          <button onClick={() => handlePartnerVerify(o.id, "verified")} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold">Verify</button>
                          <button onClick={() => handlePartnerVerify(o.id, "rejected")} className="px-2 py-1 rounded bg-red-50 text-red-700 font-semibold">Reject</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h2 className="text-sm font-bold mb-2">Institutional / Bulk Requests ({bulkRequests.length})</h2>
                {bulkRequests.length === 0 ? <p className="text-xs text-slate-500">No bulk requests yet.</p> : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b text-slate-500"><tr><th className="py-2">Code</th><th>Type</th><th>Service</th><th>City</th><th>Headcount</th><th>Status</th></tr></thead>
                    <tbody>
                      {bulkRequests.map((r) => (
                        <tr key={r.id} className="border-b border-stone-100">
                          <td className="py-2 font-mono">{r.request_code}</td><td>{r.request_type}</td><td>{r.service_category}</td><td>{r.city}</td><td>{r.headcount}</td><td>{r.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === "incidents" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Safety Incidents &amp; Escalations ({incidents.length})</h2>
              {incidents.length === 0 ? <p className="text-xs text-slate-500">No incidents logged.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">Code</th><th>Severity</th><th>Category</th><th>Description</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {incidents.map((i) => (
                      <tr key={i.id} className="border-b border-stone-100">
                        <td className="py-2 font-mono">{i.incident_code}</td><td className="uppercase font-bold text-red-700">{i.severity}</td><td>{i.category}</td><td>{i.description}</td><td>{i.status}</td>
                        <td>{i.status !== "resolved" && <button onClick={() => handleResolveIncident(i.id)} className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold">Resolve</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === "catalogue" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-1.5"><Layers className="size-4" /> Central Service Catalogue ({services.length})</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b text-slate-500"><tr><th className="py-2">ID</th><th>Title</th><th>Rate</th><th>Clinical?</th><th>Operational Status</th></tr></thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.service_id} className="border-b border-stone-100">
                      <td className="py-2 font-mono">{s.service_id}</td>
                      <td>{s.title}</td>
                      <td>{s.starting_price_inr ? `₹${s.starting_price_inr}/${s.pricing_unit}` : "Enquiry"}</td>
                      <td>{s.requires_clinical_review ? "Yes (Nurse)" : "No"}</td>
                      <td>
                        <select value={s.operational_status} onChange={(e) => handleServiceStatus(s.service_id, e.target.value)} className="h-8 rounded-lg border border-stone-300 px-2 text-xs">
                          <option value="operational">operational</option>
                          <option value="enquiry_only">enquiry_only</option>
                          <option value="coming_soon">coming_soon</option>
                          <option value="temporarily_unavailable">temporarily_unavailable</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === "audit" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-1.5"><FileSearch className="size-4" /> System Audit Logs ({auditLogs.length})</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b text-slate-500"><tr><th className="py-2">Action</th><th>Role</th><th>Target</th><th>Description</th></tr></thead>
                <tbody>{auditLogs.map((l) => <tr key={l.log_id} className="border-b border-stone-100"><td className="py-2 font-mono">{l.action}</td><td>{l.actor_role}</td><td>{l.target_id}</td><td>{l.description}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
