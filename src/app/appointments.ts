/** Single source of truth for appointments. Every screen (dashboard, schedule,
 *  patient headers, portal, requests) reads from here, so a booking made
 *  anywhere shows up everywhere. The database is the source of truth; nothing
 *  is kept in browser storage. */
import { askToNotify, notifySession } from "./notify"
import { useSyncExternalStore } from "react"
import { fetchAll, supabase } from "../lib/supabase"
import { addMinutes, dayLabel, nowHM, todayISO } from "./clock"

export type ApptStatus = "Requested" | "Scheduled" | "Confirmed" | "Arrived" | "In chair" | "Completed" | "Cancelled" | "Declined" | "No-show"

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
  /** Set by the database when the patient is checked in */
  arrivedAt?: string
}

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

let items: Appointment[] = []
const listeners = new Set<() => void>()

function commit(next: Appointment[]) {
  items = next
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

/** Turns the database's overlap rules into a sentence a receptionist can act on. */
export function friendlyScheduleError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error ?? "")
  if (message.includes("appointments_no_clinician_overlap")) {
    return new Error("That doctor was just booked for this time by someone else. Pick another time or another doctor.")
  }
  if (message.includes("appointments_no_room_overlap")) {
    return new Error("That room is already in use at this time. Pick another room or time.")
  }
  return error instanceof Error ? error : new Error(message || "Appointment could not be saved.")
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
  askToNotify()
  try {
    const { data } = await supabase.from("appointments").insert(toRow(appt))
    if (!Array.isArray(data) || data.length !== 1) {
      throw new Error("Appointment was not confirmed by the database.")
    }
    commit([appt, ...items])
    void notifySession(appt)
    return appt
  } catch (error) {
    const friendly = friendlyScheduleError(error)
    reportWriteError(friendly)
    throw friendly
  }
}

export async function updateAppointment(id: string, patch: Partial<Appointment>) {
  const existing = items.find((appointment) => appointment.id === id)
  if (!existing) throw new Error("Appointment was not found.")
  const updated = { ...existing, ...patch }
  try {
    const { data } = await supabase.from("appointments").update(toRow(updated)).eq("id", id)
    if (!Array.isArray(data) || data.length !== 1) {
      throw new Error("Appointment change was not confirmed by the database.")
    }
    const saved = (data as any[])[0]
    const stamped = saved?.arrived_at ? { ...updated, arrivedAt: saved.arrived_at } : updated
    commit(items.map((appointment) => appointment.id === id ? stamped : appointment))
    return stamped
  } catch (error) {
    const friendly = friendlyScheduleError(error)
    reportWriteError(friendly)
    throw friendly
  }
}

export async function removeAppointment(id: string) {
  try {
    await supabase.from("appointments").delete().eq("id", id)
    commit(items.filter((appointment) => appointment.id !== id))
  } catch (error) {
    reportWriteError(error)
    throw error
  }
}

export async function refreshAppointments() {
  const data = await fetchAll<any>("appointments", (q) => q.order("created_at", { ascending: false }))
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
    arrivedAt: row.arrived_at ?? undefined,
  }))
  commit(remote)
}

/* ---------- queries ---------- */

/** Booked and still to happen or happening: these hold a doctor and a room. */
export const isLive = (a: Appointment) =>
  a.status === "Scheduled" || a.status === "Confirmed" || a.status === "Arrived" || a.status === "In chair"

/** Minutes a checked-in patient has been waiting. */
export function waitingMinutes(a: Appointment, now = Date.now()) {
  if (a.status !== "Arrived" || !a.arrivedAt) return 0
  const since = Date.parse(a.arrivedAt)
  return Number.isNaN(since) ? 0 : Math.max(0, Math.floor((now - since) / 60000))
}

/** Keeps every open screen in step with what colleagues book, check in and cancel.
 *  Returns a function that stops it. */
export function startAppointmentSync(intervalMs = 30000) {
  let busy = false
  const run = async () => {
    if (busy || (typeof document !== "undefined" && document.visibilityState === "hidden")) return
    busy = true
    try { await refreshAppointments() } catch { /* the next tick tries again */ } finally { busy = false }
  }
  const timer = setInterval(run, intervalMs)
  const onVisible = () => { if (document.visibilityState === "visible") void run() }
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible)
  return () => {
    clearInterval(timer)
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible)
  }
}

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
