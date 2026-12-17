import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

export const ADMIN_APP_CONFIG = {
  websiteUrl: import.meta.env.VITE_WEBSITE_URL || "https://apna-care.vercel.app",
  supabaseUrl,
  isConfigured: Boolean(supabaseUrl && supabaseAnonKey),
};

export const supabase: SupabaseClient | null = ADMIN_APP_CONFIG.isConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;
