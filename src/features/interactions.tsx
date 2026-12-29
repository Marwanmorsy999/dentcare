import { useState } from "react"
import { ANTICOAGULANTS, DRUG_NAMES, allergyConflicts, checkPair, decodeHistory, interactionAlerts, type RxAlert } from "../app/clinical"
import type { Allergy } from "../app/patients"

export type InteractionPatient = {
  name: string
  allergies: Allergy[]
  medicalHistory: string
}

/** Checks a typed medicine against a chosen patient's recorded allergies and current medicines. */
export function patientSafetyAlerts(medicine: string, patient: InteractionPatient): RxAlert[] {
  if (medicine.trim().length < 3) return []
  return [
    ...allergyConflicts(medicine, patient.allergies).map((c): RxAlert => ({
      level: "block",
      kind: "allergy",
      message: `For ${patient.name}: ${c.reason} (${c.allergy.reaction}).`,
    })),
    ...interactionAlerts(medicine, decodeHistory(patient.medicalHistory).medicines).map((a): RxAlert => ({
      ...a,
      message: `For ${patient.name}: ${a.message}`,
    })),
  ]
}

/** Search two medicines and see the recorded interaction alerts between them.
 *  When a patient is chosen, the first medicine is also checked against that
 *  patient's recorded allergies and current medicines. */
export function InteractionChecker({ patient }: { patient?: InteractionPatient } = {}) {
  const [first, setFirst] = useState("")
  const [second, setSecond] = useState("")
  const ready = first.trim().length > 2 && second.trim().length > 2
  const alerts = [
    ...(patient && first.trim().length > 2 ? patientSafetyAlerts(first, patient) : []),
    ...(ready ? checkPair(first, second) : []),
  ]
  const known = (v: string) => DRUG_NAMES.some((n) => v.trim().toLowerCase().includes(n))
  const field = (label: string, value: string, set: (v: string) => void) => (
    <label style={{ display: "grid", gap: 4, flex: "1 1 200px" }}>
      {label}
      <input list="ddi-drugs" value={value} onChange={(e) => set(e.target.value)} placeholder={`e.g. ${ANTICOAGULANTS[0]} or ibuprofen`} />
    </label>
  )
  return (
    <section aria-label="Drug interaction checker" style={{ display: "grid", gap: 12, marginBottom: 24 }}>
      <h3>Drug–drug interaction checker</h3>
      {patient && (
        <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
          Also checking the first medicine against {patient.name}’s recorded allergies and current medicines.
        </p>
      )}
      <datalist id="ddi-drugs">{DRUG_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        {field("First medicine", first, setFirst)}
        {field("Second medicine", second, setSecond)}
      </div>
      {alerts.map((a) => (
        <div key={a.kind + a.message} role="alert" style={{ padding: 12, borderRadius: 8, border: "2px solid", borderColor: a.level === "block" ? "#c62828" : "#b26a00" }}>
          <strong>{a.level === "block" ? "Serious interaction: " : "Caution: "}</strong>{a.message}
        </div>
      ))}
      {ready && alerts.length === 0 && (
        <p role="status">
          {known(first) && known(second) ? "No rule for this pair in DentCare’s short list." : "One of these medicines is not in DentCare’s list, so it was not checked."} This does not mean the pair is safe: check a drug reference.
        </p>
      )}
    </section>
  )
}
