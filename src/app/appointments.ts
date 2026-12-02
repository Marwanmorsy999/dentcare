/** Single source of truth for appointments. Every screen (dashboard, schedule,
 *  patient headers, portal, requests) reads from here, so a booking made
 *  anywhere shows up everywhere. Persists to localStorage and mirrors to
 *  Supabase when it is configured. */
import { useSyncExternalStore } from "react"
import { isSupabaseConfigured, supabase } from "../lib/supabase"
import { addMinutes, dayLabel, nowHM, todayISO } from "./clock"

export type ApptStatus = "Requested" | "Scheduled" | "Confirmed" | "Completed" | "Cancelled" | "Declined" | "No-show"

export type Appointment = {
  id: string
  patientSlug?: string
  patientName: string
  clinician: string
  date: string // YYYY-MM-DD
  time: string // HH:MM
  duration?: number // minutes, default 30
  reason: string
  status: ApptStatus
  location?: string
  notes?: string
  source?: "staff" | "patient"
  createdAt?: string
}

const KEY = "dentcare-appointments"
export const DEFAULT_DURATION = 30
export const LOCATIONS = ["Surgery 1", "Surgery 2", "Hygiene room"]
export const REASONS = [
  "Examination",
  "Restoration",
  "Hygiene · scale and polish",
  "Consultation",
  "Post-extraction review",
  "Endodontic review",
  "Periodontal reassessment",
  "Emergency",
]

function load(): Appointment[] {
  if (isSupabaseConfigured) return []
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

let items: Appointment[] = load()
const listeners = new Set<() => void>()

function commit(next: Appointment[]) {
  items = next
  if (!isSupabaseConfigured) {
    try { localStorage.setItem(KEY, JSON.stringify(items)) }
    catch { /* storage full or blocked: keep in memory */ }
  }
  listeners.forEach((l) => l())
}

function toRow(a: Appointment) {
  return {
    id: a.id,
    patient_slug: a.patientSlug ?? null,
    patient_name: a.patientName,
    clinician: a.clinician,
    date: a.date,
    time: a.time,
    duration: a.duration ?? DEFAULT_DURATION,
    reason: a.reason,
    status: a.status,
    location: a.location ?? null,
    notes: a.notes ?? null,
    source: a.source ?? "staff",
  }
}

function reportWriteError(error: unknown) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("dentcare-data-error", {
      detail: error instanceof Error ? error.message : "Appointment could not be saved.",
    }))
  }
}


export const getAppointments = () => items

export function subscribeAppointments(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAppointments() {
  return useSyncExternalStore(subscribeAppointments, getAppointments, getAppointments)
}

export async function addAppointment(input: Omit<Appointment, "id" | "createdAt">) {
  const appt: Appointment = {
    duration: DEFAULT_DURATION,
    ...input,
    id: "APPT-" + crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }
  try {
    if (isSupabaseConfigured) {
      const { data } = await supabase.from("appointments").insert(toRow(appt))
      if (!Array.isArray(data) || data.length !== 1) {
        throw new Error("Appointment was not confirmed by the database.")
      }
    }
    commit([appt, ...items])
    return appt
  } catch (error) {
    reportWriteError(error)
    throw error
  }
}

export async function updateAppointment(id: string, patch: Partial<Appointment>) {
  const existing = items.find((appointment) => appointment.id === id)
  if (!existing) throw new Error("Appointment was not found.")
  const updated = { ...existing, ...patch }
  try {
    if (isSupabaseConfigured) {
      const { data } = await supabase.from("appointments").update(toRow(updated)).eq("id", id)
      if (!Array.isArray(data) || data.length !== 1) {
        throw new Error("Appointment change was not confirmed by the database.")
      }
    }
    commit(items.map((appointment) => appointment.id === id ? updated : appointment))
    return updated
  } catch (error) {
    reportWriteError(error)
    throw error
  }
}

export async function removeAppointment(id: string) {
  try {
    if (isSupabaseConfigured) {
      await supabase.from("appointments").delete().eq("id", id)
    }
    commit(items.filter((appointment) => appointment.id !== id))
  } catch (error) {
    reportWriteError(error)
    throw error
  }
}

export async function refreshAppointments() {
  if (!isSupabaseConfigured) return
  const { data } = await supabase.from("appointments").select("*").order("created_at", { ascending: false })
  if (!Array.isArray(data)) throw new Error("Appointments could not be loaded from Supabase.")
  const remote: Appointment[] = data.map((row: any) => ({
    id: row.id,
    patientSlug: row.patient_slug ?? undefined,
    patientName: row.patient_name,
    clinician: row.clinician,
    date: typeof row.date === "string" ? row.date.slice(0, 10) : String(row.date),
    time: String(row.time).slice(0, 5),
    duration: Number(row.duration ?? DEFAULT_DURATION),
    reason: row.reason ?? "",
    status: row.status,
    location: row.location ?? undefined,
    notes: row.notes ?? undefined,
    source: row.source ?? "staff",
    createdAt: row.created_at,
  }))
  commit(remote)
}

/* ---------- queries ---------- */

export const isLive = (a: Appointment) => a.status === "Scheduled" || a.status === "Confirmed"

export const endTime = (a: Appointment) => addMinutes(a.time, a.duration ?? DEFAULT_DURATION)

export const bySlot = (a: Appointment, b: Appointment) =>
  a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date)

export const sameClinician = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const matchesPatient = (a: Appointment, p: { slug: string; name: string }) =>
  a.patientSlug ? a.patientSlug === p.slug : a.patientName.trim().toLowerCase() === p.name.trim().toLowerCase()

export const forPatient = (list: Appointment[], p: { slug: string; name: string }) =>
  list.filter((a) => matchesPatient(a, p))

export const requests = (list: Appointment[]) => list.filter((a) => a.status === "Requested").sort(bySlot)

/** Live appointments that have not started yet (today later than now, or any later date). */
export function upcoming(list: Appointment[]) {
  const today = todayISO()
  const now = nowHM()
  return list
    .filter((a) => isLive(a) && (a.date > today || (a.date === today && endTime(a) > now)))
    .sort(bySlot)
}

export const onDate = (list: Appointment[], date: string) =>
  list.filter((a) => a.date === date && a.status !== "Requested" && a.status !== "Declined").sort(bySlot)

/** First overlapping live booking for the same clinician, if any. */
export function findConflict(
  list: Appointment[],
  slot: { clinician: string; date: string; time: string; duration?: number },
  ignoreId?: string,
) {
  const start = slot.time
  const end = addMinutes(slot.time, slot.duration ?? DEFAULT_DURATION)
  return list.find(
    (a) =>
      a.id !== ignoreId &&
      isLive(a) &&
      a.date === slot.date &&
      sameClinician(a.clinician, slot.clinician) &&
      a.time < end &&
      endTime(a) > start,
  )
}

/** "Today, 09:30 · Restoration" / "Fri 09 Oct, 10:00 · Hygiene" / "None booked" */
export function nextAppointmentLabel(list: Appointment[], p: { slug: string; name: string }) {
  const next = upcoming(forPatient(list, p))[0]
  if (!next) return "None booked"
  return `${dayLabel(next.date)}, ${next.time} · ${next.reason}`
}
