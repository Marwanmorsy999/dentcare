import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router"
import { Ban, Check, CircleDollarSign, FileText, Pencil, Plus, Printer, Trash2, X } from "lucide-react"
import { Badge, Button, Card, Field, Notice, PageTitle, SelectField } from "../components/ui"
import {
  LIVE,
  METHODS,
  METHOD_LABEL,
  balanceOf,
  cancelInvoice,
  createInvoice,
  deleteDraft,
  getBilling,
  invoiceForAppointment,
  invoicesForPatient,
  isOverdue,
  issueInvoice,
  issueNewInvoice,
  lineTotal,
  outstandingForPatient,
  paidForPatient,
  paidOf,
  payInvoice,
  paymentsFor,
  round2,
  statusOf,
  subtotalOf,
  totalOf,
  updateDraft,
  useBilling,
  useBillingSync,
  validateItems,
  voidCheck,
  type Invoice,
  type InvoiceStatus,
  type Payment,
  type PaymentMethod,
} from "../app/billing"
import { getAppointments, useAppointments } from "../app/appointments"
import { shortDate, todayISO } from "../app/clock"
import { findPatient, patients, type Patient } from "../app/patients"
import { money, usePractice } from "../app/practice"

const STATUS_TONE: Record<InvoiceStatus, "blue" | "green" | "amber" | "red" | "gray"> = {
  Draft: "gray",
  Issued: "blue",
  "Partially paid": "amber",
  Paid: "green",
  Void: "gray",
}

function StatusBadges({ inv, payments }: { inv: Invoice; payments: Payment[] }) {
  const status = statusOf(inv, payments)
  return (
    <span className="status-line">
      <Badge tone={STATUS_TONE[status]}>{status}</Badge>
      {isOverdue(inv, payments) && <Badge tone="red">Overdue</Badge>}
    </span>
  )
}

function SyncNotice({ sync }: { sync: { loading: boolean; error: string } }) {
  if (sync.error) return <Notice tone="danger">{sync.error}</Notice>
  if (sync.loading) return <Notice tone="info">Loading billing data…</Notice>
  return null
}

function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="schedule-empty">
      <FileText size={34} />
      <strong>{title}</strong>
      <p>{text}</p>
      {action}
    </div>
  )
}

function Stat({ tone, icon: Icon, value, label, hint }: { tone: string; icon: typeof FileText; value: string; label: string; hint: string }) {
  return (
    <Card className="stat">
      <span className={`stat-icon ${tone}`}>
        <Icon size={21} />
      </span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
        <small>{hint}</small>
      </div>
    </Card>
  )
}

const COLS = "1fr 1.5fr .9fr 1.3fr .9fr .9fr"

function InvoiceTable({ invoices, payments, showPatient = true }: { invoices: Invoice[]; payments: Payment[]; showPatient?: boolean }) {
  usePractice()
  return (
    <div className="procedure-table">
      <div className="table-head" style={{ gridTemplateColumns: COLS, minWidth: 640 }}>
        <span>Invoice</span>
        <span>{showPatient ? "Patient" : "Visit"}</span>
        <span>Date</span>
        <span>Status</span>
        <span>Total</span>
        <span>Balance</span>
      </div>
      {invoices.map((inv) => (
        <Link key={inv.id} to={`/billing/${inv.id}`} className="table-row" style={{ gridTemplateColumns: COLS, minWidth: 640 }}>
          <span>
            <strong>{inv.number}</strong>
            <small>Due {shortDate(inv.dueDate)}</small>
          </span>
          <span>{showPatient ? inv.patientName : inv.items[0]?.description || "Invoice"}</span>
          <span>{shortDate(inv.issueDate)}</span>
          <StatusBadges inv={inv} payments={payments} />
          <strong>{money(totalOf(inv))}</strong>
          <span>{inv.state === "issued" ? money(balanceOf(inv, payments)) : "—"}</span>
        </Link>
      ))}
    </div>
  )
}

