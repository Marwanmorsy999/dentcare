import { useEffect, useRef, useState } from "react"
import { Link, useOutletContext } from "react-router"
import { ArrowRight, CheckCircle2, Lightbulb, RefreshCw, Send, ShieldCheck, Sparkles, XCircle } from "lucide-react"
import { PageTitle } from "../components/ui"
import { askAssistant, canUseAdvisor, fetchAdvisor, suggestedQuestions, type AdvisorSuggestion, type AssistantAnswer } from "../app/ai"

type Turn = AssistantAnswer & { question: string }

const ROLE_NOTE: Record<string, string> = {
  admin: "You can ask about staff, billing, stock, lab orders and patients. Clinical notes and charts are not available to administrators.",
  dentist: "You can ask about your patients, clinical records, plans, schedule, billing, stock and lab orders.",
  hygienist: "You can ask about clinical records, charts, plans, schedule, stock and lab orders. Billing is not available to hygienists.",
  receptionist: "You can ask about demographics, appointments, billing and stock. Clinical notes and medical history are not available to receptionists.",
  patient: "You can ask about your own appointments, treatment plans, invoices and payments.",
}

const AI_STYLES = `
.ai-page { display: flex; flex-direction: column; gap: 18px; }
.ai-role-banner {
  display: flex; align-items: flex-start; gap: 12px; padding: 13px 16px;
  border: 1px solid var(--tint-line); border-radius: var(--r-md);
  background: var(--tint-blue); color: var(--blue-ink); font-size: 13px; line-height: 1.55;
}
.ai-role-banner svg { flex-shrink: 0; margin-top: 1px; }
.ai-role-banner strong { display: block; margin-bottom: 2px; }

.ai-grid { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }

.ai-chat-card {
  display: flex; flex-direction: column; min-height: 540px; max-height: calc(100vh - 240px);
  background: var(--panel); border: 1px solid var(--border-soft); border-radius: var(--r-lg);
  box-shadow: var(--sh-1); overflow: hidden;
}
.ai-chat-head {
  display: flex; align-items: center; gap: 12px; padding: 16px 20px;
  border-bottom: 1px solid var(--border-soft);
}
.ai-chat-head .ai-avatar { width: 36px; height: 36px; }
.ai-chat-head strong { display: block; font-size: 14px; color: var(--ink); }
.ai-chat-head span { display: block; font-size: 12px; color: var(--muted); margin-top: 2px; }
.ai-avatar {
  display: grid; place-items: center; width: 30px; height: 30px; flex-shrink: 0;
  border-radius: 50%; background: var(--tint-blue); color: var(--blue-ink);
  border: 1px solid var(--tint-line);
}

.ai-messages { flex: 1; overflow-y: auto; padding: 22px 20px; display: flex; flex-direction: column; gap: 16px; }
.ai-empty {
  margin: auto; text-align: center; max-width: 360px; padding: 20px 0;
  display: flex; flex-direction: column; align-items: center; gap: 10px; color: var(--muted); font-size: 13.5px; line-height: 1.6;
}
.ai-empty .ai-avatar { width: 46px; height: 46px; margin-bottom: 4px; }
.ai-empty strong { color: var(--ink); font-size: 15px; }

.ai-row { display: flex; gap: 10px; align-items: flex-end; }
.ai-row.ai-row-user { justify-content: flex-end; }
.ai-bubble {
  max-width: min(78%, 640px); padding: 11px 14px; border-radius: 16px 16px 16px 5px;
  background: var(--sunken); border: 1px solid var(--border-soft); color: var(--ink);
  font-size: 13.5px; line-height: 1.62;
}
.ai-bubble p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.ai-bubble-user {
  border-radius: 16px 16px 5px 16px; background: var(--blue); border-color: var(--blue);
  color: var(--on-accent); box-shadow: 0 6px 16px -10px rgba(14, 97, 99, .6);
}
.ai-results { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
.ai-result { display: flex; align-items: flex-start; gap: 7px; font-size: 12.5px; line-height: 1.5; padding: 7px 10px; border-radius: 10px; border: 1px solid var(--border-soft); background: var(--panel-2); color: var(--ink-2); max-width: 640px; }
.ai-result svg { flex-shrink: 0; margin-top: 2px; }
.ai-result.ok { background: var(--green-bg); border-color: var(--green-line); color: var(--green-ink); }
.ai-result.fail { background: var(--red-bg); border-color: var(--red-line); color: var(--red-ink); }
.ai-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; align-items: center; }
.ai-meta small { font-size: 11.5px; color: var(--faint); }
.ai-typing { display: inline-flex; gap: 5px; align-items: center; padding: 3px 0; }
.ai-typing i { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: ai-dot 1.1s ease-in-out infinite; }
.ai-typing i:nth-child(2) { animation-delay: .15s; }
.ai-typing i:nth-child(3) { animation-delay: .3s; }
@keyframes ai-dot { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: .9; transform: translateY(-3px); } }
.ai-error { margin: 0 20px 12px; padding: 10px 14px; border-radius: var(--r-md); font-size: 13px; background: var(--red-bg); border: 1px solid var(--red-line); color: var(--red-ink); }

.ai-composer {
  display: flex; align-items: center; gap: 10px; padding: 12px 14px 12px 18px;
  border-top: 1px solid var(--border-soft); background: var(--panel-2);
}
.ai-composer .ai-input-icon { color: var(--faint); flex-shrink: 0; }
.ai-composer input {
  flex: 1; min-width: 0; height: 44px; border: 0; background: transparent; outline: none;
  font-size: 14px; color: var(--ink);
}
.ai-composer input::placeholder { color: var(--faint); }
.ai-composer:focus-within { box-shadow: inset 0 0 0 1px var(--tint-line); }
.ai-send {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  min-width: 46px; height: 44px; padding: 0 16px; border: 0; border-radius: 12px;
  background: var(--blue); color: var(--on-accent); font-weight: 600; font-size: 13px; cursor: pointer;
  transition: background .15s ease, transform .1s ease, opacity .15s ease;
}
.ai-send:hover:not(:disabled) { background: var(--blue-dark); }
.ai-send:active:not(:disabled) { transform: scale(.97); }
.ai-send:focus-visible { outline: none; box-shadow: var(--ring); }
.ai-send:disabled { opacity: .45; cursor: not-allowed; }

.ai-side { display: flex; flex-direction: column; gap: 14px; position: sticky; top: 90px; }
.ai-side-card {
  background: var(--panel); border: 1px solid var(--border-soft); border-radius: var(--r-lg);
  box-shadow: var(--sh-1); padding: 18px;
}
.ai-side-card h2 {
  margin: 0 0 12px; font-size: 11px; font-weight: 650; letter-spacing: .08em;
  text-transform: uppercase; color: var(--faint);
}
.ai-suggest { display: flex; flex-direction: column; gap: 8px; }
.ai-suggest button {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%;
  padding: 11px 12px; text-align: left; font-size: 13px; line-height: 1.4; color: var(--ink);
  background: var(--panel-2); border: 1px solid var(--border-soft); border-radius: 12px;
  cursor: pointer; transition: background .15s ease, border-color .15s ease, transform .1s ease;
}
.ai-suggest button svg { flex-shrink: 0; color: var(--faint); transition: transform .15s ease, color .15s ease; }
.ai-suggest button:hover:not(:disabled) { background: var(--tint-blue); border-color: var(--tint-line); color: var(--blue-ink); }
.ai-suggest button:hover:not(:disabled) svg { color: var(--blue); transform: translateX(2px); }
.ai-suggest button:focus-visible { outline: none; box-shadow: var(--ring); }
.ai-suggest button:disabled { opacity: .55; cursor: not-allowed; }
.ai-side-note { display: flex; gap: 10px; font-size: 12.5px; line-height: 1.55; color: var(--muted); }
.ai-side-note svg { flex-shrink: 0; color: var(--blue); margin-top: 1px; }

.ai-draft {
  display: flex; align-items: flex-start; gap: 12px; padding: 13px 16px;
  border: 1px solid var(--amber-line); border-radius: var(--r-md);
  background: var(--amber-bg); color: var(--amber-ink); font-size: 13px; line-height: 1.55;
}
.ai-draft svg { flex-shrink: 0; margin-top: 1px; }
.ai-stats { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }

.ai-advisor-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
.ai-item {
  display: flex; flex-direction: column; gap: 10px; padding: 20px 22px;
  background: var(--panel); border: 1px solid var(--border-soft); border-radius: var(--r-lg);
  box-shadow: var(--sh-1); transition: box-shadow .2s ease, border-color .2s ease, transform .2s ease;
}
.ai-item:hover { box-shadow: var(--sh-2); border-color: var(--tint-line); transform: translateY(-1px); }
.ai-item-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.ai-item-title { display: flex; align-items: flex-start; gap: 10px; font-size: 14.5px; font-weight: 650; color: var(--ink); line-height: 1.4; }
.ai-rank {
  display: grid; place-items: center; width: 24px; height: 24px; flex-shrink: 0; border-radius: 8px;
  background: var(--tint-blue); border: 1px solid var(--tint-line); color: var(--blue-ink);
  font-size: 11.5px; font-weight: 700;
}
.ai-item p { margin: 0; font-size: 13.5px; line-height: 1.62; color: var(--ink-2); }
.ai-item-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
  margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border-soft);
}
.ai-item-foot small { font-size: 11.5px; color: var(--faint); }
.ai-open {
  display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600;
  color: var(--blue-dark); text-decoration: none; padding: 7px 12px; border-radius: 9px;
  border: 1px solid var(--border); background: var(--panel-2); transition: background .15s ease, border-color .15s ease;
}
.ai-open:hover { background: var(--tint-blue); border-color: var(--tint-line); }
.ai-placeholder {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  padding: 46px 24px; text-align: center; color: var(--muted); font-size: 13.5px;
  background: var(--panel); border: 1px dashed var(--border); border-radius: var(--r-lg);
}
.ai-placeholder strong { color: var(--ink); font-size: 15px; }
.ai-skeleton-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
.ai-skeleton {
  height: 148px; border-radius: var(--r-lg); border: 1px solid var(--border-soft); background: var(--panel);
  position: relative; overflow: hidden;
}
.ai-skeleton::after {
  content: ""; position: absolute; inset: 0;
  background: linear-gradient(90deg, transparent, rgba(127, 127, 127, .09), transparent);
  animation: ai-shimmer 1.4s ease-in-out infinite;
}
@keyframes ai-shimmer { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }

@media (max-width: 1080px) {
  .ai-grid { grid-template-columns: 1fr; }
  .ai-side { position: static; order: -1; }
  .ai-suggest { flex-direction: row; flex-wrap: wrap; }
  .ai-suggest button { width: auto; flex: 1 1 220px; }
  .ai-chat-card { max-height: none; min-height: 460px; }
}
@media (max-width: 640px) {
  .ai-bubble { max-width: 88%; }
  .ai-send span { display: none; }
  .ai-send { padding: 0; width: 46px; }
}
`

