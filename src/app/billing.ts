/** Shared billing ledger. Live invoices and payments are written only through atomic Postgres RPCs. */
import { useSyncExternalStore } from "react"
import { isSupabaseConfigured, supabase } from "../lib/supabase"

export type InvoiceStatus = "Draft" | "Issued" | "Partially paid" | "Paid" | "Void"
export type InvoiceLine = { description: string; quantity: number; unitPrice: number }
export type Invoice = {
  id: string
  number: string
  patientSlug: string
  patientName: string
  issuedAt: string
  dueAt: string
  currency: string
  lines: InvoiceLine[]
  subtotal: number
  discount: number
  total: number
  status: InvoiceStatus
  notes: string
  createdAt: string
}
export type Payment = {
  id: string
  invoiceId: string
  amount: number
  method: "Cash" | "Card" | "Bank transfer" | "Wallet" | "Other"
  reference: string
  receivedAt: string
  notes: string
}
type Ledger = { invoices: Invoice[]; payments: Payment[] }
const KEY = "dentcare-billing-v1"
const empty: Ledger = { invoices: [], payments: [] }
function read(): Ledger {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null")
    return value && Array.isArray(value.invoices) && Array.isArray(value.payments) ? value : empty
  } catch { return empty }
}
let ledger: Ledger = isSupabaseConfigured ? empty : read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
function persist() {
  if (!isSupabaseConfigured) {
    try { localStorage.setItem(KEY, JSON.stringify(ledger)) } catch { /* browser demo */ }
  }
  emit()
}
const paidFor = (invoiceId: string) => ledger.payments.filter((p) => p.invoiceId === invoiceId).reduce((sum, p) => sum + p.amount, 0)
export const getBilling = () => ledger
export function subscribeBilling(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener) }
export function useBilling() { return useSyncExternalStore(subscribeBilling, getBilling, getBilling) }
export const invoicePaid = (invoiceId: string) => paidFor(invoiceId)
export const invoiceBalance = (invoice: Invoice) => Math.max(0, invoice.total - paidFor(invoice.id))

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}
function mapInvoice(row: any): Invoice {
  const detail = row.data && typeof row.data === "object" ? row.data : {}
  return {
    id: row.id,
    number: row.number ?? detail.number ?? row.id,
    patientSlug: row.patient_slug,
    patientName: detail.patientName ?? "Patient",
    issuedAt: detail.issuedAt ?? row.created_at?.slice(0, 10) ?? "",
    dueAt: detail.dueAt ?? row.due_at ?? "",
    currency: row.currency ?? detail.currency ?? "EGP",
    lines: Array.isArray(detail.lines) ? detail.lines : [],
    subtotal: Number(detail.subtotal ?? row.amount ?? 0),
    discount: Number(detail.discount ?? 0),
    total: Number(row.amount ?? detail.total ?? 0),
    status: row.status,
    notes: detail.notes ?? "",
    createdAt: row.created_at ?? detail.createdAt ?? "",
  }
}
function mapPayment(row: any): Payment {
  return {
    id: row.id,
    invoiceId: row.invoice_id,
    amount: Number(row.amount),
    method: row.method,
    reference: row.reference ?? "",
    receivedAt: row.received_at,
    notes: row.notes ?? "",
  }
}
export async function createInvoice(input: Omit<Invoice, "id" | "number" | "createdAt" | "status">) {
  if (!input.patientSlug || !input.patientName.trim() || !input.lines.length) throw new Error("Choose a patient and add at least one line item.")
  if (input.lines.some((line) => !line.description.trim() || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unitPrice) || line.unitPrice < 0)) throw new Error("Invoice line items are invalid.")
  const subtotal = input.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  if (!Number.isFinite(input.discount) || input.discount < 0 || input.discount > subtotal) throw new Error("Discount must be between zero and the subtotal.")
  const total = subtotal - input.discount
  const id = newId("INV")
  const issuedAt = input.issuedAt || new Date().toISOString().slice(0, 10)
  const dueAt = input.dueAt || issuedAt
  if (isSupabaseConfigured) {
    const row = await supabase.rpc<any>("create_invoice", {
      p_id: id,
      p_number: "",
      p_patient_slug: input.patientSlug,
      p_amount: total,
      p_data: {
        patientName: input.patientName,
        issuedAt,
        dueAt,
        currency: input.currency,
        lines: input.lines,
        discount: input.discount,
        notes: input.notes,
      },
    })
    const invoice = mapInvoice(row)
    ledger = { ...ledger, invoices: [invoice, ...ledger.invoices] }
    persist()
    return invoice
  }
  const invoice: Invoice = {
    ...input,
    issuedAt,
    dueAt,
    subtotal,
    total,
    id,
    number: `DEMO-${new Date().getFullYear()}-${String(ledger.invoices.length + 1).padStart(4, "0")}`,
    status: "Issued",
    createdAt: new Date().toISOString(),
  }
  ledger = { ...ledger, invoices: [invoice, ...ledger.invoices] }
  persist()
  return invoice
}

