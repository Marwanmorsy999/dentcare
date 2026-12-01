/** Shared billing ledger. Invoices and payments are the source of truth for Billing and Reports. */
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
let ledger = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(ledger)) } catch { /* keep in memory */ }
  emit()
}
const remote = (work: () => PromiseLike<unknown>) => {
  if (isSupabaseConfigured) Promise.resolve(work()).catch((error) => console.error("Billing sync failed", error))
}
const paidFor = (invoiceId: string) => ledger.payments.filter((p) => p.invoiceId === invoiceId).reduce((sum, p) => sum + p.amount, 0)
export const getBilling = () => ledger
export function subscribeBilling(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener) }
export function useBilling() { return useSyncExternalStore(subscribeBilling, getBilling, getBilling) }
export const invoicePaid = (invoiceId: string) => paidFor(invoiceId)
export const invoiceBalance = (invoice: Invoice) => Math.max(0, invoice.total - paidFor(invoice.id))
export function createInvoice(input: Omit<Invoice, "id" | "number" | "createdAt" | "status">) {
  if (!input.patientSlug || !input.patientName.trim() || !input.lines.length) throw new Error("Choose a patient and add at least one line item.")
  if (input.lines.some((line) => !line.description.trim() || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unitPrice) || line.unitPrice < 0)) throw new Error("Invoice line items are invalid.")
  const subtotal = input.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0)
  if (!Number.isFinite(input.discount) || input.discount < 0 || input.discount > subtotal) throw new Error("Discount must be between zero and the subtotal.")
  const now = new Date().toISOString()
  const invoice: Invoice = { ...input, subtotal, total: subtotal - input.discount, id: `INV-${Date.now()}-${Math.random().toString(36).slice(2,7)}`, number: `DC-${new Date().getFullYear()}-${String(ledger.invoices.length + 1).padStart(4,"0")}`, status: "Draft", createdAt: now }
  ledger = { ...ledger, invoices: [invoice, ...ledger.invoices] }
  persist()
  remote(() => supabase.from("invoices").upsert({ id: invoice.id, patient_slug: invoice.patientSlug, amount: invoice.total, status: invoice.status, reference: null, data: invoice }))
  return invoice
}
export function updateInvoiceStatus(id: string, status: InvoiceStatus) {
  const invoice = ledger.invoices.find((item) => item.id === id)
  if (!invoice) throw new Error("Invoice not found.")
  if (invoice.status === "Void" && status !== "Void") throw new Error("A void invoice cannot be re-opened.")
  if (status === "Paid" && invoiceBalance(invoice) > 0) throw new Error("Record the outstanding payment before marking this invoice paid.")
  ledger = { ...ledger, invoices: ledger.invoices.map((item) => item.id === id ? { ...item, status } : item) }
  persist()
  const updated = ledger.invoices.find((item) => item.id === id)!
  remote(() => supabase.from("invoices").update({ status, data: updated }).eq("id", id))
}
export function recordPayment(input: Omit<Payment, "id">) {
  const invoice = ledger.invoices.find((item) => item.id === input.invoiceId)
  if (!invoice || invoice.status === "Void" || invoice.status === "Draft") throw new Error("Only issued invoices can receive payments.")
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw new Error("Payment amount must be greater than zero.")
  const balance = invoiceBalance(invoice)
  if (input.amount > balance + 0.000001) throw new Error("Payment exceeds the outstanding balance.")
  const payment: Payment = { ...input, id: `PAY-${Date.now()}-${Math.random().toString(36).slice(2,7)}` }
  const payments = [payment, ...ledger.payments]
  const totalPaid = payments.filter((p) => p.invoiceId === invoice.id).reduce((sum, p) => sum + p.amount, 0)
  const status: InvoiceStatus = totalPaid >= invoice.total - 0.000001 ? "Paid" : "Partially paid"
  ledger = { invoices: ledger.invoices.map((item) => item.id === invoice.id ? { ...item, status } : item), payments }
  persist()
  remote(() => supabase.from("payments").insert({ id: payment.id, invoice_id: payment.invoiceId, amount: payment.amount, method: payment.method, reference: payment.reference, received_at: payment.receivedAt, notes: payment.notes }))
  const updated = ledger.invoices.find((item) => item.id === invoice.id)!
  remote(() => supabase.from("invoices").update({ status, data: updated }).eq("id", invoice.id))
  return payment
}
export async function refreshBilling() {
  if (!isSupabaseConfigured) return
  try {
    const [invoiceResult, paymentResult] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("payments").select("*").order("received_at", { ascending: false }),
    ])
    if (Array.isArray(invoiceResult.data)) {
      const invoices = invoiceResult.data.map((row: any) => row.data as Invoice).filter((item: any) => item?.id && item?.number)
      const payments = Array.isArray(paymentResult.data) ? paymentResult.data.map((row: any) => ({ id: row.id, invoiceId: row.invoice_id, amount: Number(row.amount), method: row.method, reference: row.reference ?? "", receivedAt: row.received_at, notes: row.notes ?? "" })) as Payment[] : ledger.payments
      const known = new Set(invoices.map((item) => item.id))
      ledger = { invoices: [...invoices, ...ledger.invoices.filter((item) => !known.has(item.id))], payments: [...payments, ...ledger.payments.filter((item) => !payments.some((p) => p.id === item.id))] }
      persist()
    }
  } catch (error) { console.error("Could not refresh billing data", error) }
}
