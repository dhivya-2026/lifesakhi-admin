import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, CalendarCheck, Users, Building2, CreditCard, FileSearch, LogOut } from "lucide-react";
import { supabase } from "../lib/supabase";
import { isAuthorizedAdminRole } from "./LoginPage";

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState("");
  const [bookings, setBookings] = useState<any[]>([]);
  const [sahas, setSahas] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [tab, setTab] = useState<"bookings" | "saha" | "partners" | "finance" | "audit">("bookings");
  const [loading, setLoading] = useState(true);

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
      const [{ data: b }, { data: s }, { data: o }, { data: p }, { data: a }] = await Promise.all([
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("saha_profiles").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("organisations").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("payments").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("audit_logs").select("*").order("timestamp", { ascending: false }).limit(50),
      ]);
      setBookings(b || []);
      setSahas(s || []);
      setOrgs(o || []);
      setPayments(p || []);
      setAuditLogs(a || []);
      setLoading(false);
    })();
  }, [navigate]);

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    navigate("/login");
  }

  if (loading) return <div className="p-8 text-center text-sm text-slate-500">Loading Command Centre...</div>;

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
        <div className="grid sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><CalendarCheck className="size-4 text-emerald-700" /> Total Bookings</div>
            <div className="text-2xl font-bold mt-1">{bookings.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Users className="size-4 text-emerald-700" /> Saha Profiles</div>
            <div className="text-2xl font-bold mt-1">{sahas.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><Building2 className="size-4 text-sky-700" /> Partner Orgs</div>
            <div className="text-2xl font-bold mt-1">{orgs.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <div className="text-xs text-slate-500 flex items-center gap-1.5"><CreditCard className="size-4 text-amber-700" /> Payments</div>
            <div className="text-2xl font-bold mt-1">{payments.length}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(["bookings", "saha", "partners", "finance", "audit"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize ${tab === t ? "bg-slate-900 text-white" : "bg-white border border-stone-200 text-slate-700"}`}>
              {t === "audit" ? "Audit Logs" : t}
            </button>
          ))}
        </div>

        <section className="bg-white rounded-2xl border border-stone-200 p-6">
          {tab === "bookings" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Bookings Directory ({bookings.length})</h2>
              {bookings.length === 0 ? <p className="text-xs text-slate-500">No booking records in database yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">ID</th><th>Customer</th><th>Service</th><th>City</th><th>Status</th></tr></thead>
                  <tbody>{bookings.map((b) => <tr key={b.booking_id} className="border-b border-stone-100"><td className="py-2 font-mono">{b.booking_id}</td><td>{b.customer_name}</td><td>{b.service_category}</td><td>{b.city}</td><td>{b.booking_status}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
          {tab === "saha" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Saha Workforce ({sahas.length})</h2>
              {sahas.length === 0 ? <p className="text-xs text-slate-500">No Saha profiles yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">ID</th><th>Name</th><th>City</th><th>Verification</th></tr></thead>
                  <tbody>{sahas.map((s) => <tr key={s.attendant_id} className="border-b border-stone-100"><td className="py-2 font-mono">{s.attendant_id}</td><td>{s.full_name}</td><td>{s.city}</td><td>{s.verification_status}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
          {tab === "partners" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Partner Organisations ({orgs.length})</h2>
              {orgs.length === 0 ? <p className="text-xs text-slate-500">No partner organisations yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">Code</th><th>Name</th><th>Category</th><th>Status</th></tr></thead>
                  <tbody>{orgs.map((o) => <tr key={o.id} className="border-b border-stone-100"><td className="py-2 font-mono">{o.org_code}</td><td>{o.name}</td><td>{o.category}</td><td>{o.verification_status}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
          {tab === "finance" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold">Payments &amp; Reconciliation ({payments.length})</h2>
              {payments.length === 0 ? <p className="text-xs text-slate-500">No payment records yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">Ref</th><th>Booking</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>{payments.map((p) => <tr key={p.payment_ref} className="border-b border-stone-100"><td className="py-2 font-mono">{p.payment_ref}</td><td>{p.booking_id}</td><td>₹{p.amount}</td><td>{p.status}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
          {tab === "audit" && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold flex items-center gap-1.5"><FileSearch className="size-4" /> System Audit Logs ({auditLogs.length})</h2>
              {auditLogs.length === 0 ? <p className="text-xs text-slate-500">No audit entries yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b text-slate-500"><tr><th className="py-2">Action</th><th>Actor</th><th>Target</th><th>Description</th></tr></thead>
                  <tbody>{auditLogs.map((l) => <tr key={l.log_id} className="border-b border-stone-100"><td className="py-2 font-mono">{l.action}</td><td>{l.actor_role}</td><td>{l.target_id}</td><td>{l.description}</td></tr>)}</tbody>
                </table>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
