// Supabase REST/Auth client with cached sessions, refresh-token rotation, and narrow browser storage.
// The publishable key is public by design; authorization is enforced by PostgreSQL RLS.
export type SupabaseUser = { id: string; email?: string; [key: string]: unknown }
export type SupabaseSession = {
  access_token: string
  refresh_token: string
  token_type?: string
  expires_in?: number
  expires_at?: number
  user: SupabaseUser
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "")
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)
const SESSION_KEY = "dentcare-supabase-session"
const OAUTH_VERIFIER_KEY = "dentcare-google-code-verifier"
const OAUTH_REMEMBER_KEY = "dentcare-google-remember"
const OAUTH_CALLBACK_PATH = "/auth/callback"

let sessionCacheLoaded = false
let sessionCache: SupabaseSession | null = null
let verifiedUserCache: { token: string; user: SupabaseUser; verifiedAt: number } | null = null
let getUserInFlight: Promise<SupabaseUser | null> | null = null

/** The session is read from memory after its first storage read, avoiding repeated storage work. */
function readSession(): SupabaseSession | null {
  if (typeof window === "undefined") return null
  if (sessionCacheLoaded) return sessionCache
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    sessionCache = raw ? JSON.parse(raw) as SupabaseSession : null
  } catch {
    sessionCache = null
  }
  sessionCacheLoaded = true
  return sessionCache
}

/** Keep the user's persistence choice when the access token is refreshed. */
function writeSession(session: SupabaseSession | null, persist?: boolean) {
  if (typeof window === "undefined") return
  const previousToken = sessionCache?.access_token
  sessionCache = session
  sessionCacheLoaded = true
  if (!session || (previousToken && previousToken !== session.access_token)) verifiedUserCache = null
  if (session) {
    const keep = persist ?? localStorage.getItem(SESSION_KEY) !== null
    const [target, other] = keep ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
    target.setItem(SESSION_KEY, JSON.stringify(session))
    other.removeItem(SESSION_KEY)
  } else {
    sessionStorage.removeItem(SESSION_KEY)
    localStorage.removeItem(SESSION_KEY)
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== SESSION_KEY) return
    try {
      sessionCache = event.newValue ? JSON.parse(event.newValue) as SupabaseSession : null
    } catch {
      sessionCache = null
    }
    sessionCacheLoaded = true
    verifiedUserCache = null
  })
}

function normalizeSession(data: any): SupabaseSession {
  const expiresIn = Number(data.expires_in ?? 3600)
  return {
    ...data,
    expires_in: expiresIn,
    expires_at: Number(data.expires_at ?? Math.floor(Date.now() / 1000) + expiresIn),
  } as SupabaseSession
}

function parseBody(text: string): any {
  if (!text) return null
  try { return JSON.parse(text) } catch { return text }
}

function errorMessage(data: any, statusText: string) {
  return String(data?.message ?? data?.error_description ?? data?.msg ?? data?.error ?? statusText)
}

type SupabaseHttpError = Error & {
  status?: number
  code?: string
  retryAfterSeconds?: number
}

function httpError(response: Response, body: any): SupabaseHttpError {
  const status = response.status
  const code = String(body?.code ?? body?.error_code ?? "")
  const retryAfterHeader = response.headers?.get?.("Retry-After")
  const retryAfterSeconds = retryAfterHeader ? Math.max(1, Number(retryAfterHeader) || 0) : undefined
  let message = errorMessage(body, response.statusText)
  if (status === 429) {
    message = retryAfterSeconds
      ? `Too many requests. Please wait ${retryAfterSeconds} seconds before trying again.`
      : "Too many requests. Please wait a little before trying again."
  }
  const error = new Error(message) as SupabaseHttpError
  error.status = status
  error.code = code
  error.retryAfterSeconds = retryAfterSeconds
  return error
}

