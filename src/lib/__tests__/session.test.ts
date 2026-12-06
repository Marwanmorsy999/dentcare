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
