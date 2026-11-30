import { useEffect, useState } from "react"

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const pad = (n: number) => String(n).padStart(2, "0")

/** Local calendar date as YYYY-MM-DD (never UTC, so late evenings stay "today"). */
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const todayISO = () => toISODate(new Date())

export function parseISODate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(iso: string, days: number) {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** "Thursday, 08 October 2026" */
export function longDate(d: Date = new Date()) {
  const month = d.toLocaleString("en-GB", { month: "long" })
  return `${DAYS[d.getDay()]}, ${pad(d.getDate())} ${month} ${d.getFullYear()}`
}

/** "08 Oct 2026" */
export function shortDate(input: Date | string = new Date()) {
  const d = typeof input === "string" ? parseISODate(input) : input
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "Today", "Tomorrow", or "Fri 09 Oct" */
export function dayLabel(iso: string) {
  const today = todayISO()
  if (iso === today) return "Today"
  if (iso === addDays(today, 1)) return "Tomorrow"
  if (iso === addDays(today, -1)) return "Yesterday"
  const d = parseISODate(iso)
  return `${DAYS[d.getDay()].slice(0, 3)} ${pad(d.getDate())} ${MONTHS[d.getMonth()]}`
}

export const nowHM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function addMinutes(start: string, mins: number) {
  const [h, m] = start.split(":").map(Number)
  const end = h * 60 + m + mins
  return `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`
}

/** Re-renders every 30s so "now" markers and "today" stay honest. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export const timeOfDay = (d: Date = new Date()) => {
  const h = d.getHours()
  return h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"
}