/** Convert Auth throttling codes into actionable messages without retrying and worsening the limit. */
export function formatAuthError(error: unknown, fallback = "Authentication failed.") {
  const candidate = error as SupabaseHttpError
  const message = error instanceof Error ? error.message : String(candidate?.message ?? fallback)
  const code = String(candidate?.code ?? message).toLowerCase()
  if (code.includes("over_email_send_rate_limit") || code.includes("email rate limit")) {
    return "The clinic's built-in email sender has reached its small hourly quota. Wait before requesting another email, or use Google sign-in. The administrator can raise this quota by configuring custom SMTP in Supabase."
  }
  if (candidate?.status === 429 || code.includes("over_request_rate_limit")) {
    const wait = candidate?.retryAfterSeconds
    return wait
      ? `Too many attempts from this network. Try again in ${wait} seconds.`
      : "Too many attempts from this network. Wait briefly, then try again."
  }
  if (code.includes("email_not_confirmed")) {
    return "Confirm your email address from the message we sent, then sign in."
  }
  return message || fallback
}

let refreshInFlight: Promise<SupabaseSession | null> | null = null

/** All tabs share one in-flight refresh in this page context; rotated refresh tokens are written once. */
async function refreshSession(): Promise<SupabaseSession | null> {
  const current = readSession()
  if (!current?.refresh_token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ refresh_token: current.refresh_token }),
      })
      const body = parseBody(await response.text())
      if (!response.ok || !body?.access_token || !body?.refresh_token) {
        if (response.status === 429) throw httpError(response, body)
        if (response.status === 400 || response.status === 401) writeSession(null)
        throw httpError(response, body)
      }
      const next = normalizeSession(body)
      writeSession(next)
      return next
    })().finally(() => { refreshInFlight = null })
  }
  return refreshInFlight
}