/** Clinic-wide assistant. Each signed-in role gets different data access. */
export function AssistantPage() {
  const { role } = useOutletContext<{ role: string }>()
  const [question, setQuestion] = useState("")
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const prompts = suggestedQuestions(role)
  const endRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" })
  }, [turns, busy])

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
      <style>{AI_STYLES}</style>
      <div className="ai-page">
        <PageTitle
          title={role === "patient" ? "Ask about my care" : "AI Assistant"}
          subtitle={role === "patient" ? "My care / Questions about your own record" : "Clinic assistant / Answers from clinic data"}
        />
        <div className="ai-grid">
          <section className="ai-chat-card" aria-label="Assistant conversation">
            <div className="ai-chat-head">
              <span className="ai-avatar"><Sparkles size={17} aria-hidden="true" /></span>
              <div>
                <strong>{role === "patient" ? "Care assistant" : "Clinic assistant"}</strong>
                <span>{busy ? "Reading your data…" : "Ready · answers use only what your role can see"}</span>
              </div>
            </div>
            <div className="ai-messages">
              {turns.length === 0 && !busy && (
                <div className="ai-empty">
                  <span className="ai-avatar"><Sparkles size={21} aria-hidden="true" /></span>
                  <strong>Ask a question about your clinic data</strong>
                  <span>Pick a question from the side, or type your own below. Answers come from live records and follow your role.</span>
                </div>
              )}
              {turns.map((turn, index) => (
                <div key={index} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="ai-row ai-row-user">
                    <div className="ai-bubble ai-bubble-user"><p>{turn.question}</p></div>
                  </div>
                  <div className="ai-row">
                    <span className="ai-avatar"><Sparkles size={15} aria-hidden="true" /></span>
                    <div>
                      <div className="ai-bubble"><p>{turn.answer}</p></div>
                      {turn.results && turn.results.length > 0 && (
                        <div className="ai-results">
                          {turn.results.map((result, i) => (
                            <div key={i} className={`ai-result ${result.ok ? "ok" : "fail"}`}>
                              {result.ok ? <CheckCircle2 size={14} aria-hidden="true" /> : <XCircle size={14} aria-hidden="true" />}
                              <span>{result.message}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="ai-meta"><small>{turn.notice}</small></div>
                    </div>
                  </div>
                </div>
              ))}
              {busy && (
                <div className="ai-row">
                  <span className="ai-avatar"><Sparkles size={15} aria-hidden="true" /></span>
                  <div className="ai-bubble">
                    <span className="ai-typing" aria-label="Thinking"><i /><i /><i /></span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
            {error && <div className="ai-error" role="alert">{error}</div>}
            <form className="ai-composer" onSubmit={(event) => { event.preventDefault(); void ask(question) }}>
              <Sparkles size={16} className="ai-input-icon" aria-hidden="true" />
              <input
                value={question}
                maxLength={600}
                onChange={(event) => setQuestion(event.target.value)}
                aria-label="Your question"
                placeholder={role === "patient" ? "Ask about your appointments, plans or balance…" : "Ask about patients, schedule, bills or stock…"}
              />
              <button type="submit" className="ai-send" disabled={busy || !question.trim()}>
                <Send size={15} aria-hidden="true" /><span>{busy ? "Wait" : "Send"}</span>
              </button>
            </form>
          </section>

          <aside className="ai-side">
            <div className="ai-side-card">
              <h2>Try asking</h2>
              <div className="ai-suggest">
                {prompts.map((prompt) => (
                  <button key={prompt} type="button" disabled={busy} onClick={() => void ask(prompt)}>
                    <span>{prompt}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
            <div className="ai-side-card ai-side-note">
              <ShieldCheck size={17} aria-hidden="true" />
              <div>
                <strong style={{ display: "block", color: "var(--ink)", marginBottom: 2 }}>
                  {role === "patient" ? "Your own record only" : "Access follows your role"}
                </strong>
                {ROLE_NOTE[role] ?? ROLE_NOTE.patient}
              </div>
            </div>
          </aside>
        </div>
      </div>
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
    return (
      <>
        <style>{AI_STYLES}</style>
        <div className="ai-placeholder">
          <Lightbulb size={22} aria-hidden="true" />
          <strong>Dentist access required</strong>
          <span>The Doctor Advisor is only available to dentist accounts.</span>
        </div>
      </>
    )
  }

  return (
    <>
      <style>{AI_STYLES}</style>
      <div className="ai-page">
        <PageTitle
          title="Doctor Advisor"
          subtitle="Decision support / Your patients who need attention"
          action={
            <button type="button" className="btn btn-secondary" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={15} /> {loading ? "Checking…" : "Refresh"}
            </button>
          }
        />
        <div className="ai-draft" role="status">
          <Lightbulb size={17} aria-hidden="true" />
          <span>{notice || "AI draft. The treating dentist must review this."} Nothing changes until you open the record and save it yourself.</span>
        </div>
        {!loading && !error && (
          <div className="ai-stats">
            <span className="badge badge-blue">{items.length} {items.length === 1 ? "item" : "items"} to review</span>
            {facts > 0 && <span className="badge badge-gray">{facts} facts checked</span>}
          </div>
        )}
        {error && <div className="ai-error" role="alert" style={{ margin: 0 }}>{error}</div>}
        {loading ? (
          <div className="ai-skeleton-grid" aria-label="Loading suggestions">
            <div className="ai-skeleton" /><div className="ai-skeleton" /><div className="ai-skeleton" />
          </div>
        ) : items.length === 0 ? (
          <div className="ai-placeholder">
            <Sparkles size={22} aria-hidden="true" />
            <strong>Nothing needs attention right now</strong>
            <span>{facts > 0 ? "The AI checked your records and found no urgent items." : "There are no open items in your records at this time."}</span>
          </div>
        ) : (
          <div className="ai-advisor-grid">
            {items.map((item, index) => (
              <article key={item.id} className="ai-item">
                <div className="ai-item-top">
                  <div className="ai-item-title">
                    <span className="ai-rank">{index + 1}</span>
                    <span>{item.title}</span>
                  </div>
                  <span className="badge badge-blue">{ACTION_LABEL[item.action]}</span>
                </div>
                <p>{item.why}</p>
                <div className="ai-item-foot">
                  {item.patient_slug ? (
                    <Link className="ai-open" to={`/patients/${item.patient_slug}`}>
                      Open patient <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  ) : <span />}
                  <small>Based on {item.fact_ids.join(", ")}</small>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
