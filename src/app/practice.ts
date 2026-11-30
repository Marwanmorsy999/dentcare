/** Practice-wide settings: identity, opening hours, currency, clinicians.
 *  Edited on the Settings page; read everywhere through usePractice()/money(). */
import { useSyncExternalStore } from "react"

export type DayKey = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat"
export type DayHours = { open: boolean; from: string; to: string }

export type PracticeSettings = {
  name: string
  phone: string
  email: string
  address: string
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
  currency: "EGP",
  defaultDuration: 30,
  clinicians: ["Dr Mohamed Tareq"],
  hours: { sun: open(), mon: open(), tue: open(), wed: open(), thu: open(), fri: closed(), sat: open("10:00", "15:00") },
}

const KEY = "dentcare-practice"

function load(): PracticeSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null")
    if (!raw) return DEFAULTS
    return { ...DEFAULTS, ...raw, hours: { ...DEFAULTS.hours, ...(raw.hours ?? {}) } }
  } catch {
    return DEFAULTS
  }
}

let settings = load()
const listeners = new Set<() => void>()

export const getPractice = () => settings

export function savePractice(next: PracticeSettings) {
  settings = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l())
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
