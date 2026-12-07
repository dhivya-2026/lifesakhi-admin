import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { KeyRound, Loader2, CheckCircle2, ArrowLeft } from "lucide-react";
import { supabase } from "../lib/supabase";
import { PasswordInput } from "../components/PasswordInput";

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (newPassword !== confirmPassword) return setError("Passwords do not match.");
    if (!supabase) return setError("Supabase not configured.");

    setSaving(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password: newPassword });
      if (err) {
        setError(err.message);
      } else {
        setDone(true);
        setTimeout(() => navigate("/dashboard", { replace: true }), 1800);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E8E2D9] p-8 shadow-sm space-y-5">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-[#5B6864] hover:text-[#1F4E46]">
          <ArrowLeft className="size-3.5" /> Back to Sign In
        </Link>

        <div className="flex items-center gap-2.5">
          <span className="size-10 rounded-xl bg-[#E8F1EE] text-[#1F4E46] grid place-items-center">
            <KeyRound className="size-5" />
          </span>
          <div>
            <h1 className="font-display text-xl font-semibold text-[#1F2B28]">Set New Password</h1>
            <p className="text-xs text-[#5B6864]">Choose a strong password for your LifeSakhi account</p>
          </div>
        </div>

        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>}
        {done ? (
          <div className="p-4 rounded-xl bg-[#E8F1EE] border border-[#1F4E46]/25 text-xs text-[#1F4E46] flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>Password updated! Redirecting you to your dashboard...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#1F2B28]">New Password (min 8 chars)</label>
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
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-full bg-[#1F4E46] hover:bg-[#173d36] text-white font-semibold text-sm flex items-center justify-center gap-2"
            >
              {saving && <Loader2 className="size-4 animate-spin" />}
              Save New Password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
