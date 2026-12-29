// Supabase REST/Auth client with refresh-token rotation and narrow browser session storage.
// The publishable key is public by design; authorization is enforced by Postgres RLS.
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

/** Where the session lives. Persistent (localStorage) when the person chose to stay signed in on this device,
 *  otherwise it ends with the browser tab (sessionStorage). Refreshes keep using the same place. */
function readSession(): SupabaseSession | null {
  if (typeof window === "undefined") return null
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY) ?? "null") as SupabaseSession | null
  } catch {
    return null
  }
}
function writeSession(session: SupabaseSession | null, persist?: boolean) {
  if (typeof window === "undefined") return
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

let refreshInFlight: Promise<SupabaseSession | null> | null = null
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
        writeSession(null)
        return null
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
  if (!response.ok) throw new Error(errorMessage(body, response.statusText))
  return body as T
}

export const auth = {
  async signUp(email: string, password: string, displayName = "", emailRedirectTo?: string) {
    const data = await request<any>("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        data: { display_name: displayName },
        ...(emailRedirectTo ? { email_redirect_to: emailRedirectTo } : {}),
      }),
    })
    if (data?.access_token) writeSession(normalizeSession(data))
    return data
  },
  async signInWithPassword(email: string, password: string, remember = true) {
    const data = await request<any>("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    })
    if (data?.access_token) writeSession(normalizeSession(data), remember)
    return data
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
    try { await request("/auth/v1/logout?scope=local", { method: "POST" }) }
    finally { writeSession(null) }
  },
  async getUser(): Promise<SupabaseUser | null> {
    if (!readSession()) return null
    return request<SupabaseUser>("/auth/v1/user", { method: "GET" })
  },
  async getSession(): Promise<SupabaseSession | null> {
    let session = readSession()
    if (!session) return null
    try {
      if (!session.expires_at || session.expires_at <= Math.floor(Date.now() / 1000) + 30) {
        session = await refreshSession()
        if (!session) return null
      }
      const user = await auth.getUser()
      if (!user) { writeSession(null); return null }
      session = { ...session, user }
      writeSession(session)
      return session
    } catch {
      writeSession(null)
      return null
    }
  },
  async resetPasswordForEmail(email: string, redirectTo?: string) {
    const target = redirectTo ?? (typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined)
    await request("/auth/v1/recover", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), ...(target ? { redirect_to: target } : {}) }),
    })
  },
  async resendConfirmation(email: string) {
    await request("/auth/v1/resend", {
      method: "POST",
      body: JSON.stringify({ type: "signup", email: email.trim().toLowerCase() }),
    })
  },
  /** Exchanges a refresh/session token from an email confirmation link for a browser-tab session. */
  async setSession(accessToken: string, refreshToken: string) {
    const data = await request<any>("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refreshToken }),
      skipRefresh: true,
    })
    if (!data?.access_token) throw new Error("This sign-in link could not be verified.")
    const session = normalizeSession(data)
    writeSession(session, false)
    return session
  },
  async verifyOtp(tokenHash: string, type: string) {
    const data = await request<any>("/auth/v1/verify", {
      method: "POST",
      body: JSON.stringify({ token_hash: tokenHash, type }),
      skipRefresh: true,
    })
    if (data?.access_token) writeSession(normalizeSession(data), false)
    return data
  },
  async updateUser(password: string) {
    try {
      return await request<SupabaseUser>("/auth/v1/user", {
        method: "POST",
        body: JSON.stringify({ password }),
      })
    } catch (error) {
      // Some GoTrue deployments accept only PUT on /user.
      if (error instanceof Error && /405|method not allowed/i.test(error.message)) {
        return request<SupabaseUser>("/auth/v1/user", {
          method: "PUT",
          body: JSON.stringify({ password }),
        })
      }
      throw error
    }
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
