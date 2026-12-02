/** Single source of truth for invoices and payments. Billing screens, patient
 *  records, the dashboard and Reports all read from here, so a payment recorded
 *  anywhere shows up everywhere. Persists to localStorage and mirrors to
 *  Supabase (best effort) when it is configured. */
import { useSyncExternalStore } from "react"
import { isSupabaseConfigured, supabase } from "../lib/supabase"
import { addDays, todayISO } from "./clock"

export type InvoiceState = "draft" | "issued" | "void"
/** What the user sees: payment progress layered on top of the stored state. */
export type InvoiceStatus = "Draft" | "Issued" | "Partially paid" | "Paid" | "Void"
export type PaymentMethod = "cash" | "card" | "transfer"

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

export const METHODS: PaymentMethod[] = ["cash", "card", "transfer"]
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: "Cash", card: "Card", transfer: "Bank transfer" }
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

let state: State = { invoices: read<Invoice>(KEY_INV), payments: read<Payment>(KEY_PAY) }
const listeners = new Set<() => void>()

function commit(next: State) {
  state = next
  try {
    localStorage.setItem(KEY_INV, JSON.stringify(state.invoices))
    localStorage.setItem(KEY_PAY, JSON.stringify(state.payments))
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l())
}

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

/* ---------- Supabase mapping (payments are insert-only ledger rows) ---------- */

const METHOD_ROW: Record<PaymentMethod, string> = { cash: "Cash", card: "Card", transfer: "Bank transfer" }
const ROW_METHOD: Record<string, PaymentMethod> = { Cash: "cash", Card: "card", "Bank transfer": "transfer" }

export const paymentToRow = (p: Payment) => ({
  id: p.id,
  invoice_id: p.invoiceId,
  amount: p.amount,
  method: METHOD_ROW[p.method],
  reference: p.note ?? null,
  received_at: p.date,
  notes: p.note ?? null,
})

export const rowToPayment = (r: any): Payment => ({
  id: String(r.id),
  invoiceId: String(r.invoice_id),
  amount: Number(r.amount),
  method: ROW_METHOD[r.method] ?? "transfer", // Wallet / Other fold into transfer
  date: String(r.received_at ?? r.created_at ?? "").slice(0, 10),
  note: r.notes ?? r.reference ?? undefined,
  createdAt: String(r.created_at ?? r.received_at ?? ""),
})

/** Best effort sync. The invoice row goes first because payments reference it. */
function mirror(invId: string, payment?: Payment) {
  if (!isSupabaseConfigured) return
  const inv = state.invoices.find((i) => i.id === invId)
  if (!inv) return
  const run = async () => {
    const saved: any = await supabase.from("invoices").upsert({
      id: inv.id,
      patient_slug: inv.patientSlug,
      amount: totalOf(inv),
      status: statusOf(inv, state.payments),
      reference: inv.number,
      data: inv,
    })
    if (saved?.error) throw saved.error
    if (payment) {
      const res: any = await supabase.from("payments").insert(paymentToRow(payment))
      if (res?.error) throw res.error
    }
  }
  run().catch((error) => console.error("Billing sync failed", error))
}

/** Pull invoices and payments from Supabase and merge them in (remote wins by id, local-only records are kept). */
export async function refreshBilling() {
  if (!isSupabaseConfigured) return
  try {
    const [inv, pay]: any[] = await Promise.all([supabase.from("invoices").select("*"), supabase.from("payments").select("*")])
    const remoteInvoices: Invoice[] = Array.isArray(inv?.data)
      ? inv.data.map((r: any) => r.data).filter((d: any) => d && d.id && d.number && Array.isArray(d.items))
      : []
    const remotePayments: Payment[] = Array.isArray(pay?.data) ? pay.data.map(rowToPayment) : []
    if (remoteInvoices.length === 0 && remotePayments.length === 0) return
    const invIds = new Set(remoteInvoices.map((i) => i.id))
    const payIds = new Set(remotePayments.map((p) => p.id))
    commit({
      invoices: [...remoteInvoices, ...state.invoices.filter((i) => !invIds.has(i.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      payments: [...remotePayments, ...state.payments.filter((p) => !payIds.has(p.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    })
  } catch (error) {
    console.error("Could not refresh billing data", error)
  }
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
  mirror(inv.id)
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
  mirror(id)
  return true
}

export function issueInvoice(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state !== "draft" || validateItems(cur.items, cur.discount)) return false
  commit({ ...state, invoices: state.invoices.map((i) => (i.id === id ? { ...i, state: "issued" as const } : i)) })
  mirror(id)
  return true
}

/** Void keeps the record and its payments for the audit trail. */
export function voidInvoice(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state === "void") return false
  commit({
    ...state,
    invoices: state.invoices.map((i) => (i.id === id ? { ...i, state: "void" as const, voidedAt: new Date().toISOString() } : i)),
  })
  mirror(id)
  return true
}

/** Only an unpaid draft can be deleted outright. Anything else must be voided. */
export function deleteDraft(id: string) {
  const cur = state.invoices.find((i) => i.id === id)
  if (!cur || cur.state !== "draft" || paymentsFor(state.payments, id).length > 0) return false
  commit({ ...state, invoices: state.invoices.filter((i) => i.id !== id) })
  if (isSupabaseConfigured) Promise.resolve(supabase.from("invoices").delete().eq("id", id)).catch((e) => console.error("Billing sync failed", e))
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
  mirror(invoiceId, payment)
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