async function request<T = unknown>(
  path: string,
  init: RequestInit & { prefer?: string; skipRefresh?: boolean } = {},
): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Supabase is not configured")
  const session = readSession()
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${session?.access_token ?? SUPABASE_ANON_KEY}`,
  }
  if (init.prefer) headers.Prefer = init.prefer
  const { prefer: _prefer, skipRefresh, ...fetchInit } = init
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...fetchInit,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  })
  const body = parseBody(await response.text())
  if (response.status === 401 && session?.refresh_token && !skipRefresh) {
    const refreshed = await refreshSession()
    if (refreshed) return request<T>(path, { ...init, skipRefresh: true })
  }
  if (!response.ok) throw httpError(response, body)
  return body as T
}

function base64Url(bytes: Uint8Array) {
  let binary = ""
  bytes.forEach((value) => { binary += String.fromCharCode(value) })
  return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

async function googleCodeChallenge(verifier: string) {
  const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

export const auth = {
  async signUp(email: string, password: string, displayName = "", remember = true) {
    if (!SUPABASE_URL) throw new Error("Supabase is not configured.")
    const redirectTo = `${window.location.origin}/auth/confirm`
    const signupPath = new URL(`${SUPABASE_URL}/auth/v1/signup`)
    signupPath.searchParams.set("redirect_to", redirectTo)
    const data = await request<any>(signupPath.pathname + signupPath.search, {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), password, data: { display_name: displayName.trim() } }),
    })
    // With Confirm Email enabled Supabase returns a user but no session until the
    // recipient redeems the real confirmation token. Never treat this as signed in.
    if (data?.access_token && data?.user?.email_confirmed_at) writeSession(normalizeSession(data), remember)
    return data
  },
  async resendSignupConfirmation(email: string) {
    if (!SUPABASE_URL) throw new Error("Supabase is not configured.")
    const redirectTo = `${window.location.origin}/auth/confirm`
    return request<any>("/auth/v1/resend", {
      method: "POST",
      body: JSON.stringify({
        type: "signup",
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: redirectTo },
      }),
    })
  },
  async verifyEmailToken(tokenHash: string) {
    if (!SUPABASE_URL) throw new Error("Supabase is not configured.")
    if (!tokenHash.trim()) throw new Error("The confirmation link is missing its verification token.")
    const data = await request<any>("/auth/v1/verify", {
      method: "POST",
      body: JSON.stringify({ type: "email", token_hash: tokenHash }),
    })
    if (!data?.access_token || !data?.refresh_token || !data?.user?.email_confirmed_at) {
      throw new Error("Supabase did not return a confirmed account session. Request a new confirmation email.")
    }
    writeSession(normalizeSession(data), true)
    window.history.replaceState({}, document.title, "/auth/confirm")
    return readSession()
  },
  async signInWithPassword(email: string, password: string, remember = true) {
    const data = await request<any>("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    })
    if (data?.access_token) writeSession(normalizeSession(data), remember)
    return data
  },
  /** Start Supabase's Google OAuth authorization-code + PKCE flow. Google must be enabled in Auth providers. */
  async signInWithOAuthGoogle(remember = true) {
    if (!isSupabaseConfigured || !SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Supabase is not configured.")
    if (!window.crypto?.subtle || !window.crypto?.getRandomValues) {
      throw new Error("Secure browser cryptography is required for Google sign-in. Open DentCare over HTTPS.")
    }
    const bytes = window.crypto.getRandomValues(new Uint8Array(32))
    const verifier = base64Url(bytes)
    const challenge = await googleCodeChallenge(verifier)
    sessionStorage.setItem(OAUTH_VERIFIER_KEY, verifier)
    sessionStorage.setItem(OAUTH_REMEMBER_KEY, String(remember))
    const redirectTo = `${window.location.origin}${OAUTH_CALLBACK_PATH}`
    const authorize = new URL(`${SUPABASE_URL}/auth/v1/authorize`)
    authorize.searchParams.set("provider", "google")
    authorize.searchParams.set("redirect_to", redirectTo)
    authorize.searchParams.set("code_challenge", challenge)
    authorize.searchParams.set("code_challenge_method", "s256")
    window.location.assign(authorize.toString())
  },
  /** Exchange the callback's one-time PKCE code for a durable Supabase session. */
  async completeOAuthCallback() {
    const params = new URLSearchParams(window.location.search)
    const callbackError = params.get("error_description") || params.get("error")
    if (callbackError) throw new Error(callbackError.replace(/\+/g, " "))
    const code = params.get("code")
    const verifier = sessionStorage.getItem(OAUTH_VERIFIER_KEY)
    if (!code || !verifier) throw new Error("The Google sign-in link is incomplete or has expired. Please try again.")
    const remember = sessionStorage.getItem(OAUTH_REMEMBER_KEY) !== "false"
    const data = await request<any>("/auth/v1/token?grant_type=pkce", {
      method: "POST",
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    })
    if (!data?.access_token || !data?.refresh_token) throw new Error("Google sign-in did not return a valid DentCare session.")
    writeSession(normalizeSession(data), remember)
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY)
    sessionStorage.removeItem(OAUTH_REMEMBER_KEY)
    window.history.replaceState({}, document.title, OAUTH_CALLBACK_PATH)
    return readSession()
  },
  /** Completes a one-time sign-in token (used by presentation mode). */
  async signInWithTokenHash(tokenHash: string, remember = false) {
    const data = await request<any>("/auth/v1/verify", {
      method: "POST",
      body: JSON.stringify({ type: "magiclink", token_hash: tokenHash }),
    })
    if (data?.access_token) writeSession(normalizeSession(data), remember)
    return data
  },
  async signOut() {
    try { await request("/auth/v1/logout", { method: "POST" }) }
    finally {
      writeSession(null)
      verifiedUserCache = null
    }
  },
  /** Server-verifies the current identity; repeated calls for the same token are cached briefly. */
  async getUser(): Promise<SupabaseUser | null> {
    const session = readSession()
    if (!session?.access_token) return null
    const now = Date.now()
    if (verifiedUserCache?.token === session.access_token && now - verifiedUserCache.verifiedAt < 45_000) {
      return verifiedUserCache.user
    }
    if (!getUserInFlight) {
      const token = session.access_token
      getUserInFlight = request<SupabaseUser>("/auth/v1/user", { method: "GET" })
        .then((user) => {
          verifiedUserCache = { token, user, verifiedAt: Date.now() }
          return user
        })
        .finally(() => { getUserInFlight = null })
    }
    return getUserInFlight
  },
  /** Read cached signed session locally. Network calls occur only when the access token needs refresh. */
  async getSession(): Promise<SupabaseSession | null> {
    const current = readSession()
    if (!current) return null
    if (current.expires_at && current.expires_at > Math.floor(Date.now() / 1000) + 30) return current
    try {
      const refreshed = await refreshSession()
      return refreshed ?? current
    } catch (error) {
      const expiry = Number(current.expires_at ?? 0)
      if (expiry > Math.floor(Date.now() / 1000)) return current
      throw error
    }
  },
  async resetPasswordForEmail(email: string, redirectTo?: string) {
    await request("/auth/v1/recover", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), ...(redirectTo ? { redirect_to: redirectTo } : {}) }),
    })
  },
}

type Filter = { column: string; operator: string; value: unknown }
class QueryBuilder<T = any> {
  private table: string
  private mode: "select" | "insert" | "update" | "delete" | "upsert" = "select"
  private columns = "*"
  private payload: unknown = null
  private filters: Filter[] = []
  private orders: { column: string; ascending: boolean }[] = []
  private limitCount: number | null = null
  private offsetCount: number | null = null
  private singleRow = false
  private upsertConflict = "id"
  constructor(table: string) { this.table = table }
  select(columns = "*") { this.mode = "select"; this.columns = columns; return this }
  insert(rows: unknown) { this.mode = "insert"; this.payload = rows; return this }
  update(patch: unknown) { this.mode = "update"; this.payload = patch; return this }
  delete() { this.mode = "delete"; return this }
  upsert(rows: unknown, options: { onConflict?: string } = {}) { this.mode = "upsert"; this.payload = rows; this.upsertConflict = options.onConflict ?? "id"; return this }
  eq(column: string, value: unknown) { this.filters.push({ column, operator: "eq", value }); return this }
  neq(column: string, value: unknown) { this.filters.push({ column, operator: "neq", value }); return this }
  is(column: string, value: null | boolean) { this.filters.push({ column, operator: "is", value }); return this }
  /** Call more than once to add tie-breakers: .order("created_at").order("id"). */
  order(column: string, options?: { ascending?: boolean }) { this.orders.push({ column, ascending: options?.ascending ?? true }); return this }
  limit(count: number) { this.limitCount = count; return this }
  /** Rows from..to inclusive, zero-based, like PostgREST ranges. */
  range(from: number, to: number) { this.offsetCount = from; this.limitCount = to - from + 1; return this }
  single() { this.singleRow = true; return this }
  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled as any, onrejected as any)
  }
  private params(includeSelect = false) {
    const params = new URLSearchParams()
    if (includeSelect) params.set("select", this.columns)
    for (const filter of this.filters) params.append(filter.column, `${filter.operator}.${String(filter.value)}`)
    if (this.orders.length) params.set("order", this.orders.map((o) => `${o.column}.${o.ascending ? "asc" : "desc"}`).join(","))
    if (this.limitCount !== null) params.set("limit", String(this.limitCount))
    if (this.offsetCount !== null) params.set("offset", String(this.offsetCount))
    return params
  }
  private async execute(): Promise<any> {
    if (!isSupabaseConfigured) throw new Error("Supabase is not configured")
    const tablePath = `/rest/v1/${encodeURIComponent(this.table)}`
    if (this.mode === "select") {
      const params = this.params(true)
      return { data: await request(`${tablePath}?${params}`, {
        method: "GET",
        headers: this.singleRow ? { Accept: "application/vnd.pgrst.object+json" } : {},
      }), error: null }
    }
    if (this.mode === "insert" || this.mode === "upsert") {
      const prefer = this.mode === "upsert" ? "return=representation,resolution=merge-duplicates" : "return=representation"
      const params = this.mode === "upsert" ? "?on_conflict=" + encodeURIComponent(this.upsertConflict) : ""
      return { data: await request(`${tablePath}${params}`, { method: "POST", body: JSON.stringify(this.payload), prefer }), error: null }
    }
    if (this.mode === "update") {
      return { data: await request(`${tablePath}?${this.params()}`, { method: "PATCH", body: JSON.stringify(this.payload), prefer: "return=representation" }), error: null }
    }
    await request(`${tablePath}?${this.params()}`, { method: "DELETE" })
    return { data: null, error: null }
  }
}
export function from(table: string) { return new QueryBuilder(table) }
export async function rpc<T = unknown>(functionName: string, args: Record<string, unknown>) {
  return request<T>(`/rest/v1/rpc/${encodeURIComponent(functionName)}`, {
    method: "POST",
    body: JSON.stringify(args),
    prefer: "return=representation",
  })
}
export async function invoke<T = unknown>(functionName: string, body: Record<string, unknown>) {
  return request<T>(`/functions/v1/${encodeURIComponent(functionName)}`, {
    method: "POST",
    body: JSON.stringify(body),
  })
}

export const storage = {
  async upload(bucket: string, path: string, file: File, options: { upsert?: boolean } = {}) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error("Supabase is not configured")
    const session = readSession()
    if (!session) throw new Error("Sign in to upload a file.")
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": String(Boolean(options.upsert)),
      },
      body: file,
    })
    const body = parseBody(await response.text())
    if (!response.ok) throw new Error(errorMessage(body, response.statusText))
    return body
  },
  async remove(bucket: string, path: string) {
    await request(`/storage/v1/object/${encodeURIComponent(bucket)}`, {
      method: "DELETE",
      body: JSON.stringify({ prefixes: [path] }),
    })
  },
  async createSignedUrl(bucket: string, path: string, expiresIn = 300) {
    const result = await request<{ signedURL: string }>(
      `/storage/v1/object/sign/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`,
      { method: "POST", body: JSON.stringify({ expiresIn }) },
    )
    const signed = result.signedURL
    return signed.startsWith("http") ? signed : `${SUPABASE_URL}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`
  },
}

/** Reads pages until a short page arrives. Pure so it can be tested without a server. */
export async function paginate<T>(fetchPage: (from: number, to: number) => Promise<T[]>, pageSize = 1000, maxPages = 100): Promise<T[]> {
  const all: T[] = []
  for (let page = 0; page < maxPages; page++) {
    const rows = await fetchPage(page * pageSize, page * pageSize + pageSize - 1)
    all.push(...rows)
    if (rows.length < pageSize) return all
  }
  throw new Error("This list is too large to load in one go.")
}

/** Loads every row of a table. The server caps a single response at 1000 rows and does
 *  so silently, so anything that must be complete (patients, allergies, invoices) reads
 *  page by page. `configure` adds filters and ordering; a stable order is added for you. */
export async function fetchAll<T = any>(
  table: string,
  configure?: (query: any) => any,
  columns = "*",
  orderBy: string = "id",
): Promise<T[]> {
  return paginate<T>(async (start, end) => {
    let query = from(table).select(columns)
    if (configure) query = configure(query)
    query = query.order(orderBy).range(start, end)
    const { data } = await query
    if (!Array.isArray(data)) throw new Error(`Could not load ${table}.`)
    return data as T[]
  })
}

export const supabase = { auth, from, rpc, invoke, storage }
