import { useMemo, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { CalendarDays, Check, ChevronRight, Plus, X } from "lucide-react"
import { Badge, Button, Card, Field, Notice, PageTitle, SelectField } from "../components/ui"
import {
  DEFAULT_DURATION,
  LOCATIONS,
  REASONS,
  addAppointment,
  bySlot,
  endTime,
  findConflict,
  forPatient,
  isLive,
  removeAppointment,
  requests as requestsOf,
  updateAppointment,
  upcoming,
  useAppointments,
  type Appointment,
  type ApptStatus,
} from "../app/appointments"
import { addMinutes, dayLabel, longDate, nowHM, todayISO, useNow } from "../app/clock"
import { findPatient, patients, type Patient } from "../app/patients"
import { invoiceForAppointment, useBilling } from "../app/billing"
import { DAY_NAMES, DAY_KEYS, getPractice, hoursFor } from "../app/practice"

/** 15-minute start times inside the practice's opening hours for a date. */
export function slotsFor(dateISO: string) {
  const h = hoursFor(dateISO)
  if (!h.open) return []
  const [fh, fm] = h.from.split(":").map(Number)
  const [th, tm] = h.to.split(":").map(Number)
  const out: string[] = []
  for (let m = fh * 60 + fm; m < th * 60 + tm; m += 15) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`)
  }
  return out
}

export function clinicianNames() {
  const names = new Set<string>(getPractice().clinicians)
  patients.forEach((p) => p.clinician && names.add(p.clinician))
  return [...names]
}

/** First bookable start time on a date: inside hours, not in the past, no clash. */
function firstFreeSlot(list: Appointment[], clinician: string, date: string, duration: number) {
  const nowStr = nowHM()
  const slots = slotsFor(date)
  const free = slots.find(
    (s) => (date > todayISO() || s >= nowStr) && !findConflict(list, { clinician, date, time: s, duration }),
  )
  return free ?? slots[0] ?? "09:00"
}

const dayName = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return DAY_NAMES[DAY_KEYS[new Date(y, (m || 1) - 1, d || 1).getDay()]]
}

const tone = (s: ApptStatus): "blue" | "green" | "amber" | "red" | "gray" =>
  s === "Confirmed" ? "green" : s === "Scheduled" ? "blue" : s === "Requested" ? "amber" : s === "Arrived" ? "amber" : s === "In chair" ? "green" : s === "Completed" ? "gray" : s === "No-show" ? "amber" : "red"

function SectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {meta && <span className="section-meta">{meta}</span>}
    </div>
  )
}

/* ───────────── booking / editing form ───────────── */

type FormValues = {
  patientSlug: string
  clinician: string
  date: string
  time: string
  duration: number
  reason: string
  location: string
  notes: string
}

export function AppointmentForm({
  list,
  fixedPatient,
  initial,
  editingId,
  submitLabel = "Book appointment",
  acceptsRequest = false,
  onSaved,
  onCancel,
}: {
  list: Appointment[]
  fixedPatient?: Patient
  initial?: Partial<FormValues>
  editingId?: string
  submitLabel?: string
  acceptsRequest?: boolean
  onSaved: (a: Appointment, mode: "booked" | "updated") => void
  onCancel?: () => void
}) {
  const clinicians = clinicianNames()
  const [v, setV] = useState<FormValues>({
    patientSlug: fixedPatient?.slug ?? "",
    clinician: fixedPatient?.clinician || clinicians[0],
    date: todayISO(),
    time: firstFreeSlot(list, fixedPatient?.clinician || clinicians[0], todayISO(), getPractice().defaultDuration || DEFAULT_DURATION),
    duration: getPractice().defaultDuration || DEFAULT_DURATION,
    reason: REASONS[0],
    location: LOCATIONS[0],
    notes: "",
    ...initial,
  })
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof FormValues>(k: K, val: FormValues[K]) => setV((s) => ({ ...s, [k]: val }))

  const slots = useMemo(() => slotsFor(v.date), [v.date])
  const taken = useMemo(() => {
    const set = new Set<string>()
    for (const slot of slots) {
      const passed = v.date === todayISO() && slot < nowHM()
      if (passed || findConflict(list, { clinician: v.clinician, date: v.date, time: slot, duration: v.duration }, editingId)) set.add(slot)
    }
    return set
  }, [list, slots, v.clinician, v.date, v.duration, editingId])

  const patient = fixedPatient ?? findPatient(v.patientSlug)
  const past = v.date < todayISO() || (v.date === todayISO() && v.time < nowHM())

  async function submit() {
    setError("")
    if (!patient) return setError("Choose a patient first.")
    if (!v.date) return setError("Choose a date.")
    if (slots.length === 0) return setError(`The practice is closed on ${dayName(v.date)}. Choose another day.`)
    if (!slots.includes(v.time)) return setError("Choose a start time inside opening hours.")
    if (past) return setError("That time has already passed. Choose a later slot.")
    const clash = findConflict(list, { clinician: v.clinician, date: v.date, time: v.time, duration: v.duration }, editingId)
    if (clash) return setError(`${clash.clinician} already has ${clash.patientName} at ${clash.time}–${endTime(clash)}.`)
    const base = {
      patientSlug: patient.slug,
      patientName: patient.name,
      clinician: v.clinician,
      date: v.date,
      time: v.time,
      duration: v.duration,
      reason: v.reason,
      location: v.location,
      notes: v.notes.trim() || undefined,
    }
    setSaving(true)
    try {
      if (editingId) {
        const updated = await updateAppointment(editingId, acceptsRequest ? { ...base, status: "Scheduled" } : base)
        onSaved(updated, "updated")
      } else {
        const created = await addAppointment({ ...base, status: "Scheduled", source: "staff" })
        onSaved(created, "booked")
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Appointment could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="form-grid">
        {fixedPatient ? (
          <Field label="Patient *" value={`${fixedPatient.name} · ${fixedPatient.id}`} readOnly />
        ) : (
          <SelectField label="Patient *" value={v.patientSlug} onChange={(e) => set("patientSlug", e.target.value)}>
            <option value="" disabled>
              Select a patient
            </option>
            {patients.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name} · {p.id}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField label="Clinician *" value={v.clinician} onChange={(e) => set("clinician", e.target.value)}>
          {clinicians.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
        <Field
          label="Date *"
          type="date"
          min={todayISO()}
          value={v.date}
          onChange={(e) => {
            const date = e.target.value
            setV((s) => {
              const next = slotsFor(date)
              return { ...s, date, time: next.includes(s.time) ? s.time : (next[0] ?? s.time) }
            })
          }}
          hint={slots.length === 0 && v.date ? `Closed on ${dayName(v.date)}` : undefined}
        />
        <SelectField label="Start time *" value={v.time} onChange={(e) => set("time", e.target.value)} disabled={slots.length === 0}>
          {slots.map((s) => (
            <option key={s} value={s} disabled={taken.has(s)}>
              {s}
              {taken.has(s) ? (v.date === todayISO() && s < nowHM() ? " · passed" : " · booked") : ""}
            </option>
          ))}
        </SelectField>
        <SelectField label="Reason *" value={v.reason} onChange={(e) => set("reason", e.target.value)}>
          {[...new Set([...REASONS, v.reason])].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </SelectField>
        <SelectField label="Duration *" value={String(v.duration)} onChange={(e) => set("duration", Number(e.target.value))}>
          {[15, 30, 45, 60, 90].map((m) => (
            <option key={m} value={m}>
              {m} minutes
            </option>
          ))}
        </SelectField>
        <SelectField label="Location" value={v.location} onChange={(e) => set("location", e.target.value)}>
          {LOCATIONS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </SelectField>
      </div>
      <label className="field">
        <span>Notes</span>
        <textarea value={v.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Anything the team should know for this visit" />
      </label>
      <div className="form-actions">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button disabled={saving} onClick={() => void submit()}>
          <Check size={16} /> {saving ? "Saving…" : submitLabel}
        </Button>
      </div>
    </>
  )
}

/* ───────────── agenda rows ───────────── */

function PatientLink({ a }: { a: Appointment }) {
  const p = a.patientSlug ? findPatient(a.patientSlug) : patients.find((x) => x.name.toLowerCase() === a.patientName.toLowerCase())
  return p ? <Link to={`/patients/${p.slug}`}>{a.patientName}</Link> : <>{a.patientName}</>
}

function Row({ a, onEdit, showDay }: { a: Appointment; onEdit?: (a: Appointment) => void; showDay?: boolean }) {
  const live = isLive(a)
  const billing = useBilling()
  const invoice = a.status === "Completed" ? invoiceForAppointment(billing, a.id) : undefined
  const started = a.date < todayISO() || (a.date === todayISO() && a.time <= nowHM())
  return (
    <li className={`agenda-row ${a.status.toLowerCase()}`}>
      <div className="agenda-time">
        <strong>{a.time}</strong>
        <small>{showDay ? dayLabel(a.date) : endTime(a)}</small>
      </div>
      <div className="agenda-body">
        <strong>
          <PatientLink a={a} />
        </strong>
        <small>
          {a.reason} · {a.clinician}
          {a.location ? ` · ${a.location}` : ""}
        </small>
        {a.notes && <small className="agenda-notes">{a.notes}</small>}
      </div>
      <Badge tone={tone(a.status)}>{a.status}</Badge>
      <div className="agenda-actions">
        {a.status === "Requested" && (
          <>
            <Button onClick={() => onEdit?.(a)}>Accept &amp; book</Button>
            <Button variant="ghost" onClick={() => { void updateAppointment(a.id, { status: "Declined" }).catch(() => undefined) }}>
              Decline
            </Button>
          </>
        )}
        {a.status === "Scheduled" && (
          <Button variant="secondary" onClick={() => { void updateAppointment(a.id, { status: "Confirmed" }).catch(() => undefined) }}>
            Confirm
          </Button>
        )}
        {live && (
          <>
            <Button variant="secondary" onClick={() => { void updateAppointment(a.id, { status: "Completed" }).catch(() => undefined) }}>
              Complete
            </Button>
            {started && (
              <Button variant="ghost" onClick={() => { void updateAppointment(a.id, { status: "No-show" }).catch(() => undefined) }}>
                No-show
              </Button>
            )}
            <Button variant="ghost" onClick={() => onEdit?.(a)}>
              Reschedule
            </Button>
            <Button variant="ghost" onClick={() => { void updateAppointment(a.id, { status: "Cancelled" }).catch(() => undefined) }}>
              Cancel
            </Button>
          </>
        )}
        {a.status === "Completed" &&
          (invoice ? (
            <Link className="btn btn-secondary" to={`/billing/${invoice.id}`}>
              View invoice
            </Link>
          ) : (
            <Link className="btn btn-secondary" to={`/billing/new?appointment=${a.id}`}>
              Create invoice
            </Link>
          ))}
        {(a.status === "Cancelled" || a.status === "Declined" || a.status === "Completed" || a.status === "No-show") && (
          <button type="button" className="icon-btn" aria-label="Remove from list" title="Remove" onClick={() => { void removeAppointment(a.id).catch(() => undefined) }}>
            <X size={15} />
          </button>
        )}
      </div>
    </li>
  )
}

function Empty({ icon: Icon = CalendarDays, title, text }: { icon?: typeof CalendarDays; title: string; text: string }) {
  return (
    <div className="schedule-empty">
      <Icon size={34} />
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  )
}

/* ───────────── /appointments ───────────── */

type AgendaTab = "today" | "upcoming" | "requests" | "history"

export function Appointments() {
  const navigate = useNavigate()
  const list = useAppointments()
  const now = useNow()
  const [params] = useSearchParams()
  const wantedTab = params.get("tab")
  const [tab, setTab] = useState<AgendaTab>(wantedTab === "requests" || wantedTab === "upcoming" || wantedTab === "history" ? wantedTab : "today")
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [notice, setNotice] = useState("")
  const today = todayISO()

  const sections = useMemo(() => {
    const todayList = list.filter((a) => a.date === today && a.status !== "Requested" && a.status !== "Declined").sort(bySlot)
    const up = upcoming(list).filter((a) => a.date > today)
    const reqs = requestsOf(list)
    const history = list
      .filter((a) => a.status === "Completed" || a.status === "Cancelled" || a.status === "Declined" || a.status === "No-show" || (isLive(a) && a.date < today))
      .sort((a, b) => bySlot(b, a))
    return { today: todayList, upcoming: up, requests: reqs, history }
  }, [list, today, now])

  const tabs: [AgendaTab, string, number][] = [
    ["today", "Today", sections.today.length],
    ["upcoming", "Upcoming", sections.upcoming.length],
    ["requests", "Requests", sections.requests.length],
    ["history", "History", sections.history.length],
  ]
  const rows = sections[tab]

  function edit(a: Appointment) {
    setEditing(a)
    setNotice("")
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <>
      <PageTitle
        title="Appointments"
        subtitle={`Manage the practice schedule · ${longDate(now)}`}
        action={
          <Button onClick={() => navigate("/clinic")}>
            <Plus size={16} /> Book from a patient record
          </Button>
        }
      />
      {notice && <Notice tone="success">{notice}</Notice>}
      <div className="content-grid wide-left appts-layout">
        <Card>
          <SectionTitle title="Schedule" meta={`${list.filter(isLive).length} booked`} />
          <div className="tabs sub-tabs agenda-tabs">
            {tabs.map(([key, label, n]) => (
              <button type="button" key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>
                {label}
                {n > 0 && <span className="tab-count">{n}</span>}
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <Empty
              title={
                tab === "today" ? "Nothing booked for today" : tab === "upcoming" ? "No upcoming appointments" : tab === "requests" ? "No requests waiting" : "No history yet"
              }
              text={tab === "requests" ? "Patient requests from the portal appear here for you to accept or decline." : "Appointments you book will show up here."}
            />
          ) : (
            <ul className="agenda">
              {rows.map((a) => (
                <Row key={a.id} a={a} onEdit={edit} showDay={tab !== "today"} />
              ))}
            </ul>
          )}
        </Card>
        <Card className="book-card">
          <SectionTitle title={editing ? (editing.status === "Requested" ? "Accept request" : "Reschedule appointment") : "Book appointment"} />
          {patients.length === 0 ? (
            <Notice tone="info">Register a patient first, then you can book them in.</Notice>
          ) : (
            <AppointmentForm
              key={editing?.id ?? "new"}
              list={list}
              editingId={editing?.id}
              acceptsRequest={editing?.status === "Requested"}
              submitLabel={editing ? (editing.status === "Requested" ? "Confirm booking" : "Save changes") : "Book appointment"}
              initial={
                editing
                  ? {
                      patientSlug: editing.patientSlug ?? patients.find((p) => p.name === editing.patientName)?.slug ?? "",
                      clinician: editing.clinician,
                      date: editing.date >= today ? editing.date : today,
                      time: editing.time,
                      duration: editing.duration ?? DEFAULT_DURATION,
                      reason: editing.reason,
                      location: editing.location ?? LOCATIONS[0],
                      notes: editing.notes ?? "",
                    }
                  : undefined
              }
              onCancel={editing ? () => setEditing(null) : undefined}
              onSaved={(a, mode) => {
                setEditing(null)
                setNotice(mode === "booked" ? `Booked ${a.patientName} for ${dayLabel(a.date)} at ${a.time}.` : `Updated ${a.patientName}'s appointment.`)
                setTab(a.date === today ? "today" : "upcoming")
              }}
            />
          )}
        </Card>
      </div>
    </>
  )
}

