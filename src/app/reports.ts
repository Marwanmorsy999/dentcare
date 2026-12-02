/** Reports: every number is computed from real invoices, payments and
 *  appointments. Pure functions so they can be unit tested. */
import type { Appointment } from "./appointments"
import { DEFAULT_DURATION } from "./appointments"
import {
  METHOD_LABEL,
  balanceOf,
  isOverdue,
  lineTotal,
  round2,
  subtotalOf,
  totalOf,
  type Invoice,
  type Payment,
  type PaymentMethod,
} from "./billing"
import { addDays, parseISODate, toISODate } from "./clock"
import type { DayHours } from "./practice"

export type RangePreset = "today" | "7d" | "30d" | "month" | "custom"
export type DateRange = { from: string; to: string } // inclusive, YYYY-MM-DD

export function rangeFor(preset: Exclude<RangePreset, "custom">, today: string): DateRange {
  switch (preset) {
    case "today":
      return { from: today, to: today }
    case "7d":
      return { from: addDays(today, -6), to: today }
    case "30d":
      return { from: addDays(today, -29), to: today }
    case "month":
      return { from: `${today.slice(0, 7)}-01`, to: today }
  }
}

export const inRange = (iso: string, r: DateRange) => iso >= r.from && iso <= r.to

export function daysIn(r: DateRange) {
  const out: string[] = []
  for (let d = r.from; d <= r.to && out.length < 800; d = addDays(d, 1)) out.push(d)
  return out
}

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number)
  return h * 60 + m
}

export type Bucket = { key: string; label: string; amount: number }
export type ClinicianRow = {
  clinician: string
  collected: number
  invoiced: number
  appointments: number
  bookedMinutes: number
  capacityMinutes: number
  utilization: number | null // 0..1, null when the clinician has no open hours in range
}
export type TreatmentRow = { name: string; count: number; revenue: number }

export type Report = {
  range: DateRange
  invoicedTotal: number
  invoiceCount: number
  collected: number
  paymentCount: number
  /** Balance still owed on issued invoices right now (not limited to the range). */
  outstanding: number
  overdueCount: number
  overdueAmount: number
  overdueInvoices: { id: string; number: string; patientName: string; dueDate: string; balance: number }[]
  revenueSeries: { granularity: "day" | "week" | "month"; buckets: Bucket[] }
  byMethod: { method: PaymentMethod; label: string; amount: number; count: number }[]
  byClinician: ClinicianRow[]
  appointments: { total: number; completed: number; cancelled: number; noShow: number; upcoming: number }
  topTreatments: TreatmentRow[]
  hasData: boolean
}

export type ReportInput = {
  invoices: Invoice[]
  payments: Payment[]
  appointments: Appointment[]
  clinicians: string[]
  hoursFor: (iso: string) => DayHours
  range: DateRange
  today: string
}

const UNASSIGNED = "Unassigned"

