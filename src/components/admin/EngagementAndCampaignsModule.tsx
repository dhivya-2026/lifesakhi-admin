import { useMemo, useState } from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  Gift,
  Plus,
  Share2,
  Star,
  TicketPercent,
  Users,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { canApproveFinanceActions, canExportAdminReports } from "../../lib/adminPermissions";
import { AdminEmptyState, AdminStatusBadge } from "./AdminUi";

function formatInr(n: number) {
  return `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
}

export function EngagementAndCampaignsModule({
  initialSubTab = "vouchers",
  role,
  campaigns,
  vouchers,
  customerVouchers,
  redemptions,
  rewardRules,
  rewardWallets,
  referrals,
  referralPrograms,
  customerFeedback,
  complaints,
  sahas,
  customers,
  bookings,
  onLogAdminAction,
  onRefresh,
  onNotice,
}: {
  initialSubTab?: "vouchers" | "feedback" | "analytics";
  role: string;
  campaigns: any[];
  vouchers: any[];
  customerVouchers: any[];
  redemptions: any[];
  rewardRules: any[];
  rewardWallets: any[];
  referrals: any[];
  referralPrograms: any[];
  customerFeedback: any[];
  complaints: any[];
  sahas: any[];
  customers: any[];
  bookings: any[];
  onLogAdminAction: (action: string, targetId: string, desc: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<"vouchers" | "feedback" | "analytics">(initialSubTab);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Voucher Form
  const [newCode, setNewCode] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"percentage" | "fixed">("fixed");
  const [newValue, setNewValue] = useState(200);
  const [newMaxCap, setNewMaxCap] = useState(300);
  const [newMinBooking, setNewMinBooking] = useState(1000);
  const [newMinDays, setNewMinDays] = useState(1);
  const [newLimit, setNewLimit] = useState<string>("100");
  const [newCustomerOnly, setNewCustomerOnly] = useState(false);

  // Assign Voucher Manually
  const [assignVoucherId, setAssignVoucherId] = useState("");
  const [assignCustomerId, setAssignCustomerId] = useState("");

  // Feedback Filters
  const [fbCityFilter, setFbCityFilter] = useState("all");
  const [fbRatingFilter, setFbRatingFilter] = useState("all");

  const canManageCampaigns = canApproveFinanceActions(role) || role === "operations_admin";
  const canExport = canExportAdminReports(role);

  const sahaMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of sahas) m.set(s.attendant_id, s.full_name || s.attendant_id);
    return m;
  }, [sahas]);

  const toggleCampaignActive = async (c: any) => {
    if (!supabase || !canManageCampaigns) return;
    setBusyId(c.id);
    const next = !c.is_active;
    const { error } = await supabase
      .from("voucher_campaigns")
      .update({ is_active: next, updated_by: role, updated_at: new Date().toISOString() })
      .eq("id", c.id);
    if (error) onNotice(error.message);
    else {
      // Also sync linked vouchers cleanly so toggling campaign activates/pauses child voucher
      await supabase.from("vouchers").update({ is_active: next, updated_by: role }).eq("campaign_id", c.id);
      await onLogAdminAction(`campaign.${next ? "activated" : "paused"}`, c.campaign_code, `Campaign ${c.name} set to ${next}`);
      await onRefresh();
      onNotice(`Campaign "${c.name}" ${next ? "activated" : "paused"}.`);
    }
    setBusyId(null);
  };

  const toggleVoucherActive = async (v: any) => {
    if (!supabase || !canManageCampaigns) return;
    setBusyId(v.id);
    const next = !v.is_active;
    const { error } = await supabase
      .from("vouchers")
      .update({ is_active: next, updated_by: role, updated_at: new Date().toISOString() })
      .eq("id", v.id);
    if (error) onNotice(error.message);
    else {
      if (next && v.campaign_id) {
        await supabase.from("voucher_campaigns").update({ is_active: true }).eq("id", v.campaign_id);
      }
      await onLogAdminAction(`voucher.${next ? "activated" : "paused"}`, v.code, `Voucher ${v.code} set to ${next}`);
      await onRefresh();
      onNotice(`Voucher ${v.code} ${next ? "activated" : "paused"}.`);
    }
    setBusyId(null);
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !canManageCampaigns || !newCode.trim() || !newTitle.trim()) return;
    setBusyId("create_voucher");
    const cleanCode = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const { error } = await supabase.from("vouchers").insert({
      code: cleanCode,
      title: newTitle.trim(),
      description: `${newType === "percentage" ? `${newValue}% off` : `₹${newValue} off`} (Min booking ₹${newMinBooking})`,
      discount_type: newType,
      discount_value: Number(newValue),
      max_discount_inr: newType === "percentage" ? Number(newMaxCap) : Number(newValue),
      min_booking_value_inr: Number(newMinBooking),
      min_duration_days: Number(newMinDays),
      new_customer_only: newCustomerOnly,
      total_redemption_limit: newLimit ? Number(newLimit) : null,
      is_active: true,
      created_by: role,
    });
    if (error) onNotice(`Could not create voucher: ${error.message}`);
    else {
      await onLogAdminAction("voucher.created", cleanCode, `Created voucher ${cleanCode}`);
      setNewCode("");
      setNewTitle("");
      await onRefresh();
      onNotice(`Voucher ${cleanCode} created and activated.`);
    }
    setBusyId(null);
  };

  const handleManualAssignVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !assignVoucherId || !assignCustomerId) return;
    setBusyId("assign_cv");
    const { error } = await supabase.from("customer_vouchers").upsert(
      {
        customer_id: assignCustomerId,
        voucher_id: assignVoucherId,
        assigned_reason: "admin_manual_distribution",
        status: "available",
      },
      { onConflict: "customer_id,voucher_id" }
    );
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("voucher.assigned", assignCustomerId, `Assigned voucher ${assignVoucherId}`);
      await onRefresh();
      onNotice("Voucher distributed to customer wallet.");
    }
    setBusyId(null);
  };

  const toggleRewardRule = async (r: any) => {
    if (!supabase || !canManageCampaigns) return;
    setBusyId(r.id);
    const { error } = await supabase.from("reward_rules").update({ is_active: !r.is_active }).eq("id", r.id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("reward_rule.toggled", r.rule_code, `Reward rule active=${!r.is_active}`);
      await onRefresh();
    }
    setBusyId(null);
  };

  const toggleReferralProgram = async (p: any) => {
    if (!supabase || !canManageCampaigns) return;
    setBusyId(p.id);
    const { error } = await supabase.from("referral_programs").update({ is_active: !p.is_active }).eq("id", p.id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("referral_program.toggled", p.program_code, `Referral program active=${!p.is_active}`);
      await onRefresh();
    }
    setBusyId(null);
  };

  const settleCompletedBookingRewards = async (bookingId: string) => {
    if (!supabase) return;
    setBusyId(`rwd-${bookingId}`);
    const { data, error } = await supabase.rpc("issue_booking_engagement_rewards", { p_booking_id: bookingId });
    if (error) onNotice(error.message);
    else {
      await onRefresh();
      onNotice(
        `Settled rewards for ${bookingId}: Booking Credit ₹${data?.booking_reward_inr || 0}, Referral Credit ₹${data?.referral_reward_inr || 0}.`
      );
    }
    setBusyId(null);
  };

  const respondToFeedback = async (fbId: string) => {
    if (!supabase) return;
    const text = window.prompt("Enter Admin response visible to Customer on this review:", "");
    if (!text || !text.trim()) return;
    setBusyId(fbId);
    const { error } = await supabase
      .from("customer_feedback")
      .update({
        admin_response: text.trim(),
        admin_responded_at: new Date().toISOString(),
        admin_review_status: "resolved",
      })
      .eq("id", fbId);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("feedback.responded", fbId, "Admin replied to customer review");
      await onRefresh();
      onNotice("Admin response saved on feedback review.");
    }
    setBusyId(null);
  };

  const toggleTestimonialApproval = async (fb: any) => {
    if (!supabase || !fb.testimonial_publish_consent) return;
    setBusyId(fb.id);
    const next = !fb.testimonial_approved_by_admin;
    const { error } = await supabase
      .from("customer_feedback")
      .update({ testimonial_approved_by_admin: next })
      .eq("id", fb.id);
    if (error) onNotice(error.message);
    else {
      await onLogAdminAction("feedback.testimonial_toggled", fb.id, `Public approval=${next}`);
      await onRefresh();
    }
    setBusyId(null);
  };

  // Engagement & ROI Analytics Calculations (Strictly Real DB Rows)
  const roiStats = useMemo(() => {
    const activeVouchersCount = vouchers.filter((v) => v.is_active).length;
    const totalDistributed = customerVouchers.length;
    const activeRedemptions = redemptions.filter((r) => r.status !== "reversed");
    const totalDiscountsInr = activeRedemptions.reduce((s, r) => s + Number(r.discount_amount_inr || 0), 0);
    const attributedGrossInr = activeRedemptions.reduce((s, r) => s + Number(r.base_amount_inr || 0), 0);
    const attributedNetInr = activeRedemptions.reduce((s, r) => s + Number(r.final_payable_inr || 0), 0);
    const redemptionRate = totalDistributed > 0 ? Math.round((activeRedemptions.length / totalDistributed) * 100) : 0;
    const rewardLiabilityInr = rewardWallets.reduce((s, w) => s + Number(w.available_balance_inr || 0), 0);
    const convertedReferrals = referrals.filter((r) => r.status === "rewarded" || r.status === "completed_verified").length;
    const referralRate = referrals.length > 0 ? Math.round((convertedReferrals / referrals.length) * 100) : 0;

    return {
      activeVouchersCount,
      totalDistributed,
      redeemedCount: activeRedemptions.length,
      redemptionRate,
      totalDiscountsInr,
      attributedGrossInr,
      attributedNetInr,
      rewardLiabilityInr,
      convertedReferrals,
      referralRate,
    };
  }, [vouchers, customerVouchers, redemptions, rewardWallets, referrals]);

  const csatStats = useMemo(() => {
    if (customerFeedback.length === 0) {
      return { avgOverall: 0, avgSaha: 0, avgService: 0, avgCoord: 0, positivePct: 0, negativePct: 0 };
    }
    const avg = (arr: number[]) => (arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : 0);
    const overall = customerFeedback.map((f) => Number(f.overall_rating || 0)).filter(Boolean);
    const saha = customerFeedback.map((f) => Number(f.saha_rating || 0)).filter(Boolean);
    const svc = customerFeedback.map((f) => Number(f.service_quality_rating || 0)).filter(Boolean);
    const coord = customerFeedback.map((f) => Number(f.coordination_rating || 0)).filter(Boolean);
    const pos = customerFeedback.filter((f) => Number(f.overall_rating) >= 4).length;
    const neg = customerFeedback.filter((f) => Number(f.overall_rating) <= 2).length;
    return {
      avgOverall: avg(overall),
      avgSaha: avg(saha),
      avgService: avg(svc),
      avgCoord: avg(coord),
      positivePct: Math.round((pos / customerFeedback.length) * 100),
      negativePct: Math.round((neg / customerFeedback.length) * 100),
    };
  }, [customerFeedback]);

  const sahaScorecards = useMemo(() => {
    const map = new Map<string, { ratings: number[]; complaintsCount: number }>();
    for (const f of customerFeedback) {
      if (!f.attendant_id || !f.saha_rating) continue;
      const cur = map.get(f.attendant_id) || { ratings: [], complaintsCount: 0 };
      cur.ratings.push(Number(f.saha_rating));
      map.set(f.attendant_id, cur);
    }
    for (const c of complaints) {
      if (!c.attendant_id) continue;
      const cur = map.get(c.attendant_id) || { ratings: [], complaintsCount: 0 };
      cur.complaintsCount += 1;
      map.set(c.attendant_id, cur);
    }
    return Array.from(map.entries()).map(([attId, info]) => ({
      attendantId: attId,
      name: sahaMap.get(attId) || attId,
      reviewCount: info.ratings.length,
      avgSahaRating: info.ratings.length
        ? Number((info.ratings.reduce((a, b) => a + b, 0) / info.ratings.length).toFixed(2))
        : 0,
      complaintsCount: info.complaintsCount,
    }));
  }, [customerFeedback, complaints, sahaMap]);

  const filteredFeedback = useMemo(() => {
    return customerFeedback.filter((f) => {
      if (fbCityFilter !== "all" && (f.city || "") !== fbCityFilter) return false;
      if (fbRatingFilter === "low" && Number(f.overall_rating) > 2) return false;
      if (fbRatingFilter === "mid" && Number(f.overall_rating) !== 3) return false;
      if (fbRatingFilter === "high" && Number(f.overall_rating) < 4) return false;
      return true;
    });
  }, [customerFeedback, fbCityFilter, fbRatingFilter]);

  const exportCampaignCsv = async () => {
    if (!canExport) return;
    const rows = vouchers.map((v) => ({
      Code: v.code,
      Title: v.title,
      Type: v.discount_type,
      Value: v.discount_value,
      Used: v.redemptions_used,
      Active: v.is_active ? "Yes" : "No",
    }));
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(","), ...rows.map((r) => headers.map((h) => `"${String((r as any)[h] ?? "")}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lifesakhi-vouchers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    await onLogAdminAction("report.voucher_csv", "vouchers", `Exported ${rows.length} voucher campaign rows`);
  };

  const completedBookingsPendingReward = bookings.filter((b) => b.booking_status === "completed").slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1F2B28]">
            Customer Engagement, Vouchers &amp; Quality Governance
          </h2>
          <p className="text-xs text-[#5B6864]">
            Control promotional campaigns, loyalty rules, Sakhi Share referrals, 4-dimension CSAT reviews, and campaign ROI.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "vouchers", label: `Vouchers & Rewards (${vouchers.length})` },
            { id: "feedback", label: `Feedback & Saha Scores (${customerFeedback.length})` },
            { id: "analytics", label: "Engagement & ROI Analytics" },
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

      {subTab === "vouchers" && (
        <div className="space-y-6">
          {/* Voucher Campaigns & Seeded Catalogue Control */}
          <div className="card-soft p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28]">
                Promotional Campaigns ({campaigns.length})
              </h3>
              {canExport && (
                <button type="button" onClick={exportCampaignCsv} className="inline-flex items-center gap-1.5 rounded-full border border-[#D8CFC4] px-3.5 py-1.5 text-xs font-semibold">
                  <Download className="size-3.5" /> Export Campaign CSV
                </button>
              )}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {campaigns.map((c) => (
                <div key={c.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 flex flex-col justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#1F4E46]">{c.campaign_code}</span>
                      <AdminStatusBadge status={c.is_active ? "active" : "suspended"} />
                    </div>
                    <p className="font-semibold text-sm text-[#1F2B28] mt-1">{c.name}</p>
                    <p className="text-[#5B6864] mt-0.5">{c.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === c.id || !canManageCampaigns}
                    onClick={() => toggleCampaignActive(c)}
                    className="rounded-full border border-[#1F4E46]/30 bg-white text-[#1F4E46] px-3 py-1.5 font-semibold hover:bg-[#E8F1EE] disabled:opacity-45"
                  >
                    {c.is_active ? "Pause Campaign" : "Activate Campaign"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Create Voucher Form */}
            <form onSubmit={handleCreateVoucher} className="lg:col-span-5 card-soft p-5 space-y-3 text-xs">
              <h3 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
                <Plus className="size-4 text-[#1F4E46]" /> Create Configurable Voucher
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input required value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="Code (e.g. CARE250)" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2 font-mono uppercase" />
                <input required value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Display Title" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select value={newType} onChange={(e) => setNewType(e.target.value as typeof newType)} className="rounded-xl border border-[#D8CFC4] bg-white px-2.5 py-2">
                  <option value="fixed">Fixed ₹</option>
                  <option value="percentage">Percent %</option>
                </select>
                <input type="number" min={1} value={newValue} onChange={(e) => setNewValue(Number(e.target.value))} placeholder="Value" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
                <input type="number" min={0} value={newMaxCap} onChange={(e) => setNewMaxCap(Number(e.target.value))} placeholder="Max Cap ₹" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={0} value={newMinBooking} onChange={(e) => setNewMinBooking(Number(e.target.value))} placeholder="Min Order ₹" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
                <input type="number" min={1} value={newMinDays} onChange={(e) => setNewMinDays(Number(e.target.value))} placeholder="Min Days" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
                <input type="number" min={1} value={newLimit} onChange={(e) => setNewLimit(e.target.value)} placeholder="Usage Cap" className="rounded-xl border border-[#D8CFC4] bg-[#FAF7F2] px-3 py-2" />
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={newCustomerOnly} onChange={(e) => setNewCustomerOnly(e.target.checked)} />
                <span>Restrict to First-Time / New Customers</span>
              </label>
              <button type="submit" disabled={busyId === "create_voucher" || !canManageCampaigns} className="w-full rounded-full bg-[#1F4E46] text-white py-2.5 font-semibold disabled:opacity-45">
                Create &amp; Publish Voucher
              </button>
            </form>

            {/* Manual Voucher Distribution & Rewards Rules */}
            <div className="lg:col-span-7 space-y-5">
              <form onSubmit={handleManualAssignVoucher} className="card-soft p-5 space-y-3 text-xs">
                <h3 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
                  <Gift className="size-4 text-[#1F4E46]" /> Assign Voucher to Customer Wallet
                </h3>
                <div className="grid sm:grid-cols-3 gap-2">
                  <select required value={assignVoucherId} onChange={(e) => setAssignVoucherId(e.target.value)} className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                    <option value="">Select Voucher...</option>
                    {vouchers.map((v) => (
                      <option key={v.id} value={v.id}>{v.code} — {v.title}</option>
                    ))}
                  </select>
                  <select required value={assignCustomerId} onChange={(e) => setAssignCustomerId(e.target.value)} className="rounded-xl border border-[#D8CFC4] bg-white px-3 py-2">
                    <option value="">Select Customer...</option>
                    {customers.map((c) => (
                      <option key={c.customer_id} value={c.customer_id}>{c.full_name || c.customer_id}</option>
                    ))}
                  </select>
                  <button type="submit" disabled={busyId === "assign_cv"} className="rounded-full bg-[#1F4E46] text-white px-4 py-2 font-semibold">
                    Assign Voucher
                  </button>
                </div>
              </form>

              <div className="card-soft p-5 space-y-3 text-xs">
                <h3 className="font-display text-lg font-semibold text-[#1F2B28] flex items-center gap-2">
                  <Award className="size-4 text-[#1F4E46]" /> Rewards &amp; Sakhi Share Rules
                </h3>
                {rewardRules.map((r) => (
                  <div key={r.id} className="rounded-xl bg-[#FAF7F2] border border-[#E8E2D9] p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{r.title} ({formatInr(r.reward_amount_inr)})</p>
                      <p className="text-[#5B6864]">Trigger: {r.trigger_event} · Min Booking {formatInr(r.min_booking_value_inr)}</p>
                    </div>
                    <button type="button" onClick={() => toggleRewardRule(r)} className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-semibold">
                      {r.is_active ? "Active (Pause)" : "Paused (Activate)"}
                    </button>
                  </div>
                ))}
                {referralPrograms.map((p) => (
                  <div key={p.id} className="rounded-xl bg-[#FAF7F2] border border-[#E8E2D9] p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#1F2B28]">{p.name}</p>
                      <p className="text-[#5B6864]">Referrer: {formatInr(p.referrer_reward_inr)} · Referee: {formatInr(p.referee_discount_inr)}</p>
                    </div>
                    <button type="button" onClick={() => toggleReferralProgram(p)} className="rounded-full border border-[#D8CFC4] bg-white px-3 py-1 font-semibold">
                      {p.is_active ? "Active (Pause)" : "Paused (Activate)"}
                    </button>
                  </div>
                ))}
                {completedBookingsPendingReward.length > 0 && (
                  <div className="pt-2 border-t border-[#E8E2D9] flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#5B6864]">Settle completion rewards:</span>
                    {completedBookingsPendingReward.map((b) => (
                      <button
                        key={b.booking_id}
                        type="button"
                        disabled={busyId === `rwd-${b.booking_id}`}
                        onClick={() => settleCompletedBookingRewards(b.booking_id)}
                        className="rounded-full bg-[#E8F1EE] text-[#1F4E46] px-3 py-1 font-semibold"
                      >
                        Settle {b.booking_id}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* All Voucher Codes List */}
          <div className="card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Voucher Catalogue ({vouchers.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9]">
                  <tr>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Offer</th>
                    <th className="py-2.5 px-3">Constraints</th>
                    <th className="py-2.5 px-3">Used</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {vouchers.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 px-3 font-mono font-bold text-[#1F4E46]">{v.code}</td>
                      <td className="py-2.5 px-3">{v.title}</td>
                      <td className="py-2.5 px-3 text-[#5B6864]">Min {formatInr(v.min_booking_value_inr)} · {v.min_duration_days}d+</td>
                      <td className="py-2.5 px-3 font-semibold">{v.redemptions_used}{v.total_redemption_limit ? ` / ${v.total_redemption_limit}` : ""}</td>
                      <td className="py-2.5 px-3"><AdminStatusBadge status={v.is_active ? "active" : "suspended"} /></td>
                      <td className="py-2.5 px-3 text-right">
                        <button type="button" disabled={busyId === v.id || !canManageCampaigns} onClick={() => toggleVoucherActive(v)} className="rounded-full border border-[#D8CFC4] px-3 py-1 font-semibold hover:border-[#1F4E46]">
                          {v.is_active ? "Pause" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === "feedback" && (
        <div className="space-y-6">
          <div className="card-soft p-4 flex flex-wrap gap-3 items-center justify-between text-xs">
            <div className="flex flex-wrap gap-2">
              <select value={fbRatingFilter} onChange={(e) => setFbRatingFilter(e.target.value)} className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-1.5 font-medium">
                <option value="all">All Ratings</option>
                <option value="low">Priority Review (1–2 ★)</option>
                <option value="mid">Improvement Review (3 ★)</option>
                <option value="high">Positive (4–5 ★)</option>
              </select>
              <select value={fbCityFilter} onChange={(e) => setFbCityFilter(e.target.value)} className="rounded-full border border-[#D8CFC4] bg-white px-3.5 py-1.5 font-medium">
                <option value="all">All Cities</option>
                {["Bengaluru", "Chennai", "Hyderabad", "Coimbatore"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <span className="text-[#5B6864] font-semibold">Showing {filteredFeedback.length} verified reviews</span>
          </div>

          {/* Reviews Queue */}
          <div className="card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">4-Dimension Customer Feedback Queue</h3>
            {filteredFeedback.length === 0 ? (
              <AdminEmptyState icon={<Star className="size-5" />} title="No customer feedback matching filter" description="Submitted customer ratings across Saha, Service Quality, and Coordination appear here." />
            ) : (
              filteredFeedback.map((f) => (
                <div key={f.id} className="rounded-2xl border border-[#E8E2D9] bg-[#FAF7F2] p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-[#1F2B28]">{f.booking_id} · {f.city || "South India"}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">Overall {f.overall_rating}/5</span>
                      <AdminStatusBadge status={f.admin_review_status || "none"} />
                    </div>
                    <div className="flex gap-2">
                      {f.testimonial_publish_consent && (
                        <button type="button" onClick={() => toggleTestimonialApproval(f)} className="rounded-full border border-emerald-300 bg-emerald-50 text-emerald-800 px-3 py-1 font-semibold">
                          {f.testimonial_approved_by_admin ? "Approved Public Testimonial" : "Approve Testimonial"}
                        </button>
                      )}
                      <button type="button" onClick={() => respondToFeedback(f.id)} className="rounded-full bg-[#1F4E46] text-white px-3 py-1 font-semibold">
                        Respond
                      </button>
                    </div>
                  </div>
                  <p className="text-[#5B6864]">
                    {f.saha_rating ? `Saha (${sahaMap.get(f.attendant_id) || f.attendant_id}): ${f.saha_rating}/5 · ` : ""}
                    Service Quality: {f.service_quality_rating}/5 · Care Desk Coordination: {f.coordination_rating}/5
                  </p>
                  {f.written_review && <p className="text-[#1F2B28] italic">"{f.written_review}"</p>}
                  {f.improvement_suggestions && <p className="text-[#5B6864]"><strong>Private Improvement Note:</strong> {f.improvement_suggestions}</p>}
                  {f.admin_response && <p className="text-[#1F4E46]"><strong>Admin Response:</strong> {f.admin_response}</p>}
                </div>
              ))
            )}
          </div>

          {/* Saha Contextual Performance Table */}
          <div className="card-soft p-5 space-y-3">
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">Saha Performance Context (With Review Sample Size)</h3>
            {sahaScorecards.length === 0 ? (
              <p className="text-xs text-[#5B6864]">Saha performance metrics populate once booking reviews are submitted.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF7F2] border-b border-[#E8E2D9]">
                    <tr>
                      <th className="py-2.5 px-3">Saha</th>
                      <th className="py-2.5 px-3">Avg Saha Score</th>
                      <th className="py-2.5 px-3">Verified Review Count</th>
                      <th className="py-2.5 px-3">Complaints Count</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE4]">
                    {sahaScorecards.map((sc) => (
                      <tr key={sc.attendantId}>
                        <td className="py-2.5 px-3 font-semibold">{sc.name}</td>
                        <td className="py-2.5 px-3 font-bold text-[#1F4E46]">{sc.avgSahaRating > 0 ? `${sc.avgSahaRating}/5` : "—"}</td>
                        <td className="py-2.5 px-3">{sc.reviewCount} review(s) {sc.reviewCount < 3 && <span className="text-[10px] text-[#5B6864]">(small sample)</span>}</td>
                        <td className="py-2.5 px-3">{sc.complaintsCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "analytics" && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card-soft p-5"><TicketPercent className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Active Vouchers / Distributed</p><p className="text-2xl font-bold mt-1">{roiStats.activeVouchersCount} / {roiStats.totalDistributed}</p></div>
            <div className="card-soft p-5"><BarChart3 className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Redemptions &amp; Rate</p><p className="text-2xl font-bold mt-1">{roiStats.redeemedCount} ({roiStats.redemptionRate}%)</p></div>
            <div className="card-soft p-5"><Award className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Discounts Granted / Net Attributed</p><p className="text-xl font-bold mt-1">{formatInr(roiStats.totalDiscountsInr)} / {formatInr(roiStats.attributedNetInr)}</p></div>
            <div className="card-soft p-5"><Share2 className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Reward Liability &amp; Referral Conv.</p><p className="text-xl font-bold mt-1">{formatInr(roiStats.rewardLiabilityInr)} · {roiStats.referralRate}%</p></div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card-soft p-5"><Star className="size-4 text-amber-600" /><p className="text-xs text-[#5B6864] mt-2">Overall CSAT</p><p className="text-2xl font-bold mt-1">{csatStats.avgOverall}/5</p></div>
            <div className="card-soft p-5"><Users className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Avg Saha Dimension</p><p className="text-2xl font-bold mt-1">{csatStats.avgSaha}/5</p></div>
            <div className="card-soft p-5"><CheckCircle2 className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Avg Service Quality</p><p className="text-2xl font-bold mt-1">{csatStats.avgService}/5</p></div>
            <div className="card-soft p-5"><BarChart3 className="size-4 text-[#1F4E46]" /><p className="text-xs text-[#5B6864] mt-2">Avg Coordination (+ve / -ve)</p><p className="text-xl font-bold mt-1">{csatStats.avgCoord}/5 ({csatStats.positivePct}% / {csatStats.negativePct}%)</p></div>
          </div>
        </div>
      )}
    </div>
  );
}
