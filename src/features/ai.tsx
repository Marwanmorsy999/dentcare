import { useEffect, useState } from "react"
import { useOutletContext } from "react-router"
import { Link } from "react-router"
import { Lightbulb, RefreshCw, Send, Sparkles } from "lucide-react"
import { Badge, Button, Card, Notice, PageTitle } from "../components/ui"
import { askAssistant, canUseAdvisor, fetchAdvisor, suggestedQuestions, type AdvisorSuggestion, type AssistantAnswer } from "../app/ai"

type Turn = AssistantAnswer & { question: string }

const ROLE_NOTE: Record<string, string> = {
  admin: "You can ask about staff, billing, stock, lab orders and patients. Clinical notes and charts are not available to administrators.",
  dentist: "You can ask about your patients, clinical records, plans, schedule, billing, stock and lab orders.",
  hygienist: "You can ask about clinical records, charts, plans, schedule, stock and lab orders. Billing is not available to hygienists.",
  receptionist: "You can ask about demographics, appointments, billing and stock. Clinical notes and medical history are not available to receptionists.",
  patient: "You can ask about your own appointments, treatment plans, invoices and payments.",
}

/** Clinic-wide assistant. Each signed-in role gets different data access. */
export function AssistantPage() {
  const { role } = useOutletContext<{ role: string }>()
  const [question, setQuestion] = useState("")
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const prompts = suggestedQuestions(role)

  async function ask(text: string) {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    setError("")
    setBusy(true)
    try {
      const answer = await askAssistant(trimmed)
      setTurns((list) => [...list, { ...answer, question: trimmed }])
      setQuestion("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The assistant could not answer.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle
        title={role === "patient" ? "Ask about my care" : "AI Assistant"}
        subtitle={role === "patient" ? "My care / Questions about your own record" : "Clinic assistant / Answers from clinic data"}
      />
      <Notice tone="info">
        <strong>{role === "patient" ? "Your own record only." : "Access follows your role."}</strong> {ROLE_NOTE[role] ?? ROLE_NOTE.patient}
      </Notice>
      <Card>
        <div className="stack">
          {turns.length === 0 && (
            <p className="body-copy">Pick a question to start, or type your own.</p>
          )}
          {turns.map((turn, index) => (
            <div key={index} className="stack">
              <div className="detail-row"><strong>You:</strong> <span>{turn.question}</span></div>
              <div className="detail-row" style={{ alignItems: "flex-start" }}>
                <Sparkles size={16} aria-hidden="true" />
                <div>
                  <p className="body-copy" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{turn.answer}</p>
                  <small style={{ opacity: 0.75 }}>{turn.notice}</small>
                </div>
              </div>
            </div>
          ))}
          {error && <Notice tone="danger">{error}</Notice>}
          <div className="chip-row" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {prompts.map((prompt) => (
              <button key={prompt} type="button" className="btn btn-secondary" disabled={busy} onClick={() => void ask(prompt)}>
                {prompt}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => { event.preventDefault(); void ask(question) }}
            style={{ display: "flex", gap: 8 }}
          >
            <label className="field" style={{ flex: 1 }}>
              <span>Your question</span>
              <input
                value={question}
                maxLength={600}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={role === "patient" ? "Example: When is my next appointment?" : "Example: Which invoices are overdue?"}
              />
            </label>
            <Button type="submit" disabled={busy || !question.trim()} style={{ alignSelf: "end" }}>
              <Send size={15} /> {busy ? "Thinking…" : "Ask"}
            </Button>
          </form>
        </div>
      </Card>
    </>
  )
}

const ACTION_LABEL: Record<AdvisorSuggestion["action"], string> = {
  review: "Review",
  schedule: "Schedule",
  recall: "Recall",
  reminder: "Remind",
  check_allergy: "Check allergy",
  lab_followup: "Lab follow-up",
}

/** Decision support for the treating dentist. Nothing changes without a staff action. */
export function AdvisorPage() {
  const { role } = useOutletContext<{ role: string }>()
  const [items, setItems] = useState<AdvisorSuggestion[]>([])
  const [notice, setNotice] = useState("")
  const [facts, setFacts] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const allowed = canUseAdvisor(role)

  async function load() {
    if (!allowed) return
    setLoading(true)
    setError("")
    try {
      const result = await fetchAdvisor()
      setItems(result.suggestions)
      setNotice(result.notice)
      setFacts(result.facts)
    } catch (err) {
      setError(err instanceof Error ? err.message : "The advisor could not load.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [allowed])

  if (!allowed) {
    return <Card><p className="body-copy">The Doctor Advisor is only available to dentist accounts.</p></Card>
  }

  return (
    <>
      <PageTitle
        title="Doctor Advisor"
        subtitle="Decision support / Your patients who need attention"
        action={<Button variant="secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Refresh</Button>}
      />
      <Notice tone="warning"><strong>AI draft.</strong> {notice || "The treating dentist must review this."} Nothing changes until you open the record and save it yourself.</Notice>
      {error && <Notice tone="danger">{error}</Notice>}
      {loading ? (
        <Notice tone="info">Looking at your patients and schedule…</Notice>
      ) : items.length === 0 ? (
        <Card>
          <p className="body-copy">{facts > 0 ? "The AI found nothing that needs attention right now." : "No items need attention in your records right now."}</p>
        </Card>
      ) : (
        <div className="stack">
          {items.map((item) => (
            <Card key={item.id}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <strong><Lightbulb size={15} aria-hidden="true" /> {item.title}</strong>
                <Badge tone="blue">{ACTION_LABEL[item.action]}</Badge>
              </div>
              <p className="body-copy" style={{ margin: "8px 0" }}>{item.why}</p>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                {item.patient_slug && (
                  <Link className="btn btn-secondary" to={`/patients/${item.patient_slug}`} style={{ textDecoration: "none" }}>
                    Open patient
                  </Link>
                )}
                <small style={{ opacity: 0.7 }}>Based on {item.fact_ids.join(", ")}</small>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
