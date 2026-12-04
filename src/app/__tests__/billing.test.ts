import { describe, expect, it } from "vitest"
import {
  balanceOf,
  checkPayment,
  invoiceForAppointment,
  invoicesForPatient,
  isOverdue,
  lineTotal,
  outstandingForPatient,
  paidForPatient,
  paidOf,
  round2,
  rowToInvoice,
  rowToPayment,
  statusOf,
  subtotalOf,
  totalOf,
  validateItems,
  voidCheck,
  type Invoice,
  type Payment,
} from "../billing"

let n = 0
const inv = (o: Partial<Invoice> = {}): Invoice => ({
  id: `inv-${++n}`,
  number: `DC-2026-${String(n).padStart(5, "0")}`,
  patientSlug: "ahmed-ali",
  patientName: "Ahmed Ali",
  items: [{ id: "a", description: "Examination", qty: 1, unitPrice: 300 }, { id: "b", description: "Filling", qty: 2, unitPrice: 450.5 }],
  discount: 0,
  state: "issued",
  issueDate: "2026-11-10",
  dueDate: "2026-11-24",
  createdAt: "2026-11-10T09:00:00Z",
  ...o,
})
const pay = (invoiceId: string, amount: number, o: Partial<Payment> = {}): Payment => ({
  id: `pay-${++n}`,
  invoiceId,
  amount,
  method: "cash",
  date: "2026-11-11",
  createdAt: "2026-11-11T09:00:00Z",
  ...o,
})

describe("invoice totals", () => {
  it("rounds line totals and sums the subtotal", () => {
    expect(lineTotal({ qty: 3, unitPrice: 0.1 })).toBe(0.3)
    expect(round2(0.1 + 0.2)).toBe(0.3)
    expect(subtotalOf(inv().items)).toBe(1201)
  })

  it("applies the discount and never goes below zero", () => {
    expect(totalOf(inv({ discount: 201 }))).toBe(1000)
    expect(totalOf(inv({ discount: 99999 }))).toBe(0)
  })

  it("validates line items and discount", () => {
    expect(validateItems([], 0)).toMatch(/at least one/)
    expect(validateItems([{ id: "1", description: " ", qty: 1, unitPrice: 5 }], 0)).toMatch(/description/)
    expect(validateItems([{ id: "1", description: "x", qty: 0, unitPrice: 5 }], 0)).toMatch(/Quantity/)
    expect(validateItems([{ id: "1", description: "x", qty: 1, unitPrice: -1 }], 0)).toMatch(/negative/)
    expect(validateItems([{ id: "1", description: "x", qty: 1, unitPrice: 5 }], 6)).toMatch(/Discount/)
    expect(validateItems([{ id: "1", description: "x", qty: 1, unitPrice: 5 }], 5)).toBeNull()
  })
})

describe("status and balance", () => {
  it("goes issued -> partially paid -> paid as payments arrive", () => {
    const i = inv({ discount: 201 }) // total 1000
    expect(statusOf(i, [])).toBe("Issued")
    const p1 = pay(i.id, 400)
    expect(statusOf(i, [p1])).toBe("Partially paid")
    expect(balanceOf(i, [p1])).toBe(600)
    const p2 = pay(i.id, 600, { method: "card" })
    expect(statusOf(i, [p1, p2])).toBe("Paid")
    expect(balanceOf(i, [p1, p2])).toBe(0)
    expect(paidOf([p1, p2], i.id)).toBe(1000)
  })

  it("handles fractional part payments without drift", () => {
    const i = inv({ items: [{ id: "x", description: "x", qty: 1, unitPrice: 0.3 }] })
    expect(statusOf(i, [pay(i.id, 0.1), pay(i.id, 0.2)])).toBe("Paid")
  })

  it("treats draft and void invoices as owing nothing", () => {
    expect(balanceOf(inv({ state: "draft" }), [])).toBe(0)
    expect(balanceOf(inv({ state: "void" }), [])).toBe(0)
    expect(statusOf(inv({ state: "void" }), [])).toBe("Void")
    expect(statusOf(inv({ state: "draft" }), [])).toBe("Draft")
  })

  it("flags overdue only when issued, past due and unpaid", () => {
    const i = inv({ issueDate: "2026-01-01", dueDate: "2026-01-15" })
    expect(isOverdue(i, [], "2026-01-10")).toBe(false)
    expect(isOverdue(i, [], "2026-02-01")).toBe(true)
    expect(isOverdue(i, [pay(i.id, 1201)], "2026-02-01")).toBe(false)
    expect(isOverdue({ ...i, state: "void" }, [], "2026-02-01")).toBe(false)
  })
})

