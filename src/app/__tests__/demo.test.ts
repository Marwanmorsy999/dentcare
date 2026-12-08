import { describe, expect, it } from "vitest"
import { PRODUCTION_PROJECT_REF, parseDemoAccounts } from "../demo"
import { landingPathFor } from "../session"

const accounts = JSON.stringify([
  { label: "Dentist", role: "dentist", email: "Dentist@Demo.test", password: "x1" },
  { label: "Admin", role: "admin", email: "admin@demo.test", password: "x2" },
])
const demoUrl = "https://demoprojectref.supabase.co"

describe("presentation mode", () => {
  it("is off unless the flag is exactly true", () => {
    expect(parseDemoAccounts({ accounts, supabaseUrl: demoUrl })).toEqual([])
    expect(parseDemoAccounts({ flag: "1", accounts, supabaseUrl: demoUrl })).toEqual([])
    expect(parseDemoAccounts({ flag: "false", accounts, supabaseUrl: demoUrl })).toEqual([])
  })
  it("turns on with the flag, a demo database and accounts", () => {
    const list = parseDemoAccounts({ flag: "true", accounts, supabaseUrl: demoUrl })
    expect(list).toHaveLength(2)
    expect(list[0].email).toBe("dentist@demo.test")
  })
  it("refuses to turn on against the real clinic project", () => {
    const prod = `https://${PRODUCTION_PROJECT_REF}.supabase.co`
    expect(parseDemoAccounts({ flag: "true", accounts, supabaseUrl: prod })).toEqual([])
    expect(parseDemoAccounts({ flag: "true", accounts, supabaseUrl: prod.toUpperCase() })).toEqual([])
  })
  it("ignores broken or incomplete account lists", () => {
    expect(parseDemoAccounts({ flag: "true", accounts: "not json", supabaseUrl: demoUrl })).toEqual([])
    expect(parseDemoAccounts({ flag: "true", accounts: '{"a":1}', supabaseUrl: demoUrl })).toEqual([])
    expect(parseDemoAccounts({ flag: "true", accounts: '[{"email":"a@b.c"},{"password":"p"}]', supabaseUrl: demoUrl })).toEqual([])
    expect(parseDemoAccounts({ flag: "true", supabaseUrl: demoUrl })).toEqual([])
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
