// Presentation mode: lets a role button on the login page sign in as the existing
// account for that role, without typing an email or password. It is public on purpose
// (verify_jwt is off) and returns a one-time sign-in token, never a password.
// To switch presentation mode off, delete this function in the Supabase dashboard.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function parseKeySet(value: string | undefined) {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null ? parsed : { default: value };
  } catch {
    return { default: value };
  }
}

function json(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "Invalid JSON body." }); }
  const role = String(body?.role ?? "").toLowerCase();
  if (!["admin", "dentist", "receptionist", "patient"].includes(role)) {
    return json(400, { error: "Unsupported role." });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const secretKeys = parseKeySet(Deno.env.get("SUPABASE_SECRET_KEYS"));
  const secretKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !secretKey) return json(500, { error: "Supabase function keys are not configured." });

  const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // The oldest active account that holds this role.
  const { data: profile, error: profileError } = await admin
    .from("user_profiles")
    .select("id,email")
    .eq("role", role)
    .eq("account_status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (profileError || !profile) return json(404, { error: `No active ${role} account exists.` });

  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: profile.email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) return json(500, { error: "Could not create a sign-in token." });

  return json(200, { token_hash: tokenHash });
});
