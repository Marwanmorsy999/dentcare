import { useMemo, useState } from "react"
import { Link } from "react-router"
import { Ban, CalendarDays, CircleDollarSign, Download, FileText } from "lucide-react"
import { Button, Card, Field, Notice, PageTitle } from "../components/ui"
import { useAppointments } from "../app/appointments"
import { useBilling, useBillingSync } from "../app/billing"
import { shortDate, todayISO, useNow } from "../app/clock"
import { hoursFor, money, usePractice } from "../app/practice"
import { buildReport, rangeFor, reportToCsv, type DateRange, type RangePreset, type Report } from "../app/reports"

const PRESETS: [RangePreset, string][] = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["month", "This month"],
  ["custom", "Custom"],
]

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

/** Plain SVG bar chart: no chart library, themed through CSS variables. */
function RevenueChart({ report, currency }: { report: Report; currency: string }) {
  const { buckets, granularity } = report.revenueSeries
  const max = Math.max(...buckets.map((b) => b.amount), 0)
  if (max === 0) {
    return <p className="report-empty">No payments were received in this period.</p>
  }
  const W = 640
  const H = 220
  const pad = { l: 8, r: 8, t: 12, b: 28 }
  const inner = W - pad.l - pad.r
  const slot = inner / buckets.length
  const barW = Math.max(2, Math.min(36, slot * 0.7))
  const labelEvery = Math.ceil(buckets.length / 8)
  return (
    <figure className="report-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Payments collected per ${granularity}`}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="axis" />
        {buckets.map((b, i) => {
          const h = (b.amount / max) * (H - pad.t - pad.b)
          const x = pad.l + i * slot + (slot - barW) / 2
          return (
            <g key={b.key}>
              <rect x={x} y={H - pad.b - h} width={barW} height={Math.max(h, b.amount > 0 ? 1 : 0)} rx={2} className="bar">
                <title>
                  {b.label}: {money(b.amount, currency)}
                </title>
              </rect>
              {i % labelEvery === 0 && (
                <text x={pad.l + i * slot + slot / 2} y={H - 9} textAnchor="middle" className="tick">
                  {b.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <figcaption>
        Collected per {granularity} · highest {money(max, currency)}
      </figcaption>
    </figure>
  )
}

const pct = (n: number) => `${Math.round(n * 100)}%`

export function ReportsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const practice = usePractice()
  const { invoices, payments } = useBilling()
  const appointments = useAppointments()
  useNow(60_000)
  const sync = useBillingSync()
  const today = todayISO()
  const [preset, setPreset] = useState<RangePreset>("30d")
  const [custom, setCustom] = useState<DateRange>({ from: rangeFor("30d", today).from, to: today })

  const range: DateRange = preset === "custom" ? (custom.from && custom.to && custom.from <= custom.to ? custom : rangeFor("30d", today)) : rangeFor(preset, today)
  const badCustom = preset === "custom" && !(custom.from && custom.to && custom.from <= custom.to)

  const report = useMemo(
    () => buildReport({ invoices, payments, appointments, clinicians: practice.clinicians, hoursFor, range, today }),
    // practice.hours participates through hoursFor reading live settings
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [invoices, payments, appointments, practice, range.from, range.to, today],
  )

  function exportCsv() {
    const blob = new Blob([reportToCsv(report, practice.currency)], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `report-${range.from}-to-${range.to}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const { appointments: ap } = report
  const methodMax = Math.max(...report.byMethod.map((m) => m.amount), 0)
  const treatmentMax = Math.max(...report.topTreatments.map((t) => t.revenue), 0)

  const exportButton = (
    <Button variant="secondary" onClick={exportCsv} disabled={!report.hasData}>
      <Download size={16} /> Export CSV
    </Button>
  )
  return (
    <>
      {embedded ? (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            <strong style={{ display: "block", fontSize: 15, color: "var(--ink)" }}>Reports</strong>
            <small style={{ color: "var(--muted)" }}>{shortDate(range.from)} – {shortDate(range.to)} · amounts in {practice.currency}</small>
          </div>
          {exportButton}
        </div>
      ) : (
        <PageTitle
          title="Reports"
          subtitle={`${shortDate(range.from)} – ${shortDate(range.to)} · amounts in ${practice.currency}`}
          action={exportButton}
        />
      )}
      {sync.error && <Notice tone="danger">{sync.error}</Notice>}
      {sync.loading && <Notice tone="info">Loading billing data…</Notice>}
      <div className="tabs sub-tabs agenda-tabs">
        {PRESETS.map(([key, label]) => (
          <button type="button" key={key} className={preset === key ? "active" : ""} onClick={() => setPreset(key)}>
            {label}
          </button>
        ))}
      </div>
      {preset === "custom" && (
        <Card className="flat report-range">
          <div className="form-grid">
            <Field label="From" type="date" max={custom.to || undefined} value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            <Field label="To" type="date" min={custom.from || undefined} value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
          </div>
          {badCustom && <Notice tone="warning">Choose a start date that is on or before the end date. Showing the last 30 days meanwhile.</Notice>}
        </Card>
      )}

      {!report.hasData ? (
        <div className="empty-state">
          <FileText size={34} />
          <h2>No activity in this period</h2>
          <p>Reports fill in from real invoices, payments and appointments. Issue an invoice or book a visit, or pick a wider date range.</p>
          <div className="form-actions" style={{ justifyContent: "center" }}>
            <Link className="btn btn-primary" to="/billing/new">
              New invoice
            </Link>
            <Link className="btn btn-secondary" to="/appointments">
              Appointments
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="stats-grid money">
            <Stat tone="green" icon={CircleDollarSign} value={money(report.collected)} label="Collected" hint={`${report.paymentCount} payment${report.paymentCount === 1 ? "" : "s"}`} />
            <Stat tone="blue" icon={FileText} value={money(report.invoicedTotal)} label="Invoiced" hint={`${report.invoiceCount} invoice${report.invoiceCount === 1 ? "" : "s"} issued`} />
            <Stat tone="amber" icon={CircleDollarSign} value={money(report.outstanding)} label="Outstanding" hint="All open invoices, today" />
            <Stat tone="purple" icon={Ban} value={money(report.overdueAmount)} label="Overdue" hint={report.overdueCount ? `${report.overdueCount} invoice${report.overdueCount === 1 ? "" : "s"} past due` : "Nothing overdue"} />
          </div>

          <div className="content-grid wide-left">
            <div className="stack">
              <Card>
                <div className="section-head">
                  <h2>Revenue collected</h2>
                </div>
                <RevenueChart report={report} currency={practice.currency} />
              </Card>

              <Card>
                <div className="section-head">
                  <h2>By clinician</h2>
                </div>
                <div className="procedure-table">
                  <div className="table-head report-cols" style={{ minWidth: 560 }}>
                    <span>Clinician</span>
                    <span>Collected</span>
                    <span>Invoiced</span>
                    <span>Visits</span>
                    <span>Utilization</span>
                  </div>
                  {report.byClinician.map((c) => (
                    <div className="table-row report-cols" style={{ minWidth: 560 }} key={c.clinician}>
                      <span>
                        <strong>{c.clinician}</strong>
                      </span>
                      <span>{money(c.collected)}</span>
                      <span>{money(c.invoiced)}</span>
                      <span>{c.appointments}</span>
                      <span className="util">
                        {c.utilization === null ? (
                          <small>{c.capacityMinutes === 0 && c.clinician !== "Unassigned" ? "Closed" : "—"}</small>
                        ) : (
                          <>
                            <span className="meter" role="img" aria-label={`${pct(c.utilization)} of open hours booked`}>
                              <i style={{ width: pct(c.utilization) }} />
                            </span>
                            <small>
                              {pct(c.utilization)} · {Math.round(c.bookedMinutes / 60 * 10) / 10}h of {Math.round(c.capacityMinutes / 60 * 10) / 10}h
                            </small>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                <small className="table-note">Utilization is booked time divided by opening hours from Settings. Cancelled and no-show visits do not count as booked.</small>
              </Card>

              <Card>
                <div className="section-head">
                  <h2>Top treatments</h2>
                  <span className="section-meta">By revenue invoiced</span>
                </div>
                {report.topTreatments.length === 0 ? (
                  <p className="report-empty">No invoices were issued in this period.</p>
                ) : (
                  <ul className="report-bars">
                    {report.topTreatments.map((t) => (
                      <li key={t.name}>
                        <span>
                          <strong>{t.name}</strong>
                          <small>× {t.count}</small>
                        </span>
                        <span className="meter">
                          <i style={{ width: treatmentMax ? pct(t.revenue / treatmentMax) : "0%" }} />
                        </span>
                        <b>{money(t.revenue)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <div className="stack">
              <Card>
                <div className="section-head">
                  <h2>Payment methods</h2>
                </div>
                <ul className="report-bars">
                  {report.byMethod.filter((m) => m.count > 0 || !["wallet", "other"].includes(m.method)).map((m) => (
                    <li key={m.method}>
                      <span>
                        <strong>{m.label}</strong>
                        <small>{m.count} payment{m.count === 1 ? "" : "s"}</small>
                      </span>
                      <span className="meter">
                        <i style={{ width: methodMax ? pct(m.amount / methodMax) : "0%" }} />
                      </span>
                      <b>{money(m.amount)}</b>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card>
                <div className="section-head">
                  <h2>Appointments</h2>
                  <CalendarDays size={16} />
                </div>
                <div className="detail-grid">
                  <div className="info">
                    <small>Total</small>
                    <strong>{ap.total}</strong>
                  </div>
                  <div className="info">
                    <small>Completed</small>
                    <strong>{ap.completed}</strong>
                  </div>
                  <div className="info">
                    <small>Cancelled</small>
                    <strong>{ap.cancelled}</strong>
                  </div>
                  <div className="info">
                    <small>No-shows</small>
                    <strong>{ap.noShow}</strong>
                  </div>
                  <div className="info">
                    <small>Still to come</small>
                    <strong>{ap.upcoming}</strong>
                  </div>
                  <div className="info">
                    <small>Completion rate</small>
                    <strong>{ap.completed + ap.cancelled + ap.noShow > 0 ? pct(ap.completed / (ap.completed + ap.cancelled + ap.noShow)) : "—"}</strong>
                  </div>
                </div>
              </Card>

              <Card>
                <div className="section-head">
                  <h2>Overdue invoices</h2>
                  <span className="section-meta">{report.overdueCount ? money(report.overdueAmount) : ""}</span>
                </div>
                {report.overdueInvoices.length === 0 ? (
                  <Notice tone="success">Nothing is past its due date.</Notice>
                ) : (
                  <ul className="payment-list">
                    {report.overdueInvoices.map((i) => (
                      <li key={i.id}>
                        <span>
                          <strong>
                            <Link to={`/billing/${i.id}`}>{i.number}</Link> · {i.patientName}
                          </strong>
                          <small>Due {shortDate(i.dueDate)}</small>
                        </span>
                        <b>{money(i.balance)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </>
  )
}
