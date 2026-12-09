import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  CalendarCheck,
  Users,
  UserCog,
  Building2,
  AlertTriangle,
  Layers,
  FileSearch,
  BarChart3,
  TrendingUp,
  IndianRupee,
  RefreshCw,
  Search,
  Download,
  LogOut,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Ban,
  Sparkles,
  KeyRound,
  Activity,
  Send,
  MapPin,
} from "lucide-react";
import { supabase, ADMIN_APP_CONFIG } from "../lib/supabase";
import { isAuthorizedAdminRole } from "./LoginPage";
import { ChangePasswordModal } from "../components/ChangePasswordModal";

type AdminTab =
  | "analytics"
  | "demand-capacity"
  | "users"
  | "saha"
  | "partners"
  | "bookings"
  | "incidents"
  | "catalogue"
  | "audit";

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState("");
  const [adminEmail, setAdminEmail] = useState("");

  // Core datasets
  const [profiles, setProfiles] = useState<any[]>([]);
  const [userRoles, setUserRoles] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [sahas, setSahas] = useState<any[]>([]);
  const [sahaSkills, setSahaSkills] = useState<any[]>([]);
  const [sahaLocations, setSahaLocations] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [bulkRequests, setBulkRequests] = useState<any[]>([]);
  const [workforceRequests, setWorkforceRequests] = useState<any[]>([]);
  const [workforceSubmissions, setWorkforceSubmissions] = useState<any[]>([]);
  const [demandSupplyRows, setDemandSupplyRows] = useState<any[]>([]);
  const [socialImpact, setSocialImpact] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // UI state
  const [selectedSahaByBooking, setSelectedSahaByBooking] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<AdminTab>("analytics");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pwModalOpen, setPwModalOpen] = useState(false);

  // Recommendation Engine inspection state
  const [matchingBookingId, setMatchingBookingId] = useState<string | null>(null);
  const [matchingResult, setMatchingResult] = useState<any>(null);
  const [matchingLoading, setMatchingLoading] = useState(false);

  // New Partner Workforce Shortage Request form
  const [reqForm, setReqForm] = useState({
    city: "Bengaluru",
    service_id: "elderly-care",
    required_skill: "elderly-companionship",
    shift_slot: "morning",
    needed_from: "",
    required_headcount: 2,
    target_organisation_id: "",
    description: "",
  });

  // Filters
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userStatusFilter, setUserStatusFilter] = useState("all");
  const [sahaSearch, setSahaSearch] = useState("");
  const [sahaStatusFilter, setSahaStatusFilter] = useState("all");
  const [partnerSearch, setPartnerSearch] = useState("");
  const [partnerStatusFilter, setPartnerStatusFilter] = useState("all");

  async function logAdminAction(action: string, targetId: string, description: string) {
    if (!supabase) return;
    try {
      await supabase.from("audit_logs").insert({
        log_id: `LOG-${Date.now().toString(36).toUpperCase()}`,
        action,
        actor_role: role || "admin",
        target_id: targetId,
        description,
      });
    } catch {
      // non-blocking
    }
  }

  async function loadAll() {
    if (!supabase) return;
    setRefreshing(true);
    const client = supabase;
    try {
      const [
        { data: p },
        { data: ur },
        { data: c },
        { data: b },
        { data: s },
        { data: sk },
        { data: loc },
        { data: o },
        { data: br },
        { data: wr },
        { data: ws },
        { data: dsc },
        { data: si },
        { data: pay },
        { data: inc },
        { data: svc },
        { data: a },
      ] = await Promise.all([
        client.from("profiles").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("user_roles").select("*").limit(300),
        client.from("customers").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("bookings").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("saha_profiles").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("saha_skills").select("*").order("updated_at", { ascending: false }).limit(200),
        client.from("saha_location_updates").select("*").order("recorded_at", { ascending: false }).limit(50),
        client.from("organisations").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("institutional_requests").select("*").order("created_at", { ascending: false }).limit(100),
        client.from("partner_workforce_requests").select("*").order("created_at", { ascending: false }).limit(50),
        client.from("partner_workforce_submissions").select("*").order("created_at", { ascending: false }).limit(100),
        client.from("v_demand_vs_capacity").select("*"),
        client.from("v_social_impact_metrics").select("*").maybeSingle(),
        client.from("payments").select("*").order("created_at", { ascending: false }).limit(200),
        client.from("incidents").select("*").order("created_at", { ascending: false }).limit(100),
        client.from("services").select("*").order("title"),
        client.from("audit_logs").select("*").order("timestamp", { ascending: false }).limit(100),
      ]);
      setProfiles(p || []);
      setUserRoles(ur || []);
      setCustomers(c || []);
      setBookings(b || []);
      setSahas(s || []);
      setSahaSkills(sk || []);
      setSahaLocations(loc || []);
      setOrgs(o || []);
      setBulkRequests(br || []);
      setWorkforceRequests(wr || []);
      setWorkforceSubmissions(ws || []);
      setDemandSupplyRows(dsc || []);
      setSocialImpact(si || null);
      setPayments(pay || []);
      setIncidents(inc || []);
      setServices(svc || []);
      setAuditLogs(a || []);
    } finally {
      setRefreshing(false);
    }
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
      setAdminEmail(user.email || "");
      await loadAll();
      setLoading(false);
    })();
  }, [navigate]);

  const rolesByProfileId = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const r of userRoles) {
      if (!map[r.profile_id]) map[r.profile_id] = [];
      map[r.profile_id].push(r.role_name);
    }
    return map;
  }, [userRoles]);

  const enrichedUsers = useMemo(() => {
    return profiles.map((p) => ({
      ...p,
      roles: rolesByProfileId[p.id] || ["customer"],
    }));
  }, [profiles, rolesByProfileId]);

  const analytics = useMemo(() => {
    const totalUsers = enrichedUsers.length;
    const activeUsers = enrichedUsers.filter((u) => u.account_status === "active").length;
    const suspendedUsers = enrichedUsers.filter((u) => u.account_status === "suspended" || u.account_status === "deactivated").length;

    const roleCounts: Record<string, number> = { customer: 0, saha_attendant: 0, partner: 0, admin: 0 };
    for (const u of enrichedUsers) {
      if (u.roles.some((r: string) => r === "customer")) roleCounts.customer++;
      if (u.roles.some((r: string) => r === "saha_attendant")) roleCounts.saha_attendant++;
      if (u.roles.some((r: string) => r.startsWith("partner"))) roleCounts.partner++;
      if (u.roles.some((r: string) => r.includes("admin") || r === "support_agent" || r === "verification_manager")) roleCounts.admin++;
    }

    const bookingsByCity: Record<string, number> = {};
    const bookingsByStatus: Record<string, number> = {};
    const bookingsByService: Record<string, number> = {};
    let totalBookingValue = 0;

    for (const b of bookings) {
      const city = b.city || "Unspecified";
      bookingsByCity[city] = (bookingsByCity[city] || 0) + 1;
      const st = b.booking_status || "pending";
      bookingsByStatus[st] = (bookingsByStatus[st] || 0) + 1;
      const svc = b.service_category || "General Care";
      bookingsByService[svc] = (bookingsByService[svc] || 0) + 1;
      totalBookingValue += Number(b.total_amount_inr || b.estimated_total || 0);
    }

    const paidRevenue = payments
      .filter((p) => p.status === "paid" || p.status === "captured" || p.status === "completed")
      .reduce((acc, p) => acc + Number(p.amount || p.amount_inr || 0), 0);

    const verifiedSahas = sahas.filter((s) => s.verification_status === "verified").length;
    const pendingSahas = sahas.filter((s) => s.verification_status === "pending" || !s.verification_status).length;
    const availableEligibleSahas = sahas.filter((s) => s.verification_status === "verified" && s.availability_status === "available" && s.account_status === "active").length;
    const verifiedOrgs = orgs.filter((o) => o.verification_status === "verified").length;
    const pendingOrgs = orgs.filter((o) => o.verification_status === "pending" || !o.verification_status).length;
    const unassignedBookings = bookings.filter(
      (b) => !b.assigned_attendant_id && b.booking_status !== "cancelled" && b.booking_status !== "rejected" && b.booking_status !== "completed"
    ).length;

    const topCity = Object.entries(bookingsByCity).sort((a, b) => b[1] - a[1])[0];
    const topService = Object.entries(bookingsByService).sort((a, b) => b[1] - a[1])[0];

    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      roleCounts,
      bookingsByCity: Object.entries(bookingsByCity).sort((a, b) => b[1] - a[1]),
      bookingsByStatus: Object.entries(bookingsByStatus).sort((a, b) => b[1] - a[1]),
      bookingsByService: Object.entries(bookingsByService).sort((a, b) => b[1] - a[1]),
      totalBookingValue,
      paidRevenue,
      verifiedSahas,
      pendingSahas,
      availableEligibleSahas,
      sahaVerificationRate: sahas.length ? Math.round((verifiedSahas / sahas.length) * 100) : 0,
      verifiedOrgs,
      pendingOrgs,
      unassignedBookings,
      topCity,
      topService,
    };
  }, [enrichedUsers, bookings, payments, sahas, orgs]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return enrichedUsers.filter((u) => {
      const matchQ =
        !q ||
        (u.full_name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q) ||
        (u.city || "").toLowerCase().includes(q);
      const matchRole = userRoleFilter === "all" || u.roles.includes(userRoleFilter);
      const matchStatus = userStatusFilter === "all" || u.account_status === userStatusFilter;
      return matchQ && matchRole && matchStatus;
    });
  }, [enrichedUsers, userSearch, userRoleFilter, userStatusFilter]);

  const filteredSahas = useMemo(() => {
    const q = sahaSearch.trim().toLowerCase();
    return sahas.filter((s) => {
      const matchQ =
        !q ||
        (s.full_name || "").toLowerCase().includes(q) ||
        (s.attendant_id || "").toLowerCase().includes(q) ||
        (s.city || "").toLowerCase().includes(q) ||
        (s.qualifications || "").toLowerCase().includes(q);
      const matchStatus = sahaStatusFilter === "all" || (s.verification_status || "pending") === sahaStatusFilter;
      return matchQ && matchStatus;
    });
  }, [sahas, sahaSearch, sahaStatusFilter]);

  const filteredOrgs = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    return orgs.filter((o) => {
      const matchQ =
        !q ||
        (o.name || "").toLowerCase().includes(q) ||
        (o.org_code || "").toLowerCase().includes(q) ||
        (o.category || "").toLowerCase().includes(q) ||
        (o.city || "").toLowerCase().includes(q);
      const matchStatus = partnerStatusFilter === "all" || (o.verification_status || "pending") === partnerStatusFilter;
      return matchQ && matchStatus;
    });
  }, [orgs, partnerSearch, partnerStatusFilter]);

  // Handlers
  async function handleRunRecommendations(bookingId: string) {
    if (!supabase) return;
    setMatchingBookingId(bookingId);
    setMatchingLoading(true);
    setMatchingResult(null);
    try {
      const { data, error } = await supabase.rpc("generate_saha_recommendations", {
        p_booking_id: bookingId,
        p_trigger_reason: "admin_command_centre",
      });
      if (error) setNotice(`Recommendation Error: ${error.message}`);
      else setMatchingResult(data);
    } finally {
      setMatchingLoading(false);
    }
  }

  async function handleCreateWorkforceRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const code = `PWR-${Date.now().toString(36).toUpperCase()}`;
    const { error } = await supabase.from("partner_workforce_requests").insert({
      request_code: code,
      city: reqForm.city,
      service_id: reqForm.service_id,
      required_skill: reqForm.required_skill,
      shift_slot: reqForm.shift_slot,
      needed_from: reqForm.needed_from || new Date().toISOString().slice(0, 10),
      required_headcount: Number(reqForm.required_headcount) || 1,
      target_organisation_id: reqForm.target_organisation_id || null,
      requires_clinical_qualification: reqForm.service_id === "nursing-services",
      description: reqForm.description || null,
      status: "open",
    });
    if (error) setNotice(`Error creating workforce request: ${error.message}`);
    else {
      await logAdminAction("workforce_request_created", code, `Dispatched ${reqForm.required_headcount} Saha request in ${reqForm.city}`);
      setNotice(`Workforce request ${code} sent to verified partner network.`);
      setReqForm({ city: "Bengaluru", service_id: "elderly-care", required_skill: "elderly-companionship", shift_slot: "morning", needed_from: "", required_headcount: 2, target_organisation_id: "", description: "" });
      await loadAll();
    }
  }

  async function handleSkillVerification(skillId: string, status: "verified" | "assessed" | "expired") {
    if (!supabase) return;
    const { error } = await supabase
      .from("saha_skills")
      .update({ verification_status: status, verified_at: status === "verified" ? new Date().toISOString() : null })
      .eq("id", skillId);
    if (error) setNotice(`Error updating skill: ${error.message}`);
    else {
      await logAdminAction("saha_skill_verified", skillId, `Marked Saha skill ${skillId} as ${status}`);
      setNotice(`Skill competency status updated to ${status}.`);
      await loadAll();
    }
  }

  async function handleSubmissionReview(subId: string, reviewStatus: "eligible" | "ineligible" | "selected" | "rejected") {
    if (!supabase) return;
    const { error } = await supabase
      .from("partner_workforce_submissions")
      .update({ review_status: reviewStatus })
      .eq("id", subId);
    if (!error) {
      await logAdminAction("partner_submission_reviewed", subId, `Marked candidate nomination ${reviewStatus}`);
      setNotice(`Partner nomination marked ${reviewStatus}.`);
      await loadAll();
    }
  }

  async function handleUserStatus(profileId: string, email: string, status: "active" | "suspended" | "deactivated") {
    if (!supabase) return;
    setNotice(null);
    const { error } = await supabase
      .from("profiles")
      .update({ account_status: status, updated_at: new Date().toISOString() })
      .eq("id", profileId);
    if (error) setNotice(`Error updating user: ${error.message}`);
    else {
      await logAdminAction("user_status_changed", profileId, `Set ${email} account_status to ${status}`);
      setNotice(`User ${email} marked as ${status}.`);
      await loadAll();
    }
  }

  async function handleAssignUserRole(profileId: string, email: string, newRole: string) {
    if (!supabase || !newRole) return;
    setNotice(null);
    const { error } = await supabase.from("user_roles").upsert(
      { profile_id: profileId, role_name: newRole },
      { onConflict: "profile_id,role_name" }
    );
    if (error) setNotice(`Error assigning role: ${error.message}`);
    else {
      await logAdminAction("user_role_assigned", profileId, `Granted role ${newRole} to ${email}`);
      setNotice(`Role "${newRole}" granted to ${email}.`);
      await loadAll();
    }
  }

  async function handleBookingStatus(bookingId: string, nextStatus: string) {
    if (!supabase) return;
    setNotice(null);
    const { error: rpcErr } = await supabase.rpc("transition_booking_status", {
      p_booking_id: bookingId,
      p_next_status: nextStatus,
    });
    if (!rpcErr) {
      setNotice(`Booking ${bookingId} updated to ${nextStatus}.`);
      await loadAll();
      return;
    }
    const { error } = await supabase
      .from("bookings")
      .update({ booking_status: nextStatus, updated_at: new Date().toISOString() })
      .eq("booking_id", bookingId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      await logAdminAction("booking_status_updated", bookingId, `Updated booking ${bookingId} to ${nextStatus}`);
      setNotice(`Booking ${bookingId} updated to ${nextStatus}.`);
      await loadAll();
    }
  }

  async function handleAssignSaha(bookingId: string, attendantOverride?: string) {
    const attendantId = attendantOverride || selectedSahaByBooking[bookingId];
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
      await logAdminAction("saha_assigned", bookingId, `Assigned Saha ${attendantId} to ${bookingId}`);
      setNotice(`Assigned ${attendantId} to ${bookingId} (${data?.assignment_id || "ok"}).`);
      setMatchingBookingId(null);
      await loadAll();
    }
  }

  async function handleSahaVerify(attendantId: string, status: "verified" | "rejected" | "suspended") {
    if (!supabase) return;
    const { error } = await supabase
      .from("saha_profiles")
      .update({ verification_status: status, updated_at: new Date().toISOString() })
      .eq("attendant_id", attendantId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      await logAdminAction("saha_verification_updated", attendantId, `Set Saha ${attendantId} to ${status}`);
      setNotice(`Saha ${attendantId} marked as ${status}.`);
      await loadAll();
    }
  }

  async function handlePartnerVerify(orgId: string, orgName: string, status: "verified" | "rejected" | "suspended") {
    if (!supabase) return;
    const { error } = await supabase
      .from("organisations")
      .update({ verification_status: status, updated_at: new Date().toISOString() })
      .eq("id", orgId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      await logAdminAction("partner_verification_updated", orgId, `Set partner ${orgName} to ${status}`);
      setNotice(`Partner "${orgName}" marked as ${status}.`);
      await loadAll();
    }
  }

  async function handleBulkRequestStatus(reqId: string, code: string, status: string) {
    if (!supabase) return;
    const { error } = await supabase
      .from("institutional_requests")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", reqId);
    if (error) setNotice(`Error: ${error.message}`);
    else {
      await logAdminAction("institutional_request_updated", code, `Set institutional request ${code} to ${status}`);
      setNotice(`Request ${code} updated to ${status}.`);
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
      await logAdminAction("incident_resolved", id, `Resolved incident ${id}`);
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
      await logAdminAction("service_status_updated", serviceId, `Set service ${serviceId} to ${operationalStatus}`);
      setNotice(`Service ${serviceId} status updated to ${operationalStatus}.`);
      await loadAll();
    }
  }

  function handleExportAnalyticsCsv() {
    const rows = [
      ["Metric", "Value"],
      ["Total Users (Profiles)", String(analytics.totalUsers)],
      ["Active Users", String(analytics.activeUsers)],
      ["Suspended Users", String(analytics.suspendedUsers)],
      ["Customers", String(customers.length)],
      ["Total Sahas", String(sahas.length)],
      ["Verified Sahas", String(analytics.verifiedSahas)],
      ["Available Eligible Sahas", String(analytics.availableEligibleSahas)],
      ["Partner Organisations", String(orgs.length)],
      ["Verified Partners", String(analytics.verifiedOrgs)],
      ["Total Bookings", String(bookings.length)],
      ["Unassigned Bookings", String(analytics.unassignedBookings)],
      ["Paid Revenue (INR)", String(analytics.paidRevenue)],
      ["Total Booking Value (INR)", String(analytics.totalBookingValue)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifesakhi-admin-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSignOut() {
    if (supabase) await supabase.auth.signOut();
    navigate("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2] text-sm text-[#5B6864]">
        Loading LifeSakhi | Admin Command Centre...
      </div>
    );
  }

  const verifiedSahas = sahas.filter((s) => s.verification_status === "verified");
  const openIncidents = incidents.filter((i) => i.status !== "resolved" && i.status !== "closed");

  const navItems: { id: AdminTab; label: string; icon: any; count: number }[] = [
    { id: "analytics", label: "Analytics & Impact", icon: BarChart3, count: analytics.totalUsers },
    { id: "demand-capacity", label: "Demand vs Supply", icon: Activity, count: demandSupplyRows.length },
    { id: "bookings", label: "Bookings & Match", icon: CalendarCheck, count: bookings.length },
    { id: "users", label: "User Management", icon: UserCog, count: enrichedUsers.length },
    { id: "saha", label: "Saha & Location", icon: Users, count: sahas.length },
    { id: "partners", label: "Partner Network", icon: Building2, count: orgs.length },
    { id: "incidents", label: "Incidents & SOS", icon: AlertTriangle, count: openIncidents.length },
    { id: "catalogue", label: "Service Catalogue", icon: Layers, count: services.length },
    { id: "audit", label: "Audit Logs", icon: FileSearch, count: auditLogs.length },
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1F2B28] flex flex-col">
      <header className="bg-[#1F2B28] text-[#FAF7F2] px-4 sm:px-8 py-3.5 border-b border-white/10 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-[#1F4E46] border border-emerald-400/30 grid place-items-center font-display font-bold text-lg">
              L
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <a href={ADMIN_APP_CONFIG.websiteUrl} className="font-display text-lg font-semibold hover:underline">
                  LifeSakhi <span className="text-stone-400 font-normal">|</span> Admin
                </a>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#D4A853]/20 text-[#D4A853]">
                  {role}
                </span>
              </div>
              <p className="text-[11px] text-stone-300">
                {adminEmail ? `${adminEmail} · ` : ""}Central Operations, Demand Intelligence &amp; Workforce Allocation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button onClick={loadAll} disabled={refreshing} className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3 py-2 rounded-full" title="Refresh live data">
              <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <a href={ADMIN_APP_CONFIG.websiteUrl} className="hidden md:inline-flex items-center gap-1 text-xs text-stone-300 hover:text-white px-2">
              Visit LifeSakhi <ExternalLink className="size-3.5" />
            </a>
            <button type="button" onClick={() => setPwModalOpen(true)} className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3 py-2 rounded-full" title="Change Password">
              <KeyRound className="size-3.5" />
              <span className="hidden sm:inline">Password</span>
            </button>
            <button onClick={handleSignOut} className="inline-flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3.5 py-2 rounded-full">
              <LogOut className="size-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <ChangePasswordModal open={pwModalOpen} onClose={() => setPwModalOpen(false)} />

      <div className="max-w-7xl w-full mx-auto flex-1 px-4 sm:px-8 py-6 grid lg:grid-cols-[248px_1fr] gap-6">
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
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${active ? "bg-white/20 text-white" : "bg-[#EDE0D4] text-[#1F2B28]"}`}>
                    {item.count}
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="hidden lg:block card-soft p-4 bg-[#E8F1EE]/60 border-[#1F4E46]/15 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F4E46]">
              <ShieldCheck className="size-4" /> Recommendation &amp; Scope Guard
            </div>
            <p className="text-[11px] text-[#4A5A55]">
              Clinical nursing bookings strictly exclude unverified/non-nurse Sahas and enforce single-booking slot locks.
            </p>
          </div>
        </aside>

        <main className="space-y-6 min-w-0">
          {notice && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 font-medium flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button onClick={() => setNotice(null)} className="text-amber-700 hover:underline font-semibold">Dismiss</button>
            </div>
          )}

          {/* Top 6 KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
            <button onClick={() => setTab("users")} className="card-soft p-4 text-left hover:border-[#1F4E46]/40">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><UserCog className="size-3.5 text-[#1F4E46]" /> Total Users</div>
              <div className="font-display text-2xl font-semibold mt-1">{analytics.totalUsers}</div>
              <div className="text-[10px] text-emerald-700 font-medium mt-0.5">{analytics.activeUsers} active</div>
            </button>
            <button onClick={() => setTab("bookings")} className="card-soft p-4 text-left hover:border-[#1F4E46]/40">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><CalendarCheck className="size-3.5 text-[#1F4E46]" /> Bookings</div>
              <div className="font-display text-2xl font-semibold mt-1">{bookings.length}</div>
              <div className="text-[10px] text-[#5B6864] mt-0.5">{analytics.unassignedBookings} unassigned</div>
            </button>
            <button onClick={() => setTab("saha")} className="card-soft p-4 text-left hover:border-[#1F4E46]/40">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><Users className="size-3.5 text-[#1F4E46]" /> Eligible Sahas</div>
              <div className="font-display text-2xl font-semibold mt-1">{analytics.availableEligibleSahas}<span className="text-xs font-sans text-[#6B7773]">/{sahas.length}</span></div>
              <div className="text-[10px] text-amber-700 mt-0.5">{analytics.verifiedSahas} verified</div>
            </button>
            <button onClick={() => setTab("partners")} className="card-soft p-4 text-left hover:border-[#1F4E46]/40">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><Building2 className="size-3.5 text-[#5B3758]" /> Partners</div>
              <div className="font-display text-2xl font-semibold mt-1">{analytics.verifiedOrgs}<span className="text-xs font-sans text-[#6B7773]">/{orgs.length}</span></div>
              <div className="text-[10px] text-[#5B6864] mt-0.5">{workforceRequests.length} reqs</div>
            </button>
            <div className="card-soft p-4">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><IndianRupee className="size-3.5 text-[#C46A4E]" /> Revenue</div>
              <div className="font-display text-2xl font-semibold mt-1">₹{(analytics.paidRevenue || analytics.totalBookingValue).toLocaleString("en-IN")}</div>
              <div className="text-[10px] text-[#5B6864] mt-0.5">{payments.length} txns</div>
            </div>
            <button onClick={() => setTab("incidents")} className="card-soft p-4 text-left hover:border-[#C46A4E]/40">
              <div className="text-[11px] text-[#5B6864] flex items-center gap-1.5"><AlertTriangle className="size-3.5 text-[#C46A4E]" /> Open SOS</div>
              <div className="font-display text-2xl font-semibold mt-1 text-[#C46A4E]">{openIncidents.length}</div>
              <div className="text-[10px] text-[#5B6864] mt-0.5">{incidents.length} logged</div>
            </button>
          </div>

          {/* ─── TAB 1: ANALYTICS & SOCIAL IMPACT ──────────────────────────────── */}
          {tab === "analytics" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold">Ecosystem Analytics &amp; Social Impact</h2>
                  <p className="text-xs text-[#5B6864]">Live telemetry derived strictly from Supabase operational records.</p>
                </div>
                <button onClick={handleExportAnalyticsCsv} className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] text-white px-4 py-2 text-xs font-semibold hover:bg-[#163a34]">
                  <Download className="size-3.5" /> Export CSV Report
                </button>
              </div>

              {/* Social Impact Row (from v_social_impact_metrics) */}
              <div className="card-soft p-6 border-[#1F4E46]/25 bg-[#E8F1EE]/30 space-y-3">
                <h3 className="font-display text-lg font-semibold text-[#1F4E46]">Women Livelihood &amp; Social Impact (Verified Records)</h3>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D9]"><div className="text-[#5B6864]">Women Registered</div><div className="font-display text-2xl font-semibold mt-0.5">{socialImpact?.women_registered ?? sahas.length}</div></div>
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D9]"><div className="text-[#5B6864]">Women Verified</div><div className="font-display text-2xl font-semibold mt-0.5">{socialImpact?.women_verified ?? analytics.verifiedSahas}</div></div>
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D9]"><div className="text-[#5B6864]">Opportunities Offered</div><div className="font-display text-2xl font-semibold mt-0.5">{socialImpact?.opportunities_offered ?? 0}</div></div>
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D9]"><div className="text-[#5B6864]">Assignments Completed</div><div className="font-display text-2xl font-semibold mt-0.5">{socialImpact?.paid_assignments_completed ?? 0}</div></div>
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E8E2D9]"><div className="text-[#5B6864]">Income Paid (INR)</div><div className="font-display text-2xl font-semibold mt-0.5">₹{Number(socialImpact?.total_saha_income_paid_inr || 0).toLocaleString("en-IN")}</div></div>
                </div>
              </div>

              {/* Operational Insight Cards */}
              <div className="grid md:grid-cols-3 gap-4">
                <div className="card-soft p-5 border-[#1F4E46]/20 bg-[#E8F1EE]/40 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F4E46]"><Sparkles className="size-4" /> Workforce Readiness</div>
                  <p className="text-2xl font-display font-semibold">{analytics.sahaVerificationRate}% Verified</p>
                  <p className="text-xs text-[#4A5A55]">{analytics.availableEligibleSahas} currently marked Available &amp; Eligible for immediate duty.</p>
                </div>
                <div className="card-soft p-5 border-[#5B3758]/20 bg-[#5B3758]/5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#5B3758]"><TrendingUp className="size-4" /> Regional Demand Leader</div>
                  <p className="text-2xl font-display font-semibold">{analytics.topCity ? `${analytics.topCity[0]} (${analytics.topCity[1]})` : "Ready for Bookings"}</p>
                  <p className="text-xs text-[#4A5A55]">{analytics.topService ? `Top service: ${analytics.topService[0]}` : "Live rankings update with bookings."}</p>
                </div>
                <div className="card-soft p-5 border-[#C46A4E]/25 bg-[#C46A4E]/5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#C46A4E]"><AlertTriangle className="size-4" /> Action Queue</div>
                  <p className="text-2xl font-display font-semibold">{analytics.unassignedBookings + analytics.pendingSahas + analytics.pendingOrgs} Items</p>
                  <p className="text-xs text-[#4A5A55]">{analytics.unassignedBookings} unassigned bookings · {analytics.pendingSahas} pending Sahas · {analytics.pendingOrgs} pending partners.</p>
                </div>
              </div>

              {/* Role & City Distributions */}
              <div className="grid md:grid-cols-2 gap-6">
                <div className="card-soft p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold">User Breakdown by Role ({analytics.totalUsers})</h3>
                  <div className="space-y-3">
                    {[
                      { label: "Customers / Families", count: analytics.roleCounts.customer, color: "bg-[#C46A4E]" },
                      { label: "Saha Attendants", count: analytics.roleCounts.saha_attendant, color: "bg-[#1F4E46]" },
                      { label: "Partner Organisations", count: analytics.roleCounts.partner, color: "bg-[#5B3758]" },
                      { label: "Admin & Verification Staff", count: analytics.roleCounts.admin, color: "bg-[#D4A853]" },
                    ].map((row) => {
                      const pct = analytics.totalUsers ? Math.round((row.count / analytics.totalUsers) * 100) : 0;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium">{row.label}</span>
                            <span className="font-semibold text-[#5B6864]">{row.count} ({pct}%)</span>
                          </div>
                          <div className="h-2.5 rounded-full bg-[#F2ECE4] overflow-hidden">
                            <div className={`h-full rounded-full ${row.color}`} style={{ width: `${Math.max(pct, row.count > 0 ? 6 : 0)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="card-soft p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold">Demand by Service &amp; City</h3>
                  {analytics.bookingsByCity.length === 0 ? (
                    <p className="text-xs text-[#5B6864] py-4">No bookings recorded yet. Use Customer App to submit a test booking.</p>
                  ) : (
                    <div className="space-y-3">
                      {analytics.bookingsByCity.map(([city, count]) => (
                        <div key={city} className="flex justify-between text-xs border-b border-[#F2ECE4] pb-2">
                          <span className="font-medium">{city}</span>
                          <span className="font-bold text-[#1F4E46]">{count} booking(s)</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ─── TAB 2: DEMAND VS AVAILABILITY INTELLIGENCE ────────────────────── */}
          {tab === "demand-capacity" && (
            <div className="space-y-6">
              <section className="card-soft p-6 space-y-4 overflow-x-auto">
                <div>
                  <h2 className="font-display text-2xl font-semibold">Demand vs. Eligible Supply Intelligence</h2>
                  <p className="text-xs text-[#5B6864]">
                    Separates Registered Sahas from Eligible Available Slots across Direct LifeSakhi Capacity + Verified Partner Capacity.
                  </p>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]">
                    <tr>
                      <th className="py-2.5 pr-3">City</th>
                      <th className="pr-3">Required Slots</th>
                      <th className="pr-3">Confirmed / Pending</th>
                      <th className="pr-3">Direct Eligible</th>
                      <th className="pr-3">Partner Eligible</th>
                      <th className="pr-3">Combined</th>
                      <th className="pr-3">Shortfall</th>
                      <th>Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {demandSupplyRows.map((r) => (
                      <tr key={r.city} className="border-b border-[#F2ECE4]">
                        <td className="py-3 pr-3 font-semibold text-[#1F4E46]">{r.city}</td>
                        <td className="pr-3 font-bold">{r.required_slots}</td>
                        <td className="pr-3">{r.confirmed_demand} / {r.pending_demand}</td>
                        <td className="pr-3">{r.direct_eligible_slots}</td>
                        <td className="pr-3">{r.partner_eligible_slots}</td>
                        <td className="pr-3 font-semibold">{r.combined_eligible_slots}</td>
                        <td className="pr-3 font-bold text-[#C46A4E]">{r.shortfall_slots}</td>
                        <td>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            Number(r.coverage_percent) >= 85 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                          }`}>
                            {r.coverage_percent}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <div className="grid lg:grid-cols-2 gap-6">
                {/* Dispatch Workforce Request to Partner Network */}
                <section className="card-soft p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                    <Send className="size-4 text-[#C46A4E]" /> Dispatch Partner Workforce Request
                  </h3>
                  <form onSubmit={handleCreateWorkforceRequest} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      <select value={reqForm.city} onChange={(e) => setReqForm({ ...reqForm, city: e.target.value })} className="h-10 rounded-xl border border-[#D8CFC4] px-3 bg-white">
                        <option>Bengaluru</option><option>Chennai</option><option>Hyderabad</option><option>Coimbatore</option>
                      </select>
                      <select value={reqForm.shift_slot} onChange={(e) => setReqForm({ ...reqForm, shift_slot: e.target.value })} className="h-10 rounded-xl border border-[#D8CFC4] px-3 bg-white">
                        <option value="morning">Morning Shift</option><option value="evening">Evening Shift</option><option value="night">Night Shift</option><option value="full_day_24h">24h Live-In</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select value={reqForm.service_id} onChange={(e) => setReqForm({ ...reqForm, service_id: e.target.value })} className="h-10 rounded-xl border border-[#D8CFC4] px-3 bg-white">
                        {(services.length > 0 ? services : [{ service_id: "elderly-care", title: "Elderly Care" }]).map((s) => (
                          <option key={s.service_id} value={s.service_id}>{s.title}</option>
                        ))}
                      </select>
                      <input type="number" min={1} value={reqForm.required_headcount} onChange={(e) => setReqForm({ ...reqForm, required_headcount: Number(e.target.value) })} placeholder="Headcount" className="h-10 rounded-xl border border-[#D8CFC4] px-3" />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input type="date" value={reqForm.needed_from} onChange={(e) => setReqForm({ ...reqForm, needed_from: e.target.value })} className="h-10 rounded-xl border border-[#D8CFC4] px-3" />
                      <select value={reqForm.target_organisation_id} onChange={(e) => setReqForm({ ...reqForm, target_organisation_id: e.target.value })} className="h-10 rounded-xl border border-[#D8CFC4] px-3 bg-white">
                        <option value="">Broadcast to All Verified Partners</option>
                        {orgs.filter((o) => o.verification_status === "verified").map((o) => (
                          <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                      </select>
                    </div>
                    <textarea rows={2} value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} placeholder="Specific requirements, language preferences, ward details..." className="w-full rounded-xl border border-[#D8CFC4] p-3" />
                    <button type="submit" className="w-full h-10 rounded-full bg-[#1F4E46] text-white font-semibold">
                      Send Request to Partner Network
                    </button>
                  </form>
                </section>

                {/* Partner Candidate Submissions Review */}
                <section className="card-soft p-6 space-y-4">
                  <h3 className="font-display text-lg font-semibold">Partner Candidate Proposals ({workforceSubmissions.length})</h3>
                  {workforceSubmissions.length === 0 ? (
                    <p className="text-xs text-[#5B6864]">Partner candidate nominations responding to your workforce requests appear here.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {workforceSubmissions.map((sub) => (
                        <div key={sub.id} className="p-3 rounded-xl bg-[#FAF7F2] border border-[#EDE0D4] flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-[#1F4E46]">{sub.attendant_id}</div>
                            <div className="text-[11px] text-[#5B6864] capitalize">Status: {sub.review_status}</div>
                          </div>
                          <div className="space-x-1.5">
                            <button onClick={() => handleSubmissionReview(sub.id, "eligible")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Mark Eligible</button>
                            <button onClick={() => handleSubmissionReview(sub.id, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ─── TAB 3: BOOKINGS & EXPLAINABLE RECOMMENDATION ENGINE ──────────── */}
          {tab === "bookings" && (
            <div className="space-y-6">
              <section className="card-soft p-6 overflow-x-auto space-y-4">
                <h2 className="font-display text-xl font-semibold">Bookings &amp; Explainable Saha Allocation ({bookings.length})</h2>
                {bookings.length === 0 ? (
                  <p className="text-xs text-[#5B6864]">No booking records yet. Bookings submitted from the Customer App appear here immediately.</p>
                ) : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]">
                      <tr><th className="py-2.5 pr-3">ID</th><th className="pr-3">Customer</th><th className="pr-3">Service</th><th className="pr-3">Date</th><th className="pr-3">Status</th><th className="pr-3">Allocate</th><th>Actions</th></tr>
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
                              <button onClick={() => handleRunRecommendations(b.booking_id)} className="px-2.5 h-8 rounded-lg bg-[#C46A4E] text-white font-semibold whitespace-nowrap">
                                Recommend Sahas
                              </button>
                              <select
                                value={selectedSahaByBooking[b.booking_id] || b.assigned_attendant_id || ""}
                                onChange={(e) => setSelectedSahaByBooking((prev) => ({ ...prev, [b.booking_id]: e.target.value }))}
                                className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs"
                              >
                                <option value="">Quick pick...</option>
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
              </section>

              {matchingBookingId && (
                <section className="card-soft p-6 space-y-4 border-[#1F4E46]/30">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#C46A4E]">Recommendation Engine · {matchingResult?.algorithm_version || "v1.0"}</span>
                      <h3 className="font-display text-lg font-semibold">Saha Eligibility &amp; Ranking for {matchingBookingId}</h3>
                    </div>
                    <button onClick={() => setMatchingBookingId(null)} className="text-xs text-[#5B6864] hover:underline">Close</button>
                  </div>
                  {matchingLoading ? (
                    <p className="text-xs text-[#5B6864]">Running mandatory eligibility filtering &amp; weighted scoring...</p>
                  ) : matchingResult && (
                    <div className="space-y-3 text-xs">
                      <p className="text-[#5B6864]">
                        Eligible Candidates: <strong className="text-[#1F4E46]">{matchingResult.eligible_count}</strong> · Excluded by Mandatory Checks: <strong>{matchingResult.excluded_count ?? 0}</strong>
                      </p>
                      <div className="grid md:grid-cols-2 gap-3">
                        {(matchingResult.candidates || []).map((c: any) => (
                          <div key={c.attendant_id} className={`rounded-2xl border p-4 space-y-2 ${c.is_eligible ? "border-[#1F4E46]/35 bg-[#E8F1EE]/30" : "border-red-200 bg-red-50/40"}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm">{c.full_name} ({c.attendant_id})</span>
                              {c.is_eligible ? (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#1F4E46] text-white text-[10px] font-bold">
                                  Rank #{c.rank_position} · Score {c.total_score}/100
                                </span>
                              ) : (
                                <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">Excluded</span>
                              )}
                            </div>
                            <p className="text-[#5B6864]">{c.city} · {c.qualifications || "General Care"}</p>
                            {c.is_eligible ? (
                              <div className="space-y-2">
                                <p className="text-[11px] text-[#1F4E46]">{c.explanation}</p>
                                <button onClick={() => handleAssignSaha(matchingBookingId, c.attendant_id)} className="rounded-full bg-[#1F4E46] text-white px-4 py-1.5 text-[11px] font-semibold">
                                  Allocate Recommended Saha
                                </button>
                              </div>
                            ) : (
                              <p className="text-[11px] text-red-700 font-medium">
                                Disqualification: {(c.exclusion_reasons || []).join("; ")}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* ─── TAB 4: USER MANAGEMENT ────────────────────────────────────────── */}
          {tab === "users" && (
            <section className="card-soft p-6 space-y-4 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold">User Management ({filteredUsers.length} / {enrichedUsers.length})</h2>
                  <p className="text-xs text-[#5B6864]">Manage account statuses, inspect roles, and grant permissions across all LifeSakhi users.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="size-3.5 text-[#6B7773] absolute left-3 top-2.5" />
                    <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name, email, city..." className="h-8 pl-8 pr-3 rounded-lg border border-[#D8CFC4] text-xs bg-white" />
                  </div>
                  <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs bg-white">
                    <option value="all">All Roles</option>
                    <option value="customer">Customer</option>
                    <option value="saha_attendant">Saha Attendant</option>
                    <option value="partner_admin">Partner Admin</option>
                    <option value="verification_manager">Verification Manager</option>
                    <option value="operations_admin">Operations Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <select value={userStatusFilter} onChange={(e) => setUserStatusFilter(e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs bg-white">
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="suspended">Suspended</option>
                    <option value="deactivated">Deactivated</option>
                  </select>
                </div>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#E8E2D9] text-[#5B6864]">
                  <tr><th className="py-2.5 pr-3">Name &amp; Email</th><th className="pr-3">City / Phone</th><th className="pr-3">Roles</th><th className="pr-3">Status</th><th className="pr-3">Grant Role</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="border-b border-[#F2ECE4]">
                      <td className="py-3 pr-3"><div className="font-semibold">{u.full_name}</div><div className="text-[11px] text-[#5B6864]">{u.email}</div></td>
                      <td className="pr-3"><div>{u.city || "—"}</div><div className="text-[11px] text-[#5B6864]">{u.phone || "—"}</div></td>
                      <td className="pr-3"><div className="flex flex-wrap gap-1">{u.roles.map((r: string) => <span key={r} className="px-2 py-0.5 rounded-full bg-[#E8F1EE] text-[#1F4E46] text-[10px] font-bold">{r}</span>)}</div></td>
                      <td className="pr-3"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${u.account_status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{u.account_status}</span></td>
                      <td className="pr-3">
                        <select defaultValue="" onChange={(e) => { if (e.target.value) { handleAssignUserRole(u.id, u.email, e.target.value); e.target.value = ""; } }} className="h-7 rounded-lg border border-[#D8CFC4] px-2 text-[11px] bg-white">
                          <option value="">+ Add role...</option>
                          <option value="customer">customer</option>
                          <option value="saha_attendant">saha_attendant</option>
                          <option value="partner_admin">partner_admin</option>
                          <option value="verification_manager">verification_manager</option>
                          <option value="operations_admin">operations_admin</option>
                          <option value="finance_admin">finance_admin</option>
                          <option value="support_agent">support_agent</option>
                        </select>
                      </td>
                      <td>
                        <div className="flex gap-1.5">
                          {u.account_status !== "active" && <button onClick={() => handleUserStatus(u.id, u.email, "active")} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold"><CheckCircle2 className="size-3" /> Activate</button>}
                          {u.account_status !== "suspended" && <button onClick={() => handleUserStatus(u.id, u.email, "suspended")} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold"><Ban className="size-3" /> Suspend</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ─── TAB 5: SAHA WORKFORCE, SKILL VERIFICATION & LOCATION INTELLIGENCE ─ */}
          {tab === "saha" && (
            <div className="space-y-6">
              <section className="card-soft p-6 space-y-4 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold">Saha Workforce Management ({filteredSahas.length} / {sahas.length})</h2>
                    <p className="text-xs text-[#5B6864]">Unified registry of direct &amp; partner-affiliated Sahas.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="size-3.5 text-[#6B7773] absolute left-3 top-2.5" />
                      <input value={sahaSearch} onChange={(e) => setSahaSearch(e.target.value)} placeholder="Search Saha name, ID, city..." className="h-8 pl-8 pr-3 rounded-lg border border-[#D8CFC4] text-xs bg-white" />
                    </div>
                    <select value={sahaStatusFilter} onChange={(e) => setSahaStatusFilter(e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs bg-white">
                      <option value="all">All Statuses</option><option value="verified">Verified</option><option value="pending">Pending</option><option value="rejected">Rejected</option><option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2.5 pr-3">ID</th><th className="pr-3">Name</th><th className="pr-3">City / Source</th><th className="pr-3">Availability</th><th className="pr-3">Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {filteredSahas.map((s) => (
                      <tr key={s.attendant_id} className="border-b border-[#F2ECE4]">
                        <td className="py-3 pr-3 font-mono text-[#1F4E46]">{s.attendant_id}</td>
                        <td className="pr-3 font-medium">{s.full_name} <div className="text-[11px] text-[#5B6864]">{s.qualifications || "—"}</div></td>
                        <td className="pr-3">{s.city || "—"} · {s.work_source || "direct"}</td>
                        <td className="pr-3 capitalize">{(s.availability_status || "unavailable").replace(/_/g, " ")}</td>
                        <td className="pr-3 capitalize font-semibold">{s.verification_status || "pending"}</td>
                        <td className="space-x-1.5 whitespace-nowrap">
                          <button onClick={() => handleSahaVerify(s.attendant_id, "verified")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Approve</button>
                          <button onClick={() => handleSahaVerify(s.attendant_id, "suspended")} className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">Suspend</button>
                          <button onClick={() => handleSahaVerify(s.attendant_id, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <div className="grid lg:grid-cols-2 gap-6">
                <section className="card-soft p-6 space-y-3 overflow-x-auto">
                  <h3 className="font-display text-lg font-semibold">Skill &amp; Competency Verification ({sahaSkills.length})</h3>
                  {sahaSkills.length === 0 ? <p className="text-xs text-[#5B6864]">No individual Saha skills declared yet.</p> : (
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Saha ID</th><th>Skill</th><th>Status</th><th>Verify</th></tr></thead>
                      <tbody>
                        {sahaSkills.map((sk) => (
                          <tr key={sk.id} className="border-b border-[#F2ECE4]">
                            <td className="py-2 font-mono text-[#1F4E46]">{sk.attendant_id}</td><td>{sk.skill_name}</td><td className="capitalize font-semibold">{sk.verification_status}</td>
                            <td className="space-x-1">
                              <button onClick={() => handleSkillVerification(sk.id, "verified")} className="px-2 py-0.5 rounded bg-[#E8F1EE] text-[#1F4E46] font-semibold">Verify</button>
                              <button onClick={() => handleSkillVerification(sk.id, "expired")} className="px-2 py-0.5 rounded bg-red-50 text-red-700 font-semibold">Expire</button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>

                <section className="card-soft p-6 space-y-3">
                  <h3 className="font-display text-lg font-semibold flex items-center gap-1.5">
                    <MapPin className="size-4 text-[#C46A4E]" /> Consented Location Intelligence ({sahaLocations.length})
                  </h3>
                  <p className="text-[11px] text-[#5B6864]">Shows only Sahas with active opt-in consent during availability checks or active duties.</p>
                  {sahaLocations.length === 0 ? (
                    <p className="text-xs text-[#5B6864]">No opted-in GPS updates recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {sahaLocations.slice(0, 8).map((l) => (
                        <div key={l.id} className="p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EDE0D4] flex justify-between">
                          <span><strong>{l.attendant_id}</strong> ({l.context})</span>
                          <span className="font-mono text-[#1F4E46]">{Number(l.latitude).toFixed(4)}, {Number(l.longitude).toFixed(4)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ─── TAB 6: PARTNER MANAGEMENT ─────────────────────────────────────── */}
          {tab === "partners" && (
            <section className="card-soft p-6 space-y-6 overflow-x-auto">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-semibold">Partner Organisations ({filteredOrgs.length} / {orgs.length})</h2>
                    <p className="text-xs text-[#5B6864]">Verify hospitals, NGOs, SHGs, and training institutions.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="size-3.5 text-[#6B7773] absolute left-3 top-2.5" />
                      <input value={partnerSearch} onChange={(e) => setPartnerSearch(e.target.value)} placeholder="Search partner, code, city..." className="h-8 pl-8 pr-3 rounded-lg border border-[#D8CFC4] text-xs bg-white" />
                    </div>
                    <select value={partnerStatusFilter} onChange={(e) => setPartnerStatusFilter(e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs bg-white">
                      <option value="all">All Statuses</option><option value="verified">Verified</option><option value="pending">Pending</option><option value="rejected">Rejected</option><option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2 pr-3">Code</th><th className="pr-3">Name</th><th className="pr-3">Category</th><th className="pr-3">City</th><th className="pr-3">Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {filteredOrgs.map((o) => (
                      <tr key={o.id} className="border-b border-[#F2ECE4]">
                        <td className="py-3 pr-3 font-mono text-[#1F4E46]">{o.org_code}</td><td className="pr-3 font-medium">{o.name}</td><td className="pr-3 uppercase">{o.category}</td><td className="pr-3">{o.city || "—"}</td>
                        <td className="pr-3 capitalize font-semibold">{o.verification_status || "pending"}</td>
                        <td className="space-x-1.5 whitespace-nowrap">
                          <button onClick={() => handlePartnerVerify(o.id, o.name, "verified")} className="px-2.5 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Verify</button>
                          <button onClick={() => handlePartnerVerify(o.id, o.name, "suspended")} className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold">Suspend</button>
                          <button onClick={() => handlePartnerVerify(o.id, o.name, "rejected")} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold">Reject</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-4 border-t border-[#E8E2D9]">
                <h3 className="font-display text-lg font-semibold mb-3">Institutional &amp; SHG Requests ({bulkRequests.length})</h3>
                {bulkRequests.length === 0 ? <p className="text-xs text-[#5B6864]">No institutional requests submitted yet.</p> : (
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Code</th><th>Type</th><th>Service</th><th>City</th><th>Headcount</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {bulkRequests.map((r) => (
                        <tr key={r.id} className="border-b border-[#F2ECE4]">
                          <td className="py-2.5 font-mono">{r.request_code}</td><td>{r.request_type}</td><td>{r.service_category}</td><td>{r.city}</td><td>{r.headcount}</td><td className="capitalize font-semibold">{r.status}</td>
                          <td className="space-x-1.5 whitespace-nowrap">
                            <button onClick={() => handleBulkRequestStatus(r.id, r.request_code, "approved")} className="px-2 py-1 rounded-lg bg-[#E8F1EE] text-[#1F4E46] font-semibold">Approve</button>
                            <button onClick={() => handleBulkRequestStatus(r.id, r.request_code, "rejected")} className="px-2 py-1 rounded-lg bg-red-50 text-red-700 font-semibold"><XCircle className="size-3 inline mr-0.5" /> Reject</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {/* ─── TAB 7: INCIDENTS & SOS ────────────────────────────────────────── */}
          {tab === "incidents" && (
            <section className="card-soft p-6 overflow-x-auto space-y-4">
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
            </section>
          )}

          {/* ─── TAB 8: SERVICE CATALOGUE ──────────────────────────────────────── */}
          {tab === "catalogue" && (
            <section className="card-soft p-6 overflow-x-auto space-y-4">
              <h2 className="font-display text-xl font-semibold">Authoritative Central Service Catalogue ({services.length})</h2>
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">ID</th><th>Title</th><th>Rate</th><th>Clinical?</th><th>Operational Status</th></tr></thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.service_id} className="border-b border-[#F2ECE4]">
                      <td className="py-2.5 font-mono text-[#1F4E46]">{s.service_id}</td><td className="font-medium">{s.title}</td>
                      <td>{s.starting_price_inr ? `₹${s.starting_price_inr}/${s.pricing_unit}` : "Enquiry"}</td>
                      <td>{s.requires_clinical_review ? "Yes (Nurse)" : "No"}</td>
                      <td>
                        <select value={s.operational_status} onChange={(e) => handleServiceStatus(s.service_id, e.target.value)} className="h-8 rounded-lg border border-[#D8CFC4] px-2 text-xs">
                          <option value="operational">operational</option><option value="enquiry_only">enquiry_only</option><option value="coming_soon">coming_soon</option><option value="temporarily_unavailable">temporarily_unavailable</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* ─── TAB 9: AUDIT LOGS ─────────────────────────────────────────────── */}
          {tab === "audit" && (
            <section className="card-soft p-6 overflow-x-auto space-y-4">
              <h2 className="font-display text-xl font-semibold">System Audit Logs ({auditLogs.length})</h2>
              {auditLogs.length === 0 ? <p className="text-xs text-[#5B6864]">No audit entries logged yet.</p> : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[#E8E2D9] text-[#5B6864]"><tr><th className="py-2">Action</th><th>Role</th><th>Target</th><th>Description</th></tr></thead>
                  <tbody>{auditLogs.map((l) => <tr key={l.log_id} className="border-b border-[#F2ECE4]"><td className="py-2.5 font-mono text-[#1F4E46]">{l.action}</td><td>{l.actor_role}</td><td>{l.target_id}</td><td>{l.description}</td></tr>)}</tbody>
                </table>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
