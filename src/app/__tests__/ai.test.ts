import { describe, expect, it } from "vitest"
import { canUseAdvisor, cleanPlanDraft, filterSuggestions, suggestedQuestions } from "../ai"

describe("AI access helpers", () => {
  it("gives every role its own starting questions", () => {
    for (const role of ["admin", "dentist", "hygienist", "receptionist", "patient"]) {
      expect(suggestedQuestions(role).length).toBeGreaterThan(0)
    }
    expect(suggestedQuestions("receptionist").join(" ").toLowerCase()).not.toContain("clinical note")
    expect(suggestedQuestions("unknown")).toEqual(suggestedQuestions("patient"))
  })

  it("opens the Doctor Advisor only to dentists", () => {
    expect(canUseAdvisor("dentist")).toBe(true)
    expect(canUseAdvisor("admin")).toBe(false)
    expect(canUseAdvisor("hygienist")).toBe(false)
    expect(canUseAdvisor("receptionist")).toBe(false)
    expect(canUseAdvisor("patient")).toBe(false)
    expect(canUseAdvisor(undefined)).toBe(false)
  })

  it("drops advisor suggestions that cite no real fact", () => {
    const facts = [{ id: "F1", patient_slug: "sara-ahmed", patient_name: "Sara Ahmed" }]
    const result = filterSuggestions([
      { fact_ids: ["F1"], title: "Call Sara", why: "Plan accepted, no visit booked.", action: "schedule" },
      { fact_ids: ["F99"], title: "Invented", why: "No such fact.", action: "review" },
      { fact_ids: [], title: "Empty", why: "Nothing cited.", action: "review" },
      { fact_ids: ["F1"], title: "", why: "No title.", action: "review" },
      { fact_ids: ["F1"], title: "Odd action", why: "Falls back to review.", action: "drop_table" },
    ], facts)
    expect(result).toHaveLength(2)
    expect(result[0]).toMatchObject({ title: "Call Sara", patient_slug: "sara-ahmed", action: "schedule" })
    expect(result[1].action).toBe("review")
  })

  it("caps the advisor list at 8 and survives junk input", () => {
    const facts = [{ id: "F1" }]
    const many = Array.from({ length: 20 }, (_, i) => ({ fact_ids: ["F1"], title: `Item ${i}`, why: "Why.", action: "review" }))
    expect(filterSuggestions(many, facts)).toHaveLength(8)
    expect(filterSuggestions("not an array", facts)).toEqual([])
    expect(filterSuggestions(null, facts)).toEqual([])
  })

  it("cleans an AI treatment plan draft", () => {
    const draft = cleanPlanDraft({
      title: "  Restorative care  ",
      notes: "Review tooth 16.",
      procedures: [
        { name: "Composite filling", tooth: "16", fee: 0 },
        { name: "", tooth: "17", fee: 100 },
        { name: "Extraction", tooth: "", fee: -50 },
        { name: "Crown", tooth: "36", fee: "1200.555" },
      ],
    })
    expect(draft.title).toBe("Restorative care")
    expect(draft.procedures).toEqual([
      { name: "Composite filling", tooth: "16", fee: 0 },
      { name: "Extraction", tooth: "To confirm", fee: 0 },
      { name: "Crown", tooth: "36", fee: 1200.56 },
    ])
  })

  it("caps AI plan procedures at 10 and handles junk", () => {
    const many = Array.from({ length: 25 }, (_, i) => ({ name: `Item ${i}`, tooth: "1", fee: 0 }))
    expect(cleanPlanDraft({ title: "", notes: "", procedures: many }).procedures).toHaveLength(10)
    expect(cleanPlanDraft(null)).toEqual({ title: "AI draft treatment plan", notes: "", procedures: [] })
    expect(cleanPlanDraft({ procedures: "nope" }).procedures).toEqual([])
  })
})