function bucketKey(iso: string, granularity: "day" | "week" | "month") {
  if (granularity === "day") return iso
  if (granularity === "month") return iso.slice(0, 7)
  const d = parseISODate(iso)
  const mondayOffset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - mondayOffset)
  return toISODate(d)
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
function bucketLabel(key: string, granularity: "day" | "week" | "month") {
  if (granularity === "month") return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`
  return `${key.slice(8, 10)} ${MONTHS[Number(key.slice(5, 7)) - 1]}`
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function buildReport(input: ReportInput): Report {
  const { invoices, payments, appointments, range, today } = input
  const invById = new Map(invoices.map((i) => [i.id, i]))

  // Invoiced = issued invoices (including part/fully paid) dated in range. Drafts and voids don't count.
  const billable = invoices.filter((i) => i.state === "issued")
  const invoicedIn = billable.filter((i) => inRange(i.issueDate, range))
  const invoicedTotal = round2(invoicedIn.reduce((s, i) => s + totalOf(i), 0))

  // Collected = payments dated in range, on invoices that are not void.
  const paymentsIn = payments.filter((p) => inRange(p.date, range) && invById.get(p.invoiceId)?.state === "issued")
  const collected = round2(paymentsIn.reduce((s, p) => s + p.amount, 0))

  const outstanding = round2(billable.reduce((s, i) => s + balanceOf(i, payments), 0))
  const overdue = billable
    .filter((i) => isOverdue(i, payments, today))
    .map((i) => ({ id: i.id, number: i.number, patientName: i.patientName, dueDate: i.dueDate, balance: balanceOf(i, payments) }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const overdueAmount = round2(overdue.reduce((s, i) => s + i.balance, 0))

  // Revenue series: collected per day / week / month depending on span.
  const span = daysIn(range).length
  const granularity: "day" | "week" | "month" = span <= 31 ? "day" : span <= 120 ? "week" : "month"
  const seriesKeys: string[] = []
  for (const d of daysIn(range)) {
    const k = bucketKey(d, granularity)
    if (!seriesKeys.includes(k)) seriesKeys.push(k)
  }
  const sums = new Map<string, number>(seriesKeys.map((k) => [k, 0]))
  for (const p of paymentsIn) {
    const k = bucketKey(p.date, granularity)
    sums.set(k, round2((sums.get(k) ?? 0) + p.amount))
  }
  const buckets: Bucket[] = seriesKeys.map((k) => ({ key: k, label: bucketLabel(k, granularity), amount: sums.get(k) ?? 0 }))

  const byMethod = (["cash", "card", "transfer"] as PaymentMethod[]).map((m) => {
    const rows = paymentsIn.filter((p) => p.method === m)
    return { method: m, label: METHOD_LABEL[m], amount: round2(rows.reduce((s, p) => s + p.amount, 0)), count: rows.length }
  })

  // Appointments in range (requests and declines are not appointments).
  const apptsIn = appointments.filter((a) => inRange(a.date, range) && a.status !== "Requested" && a.status !== "Declined")
  const completed = apptsIn.filter((a) => a.status === "Completed").length
  const cancelled = apptsIn.filter((a) => a.status === "Cancelled").length
  const noShow = apptsIn.filter((a) => a.status === "No-show").length
  const upcoming = apptsIn.filter((a) => (a.status === "Scheduled" || a.status === "Confirmed") && a.date >= today).length

  // Clinician table: revenue attributed via invoice.clinician, utilisation via opening hours.
  const names: string[] = []
  const addName = (n?: string) => {
    const name = (n ?? "").trim()
    if (name && !names.some((x) => sameName(x, name))) names.push(name)
  }
  input.clinicians.forEach(addName)
  apptsIn.forEach((a) => addName(a.clinician))
  invoices.forEach((i) => addName(i.clinician))
  const openMinutesPerDay = daysIn(range).reduce((sum, d) => {
    const h = input.hoursFor(d)
    return sum + (h.open ? Math.max(0, toMin(h.to) - toMin(h.from)) : 0)
  }, 0)
  const clinicianOf = (c?: string) => names.find((n) => c && sameName(n, c)) ?? UNASSIGNED
  const byClinician: ClinicianRow[] = names.map((name) => {
    const mine = apptsIn.filter((a) => sameName(a.clinician, name))
    const booked = mine.filter((a) => a.status === "Scheduled" || a.status === "Confirmed" || a.status === "Completed")
    const bookedMinutes = booked.reduce((s, a) => s + (a.duration ?? DEFAULT_DURATION), 0)
    return {
      clinician: name,
      collected: round2(paymentsIn.filter((p) => clinicianOf(invById.get(p.invoiceId)?.clinician) === name).reduce((s, p) => s + p.amount, 0)),
      invoiced: round2(invoicedIn.filter((i) => clinicianOf(i.clinician) === name).reduce((s, i) => s + totalOf(i), 0)),
      appointments: mine.length,
      bookedMinutes,
      capacityMinutes: openMinutesPerDay,
      utilization: openMinutesPerDay > 0 ? Math.min(1, bookedMinutes / openMinutesPerDay) : null,
    }
  })
  // Money on invoices with no clinician still belongs in the totals.
  const unassignedCollected = round2(paymentsIn.filter((p) => clinicianOf(invById.get(p.invoiceId)?.clinician) === UNASSIGNED).reduce((s, p) => s + p.amount, 0))
  const unassignedInvoiced = round2(invoicedIn.filter((i) => clinicianOf(i.clinician) === UNASSIGNED).reduce((s, i) => s + totalOf(i), 0))
  if (unassignedCollected > 0 || unassignedInvoiced > 0) {
    byClinician.push({ clinician: UNASSIGNED, collected: unassignedCollected, invoiced: unassignedInvoiced, appointments: 0, bookedMinutes: 0, capacityMinutes: 0, utilization: null })
  }

  // Top treatments by revenue: line totals with the invoice discount spread proportionally,
  // so the rows add up to the invoiced total.
  const map = new Map<string, TreatmentRow>()
  const oldestFirst = [...invoicedIn].sort((a, b) => a.issueDate.localeCompare(b.issueDate) || a.createdAt.localeCompare(b.createdAt))
  for (const inv of oldestFirst) {
    const sub = subtotalOf(inv.items)
    const factor = sub > 0 ? totalOf(inv) / sub : 0
    for (const it of inv.items) {
      const key = it.description.trim().toLowerCase()
      const row = map.get(key) ?? { name: it.description.trim(), count: 0, revenue: 0 }
      row.count += Number(it.qty) || 0
      row.revenue = round2(row.revenue + lineTotal(it) * factor)
      map.set(key, row)
    }
  }
  const topTreatments = [...map.values()].sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name)).slice(0, 8)

  const hasData = invoicedIn.length > 0 || paymentsIn.length > 0 || apptsIn.length > 0 || outstanding > 0

  return {
    range,
    invoicedTotal,
    invoiceCount: invoicedIn.length,
    collected,
    paymentCount: paymentsIn.length,
    outstanding,
    overdueCount: overdue.length,
    overdueAmount,
    overdueInvoices: overdue,
    revenueSeries: { granularity, buckets },
    byMethod,
    byClinician,
    appointments: { total: apptsIn.length, completed, cancelled, noShow, upcoming },
    topTreatments,
    hasData,
  }
}

/* ---------- CSV export ---------- */

const esc = (v: string | number) => {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function reportToCsv(r: Report, currency: string): string {
  const rows: (string | number)[][] = []
  const section = (title: string, head: string[], body: (string | number)[][]) => {
    rows.push([title], head, ...body, [])
  }
  section("Summary", ["Metric", "Value"], [
    ["Period", `${r.range.from} to ${r.range.to}`],
    ["Currency", currency],
    ["Invoiced", r.invoicedTotal],
    ["Invoices issued", r.invoiceCount],
    ["Collected", r.collected],
    ["Payments", r.paymentCount],
    ["Outstanding balance (all time)", r.outstanding],
    ["Overdue invoices", r.overdueCount],
    ["Overdue amount", r.overdueAmount],
    ["Appointments", r.appointments.total],
    ["Completed", r.appointments.completed],
    ["Cancelled", r.appointments.cancelled],
    ["No-shows", r.appointments.noShow],
  ])
  section(`Collected by ${r.revenueSeries.granularity}`, ["Period", "Collected"], r.revenueSeries.buckets.map((b) => [b.key, b.amount]))
  section("Collected by payment method", ["Method", "Payments", "Collected"], r.byMethod.map((m) => [m.label, m.count, m.amount]))
  section(
    "By clinician",
    ["Clinician", "Collected", "Invoiced", "Appointments", "Booked minutes", "Open minutes", "Utilization %"],
    r.byClinician.map((c) => [c.clinician, c.collected, c.invoiced, c.appointments, c.bookedMinutes, c.capacityMinutes, c.utilization === null ? "" : Math.round(c.utilization * 100)]),
  )
  section("Top treatments", ["Treatment", "Quantity", "Revenue"], r.topTreatments.map((t) => [t.name, t.count, t.revenue]))
  section("Overdue invoices", ["Invoice", "Patient", "Due", "Balance"], r.overdueInvoices.map((i) => [i.number, i.patientName, i.dueDate, i.balance]))
  return rows.map((r2) => r2.map(esc).join(",")).join("\n")
}

