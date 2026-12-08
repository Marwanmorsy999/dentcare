import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useOutletContext } from "react-router"
import { Check } from "lucide-react"
import { Badge, Button, Card, Notice } from "../components/ui"
import { supabase } from "../lib/supabase"
import { forPatient, upcoming, useAppointments } from "../app/appointments"
import type { Patient } from "../app/patients"
import { TEETH, TOOTH_SCOPES, findIcd, searchIcd, type IcdEntry } from "../app/icd"
import { bpCategory, decodeHistory, takesAnticoagulant, vitalsSummary } from "../app/clinical"
import { useProblems, useVitals } from "./clinical"

const WRITERS = ["admin", "dentist", "hygienist"]
const DOCTORS = ["admin", "dentist"]

function Head({ title, action }: { title: string; action?: string }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action && <span className="section-meta">{action}</span>}
    </div>
  )
}

/* ───────────── data ───────────── */

export type Diagnosis = {
  id: string
  code: string
  label: string
  tooth: string
  status: "active" | "under review" | "resolved"
  identifiedOn: string
  findings: string
  clinician: string
}
export type Referral = {
  id: string
  specialty: string
  referredTo: string
  urgency: "routine" | "urgent" | "emergency"
  reason: string
  summary: string
  status: "sent" | "accepted" | "completed" | "cancelled"
  outcome: string
  by: string
  at: string
}
export type Investigation = {
  id: string
  kind: "radiograph" | "lab" | "other"
  name: string
  site: string
  reason: string
  urgency: "routine" | "urgent"
  status: "requested" | "completed" | "cancelled"
  result: string
  resultedAt: string
  resultedBy: string
  by: string
  at: string
}

const rows = (res: any): any[] => (Array.isArray(res?.data) ? res.data : [])

export function usePatientRecords(slug?: string) {
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([])
  const [referrals, setReferrals] = useState<Referral[]>([])
  const [investigations, setInvestigations] = useState<Investigation[]>([])
  const [error, setError] = useState("")

  const load = useCallback(async () => {
    if (!slug) return
    try {
      const get = (table: string) =>
        Promise.resolve(supabase.from(table).select("*").eq("patient_slug", slug).order("created_at", { ascending: false }))
      const [d, r, i] = await Promise.all([get("patient_diagnoses"), get("referrals"), get("patient_investigations")])
      for (const res of [d, r, i]) if (!Array.isArray((res as any)?.data)) throw new Error("Some clinical records could not be loaded.")
      setDiagnoses(
        rows(d).map((x) => ({
          id: x.id, code: x.icd_code, label: x.label, tooth: x.tooth ?? "", status: x.status,
          identifiedOn: x.identified_on, findings: x.findings, clinician: x.clinician,
        })),
      )
      setReferrals(
        rows(r).map((x) => ({
          id: x.id, specialty: x.specialty, referredTo: x.referred_to, urgency: x.urgency, reason: x.reason,
          summary: x.clinical_summary, status: x.status, outcome: x.outcome ?? "", by: x.referred_by, at: x.created_at,
        })),
      )
      setInvestigations(
        rows(i).map((x) => ({
          id: x.id, kind: x.kind, name: x.name, site: x.site ?? "", reason: x.reason, urgency: x.urgency, status: x.status,
          result: x.result ?? "", resultedAt: x.resulted_at ?? "", resultedBy: x.resulted_by ?? "", by: x.requested_by, at: x.created_at,
        })),
      )
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Clinical records could not be loaded.")
    }
  }, [slug])

  useEffect(() => {
    setDiagnoses([])
    setReferrals([])
    setInvestigations([])
    void load()
  }, [load])

  return { diagnoses, referrals, investigations, error, reload: load }
}

type Records = ReturnType<typeof usePatientRecords>

const fmtDate = (iso: string) =>
  iso && !Number.isNaN(Date.parse(iso))
    ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : ""

/* ───────────── ICD picker ───────────── */