export async function updateInvoiceStatus(id: string, status: InvoiceStatus) {
  const invoice = ledger.invoices.find((item) => item.id === id)
  if (!invoice) throw new Error("Invoice not found.")
  if (invoice.status === "Void" && status !== "Void") throw new Error("A void invoice cannot be re-opened.")
  if (status === "Paid" && invoiceBalance(invoice) > 0) throw new Error("Record the outstanding payment before marking this invoice paid.")
  if (isSupabaseConfigured) {
    if (status !== "Void") throw new Error("Invoice status is calculated by the billing ledger and cannot be edited directly.")
    await supabase.rpc("void_invoice", { p_invoice_id: id })
  }
  ledger = { ...ledger, invoices: ledger.invoices.map((item) => item.id === id ? { ...item, status } : item) }
  persist()
}
export async function recordPayment(input: Omit<Payment, "id">) {
  const invoice = ledger.invoices.find((item) => item.id === input.invoiceId)
  if (!invoice || invoice.status === "Void" || invoice.status === "Draft") throw new Error("Only issued invoices can receive payments.")
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Payment amount must be greater than zero.")
  if (!["Cash", "Card", "Bank transfer", "Wallet", "Other"].includes(input.method)) throw new Error("Choose a supported payment method.")
  if (input.amount > invoiceBalance(invoice) + 0.000001) throw new Error("Payment exceeds the outstanding balance.")
  const id = newId("PAY")
  if (isSupabaseConfigured) {
    await supabase.rpc("record_invoice_payment", {
      p_id: id,
      p_invoice_id: input.invoiceId,
      p_amount: input.amount,
      p_method: input.method,
      p_reference: input.reference,
      p_received_at: input.receivedAt,
      p_notes: input.notes,
    })
    await refreshBilling()
    const saved = ledger.payments.find((payment) => payment.id === id)
    if (!saved) throw new Error("Payment was submitted, but the updated ledger could not be confirmed. Refresh the page before retrying.")
    return saved
  }
  const payment: Payment = { ...input, id }
  const payments = [payment, ...ledger.payments]
  const totalPaid = payments.filter((p) => p.invoiceId === invoice.id).reduce((sum, p) => sum + p.amount, 0)
  const status: InvoiceStatus = totalPaid >= invoice.total - 0.000001 ? "Paid" : "Partially paid"
  ledger = { invoices: ledger.invoices.map((item) => item.id === invoice.id ? { ...item, status } : item), payments }
  persist()
  return payment
}
export async function refreshBilling() {
  if (!isSupabaseConfigured) return
  const [invoiceResult, paymentResult] = await Promise.all([
    supabase.from("invoices").select("*").order("created_at", { ascending: false }),
    supabase.from("payments").select("*").order("received_at", { ascending: false }),
  ])
  if (!Array.isArray(invoiceResult.data) || !Array.isArray(paymentResult.data)) {
    throw new Error("Billing data could not be loaded from Supabase.")
  }
  ledger = {
    invoices: invoiceResult.data.map(mapInvoice),
    payments: paymentResult.data.map(mapPayment),
  }
  persist()
}
