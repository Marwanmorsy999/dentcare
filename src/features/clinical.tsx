import { useEffect, useMemo, useState } from "react"
import { Link, useOutletContext } from "react-router"
import { AlertTriangle, CalendarDays, Check, CircleDollarSign, ClipboardList, FileText } from "lucide-react"
import { Badge, Button, Card, Notice } from "../components/ui"
import { supabase } from "../lib/supabase"
import { forPatient, useAppointments } from "../app/appointments"
import { useBilling } from "../app/billing"
import { saveMedicalData, type Patient } from "../app/patients"
import {
  EMPTY_SOAP,
  NOTE_TYPES,
  decodeFindings,
  decodeHistory,
  encodeHistory,
  formatAllergyLines,
  mergeTimeline,
  parseAllergyLines,
  parseDisplayDate,
  toneForTag,
  type Soap,
  type TimelineEvent,
} from "../app/clinical"

const CLINICAL_WRITERS = ["admin", "dentist", "hygienist"]

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action && <span className="section-meta">{action}</span>}
    </div>
  )
}

/* ───────────── medical history, allergies and alerts ───────────── */

export function MedicalRecordCard({
  patient,
  portal = false,
  onSaved,
}: {
  patient: Patient
  portal?: boolean
  onSaved?: () => void
}) {
  const outlet = useOutletContext<{ role?: string }>()
  const role = outlet?.role ?? ""
  const canEdit = !portal && CLINICAL_WRITERS.includes(role)
  const cannotRead = !portal && role === "receptionist"
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  const [draft, setDraft] = useState({ conditions: "", medicines: "", allergies: "", alerts: "" })

  const history = decodeHistory(patient.medicalHistory)
  const empty = !patient.allergies.length && !history.conditions && !history.medicines && !patient.alerts

  function begin() {
    setDraft({
      conditions: history.conditions,
      medicines: history.medicines,
      allergies: formatAllergyLines(patient.allergies),
      alerts: patient.alerts,
    })
    setError("")
    setSaved(false)
    setEditing(true)
  }

  async function save() {
    setSaving(true)
    setError("")
    try {
      await saveMedicalData(patient.slug, {
        allergies: parseAllergyLines(draft.allergies),
        medicalHistory: encodeHistory({ conditions: draft.conditions, medicines: draft.medicines }),
        alerts: draft.alerts,
      })
      setEditing(false)
      setSaved(true)
      onSaved?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The medical record could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  if (cannotRead) {
    return (
      <Card>
        <SectionTitle title="Medical history & allergies" />
        <Notice tone="info">
          Medical history, medicines and allergies are visible to clinical staff only. The dentist records them at the
          first visit.
        </Notice>
      </Card>
    )
  }

  return (
    <Card>
      <div className="section-head">
        <h2>Medical history & allergies</h2>
        {canEdit && !editing && (
          <Button variant="secondary" onClick={begin}>
            {empty ? "Take history" : "Update"}
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && <Notice tone="success">Medical record saved.</Notice>}
      {editing ? (
        <div className="note-form">
          <label className="field">
            <span>Allergies — one per line, e.g. “Penicillin — rash”</span>
            <textarea
              value={draft.allergies}
              onChange={(e) => setDraft((d) => ({ ...d, allergies: e.target.value }))}
              placeholder="Leave blank if the patient reports no allergies"
            />
          </label>
          <label className="field">
            <span>Medical conditions</span>
            <textarea
              value={draft.conditions}
              onChange={(e) => setDraft((d) => ({ ...d, conditions: e.target.value }))}
              placeholder="e.g. Type 2 diabetes, hypertension"
            />
          </label>
          <label className="field">
            <span>Current medicines</span>
            <textarea
              value={draft.medicines}
              onChange={(e) => setDraft((d) => ({ ...d, medicines: e.target.value }))}
              placeholder="e.g. Metformin 500 mg twice daily"
            />
          </label>
          <label className="field">
            <span>Clinical alerts</span>
            <textarea
              value={draft.alerts}
              onChange={(e) => setDraft((d) => ({ ...d, alerts: e.target.value }))}
              placeholder="e.g. On anticoagulants · needs antibiotic cover · latex-free supplies"
            />
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button disabled={saving} onClick={() => void save()}>
              <Check size={16} /> {saving ? "Saving…" : "Save medical record"}
            </Button>
          </div>
        </div>
      ) : empty ? (
        <Notice tone="warning">
          {portal
            ? "No medical history is on file yet. Your clinician will take it at your first visit."
            : "No medical history, medicines or allergies are on file. Take a history before treatment."}
        </Notice>
      ) : (
        <div className="med-record">
          {patient.alerts && (
            <div className="med-row">
              <small>Clinical alerts</small>
              <p className="amber-text">{patient.alerts}</p>
            </div>
          )}
          <div className="med-row">
            <small>Allergies</small>
            {patient.allergies.length ? (
              <ul className="med-allergies">
                {patient.allergies.map((a) => (
                  <li key={a.agent}>
                    <b>{a.agent}</b> <span>{a.reaction}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>None recorded</p>
            )}
          </div>
          <div className="med-row">
            <small>Medical conditions</small>
            <p>{history.conditions || "None recorded"}</p>
          </div>
          <div className="med-row">
            <small>Current medicines</small>
            <p>{history.medicines || "None recorded"}</p>
          </div>
        </div>
      )}
    </Card>
  )
}

/* ───────────── patient timeline ───────────── */

const KIND_ICON = {
  appointment: CalendarDays,
  note: ClipboardList,
  prescription: FileText,
  invoice: CircleDollarSign,
} as const

/** Everything that has happened to a patient, newest first, in one place. */
export function PatientTimeline({ patient }: { patient: Patient }) {
  const outlet = useOutletContext<{ role?: string }>()
  const role = outlet?.role ?? ""
  const appointments = useAppointments()
  const billing = useBilling()
  const [remote, setRemote] = useState<TimelineEvent[]>([])
  const clinical = CLINICAL_WRITERS.includes(role)

  useEffect(() => {
    if (!clinical) return
    let cancelled = false
    setRemote([])
    const load = async () => {
      const events: TimelineEvent[] = []
      // A table the role may not read simply contributes nothing.
      const [notes, rx] = await Promise.all([
        Promise.resolve(supabase.from("clinical_notes").select("*").eq("patient_slug", patient.slug)).catch(() => ({ data: [] })),
        Promise.resolve(supabase.from("prescriptions").select("*").eq("patient_slug", patient.slug)).catch(() => ({ data: [] })),
      ])
      for (const row of Array.isArray((notes as any).data) ? (notes as any).data : []) {
        events.push({
          id: `n-${row.id}`,
          kind: "note",
          at: row.created_at ?? parseDisplayDate(row.date),
          title: row.title,
          detail: `${row.tag ?? "Note"} · ${row.clinician}`,
          to: `/patients/${patient.slug}/notes`,
        })
      }
      for (const row of Array.isArray((rx as any).data) ? (rx as any).data : []) {
        events.push({
          id: `p-${row.id}`,
          kind: "prescription",
          at: row.created_at ?? parseDisplayDate(row.date),
          title: `${row.medication} · ${row.dosage}`,
          detail: `Prescribed by ${row.clinician || "clinician"}`,
          to: "/prescriptions",
        })
      }
      if (!cancelled) setRemote(events)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [patient.slug, clinical])

  const events = useMemo(() => {
    const local: TimelineEvent[] = forPatient(appointments, patient)
      .filter((a) => a.status !== "Requested" && a.status !== "Declined")
      .map((a) => ({
        id: `a-${a.id}`,
        kind: "appointment" as const,
        at: `${a.date}T${a.time}`,
        title: a.reason,
        detail: `${a.status} · ${a.clinician}`,
        to: "/appointments",
      }))
    const invoices: TimelineEvent[] = billing.invoices
      .filter((i) => i.patientSlug === patient.slug && i.state !== "draft")
      .map((i) => ({
        id: `i-${i.id}`,
        kind: "invoice" as const,
        at: i.createdAt || i.issueDate,
        title: `Invoice ${i.number}${i.state === "void" ? " (void)" : ""}`,
        detail: `Issued ${i.issueDate}`,
        to: `/billing/${i.id}`,
      }))
    return mergeTimeline([...local, ...remote, ...invoices], 10)
  }, [appointments, billing.invoices, remote, patient])

  return (
    <Card>
      <SectionTitle title="Timeline" action={events.length ? `Latest ${events.length}` : undefined} />
      {events.length === 0 ? (
        <Notice tone="info">Nothing has happened on this record yet. Visits, notes and invoices appear here.</Notice>
      ) : (
        <ol className="timeline">
          {events.map((event) => {
            const Icon = KIND_ICON[event.kind]
            const when = new Date(event.at)
            const label = Number.isNaN(when.getTime())
              ? ""
              : when.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
            const body = (
              <>
                <span className={`timeline-dot ${event.kind}`}>
                  <Icon size={14} />
                </span>
                <span className="timeline-body">
                  <strong>{event.title}</strong>
                  <small>{event.detail}</small>
                </span>
                <time>{label}</time>
              </>
            )
            return (
              <li key={event.id}>
                {event.to ? <Link to={event.to}>{body}</Link> : <div>{body}</div>}
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}

/* ───────────── SOAP notes ───────────── */

export function SoapForm({
  allergyText,
  saving,
  onSubmit,
}: {
  allergyText: string
  saving: boolean
  onSubmit: (value: { title: string; tag: string; soap: Soap }) => Promise<boolean>
}) {
  const [title, setTitle] = useState("")
  const [tag, setTag] = useState<string>(NOTE_TYPES[0].tag)
  const [soap, setSoap] = useState<Soap>(EMPTY_SOAP)
  const set = (key: keyof Soap) => (value: string) => setSoap((s) => ({ ...s, [key]: value }))
  const ready = title.trim() && (soap.subjective.trim() || soap.objective.trim()) && soap.assessment.trim()
  const late = tag === "Late entry" || tag === "Addendum"

  return (
    <div className="note-form soap-form" style={{ marginBottom: 16 }}>
      <div className="form-grid">
        <label className="field">
          <span>Title *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Routine examination" />
        </label>
        <label className="field">
          <span>Entry type</span>
          <span className="select-wrap">
            <select value={tag} onChange={(e) => setTag(e.target.value)}>
              {NOTE_TYPES.map((t) => (
                <option key={t.tag}>{t.tag}</option>
              ))}
            </select>
          </span>
        </label>
      </div>
      {allergyText && (
        <div className="allergy" style={{ margin: "0 0 12px" }}>
          <AlertTriangle size={17} />
          <strong>ALLERGY ALERT</strong>
          <span>{allergyText}</span>
        </div>
      )}
      {late && (
        <Notice tone="info">
          Entries are permanent. This will be saved as a {tag.toLowerCase()} with today’s date and time; it does not
          change the original note.
        </Notice>
      )}
      <label className="field soap-s">
        <span>
          <b>S</b> Subjective — why the patient came, symptoms, in their words
        </span>
        <textarea value={soap.subjective} onChange={(e) => set("subjective")(e.target.value)} placeholder="Chief complaint, duration, what makes it better or worse." />
      </label>
      <label className="field soap-o">
        <span>
          <b>O</b> Objective — what you found and measured
        </span>
        <textarea value={soap.objective} onChange={(e) => set("objective")(e.target.value)} placeholder="Examination, vitals, X-ray and test findings." />
      </label>
      <label className="field soap-a">
        <span>
          <b>A</b> Assessment — your diagnosis or working diagnosis *
        </span>
        <textarea value={soap.assessment} onChange={(e) => set("assessment")(e.target.value)} placeholder="e.g. Irreversible pulpitis, tooth 46." />
      </label>
      <label className="field soap-p">
        <span>
          <b>P</b> Plan — treatment and follow-up
        </span>
        <textarea value={soap.plan} onChange={(e) => set("plan")(e.target.value)} placeholder="Treatment, medication, advice, review date." />
      </label>
      <div className="form-actions">
        <Button
          disabled={!ready || saving}
          onClick={async () => {
            const ok = await onSubmit({ title, tag, soap })
            if (ok) {
              setTitle("")
              setSoap(EMPTY_SOAP)
              setTag(NOTE_TYPES[0].tag)
            }
          }}
        >
          <Check size={16} /> {saving ? "Saving…" : "Sign and record note"}
        </Button>
      </div>
    </div>
  )
}

export type NoteView = {
  key: string
  date: string
  time: string
  clinician: string
  title: string
  tag: string
  findings: string
  plan: string
}

const SOAP_LABELS: [keyof Soap, string, string][] = [
  ["subjective", "S", "Subjective"],
  ["objective", "O", "Objective"],
  ["assessment", "A", "Assessment"],
]

export function NoteEntry({ note }: { note: NoteView }) {
  const { sections, legacy } = decodeFindings(note.findings)
  return (
    <article className="note-entry">
      <header className="note-head">
        <strong>
          {note.date}
          {note.time && <span className="note-time"> · {note.time}</span>}
        </strong>
        <small>Signed {note.clinician}</small>
        <Badge tone={toneForTag(note.tag)}>{note.tag}</Badge>
      </header>
      <h3 className="note-title">{note.title}</h3>
      {legacy !== null ? (
        <p className="body-copy">{legacy}</p>
      ) : (
        <dl className="soap-view">
          {SOAP_LABELS.filter(([key]) => sections[key]).map(([key, letter, label]) => (
            <div key={key}>
              <dt>
                <b>{letter}</b> {label}
              </dt>
              <dd>{sections[key]}</dd>
            </div>
          ))}
        </dl>
      )}
      {note.plan && note.plan !== "No plan recorded." && (
        <dl className="soap-view">
          <div>
            <dt>
              <b>P</b> Plan
            </dt>
            <dd>{note.plan}</dd>
          </div>
        </dl>
      )}
    </article>
  )
}
