import { describe, expect, it } from "vitest"
import { ICD_CODES, TEETH, findIcd, isValidSite, searchIcd } from "../icd"
import { DRUG_INFO, drugInfo, searchDrugs } from "../reference"
import { COMMON_ORDERS } from "../clinical"

describe("ICD search", () => {
  it("finds by code and by everyday words", () => {
    expect(searchIcd("K02.1")[0].code).toBe("K02.1")
    expect(searchIcd("cavity")[0].code.startsWith("K02")).toBe(true)
    expect(searchIcd("abscess").some((e) => e.code === "K04.7")).toBe(true)
    expect(searchIcd("wisdom")[0].code).toBe("K01.1")
  })
  it("matches a code prefix", () => {
    expect(searchIcd("K05").every((e) => e.code.startsWith("K05"))).toBe(true)
  })
  it("returns a starter list for an empty query and nothing for nonsense", () => {
    expect(searchIcd("")).toHaveLength(8)
    expect(searchIcd("zzzzqqq")).toEqual([])
  })
  it("has unique, well-formed codes", () => {
    const codes = ICD_CODES.map((e) => e.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const c of codes) expect(c).toMatch(/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/)
    expect(findIcd("K04.7")?.label).toMatch(/abscess/i)
  })
})

describe("tooth sites", () => {
  it("uses FDI numbering", () => {
    expect(TEETH).toContain("46")
    expect(TEETH).toContain("85")
    expect(TEETH).not.toContain("49")
    expect(TEETH).not.toContain("19")
    expect(TEETH).toHaveLength(52)
  })
  it("accepts whole-mouth scopes", () => {
    expect(isValidSite("Full mouth")).toBe(true)
    expect(isValidSite("99")).toBe(false)
  })
})

describe("drug reference", () => {
  it("finds a drug by generic or brand name", () => {
    expect(drugInfo("Brufen 400")?.title).toBe("Ibuprofen")
    expect(drugInfo("Panadol Extra")?.title).toBe("Paracetamol")
  })
  it("returns nothing for unknown or too-short text", () => {
    expect(drugInfo("zz")).toBeUndefined()
    expect(drugInfo("Mystery drug")).toBeUndefined()
  })
  it("covers every pre-built order", () => {
    for (const o of COMMON_ORDERS) expect(drugInfo(o.medication), o.label).toBeDefined()
  })
  it("has complete entries", () => {
    for (const d of DRUG_INFO) for (const v of [d.usual, d.avoid, d.cautions, d.title, d.group]) expect(v.length).toBeGreaterThan(5)
  })
  it("covers the dental medicines from the drugs table", () => {
    for (const name of ["azithromycin", "aspirin", "lidocaine", "articaine", "warfarin", "fluconazole", "nystatin"])
      expect(drugInfo(name), name).toBeDefined()
  })
})

describe("searchDrugs", () => {
  it("returns a starter list for an empty query and nothing for nonsense", () => {
    expect(searchDrugs("")).toHaveLength(8)
    expect(searchDrugs("   ")).toHaveLength(8)
    expect(searchDrugs("zzzzqqq")).toEqual([])
  })
  it("matches generics, brands, groups and cautions in a stable order", () => {
    expect(searchDrugs("WARFARIN")[0].title).toBe("Warfarin")
    expect(searchDrugs("zithromax")[0].title).toBe("Azithromycin")
    expect(searchDrugs("local anaesthetic").map((d) => d.title)).toEqual(["Lidocaine", "Articaine"])
    expect(searchDrugs("stain")[0].title).toBe("Chlorhexidine mouthwash")
    expect(searchDrugs("warfarin").map((d) => d.title)).toEqual(searchDrugs("warfarin").map((d) => d.title))
  })
})
