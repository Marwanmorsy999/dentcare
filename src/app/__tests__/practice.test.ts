import { beforeEach, describe, expect, it, vi } from "vitest"

const fake = vi.hoisted(() => ({
  saved: { clinicians: ["Dr Manual"] } as Record<string, any>,
  directory: [{ name: "Dr Directory" }] as { name: string }[],
  failSave: false,
}))

vi.mock("../../lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({ limit: async () => ({ data: [{ data: fake.saved }] }) }),
      upsert: async (row: any) => {
        if (fake.failSave) throw new Error("new row violates row-level security policy for table practice_settings")
        fake.saved = row.data
        return { data: [row.data] }
      },
    }),
    rpc: async () => fake.directory,
  },
}))

import { getPractice, mergeClinicians, refreshPractice, savePractice } from "../practice"

beforeEach(() => {
  fake.saved = { clinicians: ["Dr Manual"] }
  fake.directory = [{ name: "Dr Directory" }]
  fake.failSave = false
})

describe("clinician directory isolation", () => {
  it("merges directory and saved names without duplicates, any case", () => {
    expect(mergeClinicians(["Dr Sara", "dr sara"], ["Dr Ali", "DR SARA"])).toEqual(["Dr Sara", "Dr Ali"])
  })

  it("shows directory names but never writes them into practice_settings", async () => {
    await refreshPractice()
    expect(getPractice().clinicians).toEqual(["Dr Directory", "Dr Manual"])
    await savePractice(getPractice())
    expect(fake.saved.clinicians).toEqual(["Dr Manual"])
    await refreshPractice()
    expect(getPractice().clinicians).toEqual(["Dr Directory", "Dr Manual"])
  })

  it("dispatches a data-error event and rethrows when saving is blocked", async () => {
    fake.failSave = true
    const onError = vi.fn()
    window.addEventListener("dentcare-data-error", onError)
    await expect(savePractice(getPractice())).rejects.toThrow(/row-level security/)
    expect(onError).toHaveBeenCalledOnce()
    window.removeEventListener("dentcare-data-error", onError)
  })
})
