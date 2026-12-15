import { supabase } from "../lib/supabase"

/** Where each role lands after signing in. */
export function landingPathFor(role: string) {
  const r = role.toLowerCase()
  return r === "patient" ? "/my/appointments" : r === "admin" ? "/admin/users" : "/dashboard"
}

/** Verifies identity once, trusts the database profile for role, and provisions a patient portal row when needed. */
export async function finishSignIn(): Promise<string> {
  const session = await supabase.auth.getSession()
  if (!session?.user?.id) throw new Error("Could not find your DentCare session.")

  // getSession() is deliberately local/cache-first. This one explicit request verifies identity with Supabase Auth.
  const verifiedUser = await supabase.auth.getUser()
  if (!verifiedUser?.id || verifiedUser.id !== session.user.id) {
    await supabase.auth.signOut()
    throw new Error("Your sign-in session could not be verified. Please sign in again.")
  }

  const { data } = await supabase.from("user_profiles")
    .select("role,account_status,display_name,email")
    .eq("id", verifiedUser.id).single()
  if (!data || data.account_status !== "active") {
    await supabase.auth.signOut()
    throw new Error("This account is disabled or has not been activated.")
  }

  // Self-registration and Google OAuth create patient accounts only. The database function
  // links an existing patient record by verified email or creates a minimal own-profile row.
  if (String(data.role).toLowerCase() === "patient") {
    await supabase.rpc("ensure_patient_portal_record", {})
  }

  return landingPathFor(String(data.role))
}

/** Presentation mode: sign in as the existing account for a role, no credentials typed. */
export async function enterAsRole(role: string): Promise<string> {
  const result = await supabase.invoke<{ token_hash?: string; error?: string }>("presentation-login", { role })
  if (!result?.token_hash) throw new Error(result?.error || "Presentation sign-in is not available.")
  await supabase.auth.signInWithTokenHash(result.token_hash, false)
  return finishSignIn()
}

/** Signs in, verifies the database role, and returns where to go next. */
export async function signInAndRoute(email: string, password: string, remember = true): Promise<string> {
  await supabase.auth.signInWithPassword(email.trim(), password, remember)
  return finishSignIn()
}
