import { beforeEach, describe, expect, it } from "vitest"
import type { Appointment } from "../appointments"
import type { Invoice, Payment } from "../billing"
import { buildReport, daysIn, rangeFor, reportToCsv } from "../reports"
import type { DayHours } from "../practice"

const today = "2026-11-30" // a Monday
const open: DayHours = { open: true, from: "09:00", to: "17:00" } // 480 min
const hoursFor = (iso: string): DayHours => (iso === "2026-11-27" ? { ...open, open: false } : open)

const appt = (o: Partial<Appointment>): Appointment => ({
  id: Math.random().toString(36).slice(2),
  patientName: "Ahmed Ali",
  clinician: "Dr A",
  date: today,
  time: "09:00",
  duration: 60,
  reason: "Exam",
  status: "Completed",
  ...o,
})

let invoices: Invoice[] = []
let payments: Payment[] = []
let seq = 0

/** Fixture builders: an issued invoice and a payment, as they would come back from the database. */
function createInvoice(o: { patientSlug: string; patientName: string; clinician?: string; items: { description: string; qty: number; unitPrice: number }[]; discount?: number; issue?: boolean; issueDate?: string; dueDate?: string }): Invoice {
  const issueDate = o.issueDate ?? today
  const i: Invoice = {
    id: `inv-${++seq}`,
    number: `DC-2026-${String(seq).padStart(5, "0")}`,
    patientSlug: o.patientSlug,
    patientName: o.patientName,
    clinician: o.clinician,
    items: o.items.map((it, k) => ({ id: `li-${seq}-${k}`, ...it })),
    discount: o.discount ?? 0,
    state: o.issue ? "issued" : "draft",
    issueDate,
    dueDate: o.dueDate ?? issueDate,
    createdAt: `2026-11-01T00:00:${String(seq % 60).padStart(2, "0")}Z`,
  }
  invoices = [i, ...invoices]
  return i
}
function addPayment(invoiceId: string, o: { amount: number; method: Payment["method"]; date?: string }) {
  payments = [{ id: `pay-${++seq}`, invoiceId, amount: o.amount, method: o.method, date: o.date ?? today, createdAt: "2026-11-01T00:00:00Z" }, ...payments]
}
function voidInvoice(id: string) {
  invoices = invoices.map((i) => (i.id === id ? { ...i, state: "void" as const } : i))
}

function run(range = { from: "2026-11-01", to: today }, appointments: Appointment[] = []) {
  return buildReport({ invoices, payments, appointments, clinicians: ["Dr A", "Dr B"], hoursFor, range, today })
}

beforeEach(() => {
  invoices = []
  payments = []
})

describe("range helpers", () => {
  it("builds presets and day lists", () => {
    expect(rangeFor("today", today)).toEqual({ from: today, to: today })
    expect(rangeFor("7d", today)).toEqual({ from: "2026-11-24", to: today })
    expect(rangeFor("30d", today).from).toBe("2026-11-01")
    expect(rangeFor("month", today)).toEqual({ from: "2026-11-01", to: today })
    expect(daysIn({ from: "2026-11-28", to: "2026-12-01" })).toEqual(["2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01"])
  })
})

describe("empty state", () => {
  it("reports no data and zeros", () => {
    const r = run()
    expect(r.hasData).toBe(false)
    expect(r.collected).toBe(0)
    expect(r.invoicedTotal).toBe(0)
    expect(r.topTreatments).toEqual([])
  })
})

describe("revenue aggregation", () => {
  it("separates invoiced from collected and ignores drafts and voids", () => {
    const a = createInvoice({ patientSlug: "p1", patientName: "P1", clinician: "Dr A", items: [{ description: "Filling", qty: 1, unitPrice: 1000 }], issue: true, issueDate: "2026-11-10" })
    const b = createInvoice({ patientSlug: "p2", patientName: "P2", clinician: "Dr B", items: [{ description: "Cleaning", qty: 1, unitPrice: 500 }], issue: true, issueDate: "2026-11-12" })
    createInvoice({ patientSlug: "p3", patientName: "P3", items: [{ description: "Draft only", qty: 1, unitPrice: 999 }], issueDate: "2026-11-12" })
    const v = createInvoice({ patientSlug: "p4", patientName: "P4", items: [{ description: "Voided", qty: 1, unitPrice: 777 }], issue: true, issueDate: "2026-11-12" })
    addPayment(a.id, { amount: 400, method: "cash", date: "2026-11-11" })
    addPayment(b.id, { amount: 500, method: "card", date: "2026-11-13" })
    voidInvoice(v.id)

    const r = run()
    expect(r.invoicedTotal).toBe(1500)
    expect(r.invoiceCount).toBe(2)
    expect(r.collected).toBe(900)
    expect(r.outstanding).toBe(600)
    expect(r.byMethod.find((m) => m.method === "cash")).toMatchObject({ amount: 400, count: 1 })
    expect(r.byMethod.find((m) => m.method === "card")).toMatchObject({ amount: 500, count: 1 })
    expect(r.byMethod.find((m) => m.method === "transfer")).toMatchObject({ amount: 0, count: 0 })
    expect(r.revenueSeries.buckets.reduce((s, x) => s + x.amount, 0)).toBe(r.collected)
  })

  it("respects the date range", () => {
    const a = createInvoice({ patientSlug: "p1", patientName: "P1", items: [{ description: "X", qty: 1, unitPrice: 100 }], issue: true, issueDate: "2026-10-01" })
    addPayment(a.id, { amount: 100, method: "cash", date: "2026-10-02" })
    const r = run({ from: "2026-11-01", to: today })
    expect(r.invoicedTotal).toBe(0)
    expect(r.collected).toBe(0)
    expect(run({ from: "2026-10-01", to: "2026-10-31" }).collected).toBe(100)
  })

  it("uses weekly and monthly buckets for long ranges", () => {
    expect(run({ from: "2026-11-01", to: today }).revenueSeries.granularity).toBe("day")
    expect(run({ from: "2026-09-01", to: today }).revenueSeries.granularity).toBe("week")
    expect(run({ from: "2026-01-01", to: today }).revenueSeries.granularity).toBe("month")
  })

  it("lists overdue invoices with their balances", () => {
    const a = createInvoice({ patientSlug: "p1", patientName: "P1", items: [{ description: "X", qty: 1, unitPrice: 300 }], issue: true, issueDate: "2026-11-01", dueDate: "2026-11-15" })
    addPayment(a.id, { amount: 100, method: "cash", date: "2026-11-02" })
    createInvoice({ patientSlug: "p2", patientName: "P2", items: [{ description: "Y", qty: 1, unitPrice: 50 }], issue: true, issueDate: "2026-11-25", dueDate: "2026-12-09" })
    const r = run()
    expect(r.overdueCount).toBe(1)
    expect(r.overdueAmount).toBe(200)
    expect(r.overdueInvoices[0]).toMatchObject({ patientName: "P1", balance: 200 })
  })
})

