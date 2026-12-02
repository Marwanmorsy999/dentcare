/** Single source of truth for invoices and payments. Billing screens, patient
 *  records, the dashboard and Reports all read from here, so a payment recorded
 *  anywhere shows up everywhere.
 *
 *  Two modes:
 *  - Demo (no Supabase): everything lives in this browser's localStorage and
 *    drafts are allowed.
 *  - Live (Supabase configured): Postgres is the source of truth. Invoices and
 *    payments are written only through the create_invoice, record_invoice_payment
 *    and void_invoice RPCs (direct table writes are revoked), the server assigns
 *    invoice numbers and recomputes totals, and nothing is kept in browser
 *    storage. Drafts do not exist in live mode. */
import { useEffect, useState, useSyncExternalStore } from "react"
import { isSupabaseConfigured, supabase } from "../lib/supabase"
import { addDays, toISODate, todayISO } from "./clock"

export const LIVE = isSupabaseConfigured

export type InvoiceState = "draft" | "issued" | "void"
/** What the user sees: payment progress layered on top of the stored state. */
export type InvoiceStatus = "Draft" | "Issued" | "Partially paid" | "Paid" | "Void"
export type PaymentMethod = "cash" | "card" | "transfer" | "wallet" | "other"

export type InvoiceItem = {
  id: string
  description: string
  tooth?: string
  qty: number
  unitPrice: number
}

export type Invoice = {
  id: string
  number: string // INV-0001
  patientSlug: string
  patientName: string
  appointmentId?: string
  clinician?: string
  items: InvoiceItem[]
  discount: number // absolute amount in practice currency
  state: InvoiceState
  issueDate: string // YYYY-MM-DD
  dueDate: string // YYYY-MM-DD
  notes?: string
  createdAt: string
  voidedAt?: string
}

export type Payment = {
  id: string
  invoiceId: string
  amount: number
  method: PaymentMethod
  date: string // YYYY-MM-DD
  note?: string
  createdAt: string
}

export const METHODS: PaymentMethod[] = ["cash", "card", "transfer", "wallet", "other"]
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: "Cash", card: "Card", transfer: "Bank transfer", wallet: "Wallet", other: "Other" }
export const DEFAULT_TERMS_DAYS = 14

/* ---------- pure rules (unit tested) ---------- */

export const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

export const lineTotal = (i: Pick<InvoiceItem, "qty" | "unitPrice">) =>
  round2((Number(i.qty) || 0) * (Number(i.unitPrice) || 0))

export const subtotalOf = (items: InvoiceItem[]) => round2(items.reduce((s, i) => s + lineTotal(i), 0))

export const totalOf = (inv: Pick<Invoice, "items" | "discount">) =>
  Math.max(0, round2(subtotalOf(inv.items) - (Number(inv.discount) || 0)))

export const paymentsFor = (payments: Payment[], invoiceId: string) => payments.filter((p) => p.invoiceId === invoiceId)

export const paidOf = (payments: Payment[], invoiceId: string) =>
  round2(paymentsFor(payments, invoiceId).reduce((s, p) => s + p.amount, 0))

export const balanceOf = (inv: Invoice, payments: Payment[]) =>
  inv.state !== "issued" ? 0 : Math.max(0, round2(totalOf(inv) - paidOf(payments, inv.id)))

export function statusOf(inv: Invoice, payments: Payment[]): InvoiceStatus {
  if (inv.state === "void") return "Void"
  if (inv.state === "draft") return "Draft"
  const paid = paidOf(payments, inv.id)
  const total = totalOf(inv)
  if (total > 0 && paid >= total) return "Paid"
  if (total === 0) return "Paid"
  return paid > 0 ? "Partially paid" : "Issued"
}

export function isOverdue(inv: Invoice, payments: Payment[], today = todayISO()) {
  return inv.state === "issued" && inv.dueDate < today && balanceOf(inv, payments) > 0
}

export function nextInvoiceNumber(invoices: Pick<Invoice, "number">[]) {
  const max = invoices.reduce((m, i) => Math.max(m, Number(i.number.replace(/\D/g, "")) || 0), 0)
  return `INV-${String(max + 1).padStart(4, "0")}`
}

export type PaymentCheck = { ok: true; amount: number } | { ok: false; error: string }

/** Validates a payment against the invoice. Overpayment is blocked. */
export function checkPayment(inv: Invoice, payments: Payment[], amount: number): PaymentCheck {
  const value = round2(Number(amount))
  if (inv.state === "void") return { ok: false, error: "This invoice is void and cannot take payments." }
  if (inv.state === "draft") return { ok: false, error: "Issue the invoice before recording a payment." }
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: "Enter an amount greater than zero." }
  const balance = balanceOf(inv, payments)
  if (value > balance) return { ok: false, error: `Amount is more than the balance due (${balance.toFixed(2)}).` }
  return { ok: true, amount: value }
}

