import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const KEY = "dentcare-supabase-session"
const token = { access_token: "a1", refresh_token: "r1", expires_in: 3600, user: { id: "u1", email: "x@y.z" } }

function fakeFetch() {
  return vi.fn(async (url: string) => {
    const body = String(url).includes("/auth/v1/token?grant_type=refresh_token")
      ? { ...token, access_token: "a2", refresh_token: "r2" }
      : String(url).includes("grant_type=password") ? token : {}
    return { ok: true, status: 200, statusText: "OK", text: async () => JSON.stringify(body) }
  })
}

async function client() {
  vi.resetModules()
  vi.stubEnv("VITE_SUPABASE_URL", "https://example.supabase.co")
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "sb_publishable_test")
  return (await import("../supabase")).supabase
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal("fetch", fakeFetch())
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("signed-in session storage", () => {
  it("stays on the device when the person chose to stay signed in", async () => {
    const supabase = await client()
    await supabase.auth.signInWithPassword("x@y.z", "pw", true)
    expect(localStorage.getItem(KEY)).toContain("a1")
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it("stays signed in by default", async () => {
    const supabase = await client()
    await supabase.auth.signInWithPassword("x@y.z", "pw")
    expect(localStorage.getItem(KEY)).not.toBeNull()
  })

  it("ends with the browser tab when they did not", async () => {
    const supabase = await client()
    await supabase.auth.signInWithPassword("x@y.z", "pw", false)
    expect(sessionStorage.getItem(KEY)).toContain("a1")
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it("keeps using the same place when the token is refreshed", async () => {
    const supabase = await client()
    await supabase.auth.signInWithPassword("x@y.z", "pw", true)
    const expired = { ...token, expires_at: 1 }
    localStorage.setItem(KEY, JSON.stringify(expired))
    const session = await supabase.auth.getSession()
    expect(session?.access_token).toBe("a2")
    expect(localStorage.getItem(KEY)).toContain("a2")
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it("signing out clears both places", async () => {
    const supabase = await client()
    await supabase.auth.signInWithPassword("x@y.z", "pw", true)
    sessionStorage.setItem(KEY, JSON.stringify(token))
    await supabase.auth.signOut()
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })
})

describe("email confirmation and password reset requests", () => {
  type Call = { url: string; body: any; method?: string }
  function recordFetch() {
    const calls: Call[] = []
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url: String(url), body: init.body ? JSON.parse(String(init.body)) : null, method: init.method })
      return { ok: true, status: 200, statusText: "OK", text: async () => JSON.stringify(token) }
    }))
    return calls
  }

  it("passes email_redirect_to when signing up", async () => {
    const calls = recordFetch()
    const supabase = await client()
    await supabase.auth.signUp("A@B.com", "pw", "A", "https://dentcare.vercel.app/auth/callback")
    expect(calls[0].url).toContain("/auth/v1/signup")
    expect(calls[0].body.email_redirect_to).toBe("https://dentcare.vercel.app/auth/callback")
    expect(calls[0].body.email).toBe("a@b.com")
  })

  it("defaults password reset redirect to /reset-password", async () => {
    const calls = recordFetch()
    const supabase = await client()
    await supabase.auth.resetPasswordForEmail("A@B.com")
    expect(calls[0].url).toContain("/auth/v1/recover")
    expect(calls[0].body.redirect_to).toBe(`${window.location.origin}/reset-password`)
  })

  it("resends signup confirmation", async () => {
    const calls = recordFetch()
    const supabase = await client()
    await supabase.auth.resendConfirmation("A@B.com")
    expect(calls[0].url).toContain("/auth/v1/resend")
    expect(calls[0].body).toEqual({ type: "signup", email: "a@b.com" })
  })

  it("writes a tab-scoped session for verifyOtp and setSession", async () => {
    recordFetch()
    const supabase = await client()
    await supabase.auth.verifyOtp("hash123", "email")
    expect(sessionStorage.getItem(KEY)).toContain("a1")
    expect(localStorage.getItem(KEY)).toBeNull()
    await supabase.auth.setSession("a1", "r1")
    expect(sessionStorage.getItem(KEY)).toContain("a1")
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it("updates the password on the current session", async () => {
    const calls = recordFetch()
    const supabase = await client()
    await supabase.auth.updateUser("new-password-123")
    expect(calls[0].url).toContain("/auth/v1/user")
    expect(calls[0].body).toEqual({ password: "new-password-123" })
  })
})
