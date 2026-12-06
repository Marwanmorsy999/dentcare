import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { NoteEntry } from "./clinical"
import { encodeFindings } from "../app/clinical"

const base = { key: "n1", date: "07 Dec 2026", time: "09:05", clinician: "Dr Tarek", title: "Toothache", tag: "Emergency", plan: "" }

describe("NoteEntry", () => {
  it("shows SOAP sections, the author and the time", () => {
    const findings = encodeFindings({
      subjective: "Pain on biting",
      objective: "Cracked cusp 36",
      assessment: "Cracked tooth syndrome",
      plan: "",
    })
    render(<NoteEntry note={{ ...base, findings, plan: "Cuspal coverage crown" }} />)
    expect(screen.getByText("Pain on biting")).toBeTruthy()
    expect(screen.getByText("Cracked tooth syndrome")).toBeTruthy()
    expect(screen.getByText("Cuspal coverage crown")).toBeTruthy()
    expect(screen.getByText(/09:05/)).toBeTruthy()
    expect(screen.getByText("Signed Dr Tarek")).toBeTruthy()
  })

  it("still shows a note written before SOAP existed", () => {
    render(<NoteEntry note={{ ...base, time: "", findings: "Routine check, mild plaque.", plan: "No plan recorded." }} />)
    expect(screen.getByText("Routine check, mild plaque.")).toBeTruthy()
    expect(screen.queryByText("Plan")).toBeNull()
  })
})
