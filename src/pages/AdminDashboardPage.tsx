import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  CreditCard,
  Eye,
  EyeOff,
  FileCheck2,
  FileSpreadsheet,
  Filter,
  Gift,
  Globe,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { ADMIN_APP_CONFIG, supabase } from "../lib/supabase";
import { isAuthorizedAdminRole } from "./LoginPage";
import { canAccessAdminSection, type AdminNavId } from "../lib/adminPermissions";
import { computeFilteredAdminAnalytics, type GlobalBiFilters } from "../lib/adminAnalytics";
import { computeMarketplaceIntelligence } from "../lib/marketplaceMetrics";
import { AdminDashboardSkeleton, AdminStatusBadge } from "../components/admin/AdminUi";
import { ExecutiveOverviewModule } from "../components/admin/ExecutiveOverviewModule";
import { OperationsAndBookingsModule } from "../components/admin/OperationsAndBookingsModule";
import {
  CustomersCrmModule,
  PartnersAndDemandModule,
  WorkforceAndAttendanceModule,
} from "../components/admin/CustomersWorkforcePartnersModules";
import {
  AdministrationModule,
  FinanceModule,
  QualityAndSafetyModule,
} from "../components/admin/FinanceQualityAndConfigModules";
import {
  AnalyticsBiSuiteModule,
  ReportsAndExportModule,
} from "../components/admin/AnalyticsAndReportsModule";
import {
  AdminFeedbackManagementModule,
  AdminRewardsReferralsEngagementModule,
  AdminVouchersCampaignsModule,
} from "../components/admin/EngagementCommandModules";
import { AdminCustomerKycModule } from "../components/admin/AdminCustomerKycModule";
import { MarketplaceIntelligenceModule } from "../components/admin/MarketplaceIntelligenceModule";
import { MatchingAndWorkforceIntelligence } from "../components/admin/MatchingAndWorkforceIntelligence";
import { DecisionEngineModule } from "../components/admin/DecisionEngineModule";

interface NavGroup {
  groupLabel: string;
  items: Array<{ id: AdminNavId; label: string; icon: any }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: "Dashboard",
    items: [
      { id: "overview", label: "Executive Overview", icon: LayoutDashboard },
      { id: "action_centre", label: "Action Centre", icon: ListChecks },
      { id: "decision_engine", label: "Predictive Decision Engine", icon: Sparkles },
    ],
  },
  {
    groupLabel: "Marketplace Intelligence",
    items: [
      { id: "marketplace_demand", label: "Demand & Time-Series", icon: TrendingUp },
      { id: "marketplace_supply", label: "Supply & Eligibility", icon: Users },
      { id: "marketplace_forecast", label: "Demand vs Supply Forecast", icon: BarChart3 },
      { id: "marketplace_geo", label: "Geospatial Hub Map", icon: Compass },
      { id: "marketplace_anomalies", label: "Anomaly Detection", icon: ShieldAlert },
    ],
  },
  {
    groupLabel: "Operations & Matching",
    items: [
      { id: "bookings", label: "All Bookings", icon: CalendarClock },
      { id: "allocation", label: "Booking Allocation", icon: UserCheck },
      { id: "matching_intel", label: "Match & Fairness BI", icon: Sparkles },
      { id: "live_services", label: "Live Services", icon: Activity },
    ],
  },
  {
    groupLabel: "Customers & Engagement",
    items: [
      { id: "customers", label: "CRM & Customer 360°", icon: Users },
      { id: "customer_kyc", label: "Customer KYC", icon: FileCheck2 },
      { id: "feedback_centre", label: "Feedback Management", icon: MessageSquareHeart },
      { id: "vouchers", label: "Voucher Campaigns", icon: Ticket },
      { id: "engagement", label: "Rewards, Referrals & Insights", icon: Gift },
    ],
  },
  {
    groupLabel: "Workforce",
    items: [
      { id: "workforce", label: "Saha Registry & KYC", icon: ShieldCheck },
      { id: "attendance", label: "Attendance & Locations", icon: ClipboardList },
    ],
  },
  {
    groupLabel: "Partners",
    items: [
      { id: "partners", label: "Partner Network", icon: Building2 },
      { id: "demand_supply", label: "Demand vs Supply", icon: TrendingUp },
    ],
  },
  {
    groupLabel: "Finance & Safety",
    items: [
      { id: "finance", label: "Finance & Settlements", icon: CreditCard },
      { id: "quality_safety", label: "Quality & Safety", icon: ShieldAlert },
    ],
  },
  {
    groupLabel: "Intelligence & Config",
    items: [
      { id: "analytics_bi", label: "12-Domain Analytics BI", icon: BarChart3 },
      { id: "reports", label: "Reports & CSV Exports", icon: FileSpreadsheet },
      { id: "administration", label: "Administration & Audit", icon: Settings },
    ],
  },
];

