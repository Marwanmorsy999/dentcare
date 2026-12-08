import { describe, expect, it } from "vitest"
import {
  CORRECTION_TAG,
  checkAbbreviations,
  takesAnticoagulant,
  allergyConflicts,
  bpCategory,
  checkVitals,
  correctionMap,
  doseAlerts,
  duplicateAlerts,
  interactionAlerts,
  parseDoseMg,
  readNumber,
  timesPerDay,
  vitalsSummary,
  COMMON_ORDERS,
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

describe("corrections", () => {
  it("maps each corrected note to the note that replaces it", () => {
    const notes = [
      { key: "a", amendsId: null },
      { key: "b", amendsId: "a" },
    ]
    const map = correctionMap(notes)
    expect(map.get("a")?.key).toBe("b")
    expect(map.has("b")).toBe(false)
    expect(CORRECTION_TAG).toBe("Correction")
  })
})

describe("vitals validation", () => {
  const errors = (v: Parameters<typeof checkVitals>[0], prev?: Parameters<typeof checkVitals>[1]) =>
    checkVitals(v, prev).filter((i) => i.level === "error").map((i) => i.message)
  const warnings = (v: Parameters<typeof checkVitals>[0], prev?: Parameters<typeof checkVitals>[1]) =>
    checkVitals(v, prev).filter((i) => i.level === "warning").map((i) => i.message)

  it("accepts a normal reading with no issues", () => {
    expect(checkVitals({ systolic: 120, diastolic: 80, pulse: 72 })).toEqual([])
  })
  it("rejects an empty form", () => {
    expect(errors({})).toHaveLength(1)
  })
  it("rejects out-of-range values", () => {
    expect(errors({ pulse: 400 })[0]).toMatch(/Pulse/)
    expect(errors({ temperatureC: 3.7 })[0]).toMatch(/Temperature/)
    expect(errors({ spo2: 101 })[0]).toMatch(/Oxygen/)
  })
  it("rejects unreadable numbers", () => {
    expect(errors({ pulse: readNumber("abc") })[0]).toMatch(/number/)
    expect(readNumber("  ")).toBeUndefined()
    expect(readNumber("72")).toBe(72)
  })
  it("requires both BP numbers and the right order", () => {
    expect(errors({ systolic: 120 })[0]).toMatch(/both/)
    expect(errors({ systolic: 80, diastolic: 120 })[0]).toMatch(/swapped/)
  })
  it("warns about raised and severely raised pressure", () => {
    expect(warnings({ systolic: 150, diastolic: 95 })[0]).toMatch(/raised/)
    expect(warnings({ systolic: 190, diastolic: 115 })[0]).toMatch(/before treatment/)
  })
  it("classifies the lecture example 170/100 as raised", () => {
    expect(bpCategory(170, 100).label).toBe("Raised")
  })
  it("warns on a large change since the last reading", () => {
    expect(warnings({ systolic: 200, diastolic: 100 }, { systolic: 120 }).join(" ")).toMatch(/changed by 80/)
    expect(warnings({ weightKg: 90 }, { weightKg: 70 })[0]).toMatch(/20 kg/)
  })
  it("summarises a reading", () => {
    expect(vitalsSummary({ systolic: 120, diastolic: 80, pulse: 70, weightKg: 68.5 })).toBe("BP 120/80 mmHg · pulse 70 · 68.5 kg")
  })
})

describe("dose parsing", () => {
  it("reads mg, g and mcg", () => {
    expect(parseDoseMg("500 mg")).toBe(500)
    expect(parseDoseMg("1 g")).toBe(1000)
    expect(parseDoseMg("1.5g")).toBe(1500)
    expect(parseDoseMg("two tablets")).toBeNull()
  })
  it("reads dose frequency", () => {
    expect(timesPerDay("Once daily")).toBe(1)
    expect(timesPerDay("Twice daily")).toBe(2)
    expect(timesPerDay("Three times daily")).toBe(3)
    expect(timesPerDay("Four times daily")).toBe(4)
    expect(timesPerDay("every 8 hours")).toBe(3)
    expect(timesPerDay("2 x daily")).toBe(2)
    expect(timesPerDay("As required")).toBeNull()
  })
})

describe("dose checks", () => {
  it("passes a normal dose", () => {
    expect(doseAlerts("Amoxicillin", "500 mg", "Three times daily", 35)).toEqual([])
  })
  it("warns above the single-dose maximum and blocks at double", () => {
    expect(doseAlerts("Ibuprofen", "1000 mg", "Once daily", 35)[0].level).toBe("warn")
    expect(doseAlerts("Paracetamol", "5000 mg", "Once daily", 35)[0].level).toBe("block")
  })
  it("catches a daily total over the maximum", () => {
    const alerts = doseAlerts("Paracetamol", "1000 mg", "every 4 hours", 35)
    expect(alerts.some((a) => /6000 mg/.test(a.message))).toBe(true)
  })
  it("does not apply adult limits to a child", () => {
    const alerts = doseAlerts("Ibuprofen", "400 mg", "Three times daily", 8)
    expect(alerts).toHaveLength(1)
    expect(alerts[0].kind).toBe("child")
  })
  it("ignores unknown drugs, combinations and unreadable doses", () => {
    expect(doseAlerts("Chlorhexidine", "99999 mg", "Once daily", 35)).toEqual([])
    expect(doseAlerts("Paracetamol + codeine", "5000 mg", "Once daily", 35)).toEqual([])
    expect(doseAlerts("Paracetamol", "two tablets", "Once daily", 35)).toEqual([])
  })
  it("every pre-built order passes its own checks", () => {
    for (const order of COMMON_ORDERS) {
      expect(doseAlerts(order.medication, order.dosage, order.frequency, 35), order.label).toEqual([])
    }
  })
})

describe("interaction checks", () => {
  it("blocks an NSAID for a patient on warfarin", () => {
    const a = interactionAlerts("Ibuprofen", "Warfarin 5 mg")
    expect(a[0].level).toBe("block")
  })
  it("only warns for an NSAID with aspirin", () => {
    expect(interactionAlerts("Diclofenac", "Aspirin 75 mg")[0].level).toBe("warn")
  })
  it("blocks metronidazole with warfarin and an opioid with diazepam", () => {
    expect(interactionAlerts("Metronidazole", "warfarin")[0].level).toBe("block")
    expect(interactionAlerts("Tramadol", "Diazepam")[0].level).toBe("block")
  })
  it("warns for an NSAID with a blood-pressure tablet", () => {
    expect(interactionAlerts("Ibuprofen", "Lisinopril 10 mg")[0].level).toBe("warn")
  })
  it("never flags a drug against itself, or an unrelated drug", () => {
    expect(interactionAlerts("Aspirin", "aspirin 75 mg")).toEqual([])
    expect(interactionAlerts("Amoxicillin", "Metformin")).toEqual([])
    expect(interactionAlerts("Ibuprofen", "")).toEqual([])
  })
})

describe("duplicate prescriptions", () => {
  const now = Date.parse("2026-12-07")
  it("flags the same drug within 14 days", () => {
    expect(duplicateAlerts("Amoxicillin 500", [{ medication: "Amoxicillin", date: "01 Dec 2026" }], now)).toHaveLength(1)
  })
  it("ignores older prescriptions and other drugs", () => {
    expect(duplicateAlerts("Amoxicillin", [{ medication: "Amoxicillin", date: "01 Oct 2026" }], now)).toEqual([])
    expect(duplicateAlerts("Amoxicillin", [{ medication: "Ibuprofen", date: "05 Dec 2026" }], now)).toEqual([])
  })
})

describe("abbreviation check", () => {
  const terms = (t: string) => checkAbbreviations(t).map((i) => i.term)
  it("flags dangerous abbreviations", () => {
    expect(terms("Insulin 10 U daily")).toContain("U")
    expect(terms("Take QD")).toContain("QD")
    expect(terms("MS 5 mg")).toContain("MS / MSO4")
  })
  it("flags a trailing zero and a missing leading zero", () => {
    expect(terms("Give 5.0 mg")).toContain("trailing zero")
    expect(terms("Give .5 mg")).toContain("missing leading zero")
  })
  it("leaves clean text and normal decimals alone", () => {
    expect(terms("Amoxicillin 500 mg three times daily, 0.5 ml LA, RCT 46")).toEqual([])
    expect(terms("Units of care: 10 units")).toEqual([])
    expect(terms("Take 2.5 mg")).toEqual([])
  })
})

describe("anticoagulant detection", () => {
  it("finds a blood thinner in the medicines text", () => {
    expect(takesAnticoagulant("Warfarin 5 mg nocte")).toBe("warfarin")
    expect(takesAnticoagulant("Metformin")).toBeNull()
    expect(takesAnticoagulant("")).toBeNull()
  })
})
