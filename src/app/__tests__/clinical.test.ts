import { describe, expect, it } from "vitest"
import {
  allergyConflicts,
  decodeFindings,
  decodeHistory,
  encodeFindings,
  encodeHistory,
  entryTime,
  formatAllergyLines,
  mergeTimeline,
  parseAllergyLines,
  toneForTag,
} from "../clinical"

describe("SOAP notes", () => {
  it("round-trips the three sections stored in findings", () => {
    const text = encodeFindings({
      subjective: "Pain on cold, lower right, 3 days",
      objective: "Deep caries 46, cold test positive, no swelling",
      assessment: "Reversible pulpitis 46",
      plan: "ignored here",
    })
    const back = decodeFindings(text)
    expect(back.legacy).toBeNull()
    expect(back.sections.subjective).toBe("Pain on cold, lower right, 3 days")
    expect(back.sections.objective).toContain("cold test positive")
    expect(back.sections.assessment).toBe("Reversible pulpitis 46")
  })

  it("omits empty sections", () => {
    const text = encodeFindings({ subjective: "", objective: "Healthy gingiva", assessment: "", plan: "" })
    expect(text).toBe("Objective:\nHealthy gingiva")
    expect(decodeFindings(text).sections.subjective).toBeUndefined()
  })

  it("leaves notes written before SOAP untouched", () => {
    const old = "Routine check. Mild plaque. Advised flossing."
    expect(decodeFindings(old)).toEqual({ sections: {}, legacy: old })
  })

  it("does not mistake a heading word in the middle of old text for a section", () => {
    const old = "Patient said:\nSubjective:\nsomething"
    expect(decodeFindings(old).legacy).toBe(old)
  })

  it("keeps multi-line section bodies intact", () => {
    const text = encodeFindings({ subjective: "line one\nline two", objective: "x", assessment: "", plan: "" })
    expect(decodeFindings(text).sections.subjective).toBe("line one\nline two")
  })
})

describe("note metadata", () => {
  it("maps a note type to a tone, defaulting to blue", () => {
    expect(toneForTag("Emergency")).toBe("red")
    expect(toneForTag("Something else")).toBe("blue")
  })
  it("formats the entry time and survives bad input", () => {
    expect(entryTime(undefined)).toBe("")
    expect(entryTime("not a date")).toBe("")
    expect(entryTime(new Date(2026, 11, 7, 9, 5).toISOString())).toBe("09:05")
  })
})

describe("medical history", () => {
  it("round-trips conditions and medicines", () => {
    const text = encodeHistory({ conditions: "Type 2 diabetes", medicines: "Metformin 500 mg" })
    expect(decodeHistory(text)).toEqual({ conditions: "Type 2 diabetes", medicines: "Metformin 500 mg" })
  })
  it("treats unmarked text as conditions", () => {
    expect(decodeHistory("Asthma")).toEqual({ conditions: "Asthma", medicines: "" })
  })
  it("handles medicines with no conditions", () => {
    expect(decodeHistory(encodeHistory({ conditions: "", medicines: "Warfarin" }))).toEqual({
      conditions: "",
      medicines: "Warfarin",
    })
  })
})

describe("drug–allergy check", () => {
  const penicillin = [{ agent: "Penicillin", reaction: "Rash" }]
  it("flags a direct match", () => {
    expect(allergyConflicts("Penicillin V", penicillin)).toHaveLength(1)
  })
  it("flags a cross-reaction within the family", () => {
    const hit = allergyConflicts("Augmentin 625", penicillin)
    expect(hit).toHaveLength(1)
    expect(hit[0].reason).toMatch(/penicillin-type/)
  })
  it("flags NSAIDs for an aspirin allergy", () => {
    expect(allergyConflicts("Ibuprofen 400 mg", [{ agent: "Aspirin", reaction: "Asthma" }])).toHaveLength(1)
  })
  it("does not flag an unrelated drug", () => {
    expect(allergyConflicts("Paracetamol", penicillin)).toHaveLength(0)
    expect(allergyConflicts("Metronidazole", penicillin)).toHaveLength(0)
  })
  it("is case- and spacing-insensitive and ignores blanks", () => {
    expect(allergyConflicts("  AMOXICILLIN ", penicillin)).toHaveLength(1)
    expect(allergyConflicts("", penicillin)).toHaveLength(0)
    expect(allergyConflicts("Amoxicillin", [{ agent: "", reaction: "" }])).toHaveLength(0)
  })
  it("returns one conflict per matching allergy", () => {
    const both = [...penicillin, { agent: "Ibuprofen", reaction: "Hives" }]
    expect(allergyConflicts("Amoxicillin", both)).toHaveLength(1)
    expect(allergyConflicts("Ibuprofen", both)).toHaveLength(1)
  })
})

describe("timeline", () => {
  const e = (id: string, at: string) => ({ id, kind: "note" as const, at, title: id, detail: "" })
  it("sorts newest first and caps the length", () => {
    const out = mergeTimeline([e("a", "2026-01-01"), e("c", "2026-03-01"), e("b", "2026-02-01")], 2)
    expect(out.map((x) => x.id)).toEqual(["c", "b"])
  })
  it("puts undated events last instead of dropping them", () => {
    const out = mergeTimeline([e("x", "garbage"), e("a", "2026-01-01")])
    expect(out.map((x) => x.id)).toEqual(["a", "x"])
  })
})

describe("allergy lines", () => {
  it("parses one allergy per line with several separators", () => {
    expect(parseAllergyLines("Penicillin — rash\nIbuprofen: hives\nLatex - swelling\n\n")).toEqual([
      { agent: "Penicillin", reaction: "rash" },
      { agent: "Ibuprofen", reaction: "hives" },
      { agent: "Latex", reaction: "swelling" },
    ])
  })
  it("keeps hyphenated drug names whole and fills a missing reaction", () => {
    expect(parseAllergyLines("Co-amoxiclav")).toEqual([{ agent: "Co-amoxiclav", reaction: "Reaction not recorded" }])
  })
  it("round-trips through formatAllergyLines", () => {
    const list = [{ agent: "Aspirin", reaction: "asthma" }]
    expect(parseAllergyLines(formatAllergyLines(list))).toEqual(list)
  })
})
