import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  History,
  Lock,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { ADMIN_APP_CONFIG, supabase } from "../../lib/supabase";
import { canReviewCustomerKyc } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

const KYC_STATUS_FILTERS = [
  "all",
  "NOT_STARTED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "UNDER_REVIEW",
  "VERIFIED",
  "ACTION_REQUIRED",
  "REJECTED",
  "EXPIRED",
  "SUSPENDED",
] as const;

export function AdminCustomerKycModule({
  role,
  customers,
  kycProfiles,
  kycDocuments,
  kycDocTypes,
  kycReviews,
  kycConsents,
  kycAuditLogs,
  profiles,
  systemSettings,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  role: string;
  customers: any[];
  kycProfiles: any[];
  kycDocuments: any[];
  kycDocTypes: any[];
  kycReviews: any[];
  kycConsents: any[];
  kycAuditLogs: any[];
  profiles: any[];
  systemSettings: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const canReview = canReviewCustomerKyc(role);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [docTypeFilter, setDocTypeFilter] = useState<string>("all");
  const [dateWindow, setDateWindow] = useState<"all" | "7d" | "30d">("all");
  const [reviewerFilter, setReviewerFilter] = useState<string>("all");

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [reviewActionReason, setReviewActionReason] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [verificationMethod, setVerificationMethod] = useState("manual_document_review");
  const [expiryDays, setExpiryDays] = useState(730);
  const [assignReviewerId, setAssignReviewerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPolicyEditor, setShowPolicyEditor] = useState(false);

  const policySetting = useMemo(
    () => systemSettings.find((s) => s.key === "kyc_policy_config")?.value || null,
    [systemSettings]
  );
  const [policyMode, setPolicyMode] = useState<string>(policySetting?.enforcement_mode || "advisory");

  const docTypeMap = useMemo(() => new Map(kycDocTypes.map((t) => [t.id, t])), [kycDocTypes]);
  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  // Unified row per customer combining customers + customer_kyc_profiles + documents
  const mergedRows = useMemo(() => {
    const kycByCustomer = new Map(kycProfiles.map((k) => [k.customer_id, k]));
    const docsByCustomer = new Map<string, any[]>();
    for (const d of kycDocuments) {
      if (d.archived_at) continue;
      const arr = docsByCustomer.get(d.customer_id) || [];
      arr.push(d);
      docsByCustomer.set(d.customer_id, arr);
    }

    return customers.map((c) => {
      const kyc = kycByCustomer.get(c.customer_id) || null;
      const docs = docsByCustomer.get(c.customer_id) || [];
      const rawStatus = String(kyc?.verification_status || c.kyc_status || "NOT_STARTED").toUpperCase();
      const status = rawStatus === "SUBMITTED" ? "PENDING_REVIEW" : rawStatus;
      const categories = Array.from(new Set(docs.filter((d) => d.document_status !== "replaced").map((d) => d.document_category)));
      const docTypeIds = new Set(docs.filter((d) => d.document_status !== "replaced").map((d) => d.document_type_id));
      const reviewerProfile = kyc?.assigned_reviewer_id ? profileMap.get(kyc.assigned_reviewer_id) : null;

      return {
        customer: c,
        kyc,
        docs,
        status,
        categories,
        docTypeIds,
        reviewerName: reviewerProfile?.full_name || (kyc?.assigned_reviewer_id ? "Assigned Admin" : "Unassigned"),
        assignedReviewerId: kyc?.assigned_reviewer_id || "",
        submittedAt: kyc?.submitted_at || null,
        updatedAt: kyc?.updated_at || c.updated_at || c.created_at,
      };
    });
  }, [customers, kycProfiles, kycDocuments, profileMap]);

  // Overview KPI counts across all 9 required metrics
  const overviewStats = useMemo(() => {
    const countBy = (target: string[]) => mergedRows.filter((r) => target.includes(r.status)).length;
    return {
      totalCustomers: mergedRows.length,
      notStarted: countBy(["NOT_STARTED"]),
      inProgress: countBy(["IN_PROGRESS"]),
      pendingReview: countBy(["PENDING_REVIEW", "SUBMITTED"]),
      underReview: countBy(["UNDER_REVIEW"]),
      verified: countBy(["VERIFIED"]),
      rejected: countBy(["REJECTED"]),
      actionRequired: countBy(["ACTION_REQUIRED"]),
      expired: countBy(["EXPIRED"]),
    };
  }, [mergedRows]);

  const cities = useMemo(
    () => Array.from(new Set(customers.map((c) => c.city).filter(Boolean))).sort(),
    [customers]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();
    return mergedRows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (cityFilter !== "all" && (r.customer.city || "") !== cityFilter) return false;
      if (docTypeFilter !== "all" && !r.docTypeIds.has(docTypeFilter)) return false;
      if (reviewerFilter !== "all" && r.assignedReviewerId !== reviewerFilter) return false;
      if (dateWindow !== "all" && r.submittedAt) {
        const diffDays = (nowMs - new Date(r.submittedAt).getTime()) / (24 * 60 * 60 * 1000);
        if (dateWindow === "7d" && diffDays > 7) return false;
        if (dateWindow === "30d" && diffDays > 30) return false;
      } else if (dateWindow !== "all" && !r.submittedAt) {
        return false;
      }
      if (!q) return true;
      return `${r.customer.full_name || ""} ${r.customer.email || ""} ${r.customer.phone || ""} ${r.customer.customer_id}`
        .toLowerCase()
        .includes(q);
    });
  }, [mergedRows, search, statusFilter, cityFilter, docTypeFilter, dateWindow, reviewerFilter]);

  const selectedBundle = useMemo(() => {
    if (!selectedCustomerId) return null;
    const row = mergedRows.find((r) => r.customer.customer_id === selectedCustomerId);
    if (!row) return null;
    const reviews = kycReviews.filter((rv) => row.kyc && rv.customer_kyc_id === row.kyc.id);
    const consents = kycConsents.filter((cn) => cn.customer_id === selectedCustomerId);
    const logs = kycAuditLogs.filter((l) => l.customer_id === selectedCustomerId);
    return { ...row, reviews, consents, logs };
  }, [selectedCustomerId, mergedRows, kycReviews, kycConsents, kycAuditLogs]);

  async function handleViewSignedDocument(doc: any) {
    if (!supabase || !canReview) {
      onNotice("Unauthorised: KYC reviewer role is required to inspect identity documents.");
      return;
    }
    if (doc.scan_status === "quarantined") {
      onNotice("Blocked: Document is quarantined due to security scan flag.");
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (ADMIN_APP_CONFIG.supabaseUrl && session?.access_token) {
      try {
        const res = await fetch(`${ADMIN_APP_CONFIG.supabaseUrl}/functions/v1/kyc-signed-url`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ document_id: doc.id, expires_in: 120 }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.signed_url) {
            window.open(json.signed_url, "_blank", "noopener,noreferrer");
            return;
          }
        }
      } catch {
        // Fallback below
      }
    }

    const { data, error } = await supabase.storage.from("customer-kyc").createSignedUrl(doc.storage_path, 120);
    if (error || !data?.signedUrl) {
      onNotice(`Could not generate signed URL: ${error?.message || "Permission denied"}`);
      return;
    }
    await onLogAdminAction("kyc.document_viewed", doc.id, `Viewed KYC document for ${doc.customer_id}`);
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function executeReviewAction(
    action: "assign_reviewer" | "mark_under_review" | "approve" | "reject" | "request_correction" | "suspend" | "expire" | "waive_exception" | "add_note",
    documentId: string | null = null
  ) {
    if (!supabase || !selectedBundle?.kyc?.id) {
      onNotice("Customer has not initialized a KYC profile yet.");
      return;
    }
    if (!canReview) {
      onNotice("Forbidden: Authorised KYC reviewer role required.");
      return;
    }
    if ((action === "reject" || action === "request_correction" || action === "suspend") && !reviewActionReason.trim()) {
      onNotice("Please enter a clear customer-facing reason or correction instruction first.");
      return;
    }
    if (action === "add_note" && !internalNotes.trim()) {
      onNotice("Enter an internal note before saving.");
      return;
    }

    setBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      let usedEdge = false;
      if (ADMIN_APP_CONFIG.supabaseUrl && session?.access_token) {
        try {
          const res = await fetch(`${ADMIN_APP_CONFIG.supabaseUrl}/functions/v1/kyc-admin-review`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              customer_kyc_id: selectedBundle.kyc.id,
              action,
              document_id: documentId,
              reason: reviewActionReason.trim() || null,
              internal_notes: internalNotes.trim() || null,
              verification_method: verificationMethod,
              expiry_days: expiryDays,
              assign_reviewer_profile_id: assignReviewerId || null,
            }),
          });
          if (res.ok) {
            usedEdge = true;
          } else if (res.status !== 404) {
            const errJson = await res.json().catch(() => ({}));
            onNotice(errJson.error || `KYC review action failed (HTTP ${res.status}).`);
            return;
          }
        } catch {
          // fallback to direct authenticated RPC below
        }
      }

      if (!usedEdge) {
        const { error } = await supabase.rpc("admin_review_customer_kyc", {
          p_customer_kyc_id: selectedBundle.kyc.id,
          p_action: action,
          p_document_id: documentId,
          p_reason: reviewActionReason.trim() || null,
          p_correction_items: [],
          p_internal_notes: internalNotes.trim() || null,
          p_verification_method: verificationMethod,
          p_expiry_days: expiryDays,
          p_assign_reviewer_profile_id: assignReviewerId || null,
        });
        if (error) {
          onNotice(`Review error: ${error.message}`);
          return;
        }
      }

      onNotice(`KYC action "${action.replace(/_/g, " ")}" completed cleanly.`);
      if (action !== "add_note") setReviewActionReason("");
      if (action === "add_note") setInternalNotes("");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function saveGlobalPolicyMode() {
    if (!supabase || !policySetting) return;
    setBusy(true);
    try {
      const nextVal = { ...policySetting, enforcement_mode: policyMode };
      const { error } = await supabase
        .from("system_settings")
        .update({ value: nextVal, updated_at: new Date().toISOString(), updated_by: role })
        .eq("key", "kyc_policy_config");
      if (error) onNotice(`Policy update failed: ${error.message}`);
      else {
        await onLogAdminAction("kyc.policy_updated", "kyc_policy_config", `Set KYC booking gate mode to ${policyMode}`);
        await onRefresh();
        onNotice(`Default KYC booking gate updated to ${policyMode}.`);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!canReview) {
    return (
      <AdminEmptyState
        icon={<Lock className="size-6" />}
        title="Restricted KYC Access"
        description="Customer identity documents are restricted to Super Admin, Operations Admin, City Admin, and Verification Manager roles."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Policy Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#1F4E46]">
            Customer Management &middot; Compliance &amp; Trust
          </span>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">Customer KYC &amp; Identity Verification</h2>
          <p className="text-xs text-[#5B6864]">
            Review customer identity &amp; address submissions via encrypted signed links with immutable audit logging.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPolicyEditor((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC4] bg-white px-4 py-2 text-xs font-semibold text-[#1F2B28] hover:border-[#1F4E46]"
        >
          <Settings2 className="size-3.5 text-[#1F4E46]" />
          Booking KYC Gate Policy ({policySetting?.enforcement_mode || "advisory"})
        </button>
      </div>

      {showPolicyEditor && (
        <div className="card-soft p-5 space-y-3 bg-[#FAF7F2] border-[#1F4E46]/25 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-sm text-[#1F2B28]">Configurable Booking KYC Enforcement</p>
              <p className="text-[#5B6864]">
                Clinical Nursing bookings already require Standard KYC (strict). Configure the baseline policy for remaining categories:
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={policyMode}
                onChange={(e) => setPolicyMode(e.target.value)}
                className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 font-semibold"
              >
                <option value="advisory">Advisory (Prompt customer, allow booking)</option>
                <option value="strict">Strict (Require Verified KYC or Admin Exception)</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={saveGlobalPolicyMode}
                className="rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold"
              >
                Save Policy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KYC Overview Dashboard — All 9 Live Metrics */}
      <section aria-label="KYC Overview Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: "Total Customers", val: overviewStats.totalCustomers, filter: "all", cls: "border-[#E8E2D9]" },
          { label: "Not Started", val: overviewStats.notStarted, filter: "NOT_STARTED", cls: "border-[#E8E2D9]" },
          { label: "In Progress", val: overviewStats.inProgress, filter: "IN_PROGRESS", cls: "border-[#E8E2D9]" },
          { label: "Pending Review", val: overviewStats.pendingReview, filter: "PENDING_REVIEW", cls: "border-amber-300 bg-amber-50/40" },
          { label: "Under Review", val: overviewStats.underReview, filter: "UNDER_REVIEW", cls: "border-sky-200 bg-sky-50/40" },
          { label: "Verified Customers", val: overviewStats.verified, filter: "VERIFIED", cls: "border-emerald-200 bg-emerald-50/40" },
          { label: "Action Required", val: overviewStats.actionRequired, filter: "ACTION_REQUIRED", cls: "border-amber-300" },
          { label: "Rejected", val: overviewStats.rejected, filter: "REJECTED", cls: "border-red-200" },
          { label: "Expired", val: overviewStats.expired, filter: "EXPIRED", cls: "border-orange-200" },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setStatusFilter(card.filter)}
            className={`card-soft p-3.5 text-left transition hover:border-[#1F4E46] ${card.cls} ${
              statusFilter === card.filter ? "ring-2 ring-[#1F4E46]/25" : ""
            }`}
          >
            <p className="text-[11px] font-semibold text-[#5B6864]">{card.label}</p>
            <p className="font-display text-2xl font-bold text-[#1F2B28] mt-1">{card.val}</p>
          </button>
        ))}
      </section>

      {/* Queue Search & Filters */}
      <div className="card-soft p-4 flex flex-wrap gap-2.5 items-center text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="size-4 text-[#5B6864] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, email, phone, or CUS-ID..."
            className="w-full rounded-full border border-[#D8CFC4] bg-[#FAF7F2] pl-9 pr-4 py-2"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-full border border-[#D8CFC4] bg-white px-3 py-2 font-medium"
        >
          {KYC_STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All Statuses" : s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="rounded-full border border-[#D8CFC4] bg-white px-3 py-2 font-medium"
        >
          <option value="all">All Cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={docTypeFilter}
          onChange={(e) => setDocTypeFilter(e.target.value)}
          className="rounded-full border border-[#D8CFC4] bg-white px-3 py-2 font-medium"
        >
          <option value="all">All Document Types</option>
          {kycDocTypes.map((dt) => (
            <option key={dt.id} value={dt.id}>{dt.document_name}</option>
          ))}
        </select>
        <select
          value={dateWindow}
          onChange={(e) => setDateWindow(e.target.value as any)}
          className="rounded-full border border-[#D8CFC4] bg-white px-3 py-2 font-medium"
        >
          <option value="all">Any Submission Date</option>
          <option value="7d">Submitted Last 7 Days</option>
          <option value="30d">Submitted Last 30 Days</option>
        </select>
        <select
          value={reviewerFilter}
          onChange={(e) => setReviewerFilter(e.target.value)}
          className="rounded-full border border-[#D8CFC4] bg-white px-3 py-2 font-medium"
        >
          <option value="all">All Reviewers</option>
          {profiles.slice(0, 25).map((p) => (
            <option key={p.id} value={p.id}>{p.full_name}</option>
          ))}
        </select>
      </div>

      {/* KYC Queue Table */}
      {filteredRows.length === 0 ? (
        <AdminEmptyState
          icon={<FileCheck2 className="size-5" />}
          title="No matching KYC records"
          description="Adjust filters or search query to inspect customer KYC submissions."
        />
      ) : (
        <div className="card-soft overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] text-[#5B6864] border-b border-[#E8E2D9]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Customer &amp; ID</th>
                  <th className="py-3 px-4 font-semibold">Contact &amp; City</th>
                  <th className="py-3 px-4 font-semibold">Submitted</th>
                  <th className="py-3 px-4 font-semibold">Categories</th>
                  <th className="py-3 px-4 font-semibold">KYC Status</th>
                  <th className="py-3 px-4 font-semibold">Reviewer</th>
                  <th className="py-3 px-4 font-semibold">Updated</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE4]">
                {filteredRows.map((row) => (
                  <tr key={row.customer.customer_id} className="hover:bg-[#FAF7F2]/60">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#1F2B28]">{row.customer.full_name}</p>
                      <p className="text-[11px] font-mono text-[#5B6864]">{row.customer.customer_id}</p>
                    </td>
                    <td className="py-3 px-4 text-[#5B6864]">
                      <p>{row.customer.email}</p>
                      <p className="text-[11px]">{row.customer.phone || "—"} &middot; {row.customer.city || "South India"}</p>
                    </td>
                    <td className="py-3 px-4 text-[#5B6864]">
                      {row.submittedAt ? new Date(row.submittedAt).toLocaleDateString("en-IN") : "Not submitted"}
                    </td>
                    <td className="py-3 px-4">
                      {row.categories.length === 0 ? (
                        <span className="text-[#5B6864]">None</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {row.categories.map((cat) => (
                            <span key={cat} className="px-2 py-0.5 rounded-full bg-[#F6EDE5] text-[10px] font-semibold capitalize">
                              {cat}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <AdminStatusBadge status={row.status.toLowerCase()} />
                    </td>
                    <td className="py-3 px-4 text-[#5B6864]">{row.reviewerName}</td>
                    <td className="py-3 px-4 text-[#5B6864]">
                      {row.updatedAt ? new Date(row.updatedAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(row.customer.customer_id);
                          setReviewActionReason("");
                          setInternalNotes("");
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#1F4E46] text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-[#173a34]"
                      >
                        <Eye className="size-3.5" /> Review KYC
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed KYC Document Review Drawer/Modal */}
      {selectedBundle && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Customer KYC Review"
        >
          <div className="bg-white rounded-3xl border border-[#E8E2D9] max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-[#E8E2D9] pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#1F4E46]">
                    Customer KYC Review Workbench
                  </span>
                  <AdminStatusBadge status={selectedBundle.status.toLowerCase()} />
                </div>
                <h3 className="font-display text-2xl font-semibold text-[#1F2B28] mt-1">
                  {selectedBundle.customer.full_name} ({selectedBundle.customer.customer_id})
                </h3>
                <p className="text-[#5B6864]">
                  {selectedBundle.customer.email} &middot; {selectedBundle.customer.phone || "No phone"} &middot;{" "}
                  {selectedBundle.customer.city || "South India"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId(null)}
                className="size-9 rounded-full border border-[#E8E2D9] grid place-items-center text-[#5B6864]"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Personal Snapshot & Consents */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-4 space-y-1.5">
                <p className="font-bold uppercase text-[10px] text-[#5B6864]">Submitted Personal Details</p>
                <p><strong>Name:</strong> {selectedBundle.kyc?.personal_snapshot?.full_name || selectedBundle.customer.full_name}</p>
                <p><strong>Address:</strong> {selectedBundle.kyc?.personal_snapshot?.address_line || selectedBundle.customer.address || "—"}</p>
                <p>
                  <strong>City / State / PIN:</strong>{" "}
                  {selectedBundle.kyc?.personal_snapshot?.city || selectedBundle.customer.city || "—"}{" "}
                  {selectedBundle.kyc?.personal_snapshot?.state || selectedBundle.customer.state || ""}{" "}
                  {selectedBundle.kyc?.personal_snapshot?.pincode || selectedBundle.customer.pincode || ""}
                </p>
                <p><strong>Verification Level:</strong> {selectedBundle.kyc?.verification_level || "none"}</p>
              </div>

              <div className="rounded-2xl bg-[#FAF7F2] border border-[#E8E2D9] p-4 space-y-1.5">
                <p className="font-bold uppercase text-[10px] text-[#5B6864]">Consent &amp; Assignment</p>
                <p><strong>Active Consents:</strong> {selectedBundle.consents.filter((c) => !c.withdrawn_at).length}</p>
                <p><strong>Submissions:</strong> {selectedBundle.kyc?.submission_count || 0}</p>
                <p><strong>Assigned Reviewer:</strong> {selectedBundle.reviewerName}</p>
                <div className="flex gap-2 pt-1">
                  <select
                    value={assignReviewerId}
                    onChange={(e) => setAssignReviewerId(e.target.value)}
                    className="flex-1 rounded-lg border border-[#D8CFC4] bg-white px-2 py-1"
                  >
                    <option value="">Assign to self...</option>
                    {profiles.slice(0, 20).map((p) => (
                      <option key={p.id} value={p.id}>{p.full_name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !selectedBundle.kyc}
                    onClick={() => executeReviewAction("assign_reviewer")}
                    className="rounded-full border border-[#1F4E46] px-3 py-1 font-semibold text-[#1F4E46]"
                  >
                    Assign
                  </button>
                </div>
              </div>
            </div>

            {/* Uploaded Identity / Address / Supporting Documents */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6864]">
                Uploaded Documents ({selectedBundle.docs.length})
              </h4>
              {selectedBundle.docs.length === 0 ? (
                <p className="text-[#5B6864] rounded-2xl border border-dashed border-[#D8CFC4] p-4">
                  Customer has not uploaded any KYC documents yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedBundle.docs.map((doc) => {
                    const dt = docTypeMap.get(doc.document_type_id);
                    return (
                      <div
                        key={doc.id}
                        className="rounded-2xl border border-[#E8E2D9] p-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <FileText className="size-4 text-[#1F4E46]" />
                            <span className="font-semibold text-sm text-[#1F2B28]">
                              {dt?.document_name || "KYC Document"}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E8E2D9] text-[10px] font-semibold uppercase">
                              {doc.document_category} &middot; {doc.document_side} &middot; v{doc.document_version}
                            </span>
                            <AdminStatusBadge status={doc.document_status} />
                            {doc.scan_status === "quarantined" && (
                              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-bold">
                                QUARANTINED
                              </span>
                            )}
                          </div>
                          <p className="text-[#5B6864]">
                            {doc.original_filename} &middot; {(Number(doc.file_size || 0) / 1024).toFixed(0)} KB
                            {doc.masked_identifier_last4 ? ` · ****${doc.masked_identifier_last4}` : ""}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewSignedDocument(doc)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#1F4E46]/30 text-[#1F4E46] px-3 py-1.5 font-semibold hover:bg-[#E8F1EE]"
                          >
                            <ExternalLink className="size-3.5" /> View Securely (120s)
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => executeReviewAction("approve", doc.id)}
                            className="rounded-full bg-emerald-700 text-white px-3 py-1.5 font-semibold"
                          >
                            Approve Doc
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => executeReviewAction("request_correction", doc.id)}
                            className="rounded-full bg-amber-600 text-white px-3 py-1.5 font-semibold"
                          >
                            Request Fix
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => executeReviewAction("reject", doc.id)}
                            className="rounded-full bg-red-700 text-white px-3 py-1.5 font-semibold"
                          >
                            Reject Doc
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Reviewer Decision Controls */}
            {selectedBundle.kyc && (
              <div className="rounded-2xl border border-[#1F4E46]/25 bg-[#E8F1EE]/40 p-5 space-y-4">
                <h4 className="font-display text-base font-semibold text-[#1F2B28]">
                  Final Verification Decision &amp; Internal Notes
                </h4>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-[#1F2B28]">Verification Method</label>
                    <select
                      value={verificationMethod}
                      onChange={(e) => setVerificationMethod(e.target.value)}
                      className="mt-1 w-full h-10 rounded-xl border border-[#D8CFC4] bg-white px-3"
                    >
                      <option value="manual_document_review">Manual Document Review</option>
                      <option value="offline_xml_review">Offline XML / Masked Aadhaar Review</option>
                      <option value="in_person_care_desk">In-Person Care Desk Verification</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-[#1F2B28]">Validity Window (Days)</label>
                    <input
                      type="number"
                      min={30}
                      max={1825}
                      value={expiryDays}
                      onChange={(e) => setExpiryDays(Number(e.target.value) || 730)}
                      className="mt-1 w-full h-10 rounded-xl border border-[#D8CFC4] bg-white px-3"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-[#1F2B28]">
                    Customer-Facing Rejection Reason / Correction Instructions (Mandatory for Reject or Request Correction)
                  </label>
                  <textarea
                    rows={2}
                    value={reviewActionReason}
                    onChange={(e) => setReviewActionReason(e.target.value)}
                    placeholder="e.g., Back side of Driving Licence is cropped. Please upload an uncropped image showing address clearly."
                    className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white p-3"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#1F2B28]">
                    Private Internal Reviewer Notes (Strictly hidden from customer)
                  </label>
                  <div className="flex gap-2 mt-1">
                    <input
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder="Internal compliance audit note..."
                      className="flex-1 h-10 rounded-xl border border-[#D8CFC4] bg-white px-3"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => executeReviewAction("add_note")}
                      className="rounded-full border border-[#1F4E46] bg-white px-4 font-semibold text-[#1F4E46]"
                    >
                      Save Note
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeReviewAction("mark_under_review")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 text-sky-900 px-4 py-2 font-semibold"
                  >
                    <Clock className="size-3.5" /> Mark Under Review
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeReviewAction("approve")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1F4E46] hover:bg-[#173a34] text-white px-5 py-2 font-semibold"
                  >
                    <CheckCircle2 className="size-3.5" /> Approve Full KYC
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeReviewAction("request_correction")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 text-white px-4 py-2 font-semibold"
                  >
                    <AlertTriangle className="size-3.5" /> Request Correction
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeReviewAction("reject")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-red-700 text-white px-4 py-2 font-semibold"
                  >
                    <XCircle className="size-3.5" /> Reject KYC
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeReviewAction("waive_exception")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC4] bg-white text-[#1F2B28] px-4 py-2 font-semibold"
                  >
                    <UserCheck className="size-3.5" /> Grant Booking Exception
                  </button>
                </div>
              </div>
            )}

            {/* Verification Reviews & Immutable Audit Log */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#E8E2D9] p-4 space-y-2">
                <h5 className="font-bold uppercase text-[10px] text-[#5B6864] flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-[#1F4E46]" /> Review History &amp; Internal Notes ({selectedBundle.reviews.length})
                </h5>
                {selectedBundle.reviews.length === 0 ? (
                  <p className="text-[#5B6864]">No reviewer decisions yet.</p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {selectedBundle.reviews.map((rv) => (
                      <div key={rv.id} className="rounded-xl bg-[#FAF7F2] p-2.5 space-y-0.5">
                        <div className="flex justify-between font-semibold text-[#1F2B28]">
                          <span>{rv.review_action.replace(/_/g, " ")}</span>
                          <span className="text-[10px] text-[#5B6864]">
                            {new Date(rv.reviewed_at).toLocaleString("en-IN")}
                          </span>
                        </div>
                        {rv.review_reason && <p className="text-[#1F2B28]">Reason: {rv.review_reason}</p>}
                        {rv.internal_notes && <p className="text-[#742F43] italic">Internal: {rv.internal_notes}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#E8E2D9] p-4 space-y-2">
                <h5 className="font-bold uppercase text-[10px] text-[#5B6864] flex items-center gap-1.5">
                  <History className="size-3.5 text-[#742F43]" /> Immutable KYC Audit Trail ({selectedBundle.logs.length})
                </h5>
                {selectedBundle.logs.length === 0 ? (
                  <p className="text-[#5B6864]">No audit entries recorded yet.</p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {selectedBundle.logs.slice(0, 12).map((l) => (
                      <div key={l.id} className="rounded-xl bg-[#FAF7F2] p-2.5 flex justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#1F2B28]">{l.action}</p>
                          <p className="text-[10px] text-[#5B6864]">
                            {l.actor_role} {l.previous_status && l.new_status ? `· ${l.previous_status} → ${l.new_status}` : ""}
                          </p>
                        </div>
                        <span className="text-[10px] text-[#5B6864] shrink-0">
                          {new Date(l.created_at).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