export function IcdPicker({ value, onChange }: { value: IcdEntry | null; onChange: (entry: IcdEntry | null) => void }) {
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const results = useMemo(() => searchIcd(query), [query])

  if (value) {
    return (
      <div className="field">
        <span>Diagnosis *</span>
        <div className="icd-chosen">
          <Badge tone="blue">{value.code}</Badge>
          <strong>{value.label}</strong>
          <Button variant="ghost" onClick={() => { onChange(null); setQuery("") }}>
            Change
          </Button>
        </div>
      </div>
    )
  }
  return (
    <div className="field icd-picker">
      <label>
        <span>Diagnosis * — search by name, symptom or ICD-10 code</span>
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder="e.g. cavity, abscess, K05"
          role="combobox"
          aria-expanded={open}
          aria-controls="icd-list"
        />
      </label>
      {open && (
        <ul id="icd-list" className="icd-list" role="listbox">
          {results.length === 0 && <li className="icd-empty">No match. Try a different word or the code.</li>}
          {results.map((entry) => (
            <li key={entry.code} role="option" aria-selected={false}>
              <button type="button" onClick={() => { onChange(entry); setOpen(false) }}>
                <b>{entry.code}</b> {entry.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function SitePicker({ value, onChange, label = "Tooth or area" }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="select-wrap">
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Not specific</option>
          <optgroup label="Area">
            {TOOTH_SCOPES.map((s) => (<option key={s}>{s}</option>))}
          </optgroup>
          <optgroup label="Permanent teeth (FDI)">
            {TEETH.filter((t) => Number(t[0]) <= 4).map((t) => (<option key={t}>{t}</option>))}
          </optgroup>
          <optgroup label="Primary teeth (FDI)">
            {TEETH.filter((t) => Number(t[0]) >= 5).map((t) => (<option key={t}>{t}</option>))}
          </optgroup>
        </select>
      </span>
    </label>
  )
}

/* ───────────── diagnoses ───────────── */

const STATUS_TONE = { active: "red", "under review": "amber", resolved: "green" } as const

export function DiagnosesCard({ patient, records }: { patient: Patient; records: Records }) {
  const outlet = useOutletContext<{ role?: string }>()
  const canEdit = WRITERS.includes(outlet?.role ?? "")
  const [error, setError] = useState("")
  const [showAll, setShowAll] = useState(false)
  const list = records.diagnoses
  const shown = showAll ? list : list.filter((d) => d.status !== "resolved").slice(0, 6)

  async function setStatus(id: string, status: Diagnosis["status"]) {
    setError("")
    try {
      await supabase.from("patient_diagnoses").update({ status }).eq("id", id)
      await records.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The diagnosis could not be updated.")
    }
  }

  return (
    <Card>
      <div className="section-head">
        <h2>Diagnoses</h2>
        {canEdit && (
          <Link to={`/patients/${patient.slug}/diagnosis`} className="btn btn-secondary">
            Record diagnosis
          </Link>
        )}
      </div>
      {(error || records.error) && <Notice tone="danger">{error || records.error}</Notice>}
      {shown.length === 0 ? (
        <Notice tone="info">{list.length ? "No active diagnoses." : "No coded diagnoses recorded yet."}</Notice>
      ) : (
        <ul className="dx-list">
          {shown.map((d) => (
            <li key={d.id}>
              <Badge tone="blue">{d.code}</Badge>
              <span className="dx-text">
                <strong>{d.label}{d.tooth ? ` · ${d.tooth}` : ""}</strong>
                <small>{fmtDate(d.identifiedOn)} · {d.clinician}</small>
              </span>
              {canEdit ? (
                <span className="select-wrap dx-status">
                  <select aria-label={`Status of ${d.label}`} value={d.status} onChange={(e) => void setStatus(d.id, e.target.value as Diagnosis["status"])}>
                    <option value="active">Active</option>
                    <option value="under review">Under review</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </span>
              ) : (
                <Badge tone={STATUS_TONE[d.status]}>{d.status}</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
      {list.some((d) => d.status === "resolved") && (
        <button type="button" className="text-link" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Hide resolved" : "Show all, including resolved"}
        </button>
      )}
    </Card>
  )
}

/* ───────────── referrals ───────────── */

const SPECIALTIES = [
  "Endodontics", "Oral surgery", "Periodontics", "Orthodontics", "Prosthodontics", "Paediatric dentistry",
  "Oral medicine", "Oral pathology (biopsy)", "Maxillofacial surgery", "Medical doctor (GP)", "Other",
]

export function ReferralsCard({ patient, records }: { patient: Patient; records: Records }) {
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const canWrite = DOCTORS.includes(outlet?.role ?? "")
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ specialty: SPECIALTIES[0], to: "", urgency: "routine", reason: "", summary: "" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [outcomeFor, setOutcomeFor] = useState<string | null>(null)
  const [outcome, setOutcome] = useState("")

  function summaryFromRecord() {
    const h = decodeHistory(patient.medicalHistory)
    const parts = [
      `Allergies: ${patient.allergies.length ? patient.allergies.map((a) => `${a.agent} (${a.reaction})`).join(", ") : "none recorded"}`,
      `Medical conditions: ${h.conditions || "none recorded"}`,
      `Current medicines: ${h.medicines || "none recorded"}`,
      records.diagnoses.filter((d) => d.status !== "resolved").length
        ? `Active diagnoses: ${records.diagnoses.filter((d) => d.status !== "resolved").map((d) => `${d.code} ${d.label}${d.tooth ? ` (${d.tooth})` : ""}`).join("; ")}`
        : "",
    ].filter(Boolean)
    setF((c) => ({ ...c, summary: parts.join("\n") }))
  }

  async function send() {
    setBusy(true)
    setError("")
    try {
      await supabase.from("referrals").insert({
        id: "ref-" + crypto.randomUUID(),
        patient_slug: patient.slug,
        specialty: f.specialty,
        referred_to: f.to.trim(),
        urgency: f.urgency,
        reason: f.reason.trim(),
        clinical_summary: f.summary.trim(),
        referred_by: outlet?.name ?? "",
      })
      setF({ specialty: SPECIALTIES[0], to: "", urgency: "routine", reason: "", summary: "" })
      setOpen(false)
      await records.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The referral could not be sent.")
    } finally {
      setBusy(false)
    }
  }

  async function move(id: string, status: Referral["status"], note?: string) {
    setError("")
    try {
      await supabase.from("referrals").update(status === "completed" ? { status, outcome: note } : { status }).eq("id", id)
      setOutcomeFor(null)
      setOutcome("")
      await records.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The referral could not be updated.")
    }
  }

  return (
    <Card>
      <div className="section-head">
        <h2>Referrals</h2>
        {canWrite && !open && <Button variant="secondary" onClick={() => setOpen(true)}>New referral</Button>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {open && (
        <div className="note-form">
          <div className="form-grid">
            <label className="field">
              <span>Specialty *</span>
              <span className="select-wrap">
                <select value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })}>
                  {SPECIALTIES.map((s) => (<option key={s}>{s}</option>))}
                </select>
              </span>
            </label>
            <label className="field">
              <span>Urgency</span>
              <span className="select-wrap">
                <select value={f.urgency} onChange={(e) => setF({ ...f, urgency: e.target.value })}>
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                  <option value="emergency">Emergency</option>
                </select>
              </span>
            </label>
          </div>
          <label className="field">
            <span>Refer to (clinic or clinician)</span>
            <input value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} placeholder="e.g. Dr Hana, Cairo Endodontic Centre" />
          </label>
          <label className="field">
            <span>Reason for referral *</span>
            <textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="What you are asking the specialist to do." />
          </label>
          <label className="field">
            <span>Clinical summary</span>
            <button type="button" className="text-link" onClick={summaryFromRecord}>Fill from the patient’s record</button>
            <textarea value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} placeholder="Relevant history, allergies, medicines and findings." />
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy || f.reason.trim().length < 3} onClick={() => void send()}>
              <Check size={16} /> {busy ? "Saving…" : "Record referral"}
            </Button>
          </div>
        </div>
      )}
      {records.referrals.length === 0 ? (
        !open && <Notice tone="info">No referrals for this patient.</Notice>
      ) : (
        <ul className="req-list">
          {records.referrals.map((r) => {
            const closed = r.status === "completed" || r.status === "cancelled"
            return (
              <li key={r.id}>
                <div className="req-head">
                  <strong>{r.specialty}</strong>
                  {r.urgency !== "routine" && <Badge tone="red">{r.urgency}</Badge>}
                  <Badge tone={r.status === "completed" ? "green" : r.status === "cancelled" ? "gray" : "blue"}>{r.status}</Badge>
                  <small>{fmtDate(r.at)}{r.by ? ` · ${r.by}` : ""}</small>
                </div>
                {r.referredTo && <small>To: {r.referredTo}</small>}
                <p>{r.reason}</p>
                {r.outcome && <p className="req-result"><b>Outcome:</b> {r.outcome}</p>}
                {canWrite && !closed && (
                  <div className="req-actions">
                    {r.status === "sent" && <Button variant="ghost" onClick={() => void move(r.id, "accepted")}>Mark accepted</Button>}
                    <Button variant="ghost" onClick={() => { setOutcomeFor(r.id); setOutcome("") }}>Record outcome</Button>
                    <Button variant="ghost" onClick={() => void move(r.id, "cancelled")}>Cancel</Button>
                  </div>
                )}
                {outcomeFor === r.id && (
                  <div className="note-form">
                    <label className="field">
                      <span>Outcome *</span>
                      <textarea value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What the specialist did or advised." />
                    </label>
                    <div className="form-actions">
                      <Button variant="ghost" onClick={() => setOutcomeFor(null)}>Cancel</Button>
                      <Button disabled={outcome.trim().length < 3} onClick={() => void move(r.id, "completed", outcome.trim())}>Close referral</Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/* ───────────── radiograph and test requests ───────────── */

const CATALOG: Record<Investigation["kind"], string[]> = {
  radiograph: ["Periapical radiograph", "Bitewing radiograph", "Panoramic radiograph (OPG)", "Occlusal radiograph", "CBCT scan"],
  lab: ["INR", "HbA1c", "Blood glucose", "Full blood count", "Biopsy / histology"],
  other: ["Pulp vitality test", "Periodontal charting", "Study models"],
}
const KIND_LABEL = { radiograph: "Radiograph", lab: "Lab test", other: "Other" } as const

export function InvestigationsCard({ patient, records, showImagingLink = true }: { patient: Patient; records: Records; showImagingLink?: boolean }) {
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const canWrite = WRITERS.includes(outlet?.role ?? "")
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ kind: "radiograph" as Investigation["kind"], name: "", site: "", reason: "", urgency: "routine" })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [reporting, setReporting] = useState<string | null>(null)
  const [result, setResult] = useState("")

  const blood = takesAnticoagulant(decodeHistory(patient.medicalHistory).medicines)
  const recentInr = records.investigations.some(
    (i) => /inr/i.test(i.name) && i.status !== "cancelled" && Date.now() - Date.parse(i.at) < 3 * 86400000,
  )

  async function request() {
    setBusy(true)
    setError("")
    try {
      await supabase.from("patient_investigations").insert({
        id: "inv-" + crypto.randomUUID(),
        patient_slug: patient.slug,
        kind: f.kind,
        name: f.name.trim(),
        site: f.site || null,
        reason: f.reason.trim(),
        urgency: f.urgency,
        requested_by: outlet?.name ?? "",
      })
      setF({ kind: "radiograph", name: "", site: "", reason: "", urgency: "routine" })
      setOpen(false)
      await records.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request could not be saved.")
    } finally {
      setBusy(false)
    }
  }

  async function finish(id: string, status: "completed" | "cancelled", text?: string) {
    setError("")
    try {
      await supabase
        .from("patient_investigations")
        .update(status === "completed" ? { status, result: text, resulted_at: new Date().toISOString(), resulted_by: outlet?.name ?? "" } : { status })
        .eq("id", id)
      setReporting(null)
      setResult("")
      await records.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : "The record could not be updated.")
    }
  }

  return (
    <Card>
      <div className="section-head">
        <h2>Radiograph & test requests</h2>
        {canWrite && !open && <Button variant="secondary" onClick={() => setOpen(true)}>New request</Button>}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {blood && !recentInr && canWrite && (
        <Notice tone="warning">
          This patient takes {blood}. Consider a recent INR before extractions or surgery.
        </Notice>
      )}
      {open && (
        <div className="note-form">
          <div className="form-grid">
            <label className="field">
              <span>Type</span>
              <span className="select-wrap">
                <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Investigation["kind"], name: "" })}>
                  {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (<option key={k} value={k}>{KIND_LABEL[k]}</option>))}
                </select>
              </span>
            </label>
            <label className="field">
              <span>Urgency</span>
              <span className="select-wrap">
                <select value={f.urgency} onChange={(e) => setF({ ...f, urgency: e.target.value })}>
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                </select>
              </span>
            </label>
          </div>
          <label className="field">
            <span>Request *</span>
            <input list="inv-catalog" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Choose or type" />
            <datalist id="inv-catalog">{CATALOG[f.kind].map((n) => (<option key={n} value={n} />))}</datalist>
          </label>
          <SitePicker value={f.site} onChange={(site) => setF({ ...f, site })} />
          <label className="field">
            <span>Reason</span>
            <input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Pain on biting, rule out periapical lesion" />
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy || f.name.trim().length < 2} onClick={() => void request()}>
              <Check size={16} /> {busy ? "Saving…" : "Record request"}
            </Button>
          </div>
        </div>
      )}
      {records.investigations.length === 0 ? (
        !open && <Notice tone="info">No radiographs or tests requested for this patient.</Notice>
      ) : (
        <ul className="req-list">
          {records.investigations.map((i) => (
            <li key={i.id}>
              <div className="req-head">
                <strong>{i.name}{i.site ? ` · ${i.site}` : ""}</strong>
                <Badge tone="gray">{KIND_LABEL[i.kind]}</Badge>
                {i.urgency === "urgent" && <Badge tone="red">urgent</Badge>}
                <Badge tone={i.status === "completed" ? "green" : i.status === "cancelled" ? "gray" : "amber"}>{i.status}</Badge>
                <small>{fmtDate(i.at)}{i.by ? ` · ${i.by}` : ""}</small>
              </div>
              {i.reason && <small>{i.reason}</small>}
              {i.result && (
                <p className="req-result">
                  <b>Report:</b> {i.result}
                  <small> — {i.resultedBy}, {fmtDate(i.resultedAt)}</small>
                </p>
              )}
              {canWrite && i.status === "requested" && (
                <div className="req-actions">
                  <Button variant="ghost" onClick={() => { setReporting(i.id); setResult("") }}>Record result</Button>
                  <Button variant="ghost" onClick={() => void finish(i.id, "cancelled")}>Cancel</Button>
                </div>
              )}
              {reporting === i.id && (
                <div className="note-form">
                  <label className="field">
                    <span>Result or radiographic report *</span>
                    <textarea value={result} onChange={(e) => setResult(e.target.value)} placeholder="What the image or test shows." />
                  </label>
                  <div className="form-actions">
                    <Button variant="ghost" onClick={() => setReporting(null)}>Cancel</Button>
                    <Button disabled={result.trim().length < 3} onClick={() => void finish(i.id, "completed", result.trim())}>Save report</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {showImagingLink && (
        <Link className="text-link" to={`/patients/${patient.slug}/imaging`}>Open image library</Link>
      )}
    </Card>
  )
}

export function InvestigationsPanel({ patient }: { patient: Patient }) {
  const records = usePatientRecords(patient.slug)
  return <InvestigationsCard patient={patient} records={records} showImagingLink={false} />
}

/* ───────────── patient snapshot ───────────── */

export function SnapshotCard({ patient, records }: { patient: Patient; records: Records }) {
  const { problems } = useProblems(patient.slug)
  const { rows: vitals } = useVitals(patient.slug)
  const appointments = useAppointments()
  const next = upcoming(forPatient(appointments, patient))[0]
  const history = decodeHistory(patient.medicalHistory)
  const activeProblems = problems.filter((p) => p.status === "active")
  const activeDx = records.diagnoses.filter((d) => d.status !== "resolved")
  const waitingTests = records.investigations.filter((i) => i.status === "requested").length
  const openReferrals = records.referrals.filter((r) => r.status === "sent" || r.status === "accepted").length
  const latest = vitals[0]
  const bp = latest?.systolic !== undefined && latest?.diastolic !== undefined ? bpCategory(latest.systolic, latest.diastolic) : null

  const hasRisk = patient.allergies.length > 0 || !!patient.alerts
  return (
    <Card>
      <Head title="Snapshot" />
      <div className="snapshot">
        <div className={hasRisk ? "snap risk" : "snap"}>
          <small>Allergies & alerts</small>
          {hasRisk ? (
            <>
              {patient.allergies.length > 0 && <b>{patient.allergies.map((a) => a.agent).join(", ")}</b>}
              {patient.alerts && <span>{patient.alerts}</span>}
            </>
          ) : (
            <span>{patient.medicalHistory ? "None recorded" : "Not yet taken"}</span>
          )}
        </div>
        <div className="snap">
          <small>Medical conditions</small>
          <span>{history.conditions || "None recorded"}</span>
        </div>
        <div className="snap">
          <small>Active problems</small>
          {activeProblems.length ? activeProblems.slice(0, 3).map((p) => <span key={p.id}>#{p.number} {p.title}</span>) : <span>None</span>}
        </div>
        <div className="snap">
          <small>Diagnoses</small>
          {activeDx.length ? activeDx.slice(0, 3).map((d) => <span key={d.id}>{d.code} {findIcd(d.code)?.label ?? d.label}{d.tooth ? ` · ${d.tooth}` : ""}</span>) : <span>None active</span>}
        </div>
        <div className="snap">
          <small>Latest vitals</small>
          {latest ? (
            <>
              <span>{vitalsSummary(latest)}</span>
              {bp && bp.tone !== "green" && <Badge tone={bp.tone}>{bp.label}</Badge>}
            </>
          ) : (
            <span>None recorded</span>
          )}
        </div>
        <div className="snap">
          <small>Next visit</small>
          <span>{next ? `${next.date} · ${next.time} · ${next.reason}` : "Nothing booked"}</span>
        </div>
        <div className="snap">
          <small>Waiting</small>
          <span>
            {waitingTests || openReferrals
              ? [waitingTests ? `${waitingTests} test result${waitingTests === 1 ? "" : "s"}` : "", openReferrals ? `${openReferrals} referral${openReferrals === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")
              : "Nothing outstanding"}
          </span>
        </div>
      </div>
    </Card>
  )
}
