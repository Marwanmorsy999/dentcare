import { useEffect, useState } from "react"
import { supabase } from "../lib/supabase"

/** AI assistant that calls a model server running on this computer (for example 9Router). */
const saved = (key: string, fallback = "") => { try { return localStorage.getItem(`ai.${key}`) ?? fallback } catch { return fallback } }

export function Assistant() {
  const [url, setUrl] = useState(() => saved("url", "http://localhost:20128/v1"))
  const [key, setKey] = useState(() => saved("key"))
  const [model, setModel] = useState(() => saved("model"))
  const [models, setModels] = useState<string[]>([])
  const [patients, setPatients] = useState<{ slug: string; name: string }[]>([])
  const [patient, setPatient] = useState("")
  const [question, setQuestion] = useState("Summarise this patient and list anything to check before treatment.")
  const [answer, setAnswer] = useState("")
  const [status, setStatus] = useState("")

  useEffect(() => {
    void Promise.resolve(supabase.from("patients").select("slug,name")).then((r: any) => setPatients(r.data ?? []))
  }, [])

  function remember(name: string, value: string, set: (v: string) => void) {
    set(value)
    try { localStorage.setItem(`ai.${name}`, value) } catch { /* private window */ }
  }

  async function call(path: string, body?: unknown) {
    const res = await fetch(`${url.replace(/\/$/, "")}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) throw new Error(`The AI server answered ${res.status}: ${(await res.text()).slice(0, 200)}`)
    return res.json()
  }

  const explain = (e: unknown) =>
    e instanceof TypeError ? "Could not reach the AI server. Check that it is running on this computer and that the browser allows this site to reach it." : (e as Error).message

  async function connect() {
    setStatus("Connecting…")
    try {
      const ids: string[] = ((await call("/models")).data ?? []).map((m: { id: string }) => m.id)
      setModels(ids)
      if (!ids.includes(model)) remember("model", ids[0] ?? "", setModel)
      setStatus(`Connected: ${ids.length} models.`)
    } catch (e) { setStatus(explain(e)) }
  }

  /** The record without name or contact details. */
  async function record() {
    if (!patient) return ""
    const tables = ["patient_medical_data", "patient_diagnoses", "clinical_notes", "prescriptions"]
    const parts = await Promise.all(tables.map(async (t) => {
      const r: any = await supabase.from(t).select("*").eq("patient_slug", patient)
      return `${t}: ${JSON.stringify((r.data ?? []).slice(-6))}`
    }))
    const name = patients.find((p) => p.slug === patient)?.name ?? ""
    let text = parts.join("\n")
    for (const word of [patient, ...name.split(" ")].filter((w) => w.length > 2)) text = text.split(word).join("[patient]")
    return text.slice(0, 12000)
  }

  async function ask() {
    setStatus("Thinking…")
    setAnswer("")
    try {
      const result = await call("/chat/completions", {
        model,
        stream: false,
        messages: [
          { role: "system", content: "You assist a dental clinician. Be brief. Use only the record given, say when something is missing, and remind them that they make the clinical decision." },
          { role: "user", content: `${await record()}\n\nQuestion: ${question}` },
        ],
      })
      setAnswer(result.choices?.[0]?.message?.content ?? "The model sent no text.")
      setStatus("")
    } catch (e) { setStatus(explain(e)) }
  }

  return (
    <div className="clinic-ai">
      <h1>AI assistant</h1>
      <p>Answers can be wrong. Check them before acting. Patient records are sent to your AI server and its providers, so use made-up patients only.</p>
      <details open={!model}>
        <summary>Connection (saved on this computer only)</summary>
        <input aria-label="Server address" value={url} onChange={(e) => remember("url", e.target.value, setUrl)} />
        <input aria-label="API key" type="password" placeholder="API key" value={key} onChange={(e) => remember("key", e.target.value, setKey)} />
        <button type="button" onClick={() => void connect()}>Connect</button>
        <input aria-label="Model" list="ai-models" placeholder="Model" value={model} onChange={(e) => remember("model", e.target.value, setModel)} />
        <datalist id="ai-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
      </details>
      <select aria-label="Patient" value={patient} onChange={(e) => setPatient(e.target.value)}>
        <option value="">No patient (general question)</option>
        {patients.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
      </select>
      <textarea aria-label="Question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />
      <button type="button" className="btn btn-primary" disabled={!model || !question.trim() || status === "Thinking…"} onClick={() => void ask()}>Ask</button>
      {status && <p role="status">{status}</p>}
      {answer && <div style={{ whiteSpace: "pre-wrap" }}>{answer}</div>}
    </div>
  )
}
