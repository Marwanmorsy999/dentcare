import { beforeEach, describe, expect, it } from "vitest"
import {
  addPayment,
  balanceOf,
  checkPayment,
  createInvoice,
  deleteDraft,
  getBilling,
  invoicesForPatient,
  isOverdue,
  issueInvoice,
  lineTotal,
  nextInvoiceNumber,
  outstandingForPatient,
  paidForPatient,
  paidOf,
  rowToInvoice,
  rowToPayment,
  resetBilling,
  round2,
  statusOf,
  subtotalOf,
  totalOf,
  updateDraft,
  validateItems,
  voidCheck,
  voidInvoice,
} from "../billing"

const items = [
  { description: "Examination", qty: 1, unitPrice: 300 },
  { description: "Filling", qty: 2, unitPrice: 450.5 },
]
const base = { patientSlug: "ahmed-ali", patientName: "Ahmed Ali", clinician: "Dr Mohamed Tareq", items }

beforeEach(() => resetBilling())

describe("invoice totals", () => {
  it("rounds line totals and sums subtotal", () => {
    expect(lineTotal({ qty: 3, unitPrice: 0.1 })).toBe(0.3)
    expect(round2(0.1 + 0.2)).toBe(0.3)
    const inv = createInvoice(base)
    expect(subtotalOf(inv.items)).toBe(1201)
  })

  it("applies the discount and never goes below zero", () => {
    const inv = createInvoice({ ...base, discount: 201 })
    expect(totalOf(inv)).toBe(1000)
    expect(totalOf({ items: inv.items, discount: 99999 })).toBe(0)
  })

  it("validates line items and discount", () => {
    expect(validateItems([], 0)).toMatch(/at least one/)
    expect(validateItems([{ id: "1", description: " ", qty: 1, unitPrice: 5 }], 0)).toMatch(/description/)
    expect(validateItems([{ id: "1", description: "x", qty: 0, unitPrice: 5 }], 0)).toMatch(/Quantity/)
    expect(validateItems([{ id: "1", description: "x", qty: 1, unitPrice: 5 }], 6)).toMatch(/Discount/)
    expect(validateItems([{ id: "1", description: "x", qty: 1, unitPrice: 5 }], 5)).toBeNull()
  })
})

describe("numbering", () => {
  it("is sequential and never reuses a number after a void", () => {
    const a = createInvoice(base)
    const b = createInvoice(base)
    expect([a.number, b.number]).toEqual(["INV-0001", "INV-0002"])
    voidInvoice(b.id)
    expect(createInvoice(base).number).toBe("INV-0003")
    expect(nextInvoiceNumber([])).toBe("INV-0001")
  })
})

describe("payments and status transitions", () => {
  it("goes draft -> issued -> partially paid -> paid", () => {
    const inv = createInvoice({ ...base, discount: 201 }) // total 1000
    const s = () => getBilling()
    expect(statusOf(s().invoices[0], s().payments)).toBe("Draft")
    expect(addPayment(inv.id, { amount: 100, method: "cash" }).ok).toBe(false) // draft cannot take payments

    expect(issueInvoice(inv.id)).toBe(true)
    expect(statusOf(s().invoices[0], s().payments)).toBe("Issued")

    expect(addPayment(inv.id, { amount: 400, method: "card" }).ok).toBe(true)
    expect(statusOf(s().invoices[0], s().payments)).toBe("Partially paid")
    expect(balanceOf(s().invoices[0], s().payments)).toBe(600)

    expect(addPayment(inv.id, { amount: 600, method: "transfer" }).ok).toBe(true)
    expect(statusOf(s().invoices[0], s().payments)).toBe("Paid")
    expect(balanceOf(s().invoices[0], s().payments)).toBe(0)
    expect(paidOf(s().payments, inv.id)).toBe(1000)
  })

  it("blocks overpayment, zero and negative amounts", () => {
    const inv = createInvoice({ ...base, issue: true }) // total 1201
    expect(addPayment(inv.id, { amount: 1201.01, method: "cash" })).toMatchObject({ ok: false })
    expect(addPayment(inv.id, { amount: 0, method: "cash" })).toMatchObject({ ok: false })
    expect(addPayment(inv.id, { amount: -5, method: "cash" })).toMatchObject({ ok: false })
    expect(addPayment(inv.id, { amount: NaN, method: "cash" })).toMatchObject({ ok: false })
    expect(getBilling().payments).toHaveLength(0)
    expect(addPayment(inv.id, { amount: 1201, method: "cash" }).ok).toBe(true)
    expect(addPayment(inv.id, { amount: 1, method: "cash" })).toMatchObject({ ok: false }) // already paid
  })

  it("handles fractional partial payments without drift", () => {
    const inv = createInvoice({ ...base, items: [{ description: "x", qty: 1, unitPrice: 0.3 }], issue: true })
    addPayment(inv.id, { amount: 0.1, method: "cash" })
    addPayment(inv.id, { amount: 0.2, method: "cash" })
    expect(statusOf(getBilling().invoices[0], getBilling().payments)).toBe("Paid")
  })

  it("rejects payments on void invoices", () => {
    const inv = createInvoice({ ...base, issue: true })
    voidInvoice(inv.id)
    const cur = getBilling().invoices[0]
    expect(checkPayment(cur, getBilling().payments, 10)).toMatchObject({ ok: false })
  })
})

