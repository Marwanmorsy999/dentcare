import { supabase } from "../lib/supabase"

/** The two AI helpers. The server function picks what data each role may read. */
export type AiRole = "admin" | "dentist" | "hygienist" | "receptionist" | "patient"

export type AssistantAnswer = {
  mode: "assistant"
  answer: string
  used: string[]
  notice: string
}

export type AdvisorSuggestion = {
  id: string
  title: string
  why: string
  action: "review" | "schedule" | "recall" | "reminder" | "check_allergy" | "lab_followup"
  fact_ids: string[]
  patient_slug?: string
  patient_name?: string
}

export type AdvisorAnswer = {
  mode: "advisor"
  suggestions: AdvisorSuggestion[]
  facts: number
  notice: string
}

/** Starting questions per role. Each stays inside what that role may see. */
const QUESTIONS: Record<AiRole, string[]> = {
  admin: [
    "How many staff accounts exist for each role?",
    "Which invoices are overdue right now?",
    "Which stock items are at or below the reorder level?",
    "What changed in the audit log recently?",
  ],
  dentist: [
    "Which accepted treatment plans are not scheduled yet?",
    "Which of my patients have no visit in the last 12 months?",
    "Which patients have allergies or alerts I should check first?",
    "Which lab orders are due soon?",
  ],
  hygienist: [
    "Which patients have allergies or alerts?",
    "What were the latest clinical notes?",
    "Which patients have no visit in the last 12 months?",
    "Which lab orders are due soon?",
  ],
  receptionist: [
    "Who is booked in the next few days?",
    "Which appointments are still waiting for a request review?",
    "Which invoices are overdue right now?",
    "Which stock items are low?",
  ],
  patient: [
    "When is my next appointment?",
    "What is my balance?",
    "What treatment plans are published for me?",
    "Which payments did I make recently?",
  ],
}

export function suggestedQuestions(role: string | undefined): string[] {
  return QUESTIONS[(role ?? "patient") as AiRole] ?? QUESTIONS.patient
}

/** True only for roles the Doctor Advisor is meant for. */
export function canUseAdvisor(role: string | undefined): boolean {
  return role === "dentist"
}

/** Keeps only suggestions that cite a real database fact, and drops extras. */
export function filterSuggestions(
  raw: unknown,
  facts: { id: string; patient_slug?: string; patient_name?: string }[],
): AdvisorSuggestion[] {
  if (!Array.isArray(raw)) return []
  const allowed = new Map(facts.map((f) => [f.id, f]))
  const out: AdvisorSuggestion[] = []
  const actions = ["review", "schedule", "recall", "reminder", "check_allergy", "lab_followup"]
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const record = item as Record<string, unknown>
    const cited = (Array.isArray(record.fact_ids) ? record.fact_ids : [])
      .map(String)
      .filter((id) => allowed.has(id))
    if (cited.length === 0) continue
    const title = String(record.title ?? "").trim().slice(0, 140)
    const why = String(record.why ?? "").trim().slice(0, 420)
    if (!title || !why) continue
    const first = allowed.get(cited[0])!
    out.push({
      id: `S${out.length + 1}`,
      title,
      why,
      action: actions.includes(String(record.action)) ? (String(record.action) as AdvisorSuggestion["action"]) : "review",
      fact_ids: cited,
      patient_slug: first.patient_slug,
      patient_name: first.patient_name,
    })
    if (out.length >= 8) break
  }
  return out
}

export async function askAssistant(question: string): Promise<AssistantAnswer> {
  return supabase.invoke<AssistantAnswer>("ai-assistant", { mode: "assistant", question })
}

export async function fetchAdvisor(): Promise<AdvisorAnswer> {
  return supabase.invoke<AdvisorAnswer>("ai-assistant", { mode: "advisor" })
}
