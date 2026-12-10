import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Outlet, Route, Routes } from "react-router"
import { describe, expect, it, vi } from "vitest"
import { todayISO } from "../app/clock"

const db = vi.hoisted(() => ({ rows: [] as Record<string, any>[] }))

vi.mock("../lib/supabase", () => ({
  isSupabaseConfigured: true,
  fetchAll: async (table: string) => (table === "appointments" ? db.rows.slice() : []),
  supabase: {
    from: () => ({
      update: (patch: Record<string, any>) => ({
        eq: async (_column: string, id: string) => {
          const i = db.rows.findIndex((r) => r.id === id)
          db.rows[i] = { ...db.rows[i], ...patch, arrived_at: patch.status === "Arrived" ? new Date().toISOString() : db.rows[i].arrived_at }
          return { data: [db.rows[i]] }
        },
      }),
    }),
    rpc: async () => [],
  },
}))

import { refreshAppointments } from "../app/appointments"
import { FrontDesk } from "./frontdesk"

const row = (o: Record<string, any>) => ({
  patient_slug: "ahmed-ali", patient_name: "Ahmed Ali", clinician: "Dr A", date: todayISO(), time: "09:00", duration: 30,
  reason: "Examination", status: "Scheduled", location: "Surgery 1", source: "staff", created_at: "2026-12-01T00:00:00Z", ...o,
})

function screenFor(role: string) {
  return render(
    <MemoryRouter initialEntries={["/front-desk"]}>
      <Routes>
        <Route element={<Outlet context={{ role, name: "Test" }} />}>
          <Route path="/front-desk" element={<FrontDesk />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe("Front desk", () => {
  it("shows each doctor's day and walks a patient from booked to checked in to the chair to finished", async () => {
    db.rows = [row({ id: "a1" }), row({ id: "a2", clinician: "Dr B", patient_name: "Sara Hassan", patient_slug: null, time: "10:00", location: "Surgery 2" })]
    await refreshAppointments()
    const user = userEvent.setup()
    screenFor("receptionist")

    expect(screen.getByRole("heading", { name: "Dr A" })).toBeTruthy()
    expect(screen.getByRole("heading", { name: "Dr B" })).toBeTruthy()
    expect(screen.getByText("Nobody is waiting.")).toBeTruthy()

    await user.click(screen.getAllByRole("button", { name: "Check in" })[0])
    const waiting = (await screen.findByRole("heading", { name: "Waiting room" })).closest("section, div, article") as HTMLElement
    expect(await screen.findByText("for Dr A")).toBeTruthy()
    expect(waiting).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Start" }))
    expect(await screen.findByRole("button", { name: "Finish" })).toBeTruthy()
    expect(screen.getByText("Nobody is waiting.")).toBeTruthy()

    await user.click(screen.getByRole("button", { name: "Finish" }))
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull()
  })

  it("lets staff filter to one doctor", async () => {
    db.rows = [row({ id: "b1" }), row({ id: "b2", clinician: "Dr B", patient_name: "Sara Hassan", patient_slug: null, time: "10:00", location: "Surgery 2" })]
    await refreshAppointments()
    const user = userEvent.setup()
    screenFor("dentist")
    await user.selectOptions(screen.getByRole("combobox"), "Dr B")
    expect(screen.queryByRole("heading", { name: "Dr A" })).toBeNull()
    expect(screen.getByRole("heading", { name: "Dr B" })).toBeTruthy()
  })
})