/** The database refuses to void an invoice that has payments: refund or reverse them first. */
export function voidCheck(inv: Invoice, payments: Payment[]): string | null {
  if (inv.state === "void") return "This invoice is already void."
  if (paymentsFor(payments, inv.id).length > 0) return "Refund or reverse the payments before voiding this invoice."
  return null
}

export function validateItems(items: InvoiceItem[], discount: number): string | null {
  if (items.length === 0) return "Add at least one line item."
  for (const i of items) {
    if (!i.description.trim()) return "Every line needs a description."
    if (!(Number(i.qty) > 0)) return "Quantity must be greater than zero."
    if (!(Number(i.unitPrice) >= 0)) return "Price cannot be negative."
  }
  if (!(Number(discount) >= 0)) return "Discount cannot be negative."
  if (Number(discount) > subtotalOf(items)) return "Discount cannot be more than the subtotal."
  return null
}

/* ---------- store ---------- */

type State = { invoices: Invoice[]; payments: Payment[] }

const KEY_INV = "dentcare-billing-invoices"
const KEY_PAY = "dentcare-billing-payments"

function read<T>(key: string): T[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

// Live mode never reads or writes browser storage: patient and money data stays on the server.
let state: State = LIVE ? { invoices: [], payments: [] } : { invoices: read<Invoice>(KEY_INV), payments: read<Payment>(KEY_PAY) }
const listeners = new Set<() => void>()

function commit(next: State) {
  state = next
  if (!LIVE) {
    try {
      localStorage.setItem(KEY_INV, JSON.stringify(state.invoices))
      localStorage.setItem(KEY_PAY, JSON.stringify(state.payments))
    } catch {
      /* storage full or blocked: keep in memory */
    }
  }
  listeners.forEach((l) => l())
}

const uid = (p: string) => `${p}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`}`

/* ---------- Supabase mapping ---------- */

const METHOD_ROW: Record<PaymentMethod, string> = { cash: "Cash", card: "Card", transfer: "Bank transfer", wallet: "Wallet", other: "Other" }
const ROW_METHOD: Record<string, PaymentMethod> = { Cash: "cash", Card: "card", "Bank transfer": "transfer", Wallet: "wallet", Other: "other" }

export const rowToPayment = (r: any): Payment => ({
  id: String(r.id),
  invoiceId: String(r.invoice_id),
  amount: Number(r.amount),
  method: ROW_METHOD[r.method] ?? "other",
  date: r.received_at ? toISODate(new Date(r.received_at)) : String(r.created_at ?? "").slice(0, 10),
  note: r.reference || r.notes || undefined,
  createdAt: String(r.created_at ?? r.received_at ?? ""),
})

export const rowToInvoice = (r: any): Invoice => {
  const d = r.data && typeof r.data === "object" ? r.data : {}
  const lines: any[] = Array.isArray(d.lines) ? d.lines : []
  return {
    id: String(r.id),
    number: String(r.number ?? d.number ?? r.id),
    patientSlug: String(r.patient_slug),
    patientName: String(d.patientName ?? "Patient"),
    appointmentId: d.appointmentId || undefined,
    clinician: d.clinician || undefined,
    items: lines.map((l, i) => ({ id: `${r.id}-${i}`, description: String(l.description ?? ""), tooth: l.tooth || undefined, qty: Number(l.quantity ?? l.qty ?? 0), unitPrice: Number(l.unitPrice ?? 0) })),
    discount: Number(d.discount ?? 0),
    state: r.status === "Void" ? "void" : r.status === "Draft" ? "draft" : "issued",
    issueDate: String(d.issuedAt ?? r.created_at ?? "").slice(0, 10),
    dueDate: String(r.due_at ?? d.dueAt ?? d.issuedAt ?? "").slice(0, 10),
    notes: d.notes || undefined,
    createdAt: String(r.created_at ?? ""),
  }
}

const receivedAt = (date: string) => (date === todayISO() ? new Date().toISOString() : new Date(`${date}T12:00:00`).toISOString())

/** Replace the local picture with what the database holds. Returns an error message, or null. */
export async function refreshBilling(): Promise<string | null> {
  if (!LIVE) return null
  try {
    const [inv, pay]: any[] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("payments").select("*").order("received_at", { ascending: false }),
    ])
    if (!Array.isArray(inv?.data) || !Array.isArray(pay?.data)) return "Billing data could not be loaded."
    commit({ invoices: inv.data.map(rowToInvoice), payments: pay.data.map(rowToPayment) })
    return null
  } catch (error) {
    return error instanceof Error ? error.message : "Billing data could not be loaded."
  }
}

/** Loads billing from the server when a screen opens (live mode only). */
export function useBillingSync() {
  const [status, setStatus] = useState({ loading: LIVE, error: "" })
  useEffect(() => {
    if (!LIVE) return
    let on = true
    refreshBilling().then((error) => on && setStatus({ loading: false, error: error ?? "" }))
    return () => {
      on = false
    }
  }, [])
  return status
}

export const getBilling = () => state

export function subscribeBilling(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useBilling() {
  return useSyncExternalStore(subscribeBilling, getBilling, getBilling)
}

/** Test helper: wipe everything. */
export function resetBilling() {
  commit({ invoices: [], payments: [] })
}

export type InvoiceInput = {
  patientSlug: string
  patientName: string
  appointmentId?: string
  clinician?: string
  items: Omit<InvoiceItem, "id">[]
  discount?: number
  issueDate?: string
  dueDate?: string
  notes?: string
  issue?: boolean
}

export function createInvoice(input: InvoiceInput): Invoice {
  const issueDate = input.issueDate ?? todayISO()
  const inv: Invoice = {
    id: uid("inv"),
    number: nextInvoiceNumber(state.invoices),
    patientSlug: input.patientSlug,
    patientName: input.patientName,
    appointmentId: input.appointmentId,
    clinician: input.clinician,
    items: input.items.map((i) => ({ ...i, id: uid("li") })),
    discount: round2(input.discount ?? 0),
    state: input.issue ? "issued" : "draft",
    issueDate,
    dueDate: input.dueDate ?? addDays(issueDate, DEFAULT_TERMS_DAYS),
    notes: input.notes,
    createdAt: new Date().toISOString(),
  }
  commit({ ...state, invoices: [inv, ...state.invoices] })
  return inv
}

/** Drafts are editable. Once issued, an invoice is locked (void it instead). */
export function updateDraft(id: string, patch: Partial<Omit<InvoiceInput, "issue" | "patientSlug" | "patientName">>) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state !== "draft") return false
  const next: Invoice = {
    ...cur,
    ...(patch.items ? { items: patch.items.map((i) => ({ ...i, id: uid("li") })) } : {}),
    ...(patch.discount !== undefined ? { discount: round2(patch.discount) } : {}),
    ...(patch.issueDate ? { issueDate: patch.issueDate } : {}),
    ...(patch.dueDate ? { dueDate: patch.dueDate } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
    ...(patch.clinician !== undefined ? { clinician: patch.clinician } : {}),
    ...(patch.appointmentId !== undefined ? { appointmentId: patch.appointmentId } : {}),
  }
  commit({ ...state, invoices: state.invoices.map((i) => (i.id === id ? next : i)) })
  return true
}

export function issueInvoice(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state !== "draft" || validateItems(cur.items, cur.discount)) return false
  commit({ ...state, invoices: state.invoices.map((i) => (i.id === id ? { ...i, state: "issued" as const } : i)) })
  return true
}

/** Void keeps the record for the audit trail. Not allowed once payments exist (same rule as the database). */
export function voidInvoice(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || voidCheck(cur, state.payments)) return false
  commit({
    ...state,
    invoices: state.invoices.map((i) => (i.id === id ? { ...i, state: "void" as const, voidedAt: new Date().toISOString() } : i)),
  })
  return true
}

/** Only an unpaid draft can be deleted outright. Anything else must be voided. */
export function deleteDraft(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state !== "draft" || paymentsFor(state.payments, id).length > 0) return false
  commit({ ...state, invoices: state.invoices.filter((i) => i.id !== id) })
  return true
}

export type PaymentInput = { amount: number; method: PaymentMethod; date?: string; note?: string }

export function addPayment(invoiceId: string, input: PaymentInput): { ok: true; payment: Payment } | { ok: false; error: string } {
  const inv = state.invoices.find((i) => i.id === invoiceId)
  if (!inv) return { ok: false, error: "Invoice not found." }
  const check = checkPayment(inv, state.payments, input.amount)
  if (!check.ok) return check
  const payment: Payment = {
    id: uid("pay"),
    invoiceId,
    amount: check.amount,
    method: input.method,
    date: input.date ?? todayISO(),
    note: input.note?.trim() || undefined,
    createdAt: new Date().toISOString(),
  }
  commit({ ...state, payments: [payment, ...state.payments] })
  return { ok: true, payment }
}

/* ---------- queries used across screens ---------- */

export const invoicesForPatient = (s: State, slug: string) => s.invoices.filter((i) => i.patientSlug === slug)

/** Money still owed by a patient across issued invoices. */
export const outstandingForPatient = (s: State, slug: string) =>
  round2(invoicesForPatient(s, slug).reduce((sum, i) => sum + balanceOf(i, s.payments), 0))

export const paidForPatient = (s: State, slug: string) =>
  round2(invoicesForPatient(s, slug).filter((i) => i.state !== "void").reduce((sum, i) => sum + paidOf(s.payments, i.id), 0))

export const invoiceForAppointment = (s: State, appointmentId: string) =>
  s.invoices.find((i) => i.appointmentId === appointmentId && i.state !== "void")

/* ---------- actions used by the screens (work in demo and live mode) ---------- */

export type Result<T = undefined> = ({ ok: true } & (T extends undefined ? object : { value: T })) | { ok: false; error: string }
const msg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback)

/** Create and issue an invoice. Live: server validates, numbers and totals it. */
export async function issueNewInvoice(input: InvoiceInput): Promise<Result<Invoice>> {
  const problem = validateItems(input.items.map((i) => ({ ...i, id: "x" })), input.discount ?? 0)
  if (problem) return { ok: false, error: problem }
  if (!LIVE) return { ok: true, value: createInvoice({ ...input, issue: true }) }
  const issueDate = input.issueDate ?? todayISO()
  const total = Math.max(0, round2(subtotalOf(input.items.map((i) => ({ ...i, id: "x" }))) - (input.discount ?? 0)))
  try {
    const row = await supabase.rpc<any>("create_invoice", {
      p_id: uid("INV"),
      p_number: "",
      p_patient_slug: input.patientSlug,
      p_amount: total,
      p_data: {
        patientName: input.patientName,
        issuedAt: issueDate,
        dueAt: input.dueDate ?? addDays(issueDate, DEFAULT_TERMS_DAYS),
        lines: input.items.map((i) => ({ description: i.description.trim(), quantity: i.qty, unitPrice: i.unitPrice, ...(i.tooth ? { tooth: i.tooth } : {}) })),
        discount: round2(input.discount ?? 0),
        notes: input.notes ?? "",
        clinician: input.clinician ?? "",
        appointmentId: input.appointmentId ?? "",
      },
    })
    const inv = rowToInvoice(row)
    commit({ ...state, invoices: [inv, ...state.invoices.filter((i) => i.id !== inv.id)] })
    return { ok: true, value: inv }
  } catch (e) {
    return { ok: false, error: msg(e, "The invoice could not be created.") }
  }
}

/** Record a payment. Live: the database locks the invoice row, so concurrent payments cannot overpay it. */
export async function payInvoice(invoiceId: string, input: PaymentInput): Promise<Result<Payment>> {
  if (!LIVE) {
    const res = addPayment(invoiceId, input)
    return res.ok ? { ok: true, value: res.payment } : res
  }
  const inv = state.invoices.find((i) => i.id === invoiceId)
  if (!inv) return { ok: false, error: "Invoice not found." }
  const check = checkPayment(inv, state.payments, input.amount)
  if (!check.ok) return check
  const id = uid("PAY")
  try {
    await supabase.rpc("record_invoice_payment", {
      p_id: id,
      p_invoice_id: invoiceId,
      p_amount: check.amount,
      p_method: METHOD_ROW[input.method],
      p_reference: input.note?.trim() ?? "",
      p_received_at: receivedAt(input.date ?? todayISO()),
      p_notes: "",
    })
  } catch (e) {
    await refreshBilling() // the other device may have just paid it
    return { ok: false, error: msg(e, "The payment could not be recorded.") }
  }
  const error = await refreshBilling()
  const saved = state.payments.find((p) => p.id === id)
  if (!saved) return { ok: false, error: error ?? "The payment was sent but could not be confirmed. Reload before retrying." }
  return { ok: true, value: saved }
}

/** Void an unpaid invoice. Live: administrators only, enforced by the database. */
export async function cancelInvoice(id: string): Promise<Result> {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur) return { ok: false, error: "Invoice not found." }
  const problem = voidCheck(cur, state.payments)
  if (problem) return { ok: false, error: problem }
  if (!LIVE) return voidInvoice(id) ? { ok: true } : { ok: false, error: "This invoice cannot be voided." }
  try {
    await supabase.rpc("void_invoice", { p_invoice_id: id })
  } catch (e) {
    await refreshBilling()
    return { ok: false, error: msg(e, "The invoice could not be voided.") }
  }
  const error = await refreshBilling()
  return error ? { ok: false, error } : { ok: true }
}