export function AdminDashboardPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [adminUid, setAdminUid] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [role, setRole] = useState("operations_admin");
  const [activeNav, setActiveNav] = useState<AdminNavId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [notice, setNotice] = useState("");
  const [globalQuery, setGlobalQuery] = useState("");
  const [filters, setFilters] = useState<GlobalBiFilters>({
    days: "all",
    city: "all",
    serviceCategory: "all",
    bookingStatus: "all",
    workforceSource: "all",
  });

  // Password Change Modal
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState("");

  // Shared Supabase Data Stores
  const [bookings, setBookings] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [familyMembers, setFamilyMembers] = useState<any[]>([]);
  const [bookingLeads, setBookingLeads] = useState<any[]>([]);
  const [sahas, setSahas] = useState<any[]>([]);
  const [sahaSkills, setSahaSkills] = useState<any[]>([]);
  const [locationUpdates, setLocationUpdates] = useState<any[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<any[]>([]);
  const [attendanceCorrections, setAttendanceCorrections] = useState<any[]>([]);
  const [orgs, setOrgs] = useState<any[]>([]);
  const [instRequests, setInstRequests] = useState<any[]>([]);
  const [partnerRequests, setPartnerRequests] = useState<any[]>([]);
  const [partnerSubmissions, setPartnerSubmissions] = useState<any[]>([]);
  const [demandSupply, setDemandSupply] = useState<any[]>([]);
  const [socialImpact, setSocialImpact] = useState<any | null>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [sahaEarnings, setSahaEarnings] = useState<any[]>([]);
  const [partnerSettlements, setPartnerSettlements] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [complaints, setComplaints] = useState<any[]>([]);
  const [escalations, setEscalations] = useState<any[]>([]);
  const [supportTickets, setSupportTickets] = useState<any[]>([]);
  const [feedbackRows, setFeedbackRows] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<any[]>([]);
  const [userRoles, setUserRoles] = useState<any[]>([]);
  const [systemSettings, setSystemSettings] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [internalFeedbackNotes, setInternalFeedbackNotes] = useState<any[]>([]);
  const [voucherCampaigns, setVoucherCampaigns] = useState<any[]>([]);
  const [voucherRedemptions, setVoucherRedemptions] = useState<any[]>([]);
  const [rewardWallets, setRewardWallets] = useState<any[]>([]);
  const [rewardTransactions, setRewardTransactions] = useState<any[]>([]);
  const [rewardRules, setRewardRules] = useState<any[]>([]);
  const [referralPrograms, setReferralPrograms] = useState<any[]>([]);
  const [customerReferrals, setCustomerReferrals] = useState<any[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<any[]>([]);
  const [kycProfiles, setKycProfiles] = useState<any[]>([]);
  const [kycDocuments, setKycDocuments] = useState<any[]>([]);
  const [kycDocTypes, setKycDocTypes] = useState<any[]>([]);
  const [kycReviews, setKycReviews] = useState<any[]>([]);
  const [kycConsents, setKycConsents] = useState<any[]>([]);
  const [kycAuditLogs, setKycAuditLogs] = useState<any[]>([]);
  const [bookingAssignments, setBookingAssignments] = useState<any[]>([]);
  const [partnerCapacity, setPartnerCapacity] = useState<any[]>([]);
  const [persistedAnomalies, setPersistedAnomalies] = useState<any[]>([]);
  const [decisionRecs, setDecisionRecs] = useState<any[]>([]);

  const loadAll = useCallback(async (isManual = false) => {
    if (!supabase) return;
    if (isManual) setRefreshing(true);

    const [
      bRes,
      cRes,
      famRes,
      leadRes,
      sRes,
      skRes,
      locRes,
      attRes,
      corrRes,
      oRes,
      instRes,
      prRes,
      subRes,
      demRes,
      impRes,
      pRes,
      invRes,
      seRes,
      psRes,
      incRes,
      compRes,
      escRes,
      tktRes,
      fbRes,
      srvRes,
      profRes,
      urRes,
      sysRes,
      aRes,
      inNoteRes,
      vcRes,
      vrRes,
      rwRes,
      rtxRes,
      rrRes,
      rpRes,
      crefRes,
      mpRes,
    ] = await Promise.all([
      supabase.from("bookings").select("*").order("created_at", { ascending: false }),
      supabase.from("customers").select("*").order("created_at", { ascending: false }),
      supabase.from("family_members").select("*").order("created_at", { ascending: false }),
      supabase.from("booking_leads").select("*").order("created_at", { ascending: false }),
      supabase.from("saha_profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("saha_skills").select("*"),
      supabase.from("saha_location_updates").select("*").order("recorded_at", { ascending: false }).limit(60),
      supabase.from("attendance").select("*").order("check_in_time", { ascending: false }).limit(120),
      supabase.from("attendance_corrections").select("*").order("created_at", { ascending: false }),
      supabase.from("organisations").select("*").order("created_at", { ascending: false }),
      supabase.from("institutional_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("partner_workforce_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("partner_workforce_submissions").select("*").order("created_at", { ascending: false }),
      supabase.from("v_demand_vs_capacity").select("*"),
      supabase.from("v_social_impact_metrics").select("*").maybeSingle(),
      supabase.from("payments").select("*").order("created_at", { ascending: false }),
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("saha_earnings").select("*").order("created_at", { ascending: false }),
      supabase.from("partner_settlements").select("*").order("created_at", { ascending: false }),
      supabase.from("incidents").select("*").order("created_at", { ascending: false }),
      supabase.from("complaints").select("*").order("created_at", { ascending: false }),
      supabase.from("escalations").select("*").order("created_at", { ascending: false }),
      supabase.from("support_tickets").select("*").order("created_at", { ascending: false }),
      supabase.from("feedback").select("*").order("created_at", { ascending: false }),
      supabase.from("services").select("*").order("title"),
      supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(300),
      supabase.from("user_roles").select("*").limit(400),
      supabase.from("system_settings").select("*"),
      supabase.from("audit_logs").select("*").order("timestamp", { ascending: false }).limit(100),
      supabase.from("feedback_internal_notes").select("*").order("created_at", { ascending: false }),
      supabase.from("voucher_campaigns").select("*").order("created_at", { ascending: false }),
      supabase.from("voucher_redemptions").select("*").order("redeemed_at", { ascending: false }).limit(200),
      supabase.from("customer_reward_wallets").select("*"),
      supabase.from("reward_transactions").select("*").order("created_at", { ascending: false }).limit(150),
      supabase.from("reward_rules").select("*"),
      supabase.from("referral_programs").select("*"),
      supabase.from("customer_referrals").select("*").order("created_at", { ascending: false }),
      supabase.from("membership_plans").select("*").order("price_inr"),
    ]);

    setBookings(bRes.data || []);
    setCustomers(cRes.data || []);
    setFamilyMembers(famRes.data || []);
    setBookingLeads(leadRes.data || []);
    setSahas(sRes.data || []);
    setSahaSkills(skRes.data || []);
    setLocationUpdates(locRes.data || []);
    setAttendanceRows(attRes.data || []);
    setAttendanceCorrections(corrRes.data || []);
    setOrgs(oRes.data || []);
    setInstRequests(instRes.data || []);
    setPartnerRequests(prRes.data || []);
    setPartnerSubmissions(subRes.data || []);
    setDemandSupply(demRes.data || []);
    setSocialImpact(impRes.data || null);
    setPayments(pRes.data || []);
    setInvoices(invRes.data || []);
    setSahaEarnings(seRes.data || []);
    setPartnerSettlements(psRes.data || []);
    setIncidents(incRes.data || []);
    setComplaints(compRes.data || []);
    setEscalations(escRes.data || []);
    setSupportTickets(tktRes.data || []);
    setFeedbackRows(fbRes.data || []);
    setServices(srvRes.data || []);
    setProfiles(profRes.data || []);
    setUserRoles(urRes.data || []);
    setSystemSettings(sysRes.data || []);
    setAuditLogs(aRes.data || []);
    setInternalFeedbackNotes(inNoteRes.data || []);
    setVoucherCampaigns(vcRes.data || []);
    setVoucherRedemptions(vrRes.data || []);
    setRewardWallets(rwRes.data || []);
    setRewardTransactions(rtxRes.data || []);
    setRewardRules(rrRes.data || []);
    setReferralPrograms(rpRes.data || []);
    setCustomerReferrals(crefRes.data || []);
    setMembershipPlans(mpRes.data || []);

    // Load Customer KYC & Marketplace Intelligence datasets safely (non-blocking if Migrations 012/013 are pending rollout)
    try {
      const [kpRes, kdRes, kdtRes, krvRes, kcnRes, kalRes, baRes, pcRes, anRes, drRes] = await Promise.all([
        supabase.from("customer_kyc_profiles").select("*").order("updated_at", { ascending: false }),
        supabase.from("customer_kyc_documents").select("*").order("created_at", { ascending: false }),
        supabase.from("kyc_document_types").select("*").order("display_order"),
        supabase.from("kyc_verification_reviews").select("*").order("reviewed_at", { ascending: false }),
        supabase.from("kyc_consent_records").select("*").order("consent_timestamp", { ascending: false }),
        supabase.from("kyc_audit_logs").select("*").order("created_at", { ascending: false }).limit(200),
        supabase.from("booking_assignments").select("*").order("assigned_at", { ascending: false }).limit(400),
        supabase.from("partner_capacity_offers").select("*").order("available_date", { ascending: false }).limit(200),
        supabase.from("marketplace_anomalies").select("*").order("detected_at", { ascending: false }).limit(100),
        supabase.from("decision_recommendations").select("*").order("created_at", { ascending: false }).limit(100),
      ]);
      setKycProfiles(kpRes.data || []);
      setKycDocuments(kdRes.data || []);
      setKycDocTypes(kdtRes.data || []);
      setKycReviews(krvRes.data || []);
      setKycConsents(kcnRes.data || []);
      setKycAuditLogs(kalRes.data || []);
      setBookingAssignments(baRes.data || []);
      setPartnerCapacity(pcRes.data || []);
      setPersistedAnomalies(anRes.data || []);
      setDecisionRecs(drRes.data || []);
    } catch {
      // ignore if Migration 012/013 is pending
    }

    if (isManual) setRefreshing(false);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (!supabase) {
        if (active) setLoading(false);
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        navigate("/login", { replace: true });
        return;
      }

      let resolvedRole = String(user.app_metadata?.role || "");

      // Fallback check via profiles + user_roles (using profile_id + role_name) if app_metadata.role isn't populated
      if (!isAuthorizedAdminRole(resolvedRole)) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("id, account_status")
          .eq("auth_user_id", user.id)
          .maybeSingle();

        if (prof?.id && prof.account_status !== "suspended") {
          const { data: roles } = await supabase
            .from("user_roles")
            .select("role_name")
            .eq("profile_id", prof.id);
          const matched = (roles || []).find((r: any) => isAuthorizedAdminRole(r.role_name));
          if (matched?.role_name) {
            resolvedRole = matched.role_name;
          }
        }
      }

      if (!isAuthorizedAdminRole(resolvedRole)) {
        await supabase.auth.signOut();
        navigate("/login", { replace: true });
        return;
      }

      if (!active) return;
      setAdminUid(user.id);
      setAdminEmail(user.email || "");
      setRole(resolvedRole);
      await loadAll(false);
      if (active) setLoading(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, [navigate, loadAll]);

  const logAdminAction = useCallback(
    async (action: string, targetId: string, description: string) => {
      if (!supabase) return;
      try {
        await supabase.from("audit_logs").insert({
          log_id: `LOG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          actor_role: role || "admin",
          action,
          target_id: targetId,
          description,
        });
      } catch {
        // non-blocking audit log insert
      }
    },
    [role]
  );

  const availableCities = useMemo(() => {
    const s = new Set<string>(["Bengaluru", "Chennai", "Hyderabad", "Coimbatore"]);
    bookings.forEach((b) => b.city && s.add(b.city));
    sahas.forEach((x) => x.city && s.add(x.city));
    return Array.from(s).sort();
  }, [bookings, sahas]);

  const analytics = useMemo(
    () =>
      computeFilteredAdminAnalytics({
        bookings,
        customers,
        sahas,
        orgs,
        payments,
        invoices,
        sahaEarnings,
        partnerSettlements,
        attendanceRows,
        feedbackRows,
        incidents,
        complaints,
        filters,
      }),
    [
      bookings,
      customers,
      sahas,
      orgs,
      payments,
      invoices,
      sahaEarnings,
      partnerSettlements,
      attendanceRows,
      feedbackRows,
      incidents,
      complaints,
      filters,
    ]
  );

  const marketplace = useMemo(
    () =>
      computeMarketplaceIntelligence({
        bookings,
        customers,
        sahas,
        orgs,
        assignments: bookingAssignments,
        attendanceRows,
        payments,
        sahaEarnings,
        partnerSettlements,
        feedbackRows,
        incidents,
        complaints,
        filters,
      }),
    [
      bookings,
      customers,
      sahas,
      orgs,
      bookingAssignments,
      attendanceRows,
      payments,
      sahaEarnings,
      partnerSettlements,
      feedbackRows,
      incidents,
      complaints,
      filters,
    ]
  );

  const availableServices = useMemo(() => {
    const s = new Set<string>();
    bookings.forEach((b) => b.service_category && s.add(b.service_category));
    services.forEach((x) => x.title && s.add(x.title));
    return Array.from(s).sort();
  }, [bookings, services]);

  // Action count badge for top bar
  const urgentActionCount = useMemo(() => {
    const unallocated = bookings.filter((b) =>
      ["submitted", "confirmed"].includes(b.booking_status) && !b.assigned_attendant_id
    ).length;
    const pendingSahas = sahas.filter((s) => (s.verification_status || "pending") === "pending").length;
    const pendingPartners = orgs.filter((o) => (o.verification_status || "pending") === "pending").length;
    const openSafety = incidents.filter((i) => !["resolved", "closed"].includes(i.status)).length;
    const pendingCorr = attendanceCorrections.filter((c) => c.status === "pending").length;
    return unallocated + pendingSahas + pendingPartners + openSafety + pendingCorr;
  }, [bookings, sahas, orgs, incidents, attendanceCorrections]);

  // Global search results dropdown
  const globalSearchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ type: string; label: string; sub: string; nav: AdminNavId }> = [];
    for (const b of bookings) {
      if (`${b.booking_reference} ${b.service_name || ""} ${b.city || ""}`.toLowerCase().includes(q)) {
        results.push({ type: "Booking", label: `${b.booking_reference} • ${b.service_name || b.service_category}`, sub: `${b.city || "South India"} • ${b.booking_status}`, nav: "bookings" });
      }
      if (results.length >= 4) break;
    }
    for (const c of customers) {
      if (`${c.full_name || ""} ${c.phone || ""} ${c.customer_id}`.toLowerCase().includes(q)) {
        results.push({ type: "Customer", label: c.full_name || c.customer_id, sub: `${c.phone || ""} • ${c.city || ""}`, nav: "customers" });
      }
      if (results.length >= 7) break;
    }
    for (const s of sahas) {
      if (`${s.full_name || ""} ${s.attendant_id} ${s.city || ""}`.toLowerCase().includes(q)) {
        results.push({ type: "Saha", label: s.full_name || s.attendant_id, sub: `${s.city || ""} • ${s.verification_status}`, nav: "workforce" });
      }
      if (results.length >= 10) break;
    }
    for (const o of orgs) {
      if (`${o.name || ""} ${o.city || ""}`.toLowerCase().includes(q)) {
        results.push({ type: "Partner", label: o.name, sub: `${o.city || ""} • ${o.verification_status}`, nav: "partners" });
      }
      if (results.length >= 12) break;
    }
    return results;
  }, [globalQuery, bookings, customers, sahas, orgs]);

  const handleNav = (id: AdminNavId) => {
    if (!canAccessAdminSection(role, id)) {
      setNotice(`Your current role (${role}) does not have access to this workspace.`);
      return;
    }
    setActiveNav(id);
    setMobileMenuOpen(false);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setPasswordMsg("");
    if (newPassword.length < 8) {
      setPasswordMsg("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg("Passwords do not match.");
      return;
    }
    setPasswordBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPasswordMsg(error.message);
    } else {
      await logAdminAction("admin.password_updated", adminUid, "Administrator changed account password");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordModalOpen(false);
      setNotice("Admin password updated successfully.");
    }
    setPasswordBusy(false);
  };

  const renderModule = () => {
    switch (activeNav) {
      case "overview":
        return (
          <ExecutiveOverviewModule
            view="overview"
            adminEmail={adminEmail}
            role={role}
            analytics={analytics}
            marketplace={marketplace}
            filters={filters}
            bookings={bookings}
            sahas={sahas}
            orgs={orgs}
            incidents={incidents}
            complaints={complaints}
            attendanceCorrections={attendanceCorrections}
            payments={payments}
            settlements={partnerSettlements}
            auditLogs={auditLogs}
            socialImpact={socialImpact}
            onNavigate={handleNav}
          />
        );
      case "action_centre":
        return (
          <ExecutiveOverviewModule
            view="action_centre"
            adminEmail={adminEmail}
            role={role}
            analytics={analytics}
            marketplace={marketplace}
            filters={filters}
            bookings={bookings}
            sahas={sahas}
            orgs={orgs}
            incidents={incidents}
            complaints={complaints}
            attendanceCorrections={attendanceCorrections}
            payments={payments}
            settlements={partnerSettlements}
            auditLogs={auditLogs}
            socialImpact={socialImpact}
            onNavigate={handleNav}
          />
        );
      case "marketplace_demand":
      case "marketplace_supply":
      case "marketplace_forecast":
      case "marketplace_geo":
      case "marketplace_anomalies":
        return (
          <MarketplaceIntelligenceModule
            key={activeNav}
            initialMode={
              activeNav === "marketplace_supply"
                ? "supply"
                : activeNav === "marketplace_forecast"
                  ? "forecasting"
                  : activeNav === "marketplace_geo"
                    ? "geo"
                    : activeNav === "marketplace_anomalies"
                      ? "anomalies"
                      : "demand"
            }
            marketplace={marketplace}
            filters={filters}
            bookings={bookings}
            sahas={sahas}
            sahaSkills={sahaSkills}
            orgs={orgs}
            assignments={bookingAssignments}
            attendanceRows={attendanceRows}
            incidents={incidents}
            complaints={complaints}
            partnerCapacity={partnerCapacity}
            persistedAnomalies={persistedAnomalies}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "matching_intel":
        return (
          <MatchingAndWorkforceIntelligence
            marketplace={marketplace}
            onNavigate={handleNav}
          />
        );
      case "decision_engine":
        return (
          <DecisionEngineModule
            marketplace={marketplace}
            bookings={bookings}
            sahas={sahas}
            sahaSkills={sahaSkills}
            partnerCapacity={partnerCapacity}
            persistedRecommendations={decisionRecs}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "bookings":
        return (
          <OperationsAndBookingsModule
            initialSubTab="all"
            bookings={bookings}
            sahas={sahas}
            attendanceRows={attendanceRows}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "allocation":
        return (
          <OperationsAndBookingsModule
            initialSubTab="allocation"
            bookings={bookings}
            sahas={sahas}
            attendanceRows={attendanceRows}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "live_services":
        return (
          <OperationsAndBookingsModule
            initialSubTab="live"
            bookings={bookings}
            sahas={sahas}
            attendanceRows={attendanceRows}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "customers":
        return (
          <CustomersCrmModule
            customers={customers}
            familyMembers={familyMembers}
            bookings={bookings}
            payments={payments}
            feedbackRows={feedbackRows}
            complaints={complaints}
            bookingLeads={bookingLeads}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "customer_kyc":
        return (
          <AdminCustomerKycModule
            role={role}
            customers={customers}
            kycProfiles={kycProfiles}
            kycDocuments={kycDocuments}
            kycDocTypes={kycDocTypes}
            kycReviews={kycReviews}
            kycConsents={kycConsents}
            kycAuditLogs={kycAuditLogs}
            profiles={profiles}
            systemSettings={systemSettings}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "feedback_centre":
        return (
          <AdminFeedbackManagementModule
            feedbackRows={feedbackRows}
            internalNotes={internalFeedbackNotes}
            bookings={bookings}
            sahas={sahas}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "vouchers":
        return (
          <AdminVouchersCampaignsModule
            role={role}
            campaigns={voucherCampaigns}
            redemptions={voucherRedemptions}
            bookings={bookings}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "engagement":
        return (
          <AdminRewardsReferralsEngagementModule
            role={role}
            wallets={rewardWallets}
            rewardTransactions={rewardTransactions}
            rewardRules={rewardRules}
            referralPrograms={referralPrograms}
            referrals={customerReferrals}
            membershipPlans={membershipPlans}
            bookings={bookings}
            customers={customers}
            payments={payments}
            campaigns={voucherCampaigns}
            redemptions={voucherRedemptions}
            feedbackRows={feedbackRows}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "workforce":
        return (
          <WorkforceAndAttendanceModule
            initialSubTab="directory"
            role={role}
            sahas={sahas}
            orgs={orgs}
            sahaSkills={sahaSkills}
            locationUpdates={locationUpdates}
            attendanceRows={attendanceRows}
            attendanceCorrections={attendanceCorrections}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "attendance":
        return (
          <WorkforceAndAttendanceModule
            initialSubTab="attendance"
            role={role}
            sahas={sahas}
            orgs={orgs}
            sahaSkills={sahaSkills}
            locationUpdates={locationUpdates}
            attendanceRows={attendanceRows}
            attendanceCorrections={attendanceCorrections}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "partners":
        return (
          <PartnersAndDemandModule
            initialSubTab="orgs"
            role={role}
            orgs={orgs}
            instRequests={instRequests}
            partnerRequests={partnerRequests}
            partnerSubmissions={partnerSubmissions}
            demandSupply={demandSupply}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "demand_supply":
        return (
          <PartnersAndDemandModule
            initialSubTab="demand"
            role={role}
            orgs={orgs}
            instRequests={instRequests}
            partnerRequests={partnerRequests}
            partnerSubmissions={partnerSubmissions}
            demandSupply={demandSupply}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "finance":
        return (
          <FinanceModule
            role={role}
            analytics={analytics}
            marketplace={marketplace}
            payments={payments}
            invoices={invoices}
            sahaEarnings={sahaEarnings}
            partnerSettlements={partnerSettlements}
            sahas={sahas}
            orgs={orgs}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "quality_safety":
        return (
          <QualityAndSafetyModule
            incidents={incidents}
            complaints={complaints}
            escalations={escalations}
            supportTickets={supportTickets}
            feedbackRows={feedbackRows}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "analytics_bi":
        return (
          <AnalyticsBiSuiteModule
            analytics={analytics}
            filters={filters}
            bookings={bookings}
            customers={customers}
            sahas={sahas}
            orgs={orgs}
            incidents={incidents}
            complaints={complaints}
            socialImpact={socialImpact}
            auditLogs={auditLogs}
            role={role}
            systemSettings={systemSettings}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "reports":
        return (
          <ReportsAndExportModule
            role={role}
            bookings={bookings}
            customers={customers}
            sahas={sahas}
            orgs={orgs}
            payments={payments}
            systemSettings={systemSettings}
            auditLogs={auditLogs}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      case "administration":
        return (
          <AdministrationModule
            role={role}
            profiles={profiles}
            userRoles={userRoles}
            services={services}
            systemSettings={systemSettings}
            auditLogs={auditLogs}
            onLogAdminAction={logAdminAction}
            onRefresh={() => loadAll(false)}
            onNotice={setNotice}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1F2B28] flex flex-col lg:flex-row pb-16 lg:pb-0">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col border-r border-[#E8E2D9] bg-white sticky top-0 h-screen shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? "w-20" : "w-68"
        }`}
      >
        <div className="p-4 border-b border-[#E8E2D9] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <span className="size-9 rounded-xl bg-[#1F4E46] text-white grid place-items-center font-display font-bold text-lg shrink-0">
              LS
            </span>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="font-display font-semibold text-base text-[#1F2B28] leading-tight">LifeSakhi Admin</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1F4E46] truncate">{role}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="size-7 rounded-full border border-[#E8E2D9] grid place-items-center text-[#5B6864] hover:border-[#1F4E46]"
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((i) => canAccessAdminSection(role, i.id));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.groupLabel} className="space-y-1">
                {!sidebarCollapsed && (
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[#5B6864]">
                    {group.groupLabel}
                  </p>
                )}
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      title={item.label}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                        active
                          ? "bg-[#1F4E46] text-white"
                          : "text-[#5B6864] hover:bg-[#FAF7F2] hover:text-[#1F2B28]"
                      }`}
                    >
                      <Icon className="size-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-3 border-t border-[#E8E2D9] text-[11px] text-[#5B6864] space-y-2">
            <a
              href={ADMIN_APP_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAF7F2] hover:text-[#1F4E46] font-semibold"
            >
              <Globe className="size-3.5 text-[#1F4E46]" /> Open Digital Presence
            </a>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-[#E8E2D9] px-4 lg:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden size-9 rounded-xl border border-[#E8E2D9] grid place-items-center"
                aria-label="Open menu"
              >
                <Menu className="size-4" />
              </button>
              {/* Global Cross-Entity Search */}
              <div className="relative w-64 sm:w-80">
                <Search className="size-4 text-[#5B6864] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Search bookings, customers, Sahas, partners..."
                  className="w-full rounded-full border border-[#D8CFC4] bg-[#FAF7F2] pl-9 pr-8 py-1.5 text-xs focus:outline-hidden focus:border-[#1F4E46]"
                />
                {globalQuery && (
                  <button
                    type="button"
                    onClick={() => setGlobalQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5B6864]"
                  >
                    <X className="size-3.5" />
                  </button>
                )}

                {globalSearchMatches.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white border border-[#E8E2D9] rounded-2xl shadow-xl p-2 z-50 space-y-1">
                    {globalSearchMatches.map((m, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          handleNav(m.nav);
                          setGlobalQuery("");
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FAF7F2] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1F2B28] truncate">{m.label}</p>
                          <p className="text-[11px] text-[#5B6864] truncate">{m.sub}</p>
                        </div>
                        <AdminStatusBadge status={m.type} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadAll(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC4] bg-white px-3 py-1.5 text-xs font-semibold hover:border-[#1F4E46]"
              >
                <RefreshCw className={`size-3.5 ${refreshing ? "animate-spin" : ""}`} /> Refresh
              </button>

              <button
                type="button"
                onClick={() => handleNav("action_centre")}
                className="relative size-9 rounded-full border border-[#D8CFC4] bg-white grid place-items-center hover:border-[#1F4E46]"
                title="Open Action Centre"
              >
                <Bell className="size-4 text-[#1F2B28]" />
                {urgentActionCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-[#C85A3F] text-white text-[10px] font-bold grid place-items-center px-1">
                    {urgentActionCount}
                  </span>
                )}
              </button>

              {/* Profile Dropdown with Change Password inside */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-1.5 text-xs font-semibold hover:border-[#1F4E46]"
                >
                  <span className="size-6 rounded-full bg-[#1F4E46] text-white grid place-items-center text-[10px]">
                    {(adminEmail[0] || "A").toUpperCase()}
                  </span>
                  <span className="hidden sm:inline max-w-[140px] truncate">{adminEmail || "Admin"}</span>
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#E8E2D9] shadow-xl p-2 z-50 space-y-1 text-xs">
                    <div className="px-3 py-2 border-b border-[#F0ECE4]">
                      <p className="font-semibold text-[#1F2B28] truncate">{adminEmail}</p>
                      <p className="text-[10px] uppercase tracking-wider text-[#1F4E46] font-semibold">{role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setPasswordModalOpen(true);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#FAF7F2] flex items-center gap-2 font-medium"
                    >
                      <KeyRound className="size-3.5 text-[#1F4E46]" /> Change Password
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (supabase) await supabase.auth.signOut();
                        navigate("/login", { replace: true });
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-50 text-red-700 flex items-center gap-2 font-semibold"
                    >
                      <LogOut className="size-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Global BI Filter Strip */}
          <div className="mt-3 pt-2.5 border-t border-[#F0ECE4] flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B6864] mr-1">
              <Filter className="size-3.5 text-[#1F4E46]" /> Global BI Filters:
            </span>
            <select
              value={filters.days}
              onChange={(e) => setFilters((f) => ({ ...f, days: e.target.value as GlobalBiFilters["days"] }))}
              className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-medium"
            >
              <option value="all">All Time</option>
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
            </select>
            <select
              value={filters.city}
              onChange={(e) => setFilters((f) => ({ ...f, city: e.target.value }))}
              className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-medium"
            >
              <option value="all">All South India Cities</option>
              {availableCities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={filters.workforceSource}
              onChange={(e) => setFilters((f) => ({ ...f, workforceSource: e.target.value as GlobalBiFilters["workforceSource"] }))}
              className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-medium"
            >
              <option value="all">Direct & Partner Workforce</option>
              <option value="direct">Direct Sahas Only</option>
              <option value="partner">Partner-Linked Sahas</option>
            </select>
            <select
              value={filters.serviceCategory}
              onChange={(e) => setFilters((f) => ({ ...f, serviceCategory: e.target.value }))}
              className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-medium"
            >
              <option value="all">All Service Categories</option>
              {availableServices.map((sv) => (
                <option key={sv} value={sv}>{sv}</option>
              ))}
            </select>
          </div>
        </header>

        {notice && (
          <div className="mx-4 lg:mx-6 mt-4 rounded-2xl bg-[#E8F1EE] border border-[#1F4E46]/25 px-4 py-3 flex items-center justify-between gap-2 text-xs text-[#1F4E46] font-medium">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} className="text-[#1F4E46]">
              <X className="size-4" />
            </button>
          </div>
        )}

        <main className="p-4 lg:p-6 flex-1">{loading ? <AdminDashboardSkeleton /> : renderModule()}</main>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/50 flex">
          <div className="bg-white w-72 h-full p-4 overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-[#E8E2D9] pb-3">
              <span className="font-display font-semibold text-lg">LifeSakhi Admin</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)}>
                <X className="size-5" />
              </button>
            </div>
            {NAV_GROUPS.map((g) => {
              const items = g.items.filter((i) => canAccessAdminSection(role, i.id));
              if (items.length === 0) return null;
              return (
                <div key={g.groupLabel} className="space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5B6864] px-2">{g.groupLabel}</p>
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold ${
                          activeNav === item.id ? "bg-[#1F4E46] text-white" : "text-[#5B6864]"
                        }`}
                      >
                        <Icon className="size-4" /> {item.label}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#E8E2D9] flex justify-around py-2 z-30 text-[10px] font-semibold">
        {[
          { id: "overview" as AdminNavId, label: "Overview", icon: LayoutDashboard },
          { id: "bookings" as AdminNavId, label: "Bookings", icon: CalendarClock },
          { id: "workforce" as AdminNavId, label: "Sahas", icon: ShieldCheck },
          { id: "finance" as AdminNavId, label: "Finance", icon: CreditCard },
          { id: "analytics_bi" as AdminNavId, label: "Analytics", icon: BarChart3 },
        ].map((b) => {
          const Icon = b.icon;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => handleNav(b.id)}
              className={`flex flex-col items-center gap-0.5 ${activeNav === b.id ? "text-[#1F4E46]" : "text-[#5B6864]"}`}
            >
              <Icon className="size-4" />
              {b.label}
            </button>
          );
        })}
      </nav>

      {/* Change Password Modal */}
      {passwordModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Change Password">
          <form onSubmit={handlePasswordChange} className="bg-white rounded-3xl border border-[#E8E2D9] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Update Admin Password</h3>
              <button type="button" onClick={() => setPasswordModalOpen(false)}>
                <X className="size-4 text-[#5B6864]" />
              </button>
            </div>
            {passwordMsg && <p className="text-xs text-red-700 bg-red-50 rounded-xl px-3 py-2">{passwordMsg}</p>}
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars)"
                className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-4 py-2.5 pr-10 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B6864]"
                aria-label="Toggle new password visibility"
              >
                {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <div className="relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-4 py-2.5 pr-10 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B6864]"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPasswordModalOpen(false)} className="rounded-full border border-[#D8CFC4] px-4 py-2 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" disabled={passwordBusy} className="rounded-full bg-[#1F4E46] text-white px-5 py-2 text-xs font-semibold">
                {passwordBusy ? "Updating..." : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
