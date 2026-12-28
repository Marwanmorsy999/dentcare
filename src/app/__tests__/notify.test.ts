import { describe, expect, it } from "vitest"
import { distanceKm, parsePoint } from "../notify"

describe("clinic distance", () => {
  it("reads coordinates and rejects nonsense", () => {
    expect(parsePoint("30.0444, 31.2357")).toEqual({ lat: 30.0444, lng: 31.2357 })
    expect(parsePoint("somewhere")).toBeNull()
    expect(parsePoint("200, 10")).toBeNull()
  })
  it("measures Cairo to Alexandria", () => {
    expect(distanceKm({ lat: 30.0444, lng: 31.2357 }, { lat: 31.2001, lng: 29.9187 })).toBeCloseTo(180, -1)
  })
})
