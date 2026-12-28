import { useCallback, useEffect, useState } from "react"
import { supabase } from "../lib/supabase"
import { useAppointments } from "../app/appointments"
import { allergyConflicts, decodeHistory, interactionAlerts } from "../app/clinical"
import { whatsappLink } from "../app/frontdesk"
import { Scans } from "./scans"

type Row = Record<string, any>

export function ClinicTools() {
  const [db, setDb] = useState<Record<string, Row[]>>({})
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [patient, setPatient] = useState("")
  const [order, setOrder] = useState({ work: "", lab: "", due: "" })
  const appointments = useAppointments()

  const load = useCallback(async () => {
    const tables = ["drugs", "stock_items", "lab_orders", "patients", "patient_medical_data"]
    const results = await Promise.all(tables.map((t) => Promise.resolve(supabase.from(t).select("*"))))
    if (results.some((r: any) => r.error)) setError("Some clinic data could not be loaded.")
    setDb(Object.fromEntries(tables.map((t, i) => [t, ((results[i] as any).data ?? []) as Row[]])))
  }, [])
  useEffect(() => { void load().catch(() => setError("Clinic data could not be loaded.")) }, [load])

  async function save(action: () => PromiseLike<any>) {
    setError("")
    try {
      const result = await action()
      if (result?.error) throw result.error
      await load()
    } catch {
      setError("The change was not saved.")
    }
  }

  const patients = db.patients ?? []
  const nameOf = (slug: string) => patients.find((p) => p.slug === slug)?.name ?? slug
  const record = db.patient_medical_data?.find((m) => m.patient_slug === patient)
  const medicines = record ? decodeHistory(record.medical_history ?? "").medicines : ""
  const found = (db.drugs ?? []).filter((d) => `${d.name} ${d.drug_class} ${d.used_for}`.toLowerCase().includes(query.trim().toLowerCase()))
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("en-CA")
  const due = appointments.filter((a) => a.date === tomorrow && a.status !== "Cancelled")

  return (
    <div className="clinic-tools">
      <h1>Clinic tools</h1>
      {error && <p role="alert">{error}</p>}

      <section>
        <h2>Drug search and decision support</h2>
        <select aria-label="Patient" value={patient} onChange={(e) => setPatient(e.target.value)}>
          <option value="">Choose a patient to check safety</option>
          {patients.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
        </select>
        <input aria-label="Search drugs" placeholder="Search by name, class or use" value={query} onChange={(e) => setQuery(e.target.value)} />
        {found.map((d) => {
          const alerts = record ? interactionAlerts(d.name, medicines) : []
          const allergic = record ? allergyConflicts(d.name, record.allergies ?? []).length > 0 : false
          const stop = allergic || alerts.some((a) => a.level === "block")
          return (
            <article key={d.name}>
              <b>{d.name}</b> · {d.drug_class}. {d.used_for}. {d.caution}
              {record && <p><strong>{stop ? "Do not prescribe without review" : alerts.length ? "Use with caution" : "No alert from the app’s rules (not proof of safety)"}</strong></p>}
              {allergic && <p role="alert">Matches a recorded allergy.</p>}
              {alerts.map((a) => <p key={a.message}>{a.message}</p>)}
            </article>
          )
        })}
      </section>

      <Scans patient={patient} />

      <section>
        <h2>Tomorrow’s reminders</h2>
        {due.length === 0 && <p>No sessions tomorrow.</p>}
        {due.map((a) => {
          const p = patients.find((x) => x.name === a.patientName)
          const link = p?.phone ? whatsappLink(p.phone) : null
          const text = encodeURIComponent(`Reminder: your dental session is tomorrow at ${a.time}.`)
          return <article key={a.id}>{a.time} · {a.patientName} {link ? <a href={`${link}?text=${text}`} target="_blank" rel="noreferrer">Send WhatsApp</a> : "(no phone)"}</article>
        })}
      </section>

      <section>
        <h2>Stock</h2>
        {(db.stock_items ?? []).map((s) => (
          <article key={s.id}>
            {s.name}: <b>{s.quantity}</b> {s.quantity <= s.reorder_at && <strong>Low stock</strong>}{" "}
            <button disabled={s.quantity === 0} onClick={() => void save(() => supabase.from("stock_items").update({ quantity: s.quantity - 1 }).eq("id", s.id))}>Use 1</button>{" "}
            <button onClick={() => void save(() => supabase.from("stock_items").update({ quantity: s.quantity + 10 }).eq("id", s.id))}>Add 10</button>
          </article>
        ))}
      </section>

      <section>
        <h2>Lab orders</h2>
        <select aria-label="Lab order patient" value={patient} onChange={(e) => setPatient(e.target.value)}>
          <option value="">Patient</option>
          {patients.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
        </select>
        <input aria-label="Work" placeholder="Work, e.g. crown 26" value={order.work} onChange={(e) => setOrder({ ...order, work: e.target.value })} />
        <input aria-label="Lab" placeholder="Lab name" value={order.lab} onChange={(e) => setOrder({ ...order, lab: e.target.value })} />
        <input aria-label="Due date" type="date" value={order.due} onChange={(e) => setOrder({ ...order, due: e.target.value })} />
        <button disabled={!patient || !order.work.trim()} onClick={() => void save(async () => {
          const result = await supabase.from("lab_orders").insert({ patient_slug: patient, work: order.work.trim(), lab: order.lab.trim(), due: order.due || null })
          setOrder({ work: "", lab: "", due: "" })
          return result
        })}>Add order</button>
        {(db.lab_orders ?? []).map((o) => (
          <article key={o.id}>
            {nameOf(o.patient_slug)} · {o.work} {o.lab && `· ${o.lab}`} {o.due && `· due ${o.due}`}{" "}
            <select aria-label="Status" value={o.status} onChange={(e) => void save(() => supabase.from("lab_orders").update({ status: e.target.value }).eq("id", o.id))}>
              <option>Sent</option><option>Received</option><option>Fitted</option>
            </select>
          </article>
        ))}
      </section>
    </div>
  )
}
