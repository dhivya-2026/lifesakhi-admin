import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, LogIn, Loader2 } from "lucide-react";
import { supabase, ADMIN_APP_CONFIG } from "../lib/supabase";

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

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 p-8 space-y-5">
        <a href={ADMIN_APP_CONFIG.websiteUrl} className="text-xs text-stone-500 hover:underline">&larr; LifeSakhi Main Site</a>
        <div className="flex items-center gap-2 text-amber-700">
          <ShieldCheck className="size-6" />
          <h1 className="text-xl font-bold text-slate-900">LifeSakhi Admin Command Login</h1>
        </div>
        <p className="text-xs text-slate-500">Provisioned administrative accounts only. No self-registration.</p>
        {error && <div className="p-3 rounded-xl bg-red-50 text-xs text-red-700">{error}</div>}
        <form onSubmit={handleLogin} className="space-y-3">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin Email" className="w-full h-11 rounded-xl border border-stone-300 px-3 text-sm" />
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full h-11 rounded-xl border border-stone-300 px-3 text-sm" />
          <button type="submit" disabled={loading} className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />} Sign In
          </button>
        </form>
      </div>
    </div>
  );
}
