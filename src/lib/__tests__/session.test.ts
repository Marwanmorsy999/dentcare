import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const KEY = "dentcare-supabase-session"
const token = { access_token: "a1", refresh_token: "r1", expires_in: 3600, user: { id: "u1", email: "x@y.z" } }

function fakeFetch() {
  return vi.fn(async (url: string) => {
    const target = String(url)
    const body = target.includes("/auth/v1/token?grant_type=refresh_token")
      ? { ...token, access_token: "a2", refresh_token: "r2" }
      : target.includes("grant_type=password") ? token
      : target.includes("/auth/v1/signup") ? {
        user: { id: "u2", email: "new@example.com", email_confirmed_at: null },
        identities: [{ id: "identity-2" }],
      }
      : target.includes("/auth/v1/verify") ? {
        ...token,
        user: { ...token.user, email_confirmed_at: "2026-12-15T12:00:00.000Z" },
      }
      : {}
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

  it("reads a valid saved session without calling the Auth user endpoint", async () => {
    const cached = { ...token, expires_at: Math.floor(Date.now() / 1000) + 3600 }
    localStorage.setItem(KEY, JSON.stringify(cached))
    const fetchMock = vi.mocked(fetch)
    const supabase = await client()

    const session = await supabase.auth.getSession()

    expect(session?.access_token).toBe("a1")
    expect(session?.user.id).toBe("u1")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("keeps a still-valid session when refresh is temporarily rate limited", async () => {
    const cached = { ...token, expires_at: Math.floor(Date.now() / 1000) + 10 }
    localStorage.setItem(KEY, JSON.stringify(cached))
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status: 429,
      statusText: "Too Many Requests",
      headers: { get: () => "15" },
      text: async () => JSON.stringify({ code: "over_request_rate_limit", message: "Rate limit exceeded" }),
    })))
    const supabase = await client()

    const session = await supabase.auth.getSession()

    expect(session?.access_token).toBe("a1")
    expect(localStorage.getItem(KEY)).toContain("a1")
  })

  it("formats Auth rate-limit errors with a wait instruction", async () => {
    const { formatAuthError } = await import("../supabase")
    const error = Object.assign(new Error("Too many requests"), { status: 429, retryAfterSeconds: 20 })
    expect(formatAuthError(error)).toContain("20 seconds")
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
