import { describe, expect, it } from "vitest"
import { checkPair } from "../clinical"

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