describe("payment rules", () => {
  it("blocks overpayment, zero, negative and non-numeric amounts", () => {
    const i = inv()
    expect(checkPayment(i, [], 1201.01)).toMatchObject({ ok: false })
    expect(checkPayment(i, [], 0)).toMatchObject({ ok: false })
    expect(checkPayment(i, [], -5)).toMatchObject({ ok: false })
    expect(checkPayment(i, [], NaN)).toMatchObject({ ok: false })
    expect(checkPayment(i, [], 1201)).toEqual({ ok: true, amount: 1201 })
    expect(checkPayment(i, [pay(i.id, 1201)], 1)).toMatchObject({ ok: false }) // already paid
  })

  it("rejects payments on draft and void invoices", () => {
    expect(checkPayment(inv({ state: "draft" }), [], 10)).toMatchObject({ ok: false })
    expect(checkPayment(inv({ state: "void" }), [], 10)).toMatchObject({ ok: false })
  })

  it("refuses to void an invoice that has payments (same rule as the database)", () => {
    const i = inv()
    expect(voidCheck(i, [])).toBeNull()
    expect(voidCheck(i, [pay(i.id, 50)])).toMatch(/Refund or reverse/)
    expect(voidCheck({ ...i, state: "void" }, [])).toMatch(/already void/)
  })
})

describe("patient and visit totals", () => {
  it("sums a patient's outstanding balance and paid amount, ignoring voids and drafts", () => {
    const a = inv() // 1201
    const b = inv({ items: [{ id: "x", description: "x", qty: 1, unitPrice: 500 }] })
    const draft = inv({ state: "draft" })
    const other = inv({ patientSlug: "other", patientName: "Other" })
    const payments = [pay(a.id, 201)]
    const s = { invoices: [a, b, draft, other], payments }
    expect(invoicesForPatient(s, "ahmed-ali")).toHaveLength(3)
    expect(paidForPatient(s, "ahmed-ali")).toBe(201)
    expect(outstandingForPatient(s, "ahmed-ali")).toBe(1500)
    const voided = { invoices: [a, { ...b, state: "void" as const }, draft, other], payments }
    expect(outstandingForPatient(voided, "ahmed-ali")).toBe(1000)
  })

  it("finds the live invoice for a visit and ignores voided ones", () => {
    const a = inv({ appointmentId: "APPT-1" })
    const b = inv({ appointmentId: "APPT-2", state: "void" })
    const s = { invoices: [a, b], payments: [] }
    expect(invoiceForAppointment(s, "APPT-1")?.id).toBe(a.id)
    expect(invoiceForAppointment(s, "APPT-2")).toBeUndefined()
  })
})

describe("supabase row mapping", () => {
  it("maps ledger payment rows, including wallet and other", () => {
    const row = { id: "PAY-1", invoice_id: "INV-1", amount: "100.00", method: "Bank transfer", reference: "ref 42", notes: "", received_at: "2026-11-30T10:00:00Z", created_at: "2026-11-30T10:00:01Z" }
    expect(rowToPayment(row)).toMatchObject({ id: "PAY-1", invoiceId: "INV-1", amount: 100, method: "transfer", note: "ref 42" })
    expect(rowToPayment({ ...row, method: "Wallet" }).method).toBe("wallet")
    expect(rowToPayment({ ...row, method: "Other" }).method).toBe("other")
    expect(rowToPayment({ ...row, method: "Unknown" }).method).toBe("other")
  })

  it("maps an invoice row from the create_invoice RPC", () => {
    const row = {
      id: "INV-1",
      number: "DC-2026-00007",
      patient_slug: "ahmed-ali",
      amount: "400.00",
      status: "Partially paid",
      due_at: "2026-12-14",
      created_at: "2026-11-30T09:00:00Z",
      data: { patientName: "Ahmed Ali", issuedAt: "2026-11-30", discount: 50, notes: "n", clinician: "Dr A", appointmentId: "APPT-1", lines: [{ description: "Restoration", quantity: 1, unitPrice: 450, tooth: "16" }] },
    }
    const i = rowToInvoice(row)
    expect(i).toMatchObject({ number: "DC-2026-00007", patientSlug: "ahmed-ali", state: "issued", issueDate: "2026-11-30", dueDate: "2026-12-14", clinician: "Dr A", appointmentId: "APPT-1" })
    expect(totalOf(i)).toBe(400)
    expect(i.items[0]).toMatchObject({ description: "Restoration", qty: 1, unitPrice: 450, tooth: "16" })
    expect(rowToInvoice({ ...row, status: "Void" }).state).toBe("void")
    expect(rowToInvoice({ ...row, data: {} }).items).toEqual([])
  })
})
