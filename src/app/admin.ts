import { supabase } from "../lib/supabase"
export const ADMIN_DATA_EVENT = "dentcare-admin-data"

export type AdminRole =
  | "Dentist"
  | "Dental hygienist"
  | "Receptionist"
  | "System admin"
  | "Patient"

export type AdminAccess =
  | "Clinical"
  | "Operations"
  | "Administration"
  | "Own information"
  | "No access"

export type AdminUser = {
  id: string
  name: string
  email: string
  role: AdminRole
  access: AdminAccess
  status: "Active" | "Disabled" | "Pending"
  secureSignIn: boolean
  lastActive: string
}

export type AuditEvent = {
  id: string
  at: string
  actor: string
  action: string
  target: string
  detail: string
}

export type AdminSettings = {
  sessionTimeout: "15 minutes" | "30 minutes" | "1 hour" | "4 hours"
  requireSecureSignIn: boolean
  notifyAccountChanges: boolean
  notifyFailedSignIns: boolean
  allowPatientPortal: boolean
}

export const adminRoles: AdminRole[] = [
  "Dentist",
  "Dental hygienist",
  "Receptionist",
  "System admin",
  "Patient",
]

export const roleAccess: Record<AdminRole, AdminAccess> = {
  Dentist: "Clinical",
  "Dental hygienist": "Clinical",
  Receptionist: "Operations",
  "System admin": "Administration",
  Patient: "Own information",
}

export const defaultAdminSettings: AdminSettings = {
  sessionTimeout: "30 minutes",
  requireSecureSignIn: true,
  notifyAccountChanges: true,
  notifyFailedSignIns: true,
  allowPatientPortal: true,
}

function notifyAdminDataChanged() {
  window.dispatchEvent(new Event(ADMIN_DATA_EVENT))
}

function withDerivedAccess(user: AdminUser): AdminUser {
  const knownRole = adminRoles.find((role) => role === user.role)
  const role = knownRole ?? "Receptionist"
  return { ...user, role, access: roleAccess[role] }
}

let auditCache: AuditEvent[] = []
export function loadAuditEvents() {
  return auditCache.map((event) => ({ ...event }))
}
export async function refreshAuditEvents() {
  const { data } = await supabase.from("audit_events").select("*").order("at", { ascending: false }).limit(500)
  if (!Array.isArray(data)) throw new Error("Audit history could not be loaded.")
  auditCache = data.map((row: any) => ({
    id: row.id, at: row.at, actor: row.actor, action: row.action, target: row.target, detail: row.detail ?? "",
  }))
  notifyAdminDataChanged()
  return loadAuditEvents()
}

/** Administrator audit entries are written by the database so they cannot be forged by the browser. */
export function appendAuditEvent(event: Omit<AuditEvent, "id" | "at" | "actor">) {
  const id = `audit-${crypto.randomUUID()}`
  void supabase.rpc("append_audit_event", {
    p_id: id,
    p_action: event.action,
    p_target: event.target,
    p_detail: event.detail,
  }).then(() => notifyAdminDataChanged()).catch((error) => {
    console.error("Could not append administrator audit event", error)
  })
}

export async function refreshAdminSettings(): Promise<AdminSettings> {
  const { data } = await supabase.from("admin_settings").select("data").limit(1)
  const row = Array.isArray(data) ? data[0] : null
  return { ...defaultAdminSettings, ...(row?.data ?? {}) }
}

export async function saveAdminSettings(settings: AdminSettings) {
  const { data } = await supabase.from("admin_settings").upsert({ id: true, data: settings })
  if (!Array.isArray(data) || data.length !== 1) throw new Error("Settings were not confirmed by the database.")
  notifyAdminDataChanged()
}
