import { describe, expect, it } from "vitest"
import { PRESENTATION_ROLES, isPresentationEnabled } from "../demo"
import { landingPathFor } from "../session"

describe("presentation mode", () => {
  it("is on unless explicitly turned off", () => {
    expect(isPresentationEnabled(undefined)).toBe(true)
    expect(isPresentationEnabled("")).toBe(true)
    expect(isPresentationEnabled("true")).toBe(true)
    expect(isPresentationEnabled("off")).toBe(false)
    expect(isPresentationEnabled(" OFF ")).toBe(false)
  })
  it("offers one button per role and stores no credentials", () => {
    expect(PRESENTATION_ROLES.map((r) => r.role)).toEqual(["admin", "dentist", "receptionist", "patient"])
    expect(JSON.stringify(PRESENTATION_ROLES)).not.toMatch(/@|password/i)
  })
})

describe("landing path", () => {
  it("sends each role to its home screen", () => {
    expect(landingPathFor("Patient")).toBe("/my/appointments")
    expect(landingPathFor("admin")).toBe("/admin/users")
    expect(landingPathFor("dentist")).toBe("/dashboard")
    expect(landingPathFor("receptionist")).toBe("/dashboard")
  })
})
