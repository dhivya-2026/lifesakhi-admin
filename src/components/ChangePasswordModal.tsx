import { useState } from "react";
import { KeyRound, Loader2, X, CheckCircle2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import { PasswordInput } from "./PasswordInput";

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!supabase) {
      setError("Authentication service is not configured.");
      return;
    }

    setSaving(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
      if (err) {
        setError(err.message);
      } else {
        setSuccess(true);
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E8E2D9] p-6 sm:p-7 shadow-xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="size-9 rounded-xl bg-[#E8F1EE] text-[#1F4E46] grid place-items-center">
              <KeyRound className="size-4.5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#1F2B28]">Change Password</h2>
              <p className="text-[11px] text-[#5B6864]">Updates your central LifeSakhi password</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-full text-[#5B6864] hover:bg-[#FAF7F2]"
          >
            <X className="size-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}
        {success && (
          <div className="p-3 rounded-xl bg-[#E8F1EE] border border-[#1F4E46]/25 text-xs text-[#1F4E46] flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>Password updated successfully across your LifeSakhi account.</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#1F2B28]">New Password (min 8 characters)</label>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[#1F2B28]">Confirm New Password</label>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#D8CFC4] text-xs font-semibold text-[#1F2B28] hover:bg-[#FAF7F2]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1F4E46] hover:bg-[#173d36] text-white text-xs font-semibold"
            >
              {saving && <Loader2 className="size-3.5 animate-spin" />}
              Update Password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
