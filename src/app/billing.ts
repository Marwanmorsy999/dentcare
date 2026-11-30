import { useSyncExternalStore } from "react"
import { isSupabaseConfigured, supabase } from "../lib/supabase"
import { money } from "./practice"

export type InvoiceStatus = "Unpaid" | "Part-paid" | "Paid" | "Void"

export type InvoiceLine = {
  description: string
  tooth?: string
  qty: number
  fee: number
  total: number
}

export type Invoice = {
  id: string
  patientSlug: string
  amount: number
  status: InvoiceStatus
  reference?: string
  lines: InvoiceLine[]
  createdAt: string
}

export type Payment = {
  id: string
  invoiceId?: string
  patientSlug: string
  amount: number
  method: string
  reference?: string
  recordedAt: string
}

const INVOICES_KEY = "dentcare-invoices"
const PAYMENTS_KEY = "dentcare-payments"

function loadInvoices(): Invoice[] {
  try {
    const raw = JSON.parse(localStorage.getItem(INVOICES_KEY) ?? "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

function loadPayments(): Payment[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PAYMENTS_KEY) ?? "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

let invoices: Invoice[] = loadInvoices()
let payments: Payment[] = loadPayments()
const listeners = new Set<() => void>()

function commit() {
  try {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(invoices))
    localStorage.setItem(PAYMENTS_KEY, JSON.stringify(payments))
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l())
}

const sync = (fn: () => PromiseLike<unknown>) => {
  if (isSupabaseConfigured) Promise.resolve(fn()).catch(() => undefined)
}

export const getInvoices = () => invoices
export const getPayments = () => payments

export function subscribeBilling(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useBilling() {
  const inv = useSyncExternalStore(subscribeBilling, getInvoices, getInvoices)
  const pay = useSyncExternalStore(subscribeBilling, getPayments, getPayments)
  return { invoices: inv, payments: pay }
}

export function createInvoice(input: Omit<Invoice, "id" | "createdAt" | "status">) {
  const invoice: Invoice = {
    ...input,
    id: `INV-${Date.now()}`,
    status: "Unpaid",
    createdAt: new Date().toISOString(),
  }
  invoices = [invoice, ...invoices]
  commit()
  sync(() =>
    supabase.from("invoices").insert({
      id: invoice.id,
      patient_slug: invoice.patientSlug,
      amount: invoice.amount,
      status: invoice.status,
      reference: invoice.reference,
      data: { lines: invoice.lines },
    }),
  )
  return invoice
}

export function recordPayment(input: Omit<Payment, "id" | "recordedAt">) {
  const payment: Payment = {
    ...input,
    id: `PAY-${Date.now()}`,
    recordedAt: new Date().toISOString(),
  }
  payments = [payment, ...payments]
  
  if (payment.invoiceId) {
    const inv = invoices.find((i) => i.id === payment.invoiceId)
    if (inv) {
      const paidOnInv = payments
        .filter((p) => p.invoiceId === inv.id)
        .reduce((sum, p) => sum + p.amount, 0)
      
      let nextStatus: InvoiceStatus = "Unpaid"
      if (paidOnInv >= inv.amount) nextStatus = "Paid"
      else if (paidOnInv > 0) nextStatus = "Part-paid"
      
      invoices = invoices.map((i) => (i.id === inv.id ? { ...i, status: nextStatus } : i))
      sync(() => supabase.from("invoices").update({ status: nextStatus }).eq("id", inv.id))
    }
  }
  
  commit()
  sync(() =>
    supabase.from("payments").insert({
      id: payment.id,
      invoice_id: payment.invoiceId,
      patient_slug: payment.patientSlug,
      amount: payment.amount,
      method: payment.method,
      reference: payment.reference,
      recorded_at: payment.recordedAt,
    }),
  )
  return payment
}

export async function refreshBilling() {
  if (!isSupabaseConfigured) return
  try {
    const { data: invData } = await supabase.from("invoices").select("*")
    const { data: payData } = await supabase.from("payments").select("*")
    
    if (Array.isArray(invData)) {
      invoices = invData.map((r: any) => ({
        id: r.id,
        patientSlug: r.patient_slug,
        amount: r.amount,
        status: r.status,
        reference: r.reference,
        lines: r.data?.lines ?? [],
        createdAt: r.created_at,
      }))
    }
    
    if (Array.isArray(payData)) {
      payments = payData.map((r: any) => ({
        id: r.id,
        invoiceId: r.invoice_id,
        patientSlug: r.patient_slug,
        amount: r.amount,
        method: r.method,
        reference: r.reference,
        recordedAt: r.recorded_at,
      }))
    }
    commit()
  } catch {
    /* stay on local data */
  }
}