/* ───────────── /billing ───────────── */

type StatusFilter = "all" | "open" | "overdue" | InvoiceStatus

export function InvoicesPage() {
  usePractice()
  const sync = useBillingSync()
  const navigate = useNavigate()
  const { invoices, payments } = useBilling()
  const [status, setStatus] = useState<StatusFilter>("all")
  const [patient, setPatient] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [q, setQ] = useState("")
  const today = todayISO()
  const monthStart = `${today.slice(0, 7)}-01`

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return invoices.filter((inv) => {
      const st = statusOf(inv, payments)
      if (status === "open" && !(inv.state === "issued" && balanceOf(inv, payments) > 0)) return false
      if (status === "overdue" && !isOverdue(inv, payments, today)) return false
      if (status !== "all" && status !== "open" && status !== "overdue" && st !== status) return false
      if (patient && inv.patientSlug !== patient) return false
      if (from && inv.issueDate < from) return false
      if (to && inv.issueDate > to) return false
      if (needle && !`${inv.number} ${inv.patientName} ${inv.items.map((i) => i.description).join(" ")}`.toLowerCase().includes(needle)) return false
      return true
    })
  }, [invoices, payments, status, patient, from, to, q, today])

  const issued = invoices.filter((i) => i.state === "issued")
  const outstanding = round2(issued.reduce((s, i) => s + balanceOf(i, payments), 0))
  const overdue = issued.filter((i) => isOverdue(i, payments, today))
  const overdueAmount = round2(overdue.reduce((s, i) => s + balanceOf(i, payments), 0))
  const collectedMonth = round2(
    payments.filter((p) => p.date >= monthStart && p.date <= today && invoices.find((i) => i.id === p.invoiceId)?.state === "issued").reduce((s, p) => s + p.amount, 0),
  )
  const drafts = invoices.filter((i) => i.state === "draft").length
  const filtered = status !== "all" || patient || from || to || q.trim()

  return (
    <>
      <PageTitle
        title="Billing"
        subtitle="Invoices and payments for the whole practice"
        action={
          <Button onClick={() => navigate("/billing/new")}>
            <Plus size={16} /> New invoice
          </Button>
        }
      />
      <SyncNotice sync={sync} />
      <div className="stats-grid money">
        <Stat tone="green" icon={CircleDollarSign} value={money(collectedMonth)} label="Collected this month" hint="Payments received" />
        <Stat tone="blue" icon={FileText} value={money(outstanding)} label="Outstanding" hint={`${issued.filter((i) => balanceOf(i, payments) > 0).length} open invoices`} />
        <Stat tone="amber" icon={Ban} value={money(overdueAmount)} label="Overdue" hint={overdue.length ? `${overdue.length} past due date` : "Nothing overdue"} />
        <Stat tone="purple" icon={Pencil} value={String(drafts)} label="Drafts" hint={drafts ? "Not yet issued" : "No drafts"} />
      </div>
      <Card>
        <div className="invoice-filters">
          <Field label="Search" placeholder="Invoice, patient or treatment" value={q} onChange={(e) => setQ(e.target.value)} />
          <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
            <option value="all">All invoices</option>
            <option value="open">Open (balance due)</option>
            <option value="overdue">Overdue</option>
            <option value="Draft">Draft</option>
            <option value="Issued">Issued, unpaid</option>
            <option value="Partially paid">Partially paid</option>
            <option value="Paid">Paid</option>
            <option value="Void">Void</option>
          </SelectField>
          <SelectField label="Patient" value={patient} onChange={(e) => setPatient(e.target.value)}>
            <option value="">All patients</option>
            {patients.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </SelectField>
          <Field label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Field label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {rows.length === 0 ? (
          invoices.length === 0 ? (
            <Empty
              title="No invoices yet"
              text="Create an invoice for a patient, or open a completed appointment and choose Create invoice."
              action={
                <Link className="btn btn-primary" to="/billing/new">
                  New invoice
                </Link>
              }
            />
          ) : (
            <Empty
              title="No invoices match"
              text="Try a different status, patient or date range."
              action={
                filtered ? (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setStatus("all")
                      setPatient("")
                      setFrom("")
                      setTo("")
                      setQ("")
                    }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <>
            <InvoiceTable invoices={rows} payments={payments} />
            <small className="table-note">
              Showing {rows.length} of {invoices.length} invoice{invoices.length === 1 ? "" : "s"}
            </small>
          </>
        )}
      </Card>
    </>
  )
}

/* ───────────── patient record → Billing tab ───────────── */

export function PatientInvoices({ patient }: { patient: Patient }) {
  usePractice()
  const sync = useBillingSync()
  const state = useBilling()
  const mine = invoicesForPatient(state, patient.slug)
  const outstanding = outstandingForPatient(state, patient.slug)
  const paid = paidForPatient(state, patient.slug)
  const invoiced = round2(mine.filter((i) => i.state === "issued").reduce((s, i) => s + totalOf(i), 0))
  return (
    <>
    <SyncNotice sync={sync} />
    <div className="content-grid wide-left">
      <Card>
        <div className="section-head">
          <h2>Invoices</h2>
          <Link className="btn btn-primary" to={`/billing/new?patient=${patient.slug}`}>
            <Plus size={16} /> New invoice
          </Link>
        </div>
        {mine.length === 0 ? (
          <Empty title="Nothing invoiced yet" text={`Create the first invoice for ${patient.name}. Invoices created here appear in Billing and Reports.`} />
        ) : (
          <InvoiceTable invoices={mine} payments={state.payments} showPatient={false} />
        )}
      </Card>
      <Card>
        <div className="section-head">
          <h2>Account</h2>
        </div>
        <div className="detail-grid">
          <div className="info">
            <small>Invoiced</small>
            <strong>{money(invoiced)}</strong>
          </div>
          <div className="info">
            <small>Paid to date</small>
            <strong>{money(paid)}</strong>
          </div>
        </div>
        <div className="total">
          <span>Outstanding balance</span>
          <strong>{money(outstanding)}</strong>
        </div>
        {outstanding > 0 ? (
          <Notice tone="warning">
            {patient.name} owes {money(outstanding)} on issued invoices.
          </Notice>
        ) : (
          <Notice tone="success">No balance due.</Notice>
        )}
      </Card>
    </div>
    </>
  )
}

/* ───────────── /billing/new and /billing/:id/edit ───────────── */

type Line = { key: string; description: string; tooth: string; qty: string; unitPrice: string }
const newLine = (description = ""): Line => ({ key: Math.random().toString(36).slice(2), description, tooth: "", qty: "1", unitPrice: "" })

export function InvoiceEditor() {
  const { invoiceId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const practice = usePractice()
  const { invoices } = useBilling()
  const appts = useAppointments()
  const editing = invoiceId ? invoices.find((i) => i.id === invoiceId) : undefined

  const apptParam = params.get("appointment") ?? editing?.appointmentId ?? ""
  const fromAppt = apptParam ? appts.find((a) => a.id === apptParam) : undefined
  const apptPatient = fromAppt ? (fromAppt.patientSlug ? findPatient(fromAppt.patientSlug) : patients.find((p) => p.name.toLowerCase() === fromAppt.patientName.toLowerCase())) : undefined

  const [patientSlug, setPatientSlug] = useState(editing?.patientSlug ?? apptPatient?.slug ?? params.get("patient") ?? "")
  const [appointmentId, setAppointmentId] = useState(apptParam)
  const [clinician, setClinician] = useState(editing?.clinician ?? fromAppt?.clinician ?? practice.clinicians[0] ?? "")
  const [lines, setLines] = useState<Line[]>(
    editing
      ? editing.items.map((i) => ({ key: i.id, description: i.description, tooth: i.tooth ?? "", qty: String(i.qty), unitPrice: String(i.unitPrice) }))
      : [newLine(fromAppt?.reason ?? "")],
  )
  const [discount, setDiscount] = useState(editing ? String(editing.discount || "") : "")
  const [issueDate, setIssueDate] = useState(editing?.issueDate ?? todayISO())
  const [dueDate, setDueDate] = useState(editing?.dueDate ?? "")
  const [notes, setNotes] = useState(editing?.notes ?? "")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  useBillingSync()

  const patient = findPatient(patientSlug)
  const completed = appts.filter((a) => a.status === "Completed" && patient && (a.patientSlug ? a.patientSlug === patient.slug : a.patientName.toLowerCase() === patient.name.toLowerCase()))
  const already = appointmentId ? invoiceForAppointment(getBilling(), appointmentId) : undefined
  const blocked = !!already && already.id !== editing?.id

  const known = useMemo(() => {
    const map = new Map<string, number>()
    for (const inv of [...invoices].reverse()) for (const it of inv.items) map.set(it.description.trim().toLowerCase(), it.unitPrice)
    return map
  }, [invoices])
  const names = useMemo(() => [...new Set(invoices.flatMap((i) => i.items.map((it) => it.description.trim())))], [invoices])

  const items = lines.map((l) => ({ id: l.key, description: l.description, tooth: l.tooth.trim() || undefined, qty: Number(l.qty), unitPrice: Number(l.unitPrice === "" ? NaN : l.unitPrice) }))
  const subtotal = subtotalOf(items.map((i) => ({ ...i, qty: i.qty || 0, unitPrice: i.unitPrice || 0 })))
  const disc = Number(discount || 0)
  const total = Math.max(0, round2(subtotal - (Number.isFinite(disc) ? disc : 0)))

  if (invoiceId && !editing) {
    return <Empty title="Invoice not found" text="It may have been deleted." action={<Link className="btn btn-secondary" to="/billing">Back to billing</Link>} />
  }
  if (editing && editing.state !== "draft") {
    return (
      <Empty
        title="This invoice is locked"
        text="Issued invoices cannot be edited. Void it and create a new one if something is wrong."
        action={<Link className="btn btn-secondary" to={`/billing/${editing.id}`}>Open invoice</Link>}
      />
    )
  }

  const setLine = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  async function submit(issueRequested: boolean) {
    setError("")
    if (busy) return
    const issue = issueRequested || LIVE // live mode has no drafts: the server issues the invoice
    if (!patient) return setError("Choose a patient.")
    if (blocked) return setError("This visit already has an invoice.")
    if (!Number.isFinite(disc) || disc < 0) return setError("Discount cannot be negative.")
    const bad = items.find((i) => !Number.isFinite(i.unitPrice))
    if (bad) return setError("Enter a price for every line.")
    const problem = validateItems(items, disc)
    if (problem) return setError(problem)
    if (!issueDate) return setError("Choose an issue date.")
    if (dueDate && dueDate < issueDate) return setError("The due date cannot be before the issue date.")
    const clean = items.map(({ id: _id, ...rest }) => ({ ...rest, description: rest.description.trim() }))
    const base = { items: clean, discount: disc, issueDate, dueDate: dueDate || undefined, notes: notes.trim() || undefined, clinician: clinician || undefined, appointmentId: appointmentId || undefined }
    if (editing) {
      updateDraft(editing.id, base)
      if (issue) issueInvoice(editing.id)
      navigate(`/billing/${editing.id}`)
      return
    }
    const input = { ...base, patientSlug: patient.slug, patientName: patient.name }
    if (!issue) {
      navigate(`/billing/${createInvoice(input).id}`)
      return
    }
    setBusy(true)
    const res = await issueNewInvoice(input)
    setBusy(false)
    if (!res.ok) return setError(res.error)
    navigate(`/billing/${res.value.id}`)
  }

  return (
    <>
      <PageTitle
        title={editing ? `Edit ${editing.number}` : "New invoice"}
        subtitle={editing ? "Draft invoice" : "Billing / New invoice"}
        action={
          <Button variant="ghost" onClick={() => navigate(editing ? `/billing/${editing.id}` : "/billing")}>
            <X size={16} /> Cancel
          </Button>
        }
      />
      {error && <Notice tone="danger">{error}</Notice>}
      {blocked && already && (
        <Notice tone="warning">
          This visit is already invoiced as <Link to={`/billing/${already.id}`}>{already.number}</Link>.
        </Notice>
      )}
      <div className="content-grid wide-left">
        <div className="stack">
          <Card>
            <div className="section-head">
              <h2>Patient and visit</h2>
            </div>
            <div className="form-grid">
              <SelectField
                label="Patient"
                value={patientSlug}
                disabled={!!editing || !!apptParam}
                onChange={(e) => {
                  setPatientSlug(e.target.value)
                  setAppointmentId("")
                }}
              >
                <option value="">Choose a patient</option>
                {patients.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.name} · {p.id}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Clinician" value={clinician} onChange={(e) => setClinician(e.target.value)}>
                <option value="">Not assigned</option>
                {practice.clinicians.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </SelectField>
              <SelectField
                label="Completed visit"
                value={appointmentId}
                disabled={!patient || !!editing || !!apptParam}
                onChange={(e) => {
                  const id = e.target.value
                  setAppointmentId(id)
                  const a = appts.find((x) => x.id === id)
                  if (a) {
                    setClinician(a.clinician)
                    setLines((ls) => (ls.length === 1 && !ls[0].description ? [newLine(a.reason)] : ls))
                  }
                }}
              >
                <option value="">Not linked to a visit</option>
                {completed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {shortDate(a.date)} · {a.reason}
                  </option>
                ))}
              </SelectField>
              <Field label="Issue date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
              <Field label="Due date" type="date" value={dueDate} min={issueDate} onChange={(e) => setDueDate(e.target.value)} hint="Leave empty for 14 days after issue" />
            </div>
          </Card>
          <Card>
            <div className="section-head">
              <h2>Line items</h2>
              <button type="button" onClick={() => setLines((ls) => [...ls, newLine()])}>
                <Plus size={14} /> Add line
              </button>
            </div>
            <datalist id="treatment-names">
              {names.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
            <div className="line-edit-list">
              {lines.map((l, idx) => (
                <div className="line-edit" key={l.key}>
                  <Field
                    label={idx === 0 ? "Treatment" : "Treatment"}
                    list="treatment-names"
                    value={l.description}
                    placeholder="e.g. Composite filling"
                    onChange={(e) => {
                      const description = e.target.value
                      const price = known.get(description.trim().toLowerCase())
                      setLine(l.key, { description, ...(l.unitPrice === "" && price !== undefined ? { unitPrice: String(price) } : {}) })
                    }}
                  />
                  <Field label="Tooth" value={l.tooth} placeholder="16" onChange={(e) => setLine(l.key, { tooth: e.target.value })} />
                  <Field label="Qty" type="number" min={1} step={1} value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} />
                  <Field label={`Price (${practice.currency})`} type="number" min={0} step="0.01" value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} />
                  <div className="line-edit-total">
                    <small>Line total</small>
                    <strong>{money(lineTotal({ qty: Number(l.qty) || 0, unitPrice: Number(l.unitPrice) || 0 }))}</strong>
                  </div>
                  <button type="button" className="icon-btn" aria-label="Remove line" title="Remove line" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="stack">
          <Card>
            <div className="section-head">
              <h2>Summary</h2>
            </div>
            <div className="info">
              <small>Subtotal</small>
              <strong>{money(subtotal)}</strong>
            </div>
            <Field label={`Discount (${practice.currency})`} type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            <div className="total">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <label className="field">
              <span>Notes</span>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Shown on the invoice (optional)" />
            </label>
            <div className="form-actions">
              {!LIVE && (
                <Button variant="secondary" onClick={() => void submit(false)} disabled={blocked || busy}>
                  Save draft
                </Button>
              )}
              <Button onClick={() => void submit(true)} disabled={blocked || busy}>
                <Check size={16} /> {busy ? "Issuing…" : LIVE ? "Issue invoice" : "Save & issue"}
              </Button>
            </div>
            <small className="body-copy">{LIVE ? "The server numbers and totals the invoice. Once issued it is locked and takes payments." : "Drafts can be edited. Once issued, an invoice is locked and takes payments."}</small>
          </Card>
        </div>
      </div>
    </>
  )
}

/* ───────────── /billing/:invoiceId ───────────── */

export function InvoiceDetail() {
  const { invoiceId } = useParams()
  const navigate = useNavigate()
  const practice = usePractice()
  const { invoices, payments } = useBilling()
  const sync = useBillingSync()
  const inv = invoices.find((i) => i.id === invoiceId)
  const [confirm, setConfirm] = useState<"" | "void" | "delete">("")
  const [voidError, setVoidError] = useState("")
  const [voiding, setVoiding] = useState(false)

  if (!inv && (sync.loading || sync.error)) return <SyncNotice sync={sync} />
  if (!inv) {
    return <Empty title="Invoice not found" text="It may have been deleted, or the link is wrong." action={<Link className="btn btn-secondary" to="/billing">Back to billing</Link>} />
  }

  const mine = paymentsFor(payments, inv.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const subtotal = subtotalOf(inv.items)
  const total = totalOf(inv)
  const paid = paidOf(payments, inv.id)
  const balance = balanceOf(inv, payments)
  const patient = findPatient(inv.patientSlug)
  const voidProblem = voidCheck(inv, payments)
  const visit = inv.appointmentId ? getAppointments().find((a) => a.id === inv.appointmentId) : undefined

  return (
    <>
      <PageTitle
        title={inv.number}
        subtitle={`Billing / ${inv.patientName} / ${statusOf(inv, payments)}`}
        action={
          <span className="title-actions">
            <Button variant="ghost" onClick={() => navigate("/billing")}>
              ← All invoices
            </Button>
            {inv.state !== "draft" && (
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer size={16} /> Print
              </Button>
            )}
            {inv.state === "draft" && (
              <>
                <Button variant="secondary" onClick={() => navigate(`/billing/${inv.id}/edit`)}>
                  <Pencil size={16} /> Edit
                </Button>
                <Button
                  onClick={() => {
                    issueInvoice(inv.id)
                  }}
                  disabled={!!validateItems(inv.items, inv.discount)}
                >
                  <Check size={16} /> Issue invoice
                </Button>
              </>
            )}
          </span>
        }
      />
      <SyncNotice sync={sync} />
      {inv.state === "void" && <Notice tone="warning">This invoice is void. It stays on record with its payment history but no longer counts as money owed or invoiced.</Notice>}
      {inv.state === "draft" && <Notice tone="info">Draft. It does not count in reports and cannot take payments until it is issued.</Notice>}
      <div className="content-grid wide-left">
        <Card>
          <div className="section-head">
            <h2>Invoice {inv.number}</h2>
            <StatusBadges inv={inv} payments={payments} />
          </div>
          <div className="detail-grid">
            <div className="info">
              <small>Bill to</small>
              <strong>{patient ? <Link to={`/patients/${patient.slug}/billing`}>{inv.patientName}</Link> : inv.patientName}</strong>
            </div>
            <div className="info">
              <small>Clinician</small>
              <strong>{inv.clinician || "Not assigned"}</strong>
            </div>
            <div className="info">
              <small>Issue date</small>
              <strong>{shortDate(inv.issueDate)}</strong>
            </div>
            <div className="info">
              <small>Due date</small>
              <strong>{shortDate(inv.dueDate)}</strong>
            </div>
            {visit && (
              <div className="info">
                <small>Visit</small>
                <strong>
                  {shortDate(visit.date)} · {visit.reason}
                </strong>
              </div>
            )}
          </div>
          <div className="procedure-table">
            <div className="invoice-row head">
              <span>Treatment</span>
              <span>Tooth</span>
              <span>Qty</span>
              <span>Price</span>
              <span>Line total</span>
            </div>
            {inv.items.map((i) => (
              <div className="invoice-row" key={i.id}>
                <strong>{i.description}</strong>
                <span>{i.tooth || "—"}</span>
                <span>{i.qty}</span>
                <span>{money(i.unitPrice)}</span>
                <strong>{money(lineTotal(i))}</strong>
              </div>
            ))}
          </div>
          <div className="invoice-totals">
            <div>
              <span>Subtotal</span>
              <strong>{money(subtotal)}</strong>
            </div>
            {inv.discount > 0 && (
              <div>
                <span>Discount</span>
                <strong>− {money(inv.discount)}</strong>
              </div>
            )}
            <div className="grand">
              <span>Total</span>
              <strong>{money(total)}</strong>
            </div>
            <div>
              <span>Paid</span>
              <strong>{money(paid)}</strong>
            </div>
            <div className="grand">
              <span>Balance due</span>
              <strong>{money(balance)}</strong>
            </div>
          </div>
          {inv.notes && <small className="body-copy">{inv.notes}</small>}
        </Card>
        <div className="stack">
          {inv.state === "issued" && <PaymentForm inv={inv} payments={payments} balance={balance} />}
          <Card>
            <div className="section-head">
              <h2>Payments</h2>
              <span className="section-meta">{mine.length ? `${mine.length} recorded` : ""}</span>
            </div>
            {mine.length === 0 ? (
              <small className="body-copy">No payments recorded yet.</small>
            ) : (
              <ul className="payment-list">
                {mine.map((p) => (
                  <li key={p.id}>
                    <span>
                      <strong>{money(p.amount)}</strong>
                      <small>
                        {METHOD_LABEL[p.method]} · {shortDate(p.date)}
                        {p.note ? ` · ${p.note}` : ""}
                      </small>
                    </span>
                    <Badge tone="green">Received</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {(inv.state === "draft" || inv.state === "issued") && (
            <Card>
              <div className="section-head">
                <h2>{inv.state === "draft" ? "Discard" : "Cancel invoice"}</h2>
              </div>
              {inv.state === "issued" && voidProblem ? (
                <small className="body-copy">Voiding is only possible before a payment is recorded. {voidProblem}</small>
              ) : confirm === "" ? (
                <>
                  <small className="body-copy">
                    {inv.state === "draft" ? "Delete this draft. It was never issued, so nothing is lost." : "Voiding keeps the record for your audit trail. A void invoice cannot take payments."}
                  </small>
                  {voidError && <Notice tone="danger">{voidError}</Notice>}
                  <div className="form-actions">
                    <Button variant="danger" onClick={() => setConfirm(inv.state === "draft" ? "delete" : "void")}>
                      {inv.state === "draft" ? (
                        <>
                          <Trash2 size={16} /> Delete draft
                        </>
                      ) : (
                        <>
                          <Ban size={16} /> Void invoice
                        </>
                      )}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Notice tone="warning">{confirm === "delete" ? `Delete draft ${inv.number}?` : `Void ${inv.number}? This cannot be undone.`}</Notice>
                  <div className="form-actions">
                    <Button variant="ghost" onClick={() => setConfirm("")} disabled={voiding}>
                      Keep it
                    </Button>
                    <Button
                      variant="danger"
                      disabled={voiding}
                      onClick={async () => {
                        if (confirm === "delete") {
                          deleteDraft(inv.id)
                          navigate("/billing")
                          return
                        }
                        setVoiding(true)
                        setVoidError("")
                        const res = await cancelInvoice(inv.id)
                        setVoiding(false)
                        setConfirm("")
                        if (!res.ok) setVoidError(res.error)
                      }}
                    >
                      {voiding ? "Working…" : `Yes, ${confirm === "delete" ? "delete" : "void"}`}
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* Printed version: everything else is hidden by the print stylesheet. */}
      <div className="print-only">
        <h1>{practice.name}</h1>
        <p>{[practice.address, practice.phone, practice.email].filter(Boolean).join(" · ")}</p>
        <h2>
          Invoice {inv.number} {inv.state === "void" ? "(VOID)" : ""}
        </h2>
        <p>
          Bill to: <strong>{inv.patientName}</strong>
          {patient ? ` · ${patient.id}` : ""}
          <br />
          Issued {shortDate(inv.issueDate)} · Due {shortDate(inv.dueDate)}
          {inv.clinician ? ` · ${inv.clinician}` : ""}
        </p>
        <table>
          <thead>
            <tr>
              <th>Treatment</th>
              <th>Tooth</th>
              <th>Qty</th>
              <th>Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((i) => (
              <tr key={i.id}>
                <td>{i.description}</td>
                <td>{i.tooth || ""}</td>
                <td>{i.qty}</td>
                <td>{money(i.unitPrice)}</td>
                <td>{money(lineTotal(i))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="print-totals">
          Subtotal {money(subtotal)}
          {inv.discount > 0 && <> · Discount − {money(inv.discount)}</>}
          <br />
          <strong>Total {money(total)}</strong> · Paid {money(paid)} · <strong>Balance due {money(balance)}</strong>
        </p>
        {mine.length > 0 && (
          <>
            <h3>Payments received</h3>
            <ul>
              {mine.map((p) => (
                <li key={p.id}>
                  {shortDate(p.date)} · {METHOD_LABEL[p.method]} · {money(p.amount)}
                </li>
              ))}
            </ul>
          </>
        )}
        {inv.notes && <p>{inv.notes}</p>}
      </div>
    </>
  )
}

function PaymentForm({ inv, balance }: { inv: Invoice; payments: Payment[]; balance: number }) {
  const [amount, setAmount] = useState(balance > 0 ? String(balance) : "")
  const [method, setMethod] = useState<PaymentMethod>("cash")
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [done, setDone] = useState("")
  const [saving, setSaving] = useState(false)
  usePractice()
  // Keep the default amount in step with what is still owed after each payment.
  useEffect(() => {
    setAmount(balance > 0 ? String(balance) : "")
  }, [balance])

  if (balance <= 0) {
    return (
      <Card>
        <div className="section-head">
          <h2>Record payment</h2>
        </div>
        <Notice tone="success">Paid in full. Nothing more to collect.</Notice>
      </Card>
    )
  }

  async function submit() {
    if (saving) return
    setError("")
    setDone("")
    setSaving(true)
    const res = await payInvoice(inv.id, { amount: Number(amount), method, date, note })
    setSaving(false)
    if (!res.ok) return setError(res.error.replace(/\(([\d.]+)\)/, (_m, n) => `(${money(Number(n))})`))
    setDone(`Recorded ${money(res.value.amount)} ${METHOD_LABEL[method].toLowerCase()} payment.`)
  }

  return (
    <Card>
      <div className="section-head">
        <h2>Record payment</h2>
        <span className="section-meta">{money(balance)} due</span>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {done && <Notice tone="success">{done}</Notice>}
      <Field label="Amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} hint="Part payments are fine. You cannot take more than the balance." />
      <SelectField label="Method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
        {METHODS.map((m) => (
          <option key={m} value={m}>
            {METHOD_LABEL[m]}
          </option>
        ))}
      </SelectField>
      <Field label="Date received" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
      <Field label="Reference or note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Terminal or transfer reference (optional)" />
      <div className="form-actions">
        <Button onClick={() => void submit()} disabled={saving}>
          <CircleDollarSign size={16} /> {saving ? "Saving…" : "Record payment"}
        </Button>
      </div>
    </Card>
  )
}
