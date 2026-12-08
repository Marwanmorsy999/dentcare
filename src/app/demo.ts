/** Presentation mode: one-click sign-in and an account switcher for demos.
 *
 *  It exists only in a separate demo deployment that points at a demo database with
 *  made-up patients. It is OFF unless VITE_DEMO_MODE is "true" and demo accounts are
 *  supplied, and it refuses to turn on against the real clinic project even if the
 *  flag is set by mistake, because the demo passwords are shipped to the browser. */

export type DemoAccount = { label: string; role: string; email: string; password: string }

export const PRODUCTION_PROJECT_REF = "odtphwqiellwfbtfirba"

export function parseDemoAccounts(env: { flag?: string; accounts?: string; supabaseUrl?: string }): DemoAccount[] {
  if (env.flag !== "true") return []
  if ((env.supabaseUrl ?? "").toLowerCase().includes(PRODUCTION_PROJECT_REF)) return []
  try {
    const raw = JSON.parse(env.accounts ?? "[]")
    if (!Array.isArray(raw)) return []
    return raw
      .filter((a) => a && typeof a.email === "string" && typeof a.password === "string" && a.email && a.password)
      .map((a) => ({
        label: String(a.label ?? a.email),
        role: String(a.role ?? ""),
        email: a.email.trim().toLowerCase(),
        password: a.password,
      }))
  } catch {
    return []
  }
}

export const demoAccounts: DemoAccount[] = parseDemoAccounts({
  flag: import.meta.env.VITE_DEMO_MODE,
  accounts: import.meta.env.VITE_DEMO_ACCOUNTS,
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
})

export const demoMode = demoAccounts.length > 0
