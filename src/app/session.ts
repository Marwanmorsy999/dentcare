import { supabase } from "../lib/supabase"

/** Where each role lands after signing in. */
export function landingPathFor(role: string) {
  const r = role.toLowerCase()
  return r === "patient" ? "/my/appointments" : r === "admin" ? "/admin/users" : "/dashboard"
}

/** Supabase rejects sign-in for unverified accounts with this message. */
export function isEmailNotConfirmedError(message: string): boolean {
  return /email not confirmed/i.test(message)
}

/** Confirms the signed-in account is active and returns where its role lands. */
export async function finishSignIn(): Promise<string> {
  const session = await supabase.auth.getSession()
  if (!session?.user?.id) throw new Error("Could not verify your sign-in session.")
  const { data } = await supabase.from("user_profiles").select("role,account_status").eq("id", session.user.id).single()
  if (!data || data.account_status !== "active") {
    await supabase.auth.signOut()
    throw new Error("This account is disabled or has not been activated.")
  }
  return landingPathFor(String(data.role))
}

/** Presentation mode: sign in as the existing account for a role, no credentials typed. */
export async function enterAsRole(role: string): Promise<string> {
  // A newer link for the same shared account cancels the last one, so try once more.
  for (let attempt = 1; ; attempt++) {
    const result = await supabase.invoke<{ token_hash?: string; error?: string }>("presentation-login", { role })
    if (!result?.token_hash) throw new Error(result?.error || "Presentation sign-in is not available.")
    try {
      await supabase.auth.signInWithTokenHash(result.token_hash, false)
      break
    } catch (error) {
      if (attempt > 1) throw error
    }
  }
  return finishSignIn()
}

/** Signs in, confirms the account is active, and returns where to go next. */
export async function signInAndRoute(email: string, password: string, remember = true): Promise<string> {
  await supabase.auth.signInWithPassword(email.trim(), password, remember)
  return finishSignIn()
}