describe("clinicians and treatments", () => {
  it("attributes money by invoice clinician and keeps unassigned in the totals", () => {
    const a = createInvoice({ patientSlug: "p1", patientName: "P1", clinician: "Dr A", items: [{ description: "X", qty: 1, unitPrice: 100 }], issue: true, issueDate: "2026-11-10" })
    const b = createInvoice({ patientSlug: "p2", patientName: "P2", items: [{ description: "Y", qty: 1, unitPrice: 50 }], issue: true, issueDate: "2026-11-10" })
    addPayment(a.id, { amount: 100, method: "cash", date: "2026-11-10" })
    addPayment(b.id, { amount: 50, method: "cash", date: "2026-11-10" })
    const r = run()
    expect(r.byClinician.find((c) => c.clinician === "Dr A")?.collected).toBe(100)
    expect(r.byClinician.find((c) => c.clinician === "Unassigned")?.collected).toBe(50)
    expect(r.byClinician.reduce((s, c) => s + c.collected, 0)).toBe(r.collected)
  })

  it("computes utilisation against opening hours", () => {
    // 2026-11-23..2026-11-30 has 8 days, one closed (27th) => 7 * 480 = 3360 open minutes
    const range = { from: "2026-11-23", to: "2026-11-30" }
    const list = [
      appt({ date: "2026-11-23", duration: 60 }),
      appt({ date: "2026-11-24", duration: 30, status: "Scheduled" }),
      appt({ date: "2026-11-25", duration: 120, status: "Cancelled" }), // does not count as booked time
    ]
    const r = run(range, list)
    const a = r.byClinician.find((c) => c.clinician === "Dr A")!
    expect(a.capacityMinutes).toBe(3360)
    expect(a.bookedMinutes).toBe(90)
    expect(a.utilization).toBeCloseTo(90 / 3360)
    expect(r.byClinician.find((c) => c.clinician === "Dr B")!.utilization).toBe(0)
  })

  it("has null utilisation when every day in range is closed", () => {
    const r = run({ from: "2026-11-27", to: "2026-11-27" })
    expect(r.byClinician[0].utilization).toBeNull()
  })

  it("ranks treatments by revenue with discounts spread proportionally", () => {
    createInvoice({
      patientSlug: "p1",
      patientName: "P1",
      discount: 100,
      items: [
        { description: "Filling", qty: 2, unitPrice: 300 }, // 600
        { description: "Scaling", qty: 1, unitPrice: 400 }, // 400
      ],
      issue: true,
      issueDate: "2026-11-10",
    })
    createInvoice({ patientSlug: "p2", patientName: "P2", items: [{ description: "filling", qty: 1, unitPrice: 300 }], issue: true, issueDate: "2026-11-11" })
    const r = run()
    expect(r.topTreatments[0]).toMatchObject({ name: "Filling", count: 3, revenue: 840 }) // 540 + 300
    expect(r.topTreatments[1]).toMatchObject({ name: "Scaling", revenue: 360 })
    expect(r.topTreatments.reduce((s, t) => s + t.revenue, 0)).toBe(r.invoicedTotal)
  })
})

describe("appointment counts", () => {
  it("counts statuses and skips requests and declines", () => {
    const list = [
      appt({ status: "Completed" }),
      appt({ status: "Completed" }),
      appt({ status: "Cancelled" }),
      appt({ status: "No-show" }),
      appt({ status: "Requested" }),
      appt({ status: "Declined" }),
      appt({ status: "Confirmed", date: "2026-12-02" }),
    ]
    const r = run({ from: "2026-11-01", to: "2026-12-05" }, list)
    expect(r.appointments).toEqual({ total: 5, completed: 2, cancelled: 1, noShow: 1, upcoming: 1 })
  })
})

describe("csv export", () => {
  it("includes the headline numbers and escapes commas", () => {
    createInvoice({ patientSlug: "p1", patientName: "Smith, John", items: [{ description: "Crown, ceramic", qty: 1, unitPrice: 100 }], issue: true, issueDate: "2026-11-01", dueDate: "2026-11-05" })
    const csv = reportToCsv(run(), "EGP")
    expect(csv).toContain("Invoiced,100")
    expect(csv).toContain("Currency,EGP")
    expect(csv).toContain('"Crown, ceramic"')
    expect(csv).toContain('"Smith, John"')
  })
})
