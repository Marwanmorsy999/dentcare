/** Practice-wide settings: identity, opening hours, currency, clinicians.
 *  Edited on the Settings page; read everywhere through usePractice()/money(). */
import { useSyncExternalStore } from "react"
import { supabase } from "../lib/supabase"

export type DayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat"
export type DayHours = { open: boolean; from: string; to: string }

export type PracticeSettings = {
  name: string
  phone: string
  email: string
  address: string
  /** "latitude, longitude" of the clinic, used to show distance. */
  location: string
  currency: string
  defaultDuration: number
  clinicians: string[]
  hours: Record<DayKey, DayHours>
}

export const DAY_KEYS: DayKey[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
export const DAY_NAMES: Record<DayKey, string> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
}
export const CURRENCIES = ["EGP", "USD", "EUR", "GBP", "SAR", "AED"]

const open = (from = "09:00", to = "17:00"): DayHours => ({ open: true, from, to })
const closed = (): DayHours => ({ open: false, from: "09:00", to: "17:00" })

export const DEFAULTS: PracticeSettings = {
  name: "Dental Practice",
  phone: "",
  email: "",
  address: "",
  location: "",
  currency: "EGP",
  defaultDuration: 30,
  clinicians: [],
  hours: { sun: open(), mon: open(), tue: open(), wed: open(), thu: open(), fri: closed(), sat: open("10:00", "15:00") },
}

let settings: PracticeSettings = DEFAULTS
/** Active clinician accounts discovered from the directory. Displayed, but never written back into practice_settings. */
let directoryClinicians: string[] = []
/** Stable snapshot for useSyncExternalStore: recomputed only when settings or the directory change. */
let snapshot: PracticeSettings = { ...DEFAULTS, clinicians: [] }
const listeners = new Set<() => void>()

export const getPractice = (): PracticeSettings => snapshot

function rebuildSnapshot() {
  snapshot = { ...settings, clinicians: mergeClinicians(directoryClinicians, settings.clinicians) }
}

function emitPracticeChange() {
  rebuildSnapshot()
  listeners.forEach((l) => l())
}

/** Doctors from real accounts first, then any extra names saved in settings. No duplicates, any case. */
export function mergeClinicians(fromAccounts: string[], saved: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [...fromAccounts, ...saved]) {
    const name = String(raw ?? "").trim()
    const key = name.toLowerCase()
    if (name && !seen.has(key)) {
      seen.add(key)
      out.push(name)
    }
  }
  return out
}

export async function refreshPractice() {
  const { data } = await supabase.from("practice_settings").select("data").limit(1)
  const row = Array.isArray(data) ? data[0] : null
  if (row?.data && typeof row.data === "object") {
    const next = row.data as Partial<PracticeSettings>
    settings = {
      ...DEFAULTS,
      ...next,
      clinicians: Array.isArray(next.clinicians) ? next.clinicians : [],
      hours: { ...DEFAULTS.hours, ...(next.hours ?? {}) },
    }
  } else {
    settings = { ...DEFAULTS, hours: { ...DEFAULTS.hours } }
  }
  // Every active dentist and hygienist account is a bookable doctor, with no list to maintain.
  try {
    const accounts = await supabase.rpc("clinician_directory", {})
    directoryClinicians = (Array.isArray(accounts) ? accounts : (accounts as any)?.data ?? [])
      .map((r: any) => String(r?.name ?? "").trim())
      .filter(Boolean)
  } catch {
    /* the saved list still works */
  }
  emitPracticeChange()
}

export async function savePractice(next: PracticeSettings) {
  // Only manually configured clinicians belong in practice_settings: directory-derived
  // names are live account data and would otherwise be frozen (and unremovable) on save.
  const isDirectoryName = (name: string) =>
    directoryClinicians.some((d) => d.trim().toLowerCase() === name.trim().toLowerCase())
  const normalized = {
    ...DEFAULTS,
    ...next,
    clinicians: next.clinicians.filter((c) => !isDirectoryName(c)),
    hours: { ...DEFAULTS.hours, ...next.hours },
  }
  try {
    const { data } = await supabase.from("practice_settings").upsert({ id: true, data: normalized })
    if (!Array.isArray(data) || data.length !== 1) throw new Error("Practice settings were not confirmed by the database.")
  } catch (error) {
    const message = error instanceof Error ? error.message : "Clinic settings could not be saved."
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dentcare-data-error", { detail: message }))
    }
    throw error
  }
  settings = normalized
  emitPracticeChange()
}

export function usePractice() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    getPractice,
    getPractice,
  )
}

/** Amounts in the practice currency, e.g. "EGP 180.00". */
export function money(amount: number | string, currency = settings.currency) {
  const n = Number(amount)
  const value = Number.isFinite(n) ? n : 0
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: 2 })
      .format(value)
      .replace(/\u00a0/g, " ")
  } catch {
    return `${currency} ${value.toFixed(2)}`
  }
}

/** Opening hours for an ISO date (YYYY-MM-DD). */
export function hoursFor(iso: string): DayHours {
  const [y, m, d] = iso.split("-").map(Number)
  const day = new Date(y, (m || 1) - 1, d || 1).getDay()
  return settings.hours[DAY_KEYS[day]]
}
