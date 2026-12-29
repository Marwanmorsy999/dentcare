import { describe, expect, it } from "vitest"
import { filterDrugs, type DrugRow } from "../drugs"

const row = (name: string, drug_class: string, used_for = "", brand_list = ""): DrugRow => ({
  name, drug_class, used_for, caution: "", brand_list, interactions: "", dosage: "", source: "test",
})

describe("filterDrugs", () => {
  const drugs = [
    row("amoxicillin", "Penicillin antibiotic", "Dental infections", "Amoxil, Mox"),
    row("ibuprofen", "NSAID", "Pain and swelling", "Brufen, Advil"),
    row("paracetamol", "Analgesic", "Dental pain", "Panadol, Adol"),
  ]

  it("returns everything for an empty query", () => {
    expect(filterDrugs(drugs, "  ")).toHaveLength(3)
  })

  it("finds a drug by generic name, brand, class or use", () => {
    expect(filterDrugs(drugs, "amox").map((d) => d.name)).toEqual(["amoxicillin"])
    expect(filterDrugs(drugs, "brufen").map((d) => d.name)).toEqual(["ibuprofen"])
    expect(filterDrugs(drugs, "nsaid").map((d) => d.name)).toEqual(["ibuprofen"])
    expect(filterDrugs(drugs, "dental pain").map((d) => d.name)).toEqual(["paracetamol"])
  })

  it("puts exact and prefix name matches first", () => {
    const more = [row("moxifloxacin", "Quinolone"), row("amoxicillin", "Penicillin"), row("amoxil", "Brand name")]
    expect(filterDrugs(more, "amox")[0].name).toBe("amoxicillin")
  })

  it("returns nothing when no drug matches", () => {
    expect(filterDrugs(drugs, "zzzz")).toEqual([])
  })
})
