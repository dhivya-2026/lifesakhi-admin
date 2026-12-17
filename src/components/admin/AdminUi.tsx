import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Info, RefreshCw, X } from "lucide-react";

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  verified: { label: "Verified", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  approved: { label: "Approved", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  active: { label: "Active", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  confirmed: { label: "Confirmed", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  saha_accepted: { label: "Saha Accepted", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  completed: { label: "Completed", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  paid: { label: "Paid", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  captured: { label: "Paid", classes: "bg-emerald-100 text-emerald-900 border-emerald-300" },
  resolved: { label: "Resolved", classes: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  submitted: { label: "Submitted", classes: "bg-sky-50 text-sky-800 border-sky-200" },
  assigned: { label: "Assigned", classes: "bg-[#E8F1EE] text-[#1F4E46] border-[#1F4E46]/25" },
  in_progress: { label: "In Progress", classes: "bg-sky-50 text-sky-800 border-sky-200" },
  pending: { label: "Pending", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  under_review: { label: "Under Review", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  open: { label: "Open", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  suspended: { label: "Suspended", classes: "bg-red-50 text-red-700 border-red-200" },
  rejected: { label: "Rejected", classes: "bg-red-50 text-red-700 border-red-200" },
  cancelled: { label: "Cancelled", classes: "bg-red-50 text-red-700 border-red-200" },
  critical: { label: "Critical", classes: "bg-red-100 text-red-900 border-red-300" },
  high: { label: "High", classes: "bg-amber-100 text-amber-900 border-amber-300" },
  not_started: { label: "Not Started", classes: "bg-stone-100 text-stone-700 border-stone-200" },
  pending_review: { label: "Pending Review", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  action_required: { label: "Action Required", classes: "bg-amber-100 text-amber-900 border-amber-300" },
  expired: { label: "Expired", classes: "bg-orange-50 text-orange-800 border-orange-200" },
  replaced: { label: "Replaced", classes: "bg-stone-100 text-stone-600 border-stone-200" },
};

export function AdminStatusBadge({ status }: { status?: string | null }) {
  const key = String(status || "pending").toLowerCase();
  const cfg = STATUS_MAP[key] || {
    label: key.replace(/_/g, " "),
    classes: "bg-stone-100 text-stone-700 border-stone-200",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
}

export function MetricInfoTooltip({ title }: { title: string }) {
  return (
    <span title={title} aria-label={title} className="inline-flex text-[#5B6864] hover:text-[#1F4E46] cursor-help">
      <Info className="size-3.5" />
    </span>
  );
}

export function AdminEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-3xl bg-[#FAF7F2] border border-dashed border-[#D8CFC4] p-7 text-center space-y-2.5">
      <div className="size-11 rounded-2xl bg-white border border-[#E8E2D9] text-[#1F4E46] grid place-items-center mx-auto">
        {icon}
      </div>
      <h3 className="font-display text-lg font-semibold text-[#1F2B28]">{title}</h3>
      <p className="text-xs text-[#5B6864] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  tone = "danger",
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: "danger" | "brand";
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-white rounded-3xl border border-[#E8E2D9] max-w-md w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className={`size-9 rounded-2xl grid place-items-center shrink-0 ${tone === "danger" ? "bg-red-50 text-red-700" : "bg-[#E8F1EE] text-[#1F4E46]"}`}>
              <AlertTriangle className="size-4.5" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#1F2B28]">{title}</h3>
          </div>
          <button type="button" onClick={onCancel} className="size-8 rounded-full border border-[#E8E2D9] grid place-items-center text-[#5B6864]">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-xs sm:text-sm text-[#5B6864] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" disabled={busy} onClick={onCancel} className="rounded-full border border-[#D8CFC4] px-4 py-2 text-xs font-semibold">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-full px-5 py-2 text-xs font-semibold text-white ${tone === "danger" ? "bg-red-700 hover:bg-red-800" : "bg-[#1F4E46] hover:bg-[#173d36]"}`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-label="Loading Admin Command Centre">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-white border border-[#E8E2D9]" />
        ))}
      </div>
      <div className="h-64 rounded-3xl bg-white border border-[#E8E2D9]" />
    </div>
  );
}

export class AdminErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected Admin error." };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[LifeSakhi Admin]", error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
          <div className="card-soft max-w-md w-full p-8 text-center space-y-4">
            <AlertTriangle className="size-10 text-red-700 mx-auto" />
            <h1 className="font-display text-2xl font-semibold">Admin Workspace Error</h1>
            <p className="text-xs text-[#5B6864]">{this.state.message}</p>
            <button type="button" onClick={() => window.location.reload()} className="inline-flex items-center gap-2 rounded-full bg-[#1F4E46] text-white px-5 py-2.5 text-xs font-semibold">
              <RefreshCw className="size-4" /> Reload Command Centre
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
