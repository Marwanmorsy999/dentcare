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

  const authorization = req.headers.get("Authorization");
  const token = authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return json(401, { error: "Authentication required" });

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKeys = parseKeySet(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"));
  const secretKeys = parseKeySet(Deno.env.get("SUPABASE_SECRET_KEYS"));
  const publishableKey = publishableKeys.default ?? Deno.env.get("SUPABASE_ANON_KEY");
  const secretKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishableKey || !secretKey) {
    return json(500, { error: "Supabase function keys are not configured." });
  }

  const userClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json(401, { error: "Your session is invalid or expired." });

  const { data: actor, error: actorError } = await adminClient
    .from("user_profiles")
    .select("role,account_status,display_name")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (actorError || actor?.role !== "admin" || actor?.account_status !== "active") {
    return json(403, { error: "Only an active administrator can manage accounts." });
  }

  async function auditStaffChange(action: string, target: string, detail: string) {
    const { error } = await adminClient.from("audit_events").insert({
      id: "AUD-" + crypto.randomUUID(),
      actor_id: authData.user.id,
      actor: actor.display_name || authData.user.email || "Administrator",
      action,
      target,
      detail,
    });
    if (error) console.error("Could not write staff-management audit event", error.message);
  }

  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "Invalid JSON body." }); }
  const allowedRoles = ["admin", "dentist", "hygienist", "receptionist", "patient"];
  const role = String(body?.role ?? "").toLowerCase();
  const accountStatus = String(body?.accountStatus ?? "active").toLowerCase();
  if (!allowedRoles.includes(role)) return json(400, { error: "Unsupported role." });
  if (!["active", "disabled", "pending"].includes(accountStatus)) return json(400, { error: "Unsupported account status." });

  if (body.action === "invite") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const displayName = String(body.displayName ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !displayName) {
      return json(400, { error: "A valid email and display name are required." });
    }
    const password = String(body.password ?? "");
    if (password && password.length < 10) return json(400, { error: "Use a password of at least 10 characters." });
    // With a password the account is created ready to use, so no email has to arrive.
    const { data: inviteData, error: inviteError } = password
      ? await adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } })
      : await adminClient.auth.admin.inviteUserByEmail(email, { data: { display_name: displayName } });
    if (inviteError) return json(400, { error: inviteError.message });
    const userId = inviteData.user?.id;
    if (!userId) return json(500, { error: "The invitation did not return a user id." });
    const { data: profile, error: updateError } = await adminClient
      .from("user_profiles")
      .update({ display_name: displayName, role, account_status: accountStatus })
      .eq("id", userId)
      .select("id,email,display_name,role,account_status")
      .single();
    if (updateError) return json(500, { error: updateError.message });
    await auditStaffChange("Staff account invited", email, `${displayName} · ${role} · ${accountStatus}`);
    return json(200, { profile, invited: !password });
  }

  if (body.action === "update") {
    const userId = String(body.userId ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return json(400, { error: "A valid account id is required." });
    }
    if (userId === authData.user.id && (role !== "admin" || accountStatus !== "active")) {
      return json(400, { error: "You cannot disable or demote your own administrator account." });
    }
    const displayName = String(body.displayName ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "Enter a valid email address." });
    if (password && password.length < 10) return json(400, { error: "Use a password of at least 10 characters." });
    if (email || password) {
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, {
        ...(email ? { email, email_confirm: true } : {}),
        ...(password ? { password } : {}),
      });
      if (authUpdateError) return json(400, { error: authUpdateError.message });
    }
    const { data: profile, error } = await adminClient
      .from("user_profiles")
      .update({ ...(displayName ? { display_name: displayName } : {}), ...(email ? { email } : {}), role, account_status: accountStatus })
      .eq("id", userId)
      .select("id,email,display_name,role,account_status")
      .single();
    if (error) return json(400, { error: error.message });
    await auditStaffChange("Staff account updated", profile.email, `${profile.display_name} · ${role} · ${accountStatus}`);
    return json(200, { profile, invited: false });
  }

  return json(400, { error: "Unsupported action." });
});
