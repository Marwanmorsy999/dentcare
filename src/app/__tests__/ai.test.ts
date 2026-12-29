import { describe, expect, it } from "vitest"
import { canUseAdvisor, filterSuggestions, suggestedQuestions } from "../ai"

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
})