/* ───────────── /appointments/manage (per patient) ───────────── */

export function ManageAppointmentView({ patient }: { patient: Patient }) {
  const navigate = useNavigate()
  const list = useAppointments()
  const mine = useMemo(() => forPatient(list, patient).sort(bySlot), [list, patient])
  const reqs = requestsOf(list)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [notice, setNotice] = useState("")
  const today = todayISO()
  const liveMine = mine.filter((a) => isLive(a) && a.date >= today)

  return (
    <>
      {notice && <Notice tone="success">{notice}</Notice>}
      <div className="content-grid wide-left">
        <Card className="book-card">
          <SectionTitle
            title={editing ? (editing.status === "Requested" ? `Accept request · ${editing.patientName}` : "Reschedule appointment") : "Book appointment"}
          />
          <AppointmentForm
            key={editing?.id ?? "new"}
            list={list}
            fixedPatient={patient}
            editingId={editing?.id}
            acceptsRequest={editing?.status === "Requested"}
            submitLabel={editing ? (editing.status === "Requested" ? "Confirm booking" : "Save changes") : "Book appointment"}
            initial={
              editing
                ? {
                    clinician: editing.clinician,
                    date: editing.date >= today ? editing.date : today,
                    time: editing.time,
                    duration: editing.duration ?? DEFAULT_DURATION,
                    reason: editing.reason,
                    location: editing.location ?? LOCATIONS[0],
                    notes: editing.notes ?? "",
                  }
                : undefined
            }
            onCancel={editing ? () => setEditing(null) : () => navigate("/appointments")}
            onSaved={(a, mode) => {
              setEditing(null)
              setNotice(mode === "booked" ? `Booked ${patient.name} for ${dayLabel(a.date)} at ${a.time}.` : "Appointment updated.")
            }}
          />
        </Card>
        <div className="stack">
          <Card>
            <SectionTitle title={`${patient.name}'s appointments`} meta={`${liveMine.length} upcoming`} />
            {mine.length === 0 ? (
              <Empty title="No appointments yet" text="Book the first one using the form." />
            ) : (
              <ul className="agenda compact">
                {mine.map((a) => (
                  <Row key={a.id} a={a} showDay onEdit={(x) => setEditing(x)} />
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <SectionTitle title="Requested appointments" meta={reqs.length ? `${reqs.length} awaiting` : undefined} />
            {reqs.length === 0 ? (
              <Empty title="No requests waiting" text="Patient requests from the portal appear here." />
            ) : (
              <ul className="agenda compact">
                {reqs.map((a) => (
                  <Row key={a.id} a={a} showDay onEdit={(x) => setEditing(x)} />
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

/* ───────────── dashboard: today's schedule ───────────── */

export function TodaySchedule({ clinician }: { clinician?: string }) {
  const list = useAppointments()
  const now = useNow()
  const today = todayISO()
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
  const rows = list
    .filter((a) => a.date === today && a.status !== "Requested" && a.status !== "Declined" && a.status !== "Cancelled")
    .filter((a) => !clinician || a.clinician.toLowerCase() === clinician.toLowerCase())
    .sort(bySlot)
  if (rows.length === 0) {
    return (
      <div className="schedule-empty">
        <CalendarDays size={34} />
        <strong>No appointments today</strong>
        <p>The schedule is clear. Book a visit and it will appear here straight away.</p>
        <Link className="btn btn-secondary" to="/appointments">
          Book an appointment
        </Link>
      </div>
    )
  }
  const nowIndex = rows.findIndex((a) => addMinutes(a.time, 0) > hm)
  return (
    <div className="schedule-preview">
      <div className="schedule-preview-head">
        <span>
          <strong>{clinician ?? "All clinicians"}</strong>
          <small>{longDate(now)}</small>
        </span>
        <Badge tone="blue">
          {rows.length} appointment{rows.length === 1 ? "" : "s"}
        </Badge>
      </div>
      <div className="schedule-preview-list">
        {rows.map((a, i) => {
          const p = a.patientSlug ? findPatient(a.patientSlug) : patients.find((x) => x.name.toLowerCase() === a.patientName.toLowerCase())
          const done = a.status === "Completed" || endTime(a) <= hm
          const t = a.status === "Completed" ? "gray" : a.status === "Confirmed" ? "green" : "blue"
          return (
            <div key={a.id}>
              {i === nowIndex && (
                <div className="schedule-preview-now">
                  <span>{hm} now</span>
                </div>
              )}
              <Link className={`schedule-preview-appt ${t}${done ? " done" : ""}`} to={p ? `/patients/${p.slug}` : "/appointments"}>
                <span className="schedule-preview-time">
                  <time>{a.time}</time>
                  <small>{endTime(a)}</small>
                </span>
                <span className="schedule-preview-body">
                  <strong>
                    {a.patientName}
                    {p && (p.allergies.length > 0 || p.alerts) && (
                      <span className="badge badge-red" style={{ marginLeft: 8 }} title={p.allergies.map((x) => x.agent).join(", ") || p.alerts}>
                        {p.allergies.length > 0 ? "Allergy" : "Alert"}
                      </span>
                    )}
                  </strong>
                  <small>{a.reason}</small>
                </span>
                <span className="schedule-preview-status">{a.status}</span>
                <ChevronRight size={16} />
              </Link>
            </div>
          )
        })}
        {nowIndex === -1 && (
          <div className="schedule-preview-now">
            <span>{hm} now</span>
          </div>
        )}
      </div>
    </div>
  )
}
