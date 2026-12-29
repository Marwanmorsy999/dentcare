import { describe, expect, it } from "vitest"
import { isEmailNotConfirmedError } from "../session"

describe("email confirmation error detection", () => {
  it("recognises Supabase's unconfirmed-email message in any case", () => {
    expect(isEmailNotConfirmedError("Email not confirmed")).toBe(true)
    expect(isEmailNotConfirmedError("EMAIL NOT CONFIRMED")).toBe(true)
    expect(isEmailNotConfirmedError("Invalid login credentials")).toBe(false)
    expect(isEmailNotConfirmedError("")).toBe(false)
  })
})
