import { supabase } from "../lib/supabase"

/** AI helpers. The server function picks what data each role may read. */
export type AiRole = "admin" | "dentist" | "hygienist" | "receptionist" | "patient"

export type AssistantActionResult = {
  type: string
  ok: boolean
  message: string
}

export type AssistantAnswer = {
  mode: "assistant"
  answer: string
  results?: AssistantActionResult[]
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
    "Set Gloves stock to 20",
    "Which stock items are at or below the reorder level?",
  ],
  dentist: [
    "Which accepted treatment plans are not scheduled yet?",
    "Book a 30 minute follow-up for Youssef Gaber tomorrow at 10:00",
    "Add a clinical note for Youssef Gaber: reviewed today, no new complaints",
    "Which lab orders are due soon?",
  ],
  hygienist: [
    "Which patients have allergies or alerts?",
    "Add a clinical note for Youssef Gaber: oral hygiene reviewed",
    "What were the latest clinical notes?",
    "Which lab orders are due soon?",
  ],
  receptionist: [
    "Book a 30 minute appointment for Youssef Gaber tomorrow at 10:00",
    "Which appointments are still waiting for a request review?",
    "Which invoices are overdue right now?",
    "Which stock items are low?",
  ],
  patient: [
    "When is my next appointment?",
    "What is my balance?",
    "What treatment plans are published for me?",
    "Request an appointment next Monday at 10:00",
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

export type ScanReadingResult = {
  mode: "read_scan"
  image_type: string
  extracted_text: string
  findings: string
  image_name?: string
  notice: string
}

export type PlanDraft = {
  title: string
  notes: string
  procedures: { name: string; tooth: string; fee: number }[]
}

export type PlanDraftResult = {
  mode: "draft_plan"
  plan: PlanDraft
  notice: string
}

/** Reads a patient's private image with AI vision. Dentist and hygienist only. */
export async function readScan(patientSlug: string, imageId: string): Promise<ScanReadingResult> {
  return supabase.invoke<ScanReadingResult>("ai-assistant", { mode: "read_scan", patient_slug: patientSlug, image_id: imageId })
}

/** Asks the AI for a treatment plan draft. Dentist only. Returns 0 fees to fill in. */
export async function draftPlan(patientSlug: string): Promise<PlanDraftResult> {
  return supabase.invoke<PlanDraftResult>("ai-assistant", { mode: "draft_plan", patient_slug: patientSlug })
}

/** Cleans an AI plan draft before it fills the form: drops blank rows, clamps fees, caps at 10 procedures. */
export function cleanPlanDraft(raw: unknown): PlanDraft {
  const empty: PlanDraft = { title: "AI draft treatment plan", notes: "", procedures: [] }
  if (!raw || typeof raw !== "object") return empty
  const record = raw as Record<string, unknown>
  const procedures: PlanDraft["procedures"] = []
  for (const item of Array.isArray(record.procedures) ? record.procedures : []) {
    if (!item || typeof item !== "object" || procedures.length >= 10) continue
    const row = item as Record<string, unknown>
    const name = String(row.name ?? "").trim().slice(0, 120)
    if (!name) continue
    const tooth = String(row.tooth ?? "").trim().slice(0, 40) || "To confirm"
    const feeNumber = Number(row.fee)
    const fee = Number.isFinite(feeNumber) && feeNumber > 0 ? Math.round(feeNumber * 100) / 100 : 0
    procedures.push({ name, tooth, fee })
  }
  return {
    title: String(record.title ?? "").trim().slice(0, 120) || empty.title,
    notes: String(record.notes ?? "").trim().slice(0, 1400),
    procedures,
  }
}
