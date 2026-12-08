import { supabase } from "../lib/supabase"

/** Where each role lands after signing in. */
export function landingPathFor(role: string) {
  const r = role.toLowerCase()
  return r === "patient" ? "/my/appointments" : r === "admin" ? "/admin/users" : "/dashboard"
}

/** Signs in, confirms the account is active, and returns where to go next. */
export async function signInAndRoute(email: string, password: string, remember = true): Promise<string> {
  await supabase.auth.signInWithPassword(email.trim(), password, remember)
  const session = await supabase.auth.getSession()
  if (!session?.user?.id) throw new Error("Could not verify your sign-in session.")
  const { data } = await supabase.from("user_profiles").select("role,account_status").eq("id", session.user.id).single()
  if (!data || data.account_status !== "active") {
    await supabase.auth.signOut()
    throw new Error("This account is disabled or has not been activated.")
  }
  return landingPathFor(String(data.role))
}
