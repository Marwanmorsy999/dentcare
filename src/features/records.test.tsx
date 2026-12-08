import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { IcdPicker } from "./records"
import { TrendChart } from "../components/trend"
import type { IcdEntry } from "../app/icd"

function Harness() {
  const [value, setValue] = useState<IcdEntry | null>(null)
  return (
    <>
      <IcdPicker value={value} onChange={setValue} />
      <output data-testid="chosen">{value?.code ?? "none"}</output>
    </>
  )
}

describe("IcdPicker", () => {
  it("searches by everyday words and selects a coded diagnosis", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole("combobox"), "abscess")
    await user.click(await screen.findByRole("button", { name: /K04\.7/ }))
    expect(screen.getByTestId("chosen").textContent).toBe("K04.7")
    expect(screen.getByText(/Periapical abscess without sinus/)).toBeTruthy()
  })
  it("says so when nothing matches", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole("combobox"), "zzzzqq")
    expect(await screen.findByText(/No match/)).toBeTruthy()
  })
  it("lets the user change the choice", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole("combobox"), "K02.1")
    await user.click(await screen.findByRole("button", { name: /K02\.1/ }))
    await user.click(screen.getByRole("button", { name: "Change" }))
    expect(screen.getByRole("combobox")).toBeTruthy()
  })
})

describe("TrendChart", () => {
  it("describes the readings for screen readers", () => {
    render(<TrendChart title="Blood pressure" dates={["01 Dec", "05 Dec"]} series={[{ label: "Systolic", values: [120, 150], color: "red" }]} />)
    expect(screen.getByRole("img", { name: /Blood pressure: Systolic 150, 2 readings from 01 Dec to 05 Dec/ })).toBeTruthy()
  })
  it("draws nothing for a single reading", () => {
    const { container } = render(<TrendChart title="Pulse" dates={["01 Dec"]} series={[{ label: "Pulse", values: [70], color: "red" }]} />)
    expect(container.querySelector("svg")).toBeNull()
  })
})
