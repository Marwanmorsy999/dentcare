/** Postgres is the source of truth: writes go through the three RPCs and nothing touches browser storage. */
import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, any>
const db = vi.hoisted(() => ({ invoices: [] as Row[], payments: [] as Row[], calls: [] as { name: string; args: Row }[], failNext: "" }))

vi.mock("../../lib/supabase", () => ({
  isSupabaseConfigured: true,
  fetchAll: async (table: "invoices" | "payments") => db[table].slice(),
  supabase: {
    from: (table: "invoices" | "payments") => ({
      select: () => ({ order: async () => ({ data: db[table].slice() }) }),
    }),
    rpc: async (name: string, args: Row) => {
      db.calls.push({ name, args })
      if (db.failNext) {
        const message = db.failNext
        db.failNext = ""
        throw new Error(message)
      }
      if (name === "create_invoice") {
        const lines: any[] = args.p_data.lines
        const subtotal = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0)
        const total = subtotal - (args.p_data.discount ?? 0)
        if (Math.abs(total - args.p_amount) > 0.01) throw new Error("Invoice total failed server-side validation")
        const row = {
          id: args.p_id,
          number: `DC-2026-${String(db.invoices.length + 1).padStart(5, "0")}`, // server numbering, p_number ignored
          patient_slug: args.p_patient_slug,
          amount: total,
          status: "Issued",
          due_at: args.p_data.dueAt,
          created_at: new Date().toISOString(),
          data: { ...args.p_data, total, status: "Issued" },
        }
        db.invoices.unshift(row)
        return row
      }
      if (name === "record_invoice_payment") {
        const inv = db.invoices.find((i) => i.id === args.p_invoice_id)!
        const paid = db.payments.filter((p) => p.invoice_id === inv.id).reduce((s, p) => s + Number(p.amount), 0)
        if (args.p_amount > inv.amount - paid) throw new Error("Payment exceeds outstanding invoice balance")
        db.payments.unshift({ id: args.p_id, invoice_id: inv.id, amount: args.p_amount, method: args.p_method, reference: args.p_reference, notes: args.p_notes, received_at: args.p_received_at, created_at: new Date().toISOString() })
        inv.status = paid + args.p_amount >= inv.amount - 0.005 ? "Paid" : "Partially paid"
        return {}
      }
      if (name === "void_invoice") {
        const inv = db.invoices.find((i) => i.id === args.p_invoice_id)!
        if (db.payments.some((p) => p.invoice_id === inv.id)) throw new Error("Refund or reverse payments before voiding this invoice")
        inv.status = "Void"
        return null
      }
      throw new Error("unknown rpc " + name)
    },
  },
}))

import { balanceOf, cancelInvoice, getBilling, issueNewInvoice, payInvoice, refreshBilling, statusOf, totalOf } from "../billing"

const input = {
  patientSlug: "ahmed-ali",
  patientName: "Ahmed Ali",
  clinician: "Dr A",
  appointmentId: "APPT-1",
  discount: 50,
  items: [{ description: "Restoration", qty: 1, unitPrice: 450, tooth: "16" }],
}

beforeEach(async () => {
  db.invoices = []
  db.payments = []
  db.calls = []
  db.failNext = ""
  localStorage.clear()
  await refreshBilling()
})

describe("billing through RPCs", () => {
  it("issues through create_invoice with a matching total and uses the server's number", async () => {
    const res = await issueNewInvoice(input)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    const call = db.calls.find((c) => c.name === "create_invoice")!
    expect(call.args).toMatchObject({ p_patient_slug: "ahmed-ali", p_amount: 400 })
    expect(call.args.p_data.lines).toEqual([{ description: "Restoration", quantity: 1, unitPrice: 450, tooth: "16" }])
    expect(call.args.p_data).toMatchObject({ discount: 50, patientName: "Ahmed Ali", appointmentId: "APPT-1" })
    expect(res.value.number).toBe("DC-2026-00001")
    expect(totalOf(getBilling().invoices[0])).toBe(400)
  })

  it("records payments through record_invoice_payment with the ledger's method names", async () => {
    const created = await issueNewInvoice(input)
    if (!created.ok) throw new Error("setup")
    const id = created.value.id
    const first = await payInvoice(id, { amount: 150, method: "cash", date: "2026-11-30", note: "r1" })
    expect(first.ok).toBe(true)
    expect(db.calls.filter((c) => c.name === "record_invoice_payment")[0].args).toMatchObject({ p_invoice_id: id, p_amount: 150, p_method: "Cash", p_reference: "r1" })
    let s = getBilling()
    expect(statusOf(s.invoices[0], s.payments)).toBe("Partially paid")
    expect(balanceOf(s.invoices[0], s.payments)).toBe(250)
    const second = await payInvoice(id, { amount: 250, method: "transfer" })
    expect(second.ok).toBe(true)
    expect(db.calls.at(-1)!.args.p_method).toBe("Bank transfer")
    s = getBilling()
    expect(statusOf(s.invoices[0], s.payments)).toBe("Paid")
  })

  it("stops overpayment before calling the server, and surfaces server errors", async () => {
    const created = await issueNewInvoice(input)
    if (!created.ok) throw new Error("setup")
    const before = db.calls.length
    expect(await payInvoice(created.value.id, { amount: 500, method: "cash" })).toMatchObject({ ok: false })
    expect(db.calls.length).toBe(before) // blocked locally, no RPC
    db.failNext = "Not authorized to record payments"
    expect(await payInvoice(created.value.id, { amount: 10, method: "cash" })).toEqual({ ok: false, error: "Not authorized to record payments" })
    expect(getBilling().payments).toHaveLength(0)
  })

  it("voids unpaid invoices via void_invoice, and never calls it once a payment exists", async () => {
    const a = await issueNewInvoice(input)
    const b = await issueNewInvoice({ ...input, appointmentId: "APPT-2" })
    if (!a.ok || !b.ok) throw new Error("setup")
    await payInvoice(b.value.id, { amount: 100, method: "card" })
    const before = db.calls.filter((c) => c.name === "void_invoice").length
    expect(await cancelInvoice(b.value.id)).toMatchObject({ ok: false })
    expect(db.calls.filter((c) => c.name === "void_invoice").length).toBe(before)
    expect(await cancelInvoice(a.value.id)).toEqual({ ok: true })
    expect(getBilling().invoices.find((i) => i.id === a.value.id)!.state).toBe("void")
    const c = await issueNewInvoice({ ...input, appointmentId: "APPT-3" })
    if (!c.ok) throw new Error("setup")
    db.failNext = "Only administrators can void invoices"
    expect(await cancelInvoice(c.value.id)).toEqual({ ok: false, error: "Only administrators can void invoices" })
  })

  it("loads invoices and payments from the database and never writes browser storage", async () => {
    const a = await issueNewInvoice(input)
    if (!a.ok) throw new Error("setup")
    await payInvoice(a.value.id, { amount: 100, method: "wallet" })
    expect(await refreshBilling()).toBeNull()
    const s = getBilling()
    expect(s.invoices).toHaveLength(1)
    expect(s.payments[0]).toMatchObject({ amount: 100, method: "wallet" })
    expect(localStorage.length).toBe(0)
  })

  it("rejects an invoice with no lines before reaching the server", async () => {
    const before = db.calls.length
    expect(await issueNewInvoice({ ...input, items: [] })).toMatchObject({ ok: false })
    expect(db.calls.length).toBe(before)
  })
})
