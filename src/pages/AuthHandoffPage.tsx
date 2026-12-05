import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, ShieldAlert, ArrowLeft } from "lucide-react";
import { supabase, ADMIN_APP_CONFIG } from "../lib/supabase";

const APP_LABEL = "LifeSakhi | Admin";

function matchesRole(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const r = raw.toLowerCase().trim();
  return r === "admin" || r === "super_admin" || r === "ops_admin" || r === "coordinator";
}

export function AuthHandoffPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let active = true;

    async function runExchange() {
      const code = params.get("code");
      const requestedNext = params.get("next");

      if (!code || !supabase) {
        if (active) setError("Missing or invalid handoff code. Please sign in again.");
        return;
      }

      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
        const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
        const res = await fetch(`${supabaseUrl}/functions/v1/auth-handoff`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: anonKey },
          body: JSON.stringify({ action: "exchange", code }),
        });

        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.token_hash) {
          if (active) setError(payload?.error || "Handoff code expired or already used.");
          return;
        }

        const { data: authData, error: verifyErr } = await supabase.auth.verifyOtp({
          token_hash: payload.token_hash,
          type: "magiclink",
        });

        if (verifyErr || !authData.user) {
          if (active) setError(verifyErr?.message || "Could not verify your LifeSakhi session.");
          return;
        }

        let authorised = matchesRole(authData.user.app_metadata?.role);
        if (!authorised && Array.isArray(authData.user.app_metadata?.roles)) {
          authorised = authData.user.app_metadata.roles.some(matchesRole);
        }
        if (!authorised) {
          const { data: prof } = await supabase
            .from("profiles")
            .select("role")
            .eq("auth_user_id", authData.user.id)
            .maybeSingle();
          authorised = matchesRole(prof?.role);
        }

        if (!authorised) {
          await supabase.auth.signOut();
          if (active) setDenied(true);
          return;
        }

        const safeNext =
          typeof requestedNext === "string" && requestedNext.startsWith("/") && !requestedNext.startsWith("//")
            ? requestedNext
            : typeof payload.next_path === "string" && payload.next_path.startsWith("/") && !payload.next_path.startsWith("//")
            ? payload.next_path
            : "/dashboard";

        if (active) navigate(safeNext, { replace: true });
      } catch (err: any) {
        if (active) setError(err?.message || "Unexpected error during secure sign-in.");
      }
    }

    runExchange();
    return () => {
      active = false;
    };
  }, [params, navigate]);

  if (denied) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#E8E2D9] p-8 text-center space-y-4 shadow-sm">
          <div className="size-12 rounded-2xl bg-red-50 text-red-700 grid place-items-center mx-auto">
            <ShieldAlert className="size-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1F2B28]">Access Denied</h1>
          <p className="text-sm text-[#5B6864] leading-relaxed">
            Your account does not hold administrative privileges for <strong>{APP_LABEL}</strong>. Administrative access is restricted to provisioned LifeSakhi staff.
          </p>
          <a
            href={`${ADMIN_APP_CONFIG.websiteUrl}/get-started`}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1F4E46] text-white px-5 py-2.5 text-xs font-semibold hover:bg-[#173b35]"
          >
            <ArrowLeft className="size-3.5" /> Return to LifeSakhi Get Started
          </a>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-[#E8E2D9] p-8 text-center space-y-4 shadow-sm">
          <h1 className="font-display text-xl font-semibold text-[#1F2B28]">Sign-In Handoff Expired</h1>
          <p className="text-sm text-[#5B6864]">{error}</p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => navigate("/login", { replace: true })}
              className="rounded-full bg-[#1F4E46] text-white px-5 py-2.5 text-xs font-semibold"
            >
              Sign In Directly
            </button>
            <a
              href={`${ADMIN_APP_CONFIG.websiteUrl}/get-started`}
              className="rounded-full border border-[#E8E2D9] px-5 py-2.5 text-xs font-semibold text-[#1F2B28]"
            >
              Visit LifeSakhi
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-6 gap-3 text-center">
      <Loader2 className="size-8 animate-spin text-[#1F4E46]" />
      <p className="font-display text-lg font-semibold text-[#1F2B28]">Signing you into {APP_LABEL}...</p>
      <p className="text-xs text-[#5B6864]">Verifying administrative permissions</p>
    </div>
  );
}
