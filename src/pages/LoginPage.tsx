import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, LogIn, Loader2 } from "lucide-react";
import { supabase, ADMIN_APP_CONFIG } from "../lib/supabase";
import { PasswordInput } from "../components/PasswordInput";

export const ALLOWED_ADMIN_ROLES = [
  "super_admin",
  "operations_admin",
  "city_admin",
  "finance_admin",
  "support_agent",
  "verification_manager",
  "recruitment_manager",
] as const;

export function isAuthorizedAdminRole(role?: string | null): boolean {
  if (!role) return false;
  return (ALLOWED_ADMIN_ROLES as readonly string[]).includes(role);
}

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!supabase) return setError("Supabase not configured.");
    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) return setError(err.message);
      const role = String(data.user?.app_metadata?.role || "");
      if (!isAuthorizedAdminRole(role)) {
        await supabase.auth.signOut();
        return setError("Access denied: this account does not hold an authorized admin role.");
      }
      navigate("/dashboard");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordReset() {
    setError(null);
    setNotice(null);
    if (!supabase || !email.trim()) {
      return setError("Enter your provisioned admin email address first to receive a password reset link.");
    }
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (err) setError(err.message);
    else setNotice("Password reset link sent to your email.");
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E8E2D9] p-8 space-y-5 shadow-sm">
        <a href={ADMIN_APP_CONFIG.websiteUrl} className="text-xs text-[#5B6864] hover:underline">&larr; Visit LifeSakhi</a>
        <div className="flex items-center gap-2 text-amber-700">
          <ShieldCheck className="size-6" />
          <h1 className="font-display text-xl font-bold text-[#1F2B28]">LifeSakhi | Admin Login</h1>
        </div>
        <p className="text-xs text-[#5B6864]">Provisioned administrative accounts only. No self-registration.</p>
        {error && <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700">{error}</div>}
        {notice && <div className="p-3 rounded-xl bg-[#E8F1EE] text-xs text-[#1F4E46]">{notice}</div>}
        <form onSubmit={handleLogin} className="space-y-3">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin Email" className="w-full h-11 rounded-xl border border-[#D8CFC4] px-3.5 text-sm" />
          <PasswordInput required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
          <button type="submit" disabled={loading} className="w-full h-11 rounded-full bg-[#1F2B28] hover:bg-[#1F4E46] text-white font-semibold text-sm flex items-center justify-center gap-2">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />} Sign In
          </button>
        </form>
        <div className="text-center text-xs pt-2 border-t border-[#EDE0D4]">
          <button type="button" onClick={handlePasswordReset} className="text-[#1F4E46] font-medium hover:underline">
            Forgot password? Send reset link
          </button>
        </div>
      </div>
    </div>
  );
}
