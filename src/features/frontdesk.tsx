import { useMemo, useState } from "react"
import { Link, useOutletContext } from "react-router"
import { Badge, Button, Card, Notice, PageTitle } from "../components/ui"
import { addDays, dayLabel, todayISO, useNow } from "../app/clock"
import { money, usePractice } from "../app/practice"
import { outstandingByPatient, useBilling, useBillingSync } from "../app/billing"
import { patients, type Patient } from "../app/patients"
import {
  requests,
  updateAppointment,
  useAppointments,
  waitingMinutes,
  endTime,
  type Appointment,
  type ApptStatus,
} from "../app/appointments"
import { boardByClinician, nextSteps, recallDue, telLink, todaysLoad, waitingRoom, whatsappLink } from "../app/frontdesk"
import { AppointmentForm } from "./appointments"

const STATUS_TONE: Record<ApptStatus, "blue" | "green" | "amber" | "red" | "gray"> = {
  Requested: "amber",
  Scheduled: "blue",
  Confirmed: "green",
  Arrived: "amber",
  "In chair": "green",
  Completed: "gray",
  Cancelled: "red",
  Declined: "red",
  "No-show": "amber",
}

function Section({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {meta && <span className="section-meta">{meta}</span>}
    </div>
  )
}

export function FrontDesk() {
  const outlet = useOutletContext<{ role?: string }>()
  const list = useAppointments()
  const practice = usePractice()
  const billing = useBilling()
  useBillingSync()
  const now = useNow(30_000)
  const [date, setDate] = useState(todayISO())
  const [doctor, setDoctor] = useState("All doctors")
  const [error, setError] = useState("")
  const [booking, setBooking] = useState<null | { walkIn: boolean; patient?: Patient }>(null)

  const owed = useMemo(() => outstandingByPatient(billing.invoices, billing.payments), [billing])
  const everyone = useMemo(() => boardByClinician(list, date, practice.clinicians), [list, date, practice.clinicians])
  const doctorNames = useMemo(() => [...everyone.map((c) => c.clinician)].sort((a, b) => a.localeCompare(b)), [everyone])
  const columns = useMemo(
    () => (doctor === "All doctors" ? everyone : everyone.filter((c) => c.clinician.toLowerCase() === doctor.toLowerCase())),
    [everyone, doctor],
  )
  const room = waitingRoom(list, date)
  const day = list.filter((a) => a.date === date)
  const count = (s: ApptStatus) => day.filter((a) => a.status === s).length
  const booked = day.filter((a) => a.status === "Scheduled" || a.status === "Confirmed").length
  const pending = requests(list).length
  const recalls = recallDue(patients, list)
  const isToday = date === todayISO()
  const canWork = ["receptionist", "dentist", "hygienist", "admin"].includes(outlet?.role ?? "")

  async function move(a: Appointment, to: ApptStatus) {
    setError("")
    try {
      await updateAppointment(a.id, { status: to })
    } catch (err) {
      setError(err instanceof Error ? err.message : "The visit could not be updated.")
    }
  }

  return (
    <>
      <PageTitle
        title="Front desk"
        subtitle={`${dayLabel(date)} · every doctor at a glance`}
        action={
          canWork && (
            <Button onClick={() => setBooking({ walkIn: true })}>Add walk-in</Button>
          )
        }
      />

      <Card>
        <div className="fd-controls">
          <div className="fd-dates">
            <Button variant="secondary" onClick={() => setDate(addDays(date, -1))}>Previous day</Button>
            <Button variant="secondary" disabled={isToday} onClick={() => setDate(todayISO())}>Today</Button>
            <Button variant="secondary" onClick={() => setDate(addDays(date, 1))}>Next day</Button>
            <input type="date" aria-label="Choose a date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
          <label className="fd-doctor">
            <span>Doctor</span>
            <span className="select-wrap">
              <select value={doctor} onChange={(e) => setDoctor(e.target.value)}>
                <option>All doctors</option>
                {doctorNames.map((name) => (<option key={name}>{name}</option>))}
              </select>
            </span>
          </label>
        </div>
        <div className="fd-stats" aria-label="Day summary">
          <span><b>{booked}</b> to arrive</span>
          <span><b>{count("Arrived")}</b> waiting</span>
          <span><b>{count("In chair")}</b> in the chair</span>
          <span><b>{count("Completed")}</b> done</span>
          <span><b>{count("No-show")}</b> no-shows</span>
        </div>
      </Card>

      {error && <Notice tone="danger">{error}</Notice>}

      <div className="fd-layout">
        <div className="fd-board">
          {columns.length === 0 ? (
            <Card><Notice tone="info">No doctors are set up yet. Add a dentist account in Manage users.</Notice></Card>
          ) : (
            columns.map((col) => (
              <Card key={col.clinician} className="fd-col">
                <Section title={col.clinician} meta={`${todaysLoad(col)} visit${todaysLoad(col) === 1 ? "" : "s"}`} />
                {col.appointments.length === 0 ? (
                  <p className="fd-empty">Nothing booked</p>
                ) : (
                  <ul className="fd-list">
                    {col.appointments.map((a) => {
                      const steps = canWork ? nextSteps(a.status) : []
                      const waited = waitingMinutes(a, now.getTime())
                      const due = a.patientSlug ? owed.get(a.patientSlug) : undefined
                      return (
                        <li key={a.id} className={`fd-visit fd-${a.status.replace(/\s/g, "-").toLowerCase()}`}>
                          <div className="fd-time">
                            <b>{a.time}</b>
                            <small>{endTime(a)}</small>
                          </div>
                          <div className="fd-main">
                            <strong>
                              {a.patientSlug ? <Link to={`/patients/${a.patientSlug}`}>{a.patientName}</Link> : a.patientName}
                            </strong>
                            <small>{a.reason}{a.location ? ` · ${a.location}` : ""}</small>
                            <span className="fd-tags">
                              <Badge tone={STATUS_TONE[a.status]}>{a.status}</Badge>
                              {a.status === "Arrived" && <Badge tone={waited >= 15 ? "red" : "amber"}>waiting {waited} min</Badge>}
                              {due ? <Badge tone="amber">Owes {money(due)}</Badge> : null}
                            </span>
                          </div>
                          {steps.length > 0 && (
                            <div className="fd-actions">
                              {steps.map((step, i) => (
                                <Button key={step.to} variant={i === 0 ? "primary" : "ghost"} onClick={() => void move(a, step.to)}>
                                  {step.label}
                                </Button>
                              ))}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            ))
          )}
        </div>

        <div className="stack">
          {booking && (
            <Card>
              <Section title={booking.walkIn ? "Walk-in" : `Book ${booking.patient?.name ?? ""}`} />
              <AppointmentForm
                list={list}
                fixedPatient={booking.patient}
                submitLabel={booking.walkIn ? "Book and check in" : "Book appointment"}
                onCancel={() => setBooking(null)}
                onSaved={(saved) => {
                  if (booking.walkIn) void move(saved, "Arrived")
                  setBooking(null)
                }}
              />
            </Card>
          )}

          <Card>
            <Section title="Waiting room" meta={room.length ? `${room.length} waiting` : undefined} />
            {room.length === 0 ? (
              <Notice tone="info">Nobody is waiting.</Notice>
            ) : (
              <ol className="fd-queue">
                {room.map((a) => (
                  <li key={a.id}>
                    <strong>{a.patientName}</strong>
                    <small>for {a.clinician}</small>
                    <Badge tone={waitingMinutes(a, now.getTime()) >= 15 ? "red" : "amber"}>{waitingMinutes(a, now.getTime())} min</Badge>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card>
            <Section title="Booking requests" />
            {pending === 0 ? (
              <Notice tone="info">No requests to review.</Notice>
            ) : (
              <p className="fd-pending">
                <b>{pending}</b> patient request{pending === 1 ? "" : "s"} waiting. <Link to="/appointments" className="text-link">Review them</Link>
              </p>
            )}
          </Card>

          <Card>
            <Section title="Recall list" meta={recalls.length ? `${recalls.length} overdue` : undefined} />
            {recalls.length === 0 ? (
              <Notice tone="info">Nobody is overdue for a check-up.</Notice>
            ) : (
              <ul className="fd-recalls">
                {recalls.slice(0, 8).map((p) => {
                  const tel = telLink(p.phone)
                  const wa = whatsappLink(p.phone)
                  return (
                    <li key={p.slug}>
                      <span>
                        <strong>{p.name}</strong>
                        <small>Last seen {p.lastVisit}</small>
                      </span>
                      <span className="fd-contact">
                        {tel && <a href={tel}>Call</a>}
                        {wa && <a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                        {canWork && <button type="button" onClick={() => setBooking({ walkIn: false, patient: p })}>Book</button>}
                      </span>
                    </li>
                  )
                })}
                {recalls.length > 8 && <li className="fd-more">and {recalls.length - 8} more in the patient register</li>}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
