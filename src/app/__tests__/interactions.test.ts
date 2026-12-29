import { describe, expect, it } from "vitest"
import { checkPair } from "../clinical"
import { patientSafetyAlerts } from "../../features/interactions"

describe("checkPair", () => {
  it("blocks in either order", () => {
    expect(checkPair("warfarin", "ibuprofen")[0].level).toBe("block")
    expect(checkPair("ibuprofen", "warfarin")[0].level).toBe("block")
  })
  it("warns for two different NSAIDs only", () => {
    expect(checkPair("ibuprofen", "diclofenac")[0].level).toBe("warn")
    expect(checkPair("ibuprofen", "ibuprofen")).toEqual([])
  })
})

describe("patientSafetyAlerts", () => {
  const patient = {
    name: "Sara",
    allergies: [{ agent: "Penicillin", reaction: "rash" }],
    medicalHistory: "Hypertension\n\nCurrent medicines:\nWarfarin",
  }
  it("blocks recorded allergy conflicts and names the patient", () => {
    const hits = patientSafetyAlerts("Amoxicillin 500 mg", patient)
    expect(hits[0].level).toBe("block")
    expect(hits[0].message).toContain("Sara")
    expect(hits[0].message).toContain("rash")
  })
  it("checks the first medicine against recorded current medicines", () => {
    const hits = patientSafetyAlerts("Ibuprofen 400 mg", patient)
    expect(hits.some((a) => a.level === "block" && /warfarin/i.test(a.message))).toBe(true)
  })
  it("stays quiet for short or unrelated medicines", () => {
    expect(patientSafetyAlerts("ab", patient)).toEqual([])
    expect(patientSafetyAlerts("Paracetamol 500 mg", patient)).toEqual([])
  })
})
