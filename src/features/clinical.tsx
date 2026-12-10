import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useOutletContext } from "react-router"
import { AlertTriangle, CalendarDays, Check, CircleDollarSign, ClipboardList, FileText } from "lucide-react"
import { Badge, Button, Card, Notice } from "../components/ui"
import { TrendChart } from "../components/trend"
import { supabase } from "../lib/supabase"
import { forPatient, useAppointments } from "../app/appointments"
import { useBilling } from "../app/billing"
import { saveMedicalData, type Patient } from "../app/patients"
import {
  APPROVED_ABBREVIATIONS,
  CORRECTION_TAG,
  EMPTY_SOAP,
  checkAbbreviations,
  NOTE_TYPES,
  bpCategory,
  checkVitals,
  readNumber,
  vitalsSummary,
  type VitalsInput,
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
  diagnosis: ClipboardList,
  referral: FileText,
  investigation: FileText,
} as const

/** Everything that has happened to a patient, newest first, in one place. */
export function PatientTimeline({ patient }: { patient: Patient }) {
  const outlet = useOutletContext<{ role?: string }>()
  const role = outlet?.role ?? ""
  const appointments = useAppointments()
  const billing = useBilling()
  const [remote, setRemote] = useState<TimelineEvent[]>([])
  const [limit, setLimit] = useState(10)
  const clinical = CLINICAL_WRITERS.includes(role)

  useEffect(() => {
    if (!clinical) return
    let cancelled = false
    setRemote([])
    const load = async () => {
      const events: TimelineEvent[] = []
      // A table the role may not read simply contributes nothing.
      const fetchRows = (table: string) =>
        Promise.resolve(supabase.from(table).select("*").eq("patient_slug", patient.slug)).catch(() => ({ data: [] }))
      const [notes, rx, dx, refs, inv] = await Promise.all([
        fetchRows("clinical_notes"),
        fetchRows("prescriptions"),
        fetchRows("patient_diagnoses"),
        fetchRows("referrals"),
        fetchRows("patient_investigations"),
      ])
      const list = (res: any): any[] => (Array.isArray(res?.data) ? res.data : [])
      for (const row of list(dx)) {
        events.push({
          id: `d-${row.id}`, kind: "diagnosis", at: row.created_at ?? row.identified_on,
          title: `${row.icd_code} ${row.label}${row.tooth ? ` · ${row.tooth}` : ""}`,
          detail: `Diagnosis · ${row.clinician}`,
        })
      }
      for (const row of list(refs)) {
        events.push({
          id: `r-${row.id}`, kind: "referral", at: row.created_at,
          title: `Referral: ${row.specialty}`, detail: `${row.status}${row.urgency !== "routine" ? ` · ${row.urgency}` : ""}`,
        })
      }
      for (const row of list(inv)) {
        events.push({
          id: `t-${row.id}`, kind: "investigation", at: row.resulted_at ?? row.created_at,
          title: `${row.name}${row.site ? ` · ${row.site}` : ""}`, detail: `${row.status}${row.result ? " · reported" : ""}`,
          to: row.kind === "radiograph" ? `/patients/${patient.slug}/imaging` : undefined,
        })
      }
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
    return mergeTimeline([...local, ...remote, ...invoices], 5000)
  }, [appointments, billing.invoices, remote, patient])

  return (
    <Card>
      <SectionTitle title="Timeline" action={events.length ? `${Math.min(limit, events.length)} of ${events.length}` : undefined} />
      {events.length === 0 ? (
        <Notice tone="info">Nothing has happened on this record yet. Visits, notes and invoices appear here.</Notice>
      ) : (
        <ol className="timeline">
          {events.slice(0, limit).map((event) => {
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
      {events.length > limit && (
        <div className="pager">
          <Button variant="secondary" onClick={() => setLimit(limit + 10)}>Show 10 more</Button>
        </div>
      )}
    </Card>
  )
}

/* ───────────── problem list (problem-oriented record) ───────────── */

export type Problem = { id: string; number: number; title: string; status: "active" | "resolved"; onset: string }

export function useProblems(slug?: string) {
  const [problems, setProblems] = useState<Problem[]>([])
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    if (!slug) return
    try {
      const { data } = await supabase.from("patient_problems").select("*").eq("patient_slug", slug).order("number", { ascending: true })
      if (!Array.isArray(data)) throw new Error("The problem list could not be loaded.")
      setProblems(data.map((row: any) => ({ id: row.id, number: row.number, title: row.title, status: row.status, onset: row.onset_date ?? "" })))
      setError("")
    } catch (err) {
      setProblems([])
      setError(err instanceof Error ? err.message : "The problem list could not be loaded.")
    }
  }, [slug])

  useEffect(() => {
    setProblems([])
    void load()
  }, [load])

  async function add(title: string, onset: string) {
    if (!slug) return
    await supabase.from("patient_problems").insert({
      id: "prob-" + crypto.randomUUID(),
      patient_slug: slug,
      title: title.trim(),
      onset_date: onset.trim() || null,
    })
    await load()
  }

  async function setStatus(id: string, status: "active" | "resolved") {
    await supabase
      .from("patient_problems")
      .update({ status, resolved_at: status === "resolved" ? new Date().toISOString() : null })
      .eq("id", id)
    await load()
  }

  return { problems, error, add, setStatus }
}

export function ProblemListCard({ patient }: { patient: Patient }) {
  const { problems, error: loadError, add, setStatus } = useProblems(patient.slug)
  const [title, setTitle] = useState("")
  const [onset, setOnset] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [showResolved, setShowResolved] = useState(false)
  const active = problems.filter((p) => p.status === "active")
  const resolved = problems.filter((p) => p.status === "resolved")

  async function submit() {
    setBusy(true)
    setError("")
    try {
      await add(title, onset)
      setTitle("")
      setOnset("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The problem could not be added.")
    } finally {
      setBusy(false)
    }
  }

  async function toggle(id: string, status: "active" | "resolved") {
    setError("")
    try {
      await setStatus(id, status)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The problem could not be updated.")
    }
  }

  const row = (p: Problem) => (
    <li key={p.id} className={p.status === "resolved" ? "problem resolved" : "problem"}>
      <span className="problem-no">#{p.number}</span>
      <span className="problem-title">
        <strong>{p.title}</strong>
        {p.onset && <small>Since {p.onset}</small>}
      </span>
      <Button variant="ghost" onClick={() => void toggle(p.id, p.status === "active" ? "resolved" : "active")}>
        {p.status === "active" ? "Resolve" : "Reopen"}
      </Button>
    </li>
  )

  return (
    <Card>
      <SectionTitle title="Problem list" action={`${active.length} active`} />
      {(error || loadError) && <Notice tone="danger">{error || loadError}</Notice>}
      {active.length === 0 ? (
        <Notice tone="info">No active problems. Add one, then link each note and plan to it.</Notice>
      ) : (
        <ul className="problems">{active.map(row)}</ul>
      )}
      <div className="problem-add">
        <label className="field">
          <span>New problem</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Deep caries, tooth 46" />
        </label>
        <label className="field">
          <span>Since</span>
          <input value={onset} onChange={(e) => setOnset(e.target.value)} placeholder="e.g. Nov 2026" />
        </label>
        <Button disabled={busy || title.trim().length < 2} onClick={() => void submit()}>
          Add
        </Button>
      </div>
      {resolved.length > 0 && (
        <>
          <button type="button" className="text-link" onClick={() => setShowResolved((v) => !v)}>
            {showResolved ? "Hide" : "Show"} {resolved.length} resolved
          </button>
          {showResolved && <ul className="problems">{resolved.map(row)}</ul>}
        </>
      )}
    </Card>
  )
}

/* ───────────── vitals ───────────── */

type VitalsRow = VitalsInput & { id: string; at: string; by: string }

const toRow = (row: any): VitalsRow => ({
  id: row.id,
  at: row.recorded_at,
  by: row.recorded_by,
  systolic: row.systolic ?? undefined,
  diastolic: row.diastolic ?? undefined,
  pulse: row.pulse ?? undefined,
  temperatureC: row.temperature_c === null || row.temperature_c === undefined ? undefined : Number(row.temperature_c),
  spo2: row.spo2 ?? undefined,
  weightKg: row.weight_kg === null || row.weight_kg === undefined ? undefined : Number(row.weight_kg),
})

export function useVitals(slug?: string) {
  const [rows, setRows] = useState<VitalsRow[]>([])
  const load = useCallback(async () => {
    if (!slug) return
    try {
      const { data } = await supabase.from("patient_vitals").select("*").eq("patient_slug", slug).order("recorded_at", { ascending: false }).limit(20)
      setRows(Array.isArray(data) ? data.map(toRow) : [])
    } catch {
      setRows([])
    }
  }, [slug])
  useEffect(() => {
    setRows([])
    void load()
  }, [load])
  return { rows, reload: load }
}

export function VitalsCard({ patient }: { patient: Patient }) {
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const canRecord = CLINICAL_WRITERS.includes(outlet?.role ?? "")
  const { rows, reload } = useVitals(patient.slug)
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ systolic: "", diastolic: "", pulse: "", temp: "", spo2: "", weight: "" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)

  const input: VitalsInput = {
    systolic: readNumber(f.systolic),
    diastolic: readNumber(f.diastolic),
    pulse: readNumber(f.pulse),
    temperatureC: readNumber(f.temp),
    spo2: readNumber(f.spo2),
    weightKg: readNumber(f.weight),
  }
  const latest = rows[0]
  const issues = open ? checkVitals(input, latest) : []
  const touched = Object.values(f).some((v) => v.trim() !== "")
  const errors = issues.filter((i) => i.level === "error")
  const warnings = issues.filter((i) => i.level === "warning")

  async function save() {
    setBusy(true)
    setError("")
    try {
      await supabase.from("patient_vitals").insert({
        id: "vit-" + crypto.randomUUID(),
        patient_slug: patient.slug,
        systolic: input.systolic ?? null,
        diastolic: input.diastolic ?? null,
        pulse: input.pulse ?? null,
        temperature_c: input.temperatureC ?? null,
        spo2: input.spo2 ?? null,
        weight_kg: input.weightKg ?? null,
        recorded_by: outlet?.name ?? "",
      })
      setF({ systolic: "", diastolic: "", pulse: "", temp: "", spo2: "", weight: "" })
      setOpen(false)
      setSaved(true)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vitals could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setSaved(false)
    setF((c) => ({ ...c, [key]: e.target.value }))
  }
  const bp = latest?.systolic !== undefined && latest?.diastolic !== undefined ? bpCategory(latest.systolic, latest.diastolic) : null
  const chrono = [...rows].reverse()
  const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })
  const bpRows = chrono.filter((r) => r.systolic !== undefined && r.diastolic !== undefined)
  const pulseRows = chrono.filter((r) => r.pulse !== undefined)
  const weightRows = chrono.filter((r) => r.weightKg !== undefined)

  return (
    <Card>
      <div className="section-head">
        <h2>Vitals</h2>
        {canRecord && !open && (
          <Button variant="secondary" onClick={() => { setOpen(true); setSaved(false) }}>
            Record vitals
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && <Notice tone="success">Vitals recorded.</Notice>}
      {open && (
        <div className="note-form">
          <div className="vitals-grid">
            <label className="field"><span>Systolic</span><input inputMode="numeric" value={f.systolic} onChange={set("systolic")} placeholder="120" /></label>
            <label className="field"><span>Diastolic</span><input inputMode="numeric" value={f.diastolic} onChange={set("diastolic")} placeholder="80" /></label>
            <label className="field"><span>Pulse (bpm)</span><input inputMode="numeric" value={f.pulse} onChange={set("pulse")} placeholder="72" /></label>
            <label className="field"><span>Temp (°C)</span><input inputMode="decimal" value={f.temp} onChange={set("temp")} placeholder="36.8" /></label>
            <label className="field"><span>SpO₂ (%)</span><input inputMode="numeric" value={f.spo2} onChange={set("spo2")} placeholder="98" /></label>
            <label className="field"><span>Weight (kg)</span><input inputMode="decimal" value={f.weight} onChange={set("weight")} placeholder="70" /></label>
          </div>
          {touched && errors.map((i) => <Notice key={i.message} tone="danger">{i.message}</Notice>)}
          {touched && errors.length === 0 && warnings.map((i) => <Notice key={i.message} tone="warning">{i.message}</Notice>)}
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy || !touched || errors.length > 0} onClick={() => void save()}>
              <Check size={16} /> {busy ? "Saving…" : "Save vitals"}
            </Button>
          </div>
        </div>
      )}
      {!latest ? (
        <Notice tone="info">No vitals recorded yet. Take blood pressure before extractions and surgery.</Notice>
      ) : (
        <>
          <p className="vitals-latest">
            <strong>{vitalsSummary(latest)}</strong>
            <small>
              {new Date(latest.at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
              {latest.by ? ` · ${latest.by}` : ""}
            </small>
          </p>
          {bp && bp.tone !== "green" && <Badge tone={bp.tone}>{bp.label}</Badge>}
          <div className="vitals-trends">
            <TrendChart
              title="Blood pressure"
              unit=""
              dates={bpRows.map((r) => dateLabel(r.at))}
              series={[
                { label: "Systolic", values: bpRows.map((r) => r.systolic as number), color: "var(--blue)" },
                { label: "Diastolic", values: bpRows.map((r) => r.diastolic as number), color: "var(--amber-ink)" },
              ]}
              band={{ low: 60, high: 120 }}
            />
            <TrendChart title="Pulse" unit=" bpm" dates={pulseRows.map((r) => dateLabel(r.at))} series={[{ label: "Pulse", values: pulseRows.map((r) => r.pulse as number), color: "var(--green-ink)" }]} band={{ low: 60, high: 100 }} />
            <TrendChart title="Weight" unit=" kg" dates={weightRows.map((r) => dateLabel(r.at))} series={[{ label: "Weight", values: weightRows.map((r) => r.weightKg as number), color: "var(--blue)" }]} />
          </div>
        </>
      )}
    </Card>
  )
}

/* ───────────── SOAP notes ───────────── */

export function SoapForm({
  allergyText,
  vitalsText,
  problems,
  saving,
  onSubmit,
}: {
  allergyText: string
  vitalsText: string
  problems: Problem[]
  saving: boolean
  onSubmit: (value: { title: string; tag: string; soap: Soap; problemId: string }) => Promise<boolean>
}) {
  const [title, setTitle] = useState("")
  const [tag, setTag] = useState<string>(NOTE_TYPES[0].tag)
  const [problemId, setProblemId] = useState("")
  const [soap, setSoap] = useState<Soap>(EMPTY_SOAP)
  const set = (key: keyof Soap) => (value: string) => setSoap((s) => ({ ...s, [key]: value }))
  const ready = title.trim() && (soap.subjective.trim() || soap.objective.trim()) && soap.assessment.trim()
  const late = tag === "Late entry" || tag === "Addendum"
  const active = problems.filter((p) => p.status === "active")
  const abbreviationIssues = checkAbbreviations(`${soap.subjective}\n${soap.objective}\n${soap.assessment}\n${soap.plan}`)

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
              {NOTE_TYPES.map((t) => (<option key={t.tag}>{t.tag}</option>))}
            </select>
          </span>
        </label>
        <label className="field">
          <span>Problem</span>
          <span className="select-wrap">
            <select value={problemId} onChange={(e) => setProblemId(e.target.value)}>
              <option value="">Not linked to a problem</option>
              {active.map((p) => (<option key={p.id} value={p.id}>#{p.number} {p.title}</option>))}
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
          change the original note. To fix a mistake, use “Correct this note” on the entry itself.
        </Notice>
      )}
      <label className="field soap-s">
        <span><b>S</b> Subjective — why the patient came, symptoms, in their words</span>
        <textarea value={soap.subjective} onChange={(e) => set("subjective")(e.target.value)} placeholder="Chief complaint, duration, what makes it better or worse." />
      </label>
      <label className="field soap-o">
        <span><b>O</b> Objective — what you found and measured</span>
        {vitalsText && (
          <button type="button" className="text-link" onClick={() => set("objective")(soap.objective ? soap.objective : `Vitals: ${vitalsText}.`)}>
            Insert latest vitals: {vitalsText}
          </button>
        )}
        <textarea value={soap.objective} onChange={(e) => set("objective")(e.target.value)} placeholder="Examination, vitals, X-ray and test findings." />
      </label>
      <label className="field soap-a">
        <span><b>A</b> Assessment — your diagnosis or working diagnosis *</span>
        <textarea value={soap.assessment} onChange={(e) => set("assessment")(e.target.value)} placeholder="e.g. Irreversible pulpitis, tooth 46." />
      </label>
      <label className="field soap-p">
        <span><b>P</b> Plan — treatment and follow-up</span>
        <textarea value={soap.plan} onChange={(e) => set("plan")(e.target.value)} placeholder="Treatment, medication, advice, review date." />
      </label>
      {abbreviationIssues.length > 0 && (
        <Notice tone="warning">
          <strong>Unsafe abbreviation</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {abbreviationIssues.map((i) => (<li key={i.term}><b>{i.term}:</b> {i.advice}</li>))}
          </ul>
        </Notice>
      )}
      <details className="abbr-list">
        <summary>Approved abbreviations</summary>
        <p>{APPROVED_ABBREVIATIONS.map(([a, b]) => `${a} = ${b}`).join(" · ")}</p>
      </details>
      <div className="form-actions">
        <Button
          disabled={!ready || saving}
          onClick={async () => {
            const ok = await onSubmit({ title, tag, soap, problemId })
            if (ok) {
              setTitle("")
              setSoap(EMPTY_SOAP)
              setTag(NOTE_TYPES[0].tag)
              setProblemId("")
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
  amendsId?: string | null
  amendmentReason?: string
  problemId?: string | null
  problemLabel?: string
  cosignedBy?: string
  cosignedAt?: string
}

const SOAP_LABELS: [keyof Soap, string, string][] = [
  ["subjective", "S", "Subjective"],
  ["objective", "O", "Objective"],
  ["assessment", "A", "Assessment"],
]

export function NoteEntry({
  note,
  correctedBy,
  amends,
  onCorrect,
  onCosign,
}: {
  note: NoteView
  /** The later entry that replaces this one, if any */
  correctedBy?: NoteView
  /** The earlier entry this one replaces, if any */
  amends?: NoteView
  /** Present only for staff who may correct notes, and only on the latest version */
  onCorrect?: (note: NoteView, reason: string, soap: Soap) => Promise<boolean>
  /** Present only for dentists and admins, on notes written by someone else that are not yet co-signed */
  onCosign?: (note: NoteView) => Promise<boolean>
}) {
  const { sections, legacy } = decodeFindings(note.findings)
  const [correcting, setCorrecting] = useState(false)
  const [reason, setReason] = useState("")
  const [draft, setDraft] = useState<Soap>(EMPTY_SOAP)
  const [busy, setBusy] = useState(false)

  function begin() {
    const base = legacy !== null ? { ...EMPTY_SOAP, objective: legacy } : { ...EMPTY_SOAP, ...sections }
    setDraft({ ...base, plan: note.plan && note.plan !== "No plan recorded." ? note.plan : "" })
    setReason("")
    setCorrecting(true)
  }

  const struck = !!correctedBy
  return (
    <article className={struck ? "note-entry note-corrected" : "note-entry"}>
      <header className="note-head">
        <strong>
          {note.date}
          {note.time && <span className="note-time"> · {note.time}</span>}
        </strong>
        <small>Signed {note.clinician}</small>
        <Badge tone={toneForTag(note.tag)}>{note.tag}</Badge>
        {struck && <Badge tone="amber">Corrected</Badge>}
        {note.problemLabel && <Badge tone="blue">{note.problemLabel}</Badge>}
      </header>
      <h3 className="note-title">{note.title}</h3>
      {struck && correctedBy && (
        <p className="note-correction-flag">
          Corrected {correctedBy.date}
          {correctedBy.time ? ` at ${correctedBy.time}` : ""} by {correctedBy.clinician}. Reason: {correctedBy.amendmentReason}. The original is kept below for the record.
        </p>
      )}
      {amends && (
        <p className="note-correction-flag">
          Corrects the entry of {amends.date}
          {amends.time ? ` at ${amends.time}` : ""}. Reason: {note.amendmentReason}
        </p>
      )}
      <div className={struck ? "note-original" : undefined}>
        {legacy !== null ? (
          <p className="body-copy">{legacy}</p>
        ) : (
          <dl className="soap-view">
            {SOAP_LABELS.filter(([key]) => sections[key]).map(([key, letter, label]) => (
              <div key={key}>
                <dt><b>{letter}</b> {label}</dt>
                <dd>{sections[key]}</dd>
              </div>
            ))}
          </dl>
        )}
        {note.plan && note.plan !== "No plan recorded." && (
          <dl className="soap-view">
            <div>
              <dt><b>P</b> Plan</dt>
              <dd>{note.plan}</dd>
            </div>
          </dl>
        )}
      </div>
      {note.cosignedBy && (
        <p className="note-cosign">
          Co-signed by {note.cosignedBy}
          {note.cosignedAt ? `, ${new Date(note.cosignedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
        </p>
      )}
      <div className="form-actions" style={{ justifyContent: "flex-start" }}>
        {onCosign && !correctedBy && (
          <Button variant="secondary" onClick={() => void onCosign(note)}>Co-sign this note</Button>
        )}
        {onCorrect && !correcting && (
          <Button variant="ghost" onClick={begin}>Correct this note</Button>
        )}
      </div>
      {correcting && onCorrect && (
        <div className="note-form" style={{ marginTop: 12 }}>
          <Notice tone="info">
            Your correction is saved as a new entry under your name. This note stays on the record, marked as corrected.
          </Notice>
          <label className="field">
            <span>Reason for the correction *</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong tooth recorded — should be 36, not 46" />
          </label>
          {(["subjective", "objective", "assessment", "plan"] as const).map((key) => (
            <label className="field" key={key}>
              <span style={{ textTransform: "capitalize" }}>{key}</span>
              <textarea value={draft[key]} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))} />
            </label>
          ))}
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setCorrecting(false)}>Cancel</Button>
            <Button
              disabled={busy || reason.trim().length < 3 || !draft.assessment.trim()}
              onClick={async () => {
                setBusy(true)
                const ok = await onCorrect(note, reason.trim(), draft)
                setBusy(false)
                if (ok) setCorrecting(false)
              }}
            >
              <Check size={16} /> {busy ? "Saving…" : "Sign correction"}
            </Button>
          </div>
        </div>
      )}
    </article>
  )
}

export { CORRECTION_TAG }
