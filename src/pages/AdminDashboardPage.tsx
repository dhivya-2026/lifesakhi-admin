import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  CalendarCheck,
  Users,
  Building2,
  AlertTriangle,
  Layers,
  FileSearch,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { supabase, ADMIN_APP_CONFIG } from "../lib/supabase";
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

  if (loading) return <div className="min-h-screen flex items-center justify-center text-sm text-[#5B6864]">Loading LifeSakhi Operations Command Centre...</div>;

  const verifiedSahas = sahas.filter((s) => s.verification_status === "verified");
  const openIncidents = incidents.filter((i) => i.status !== "resolved" && i.status !== "closed");

  const navItems = [
    { id: "bookings", label: "Bookings & Allocation", icon: CalendarCheck, count: bookings.length },
    { id: "saha", label: "Saha Workforce", icon: Users, count: sahas.length },
    { id: "partners", label: "Partners & Bulk", icon: Building2, count: orgs.length },
    { id: "incidents", label: "Incidents & SOS", icon: AlertTriangle, count: openIncidents.length },
    { id: "catalogue", label: "Service Catalogue", icon: Layers, count: services.length },
    { id: "audit", label: "Audit Logs", icon: FileSearch, count: auditLogs.length },
  ] as const;

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1F2B28] flex flex-col">
      {/* Top Branded Bar */}
      <header className="bg-[#1F2B28] text-[#FAF7F2] px-4 sm:px-8 py-3.5 border-b border-white/10 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-[#1F4E46] border border-emerald-400/30 grid place-items-center font-display font-bold text-lg">
              L
            </div>
            <div>
              <div className="flex items-center gap-2">
                <a href={ADMIN_APP_CONFIG.websiteUrl} className="font-display text-lg font-semibold hover:underline">
                  LifeSakhi <span className="text-stone-400 font-normal">|</span> Admin
                </a>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#D4A853]/20 text-[#D4A853]">
                  {role}
                </span>
              </div>
              <p className="text-[11px] text-stone-300">Single Consolidated Operations &amp; Governance Console</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a href={ADMIN_APP_CONFIG.websiteUrl} className="hidden sm:inline-flex items-center gap-1 text-xs text-stone-300 hover:text-white">
              Main Website <ExternalLink className="size-3.5" />
            </a>
            <button onClick={handleSignOut} className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-full">
              <LogOut className="size-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto flex-1 px-4 sm:px-8 py-6 grid lg:grid-cols-[240px_1fr] gap-6">
        {/* Sidebar */}
        <aside className="space-y-4">
          <nav className="card-soft p-2.5 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    active ? "bg-[#1F4E46] text-white" : "text-[#3F4D49] hover:bg-[#FAF7F2]"
                  }`}
                >
                  <span className="flex items-center gap-2"><Icon className="size-4" />{item.label}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${active ? "bg-white/20 text-white" : "bg-[#EDE0D4] text-[#1F2B28]"}`}>{item.count}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block card-soft p-4 bg-[#E8F1EE]/60 border-[#1F4E46]/15 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F4E46]">
              <ShieldCheck className="size-4" /> Clinical Scope Enforced
            </div>
            <p className="text-[11px] text-[#4A5A55]">
              Database RPCs automatically block unverified Sahas, double bookings, and non-nurse clinical assignments.
            </p>
          </div>
        </aside>

        {/* Main Operations Workspace */}
        <main className="space-y-6 min-w-0">
          {notice && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 font-medium">
              {notice}
            </div>
          )}

          {/* Live KPI Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card-soft p-5">
              <div className="text-xs text-[#5B6864] flex items-center gap-1.5"><CalendarCheck className="size-4 text-[#1F4E46]" /> Total Bookings</div>
              <div className="font-display text-3xl font-semibold mt-1">{bookings.length}</div>
            </div>
            <div className="card-soft p-5">
              <div className="text-xs text-[#5B6864] flex items-center gap-1.5"><Users className="size-4 text-[#1F4E46]" /> Verified Sahas</div>
              <div className="font-display text-3xl font-semibold mt-1">{verifiedSahas.length} <span className="text-sm font-sans text-[#6B7773]">/ {sahas.length}</span></div>
            </div>
            <div className="card-soft p-5">
              <div className="text-xs text-[#5B6864] flex items-center gap-1.5"><Building2 className="size-4 text-[#5B3758]" /> Partners / Bulk</div>
              <div className="font-display text-3xl font-semibold mt-1">{orgs.length} <span className="text-sm font-sans text-[#6B7773]">/ {bulkRequests.length}</span></div>
            </div>
            <div className="card-soft p-5">
              <div className="text-xs text-[#5B6864] flex items-center gap-1.5"><AlertTriangle className="size-4 text-[#C46A4E]" /> Open Incidents</div>
              <div className="font-display text-3xl font-semibold mt-1 text-[#C46A4E]">{openIncidents.length}</div>
            </div>
          </div>

          <section className="card-soft p-6 overflow-x-auto">
            {tab === "bookings" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Bookings &amp; Saha Allocation ({bookings.length})</h2>
                {bookings.length === 0 ? (
                  <p className="text-xs text-[#5B6864]">No booking records yet. Bookings submitted from the Customer App appear here immediately.</p>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]">
                      <tr><th className="py-2.5 pr-3">ID</th><th className="pr-3">Customer</th><th className="pr-3">Service</th><th className="pr-3">Date</th><th className="pr-3">Status</th><th className="pr-3">Allocate Saha</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                      {bookings.map((b) => (
                        <tr key={b.booking_id} className="border-b border-[#F2ECE4]">
                          <td className="py-3 pr-3 font-mono font-semibold text-[#1F4E46]">{b.booking_id}</td>
                          <td className="pr-3">{b.customer_name} ({b.city})</td>
                          <td className="pr-3">{b.service_category}</td>
                          <td className="pr-3">{b.start_date}</td>
                          <td className="pr-3"><span className="px-2 py-0.5 rounded-full bg-[#E8F1EE] text-[#1F4E46] capitalize font-semibold">{b.booking_status}</span></td>
                          <td className="pr-3">
                            <div className="flex gap-1.5">
                              <select
                                value={selectedSahaByBooking[b.booking_id] || b.assigned_attendant_id || ""}
                                onChange={(e) => setSelectedSahaByBooking((prev) => ({ ...prev, [b.booking_id]: e.target.value }))}
                                className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs"
                              >
                                <option value="">Select Saha...</option>
                                {verifiedSahas.map((s) => (
                                  <option key={s.attendant_id} value={s.attendant_id}>{s.full_name} ({s.city})</option>
                                ))}
                              </select>
                              <button onClick={() => handleAssignSaha(b.booking_id)} className="px-3 h-8 rounded-lg bg-[#1F4E46] text-white font-semibold">Assign</button>
                            </div>
                          </td>
                          <td>
                            <div className="flex gap-1.5">
                              <button onClick={() => handleBookingStatus(b.booking_id, "confirmed")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Confirm</button>
                              <button onClick={() => handleBookingStatus(b.booking_id, "completed")} className="px-2.5 py-1 rounded-lg bg-[#EDE0D4] text-[#1F2B28] font-semibold">Complete</button>
                              <button onClick={() => handleBookingStatus(b.booking_id, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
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
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Saha Workforce Verification ({sahas.length})</h2>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2.5">ID</th><th>Name</th><th>City</th><th>Qualifications</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {sahas.map((s) => (
                      <tr key={s.attendant_id} className="border-b border-[#F2ECE4]">
                        <td className="py-3 font-mono text-[#1F4E46]">{s.attendant_id}</td>
                        <td className="font-medium">{s.full_name}</td>
                        <td>{s.city}</td>
                        <td>{s.qualifications || "—"}</td>
                        <td className="capitalize font-semibold">{s.verification_status}</td>
                        <td className="space-x-2">
                          <button onClick={() => handleSahaVerify(s.attendant_id, "verified")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Approve</button>
                          <button onClick={() => handleSahaVerify(s.attendant_id, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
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
                  <h2 className="font-display text-xl font-semibold mb-3">Partner Organisations ({orgs.length})</h2>
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Code</th><th>Name</th><th>Category</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {orgs.map((o) => (
                        <tr key={o.id} className="border-b border-[#F2ECE4]">
                          <td className="py-3 font-mono text-[#1F4E46]">{o.org_code}</td>
                          <td className="font-medium">{o.name}</td>
                          <td className="uppercase">{o.category}</td>
                          <td className="capitalize font-semibold">{o.verification_status}</td>
                          <td className="space-x-2">
                            <button onClick={() => handlePartnerVerify(o.id, "verified")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Verify</button>
                            <button onClick={() => handlePartnerVerify(o.id, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold mb-3">Institutional &amp; SHG Requests ({bulkRequests.length})</h2>
                  {bulkRequests.length === 0 ? <p className="text-xs text-[#5B6864]">No institutional requests submitted yet.</p> : (
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Code</th><th>Type</th><th>Service</th><th>City</th><th>Headcount</th><th>Status</th></tr></thead>
                      <tbody>
                        {bulkRequests.map((r) => (
                          <tr key={r.id} className="border-b border-[#F2ECE4]">
                            <td className="py-2.5 font-mono">{r.request_code}</td><td>{r.request_type}</td><td>{r.service_category}</td><td>{r.city}</td><td>{r.headcount}</td><td className="capitalize font-semibold">{r.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {tab === "incidents" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Safety Incidents &amp; Escalations ({incidents.length})</h2>
                {incidents.length === 0 ? <p className="text-xs text-[#5B6864]">No open safety incidents.</p> : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Code</th><th>Severity</th><th>Category</th><th>Description</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {incidents.map((i) => (
                        <tr key={i.id} className="border-b border-[#F2ECE4]">
                          <td className="py-2.5 font-mono">{i.incident_code}</td><td className="uppercase font-bold text-red-700">{i.severity}</td><td>{i.category}</td><td>{i.description}</td><td>{i.status}</td>
                          <td>{i.status !== "resolved" && <button onClick={() => handleResolveIncident(i.id)} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Resolve</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === "catalogue" && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">Authoritative Central Service Catalogue ({services.length})</h2>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">ID</th><th>Title</th><th>Rate</th><th>Clinical?</th><th>Operational Status</th></tr></thead>
                  <tbody>
                    {services.map((s) => (
                      <tr key={s.service_id} className="border-b border-[#F2ECE4]">
                        <td className="py-2.5 font-mono text-[#1F4E46]">{s.service_id}</td>
                        <td className="font-medium">{s.title}</td>
                        <td>{s.starting_price_inr ? `₹${s.starting_price_inr}/${s.pricing_unit}` : "Enquiry"}</td>
                        <td>{s.requires_clinical_review ? "Yes (Nurse)" : "No"}</td>
                        <td>
                          <select value={s.operational_status} onChange={(e) => handleServiceStatus(s.service_id, e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs">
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
              <div className="space-y-4">
                <h2 className="font-display text-xl font-semibold">System Audit Logs ({auditLogs.length})</h2>
                {auditLogs.length === 0 ? <p className="text-xs text-[#5B6864]">No audit entries logged yet.</p> : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Action</th><th>Role</th><th>Target</th><th>Description</th></tr></thead>
                    <tbody>{auditLogs.map((l) => <tr key={l.log_id} className="border-b border-[#F2ECE4]"><td className="py-2.5 font-mono text-[#1F4E46]">{l.action}</td><td>{l.actor_role}</td><td>{l.target_id}</td><td>{l.description}</td></tr>)}</tbody>
                  </table>
                )}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