describe("void and delete rules", () => {
  it("deletes only unpaid drafts; issued invoices must be voided", () => {
    const draft = createInvoice(base)
    expect(deleteDraft(draft.id)).toBe(true)
    const issued = createInvoice({ ...base, issue: true })
    expect(deleteDraft(issued.id)).toBe(false)
    expect(voidInvoice(issued.id)).toBe(true)
    const cur = getBilling().invoices.find((i) => i.id === issued.id)!
    expect(statusOf(cur, getBilling().payments)).toBe("Void")
    expect(balanceOf(cur, getBilling().payments)).toBe(0)
  })

  it("refuses to void an invoice that has payments (same rule as the database)", () => {
    const inv = createInvoice({ ...base, issue: true })
    addPayment(inv.id, { amount: 50, method: "cash" })
    const cur = getBilling().invoices[0]
    expect(voidCheck(cur, getBilling().payments)).toMatch(/Refund or reverse/)
    expect(voidInvoice(inv.id)).toBe(false)
    expect(statusOf(getBilling().invoices[0], getBilling().payments)).toBe("Partially paid")
    expect(voidInvoice("missing")).toBe(false)
  })

  it("locks issued invoices from editing but lets drafts change", () => {
    const draft = createInvoice(base)
    expect(updateDraft(draft.id, { discount: 10 })).toBe(true)
    issueInvoice(draft.id)
    expect(updateDraft(draft.id, { discount: 20 })).toBe(false)
  })

  it("will not issue an invalid draft", () => {
    const inv = createInvoice({ ...base, items: [] })
    expect(issueInvoice(inv.id)).toBe(false)
  })
})

describe("overdue and patient totals", () => {
  it("flags overdue only when issued, past due and unpaid", () => {
    const inv = createInvoice({ ...base, issue: true, issueDate: "2026-01-01", dueDate: "2026-01-15" })
    const cur = getBilling().invoices[0]
    expect(isOverdue(cur, getBilling().payments, "2026-01-10")).toBe(false)
    expect(isOverdue(cur, getBilling().payments, "2026-02-01")).toBe(true)
    addPayment(inv.id, { amount: 1201, method: "cash" })
    expect(isOverdue(getBilling().invoices[0], getBilling().payments, "2026-02-01")).toBe(false)
  })

  it("sums a patient's outstanding balance and paid amount, ignoring voids and drafts", () => {
    const a = createInvoice({ ...base, issue: true }) // 1201
    createInvoice({ ...base, issue: true, items: [{ description: "x", qty: 1, unitPrice: 500 }] })
    createInvoice(base) // draft, ignored
    createInvoice({ ...base, patientSlug: "other", patientName: "Other", issue: true })
    const b2 = getBilling().invoices.find((i) => i.items[0].unitPrice === 500)!
    addPayment(a.id, { amount: 201, method: "cash" })
    const s = getBilling()
    expect(invoicesForPatient(s, "ahmed-ali")).toHaveLength(3)
    expect(paidForPatient(s, "ahmed-ali")).toBe(201)
    expect(outstandingForPatient(s, "ahmed-ali")).toBe(1500)
    voidInvoice(b2.id)
    expect(outstandingForPatient(getBilling(), "ahmed-ali")).toBe(1000)
    expect(paidForPatient(getBilling(), "ahmed-ali")).toBe(201)
  })
})

describe("supabase row mapping", () => {
  it("maps ledger payment rows, including methods the UI did not offer before", () => {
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
    const inv = rowToInvoice(row)
    expect(inv).toMatchObject({ number: "DC-2026-00007", patientSlug: "ahmed-ali", state: "issued", issueDate: "2026-11-30", dueDate: "2026-12-14", clinician: "Dr A", appointmentId: "APPT-1" })
    expect(totalOf(inv)).toBe(400)
    expect(inv.items[0]).toMatchObject({ description: "Restoration", qty: 1, unitPrice: 450, tooth: "16" })
    expect(rowToInvoice({ ...row, status: "Void" }).state).toBe("void")
    expect(rowToInvoice({ ...row, data: {} }).items).toEqual([])
  })
})
