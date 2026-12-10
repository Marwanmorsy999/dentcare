import { describe, expect, it } from "vitest"
import { friendlyScheduleError, isLive, waitingMinutes, type Appointment } from "../appointments"
import { boardByClinician, nextSteps, recallDue, telLink, waitingRoom, whatsappLink } from "../frontdesk"
import { outstandingByPatient, type Invoice, type Payment } from "../billing"
import { mergeClinicians } from "../practice"
import { paginate } from "../../lib/supabase"
import { matchPatients, type Patient } from "../patients"
import { filterNotes } from "../clinical"

let n = 0
const appt = (o: Partial<Appointment> = {}): Appointment => ({
  id: `a${++n}`, patientName: "Ahmed Ali", patientSlug: "ahmed-ali", clinician: "Dr A", date: "2026-12-10", time: "09:00",
  duration: 30, reason: "Exam", status: "Scheduled", ...o,
})

describe("front-desk flow", () => {
  it("moves a visit from booked to checked in to the chair to finished", () => {
    expect(nextSteps("Scheduled").map((s) => s.to)).toEqual(["Arrived", "No-show"])
    expect(nextSteps("Confirmed")[0].label).toBe("Check in")
    expect(nextSteps("Arrived")).toEqual([{ to: "In chair", label: "Start" }])
    expect(nextSteps("In chair")).toEqual([{ to: "Completed", label: "Finish" }])
    expect(nextSteps("Completed")).toEqual([])
    expect(nextSteps("Cancelled")).toEqual([])
  })
  it("treats checked-in and in-chair patients as still holding the slot", () => {
    expect(isLive(appt({ status: "Arrived" }))).toBe(true)
    expect(isLive(appt({ status: "In chair" }))).toBe(true)
    expect(isLive(appt({ status: "Completed" }))).toBe(false)
  })
  it("counts waiting minutes only for checked-in patients", () => {
    const now = Date.parse("2026-12-10T10:00:00Z")
    expect(waitingMinutes(appt({ status: "Arrived", arrivedAt: "2026-12-10T09:42:30Z" }), now)).toBe(17)
    expect(waitingMinutes(appt({ status: "In chair", arrivedAt: "2026-12-10T09:42:30Z" }), now)).toBe(0)
    expect(waitingMinutes(appt({ status: "Arrived" }), now)).toBe(0)
  })
})

describe("board and waiting room", () => {
  const list = [
    appt({ clinician: "Dr A", time: "10:00" }),
    appt({ clinician: "dr a", time: "09:00" }),
    appt({ clinician: "Dr B", time: "09:30" }),
    appt({ clinician: "Dr C", status: "Cancelled" }),
    appt({ clinician: "Dr B", date: "2026-12-11" }),
    appt({ clinician: "Dr A", status: "Requested" }),
  ]
  it("makes one column per doctor, busiest first, sorted by time, same doctor in any case", () => {
    const cols = boardByClinician(list, "2026-12-10", ["Dr A", "Dr B", "Dr D"])
    expect(cols.map((c) => c.clinician)).toEqual(["Dr A", "Dr B", "Dr D"])
    expect(cols[0].appointments.map((a) => a.time)).toEqual(["09:00", "10:00"])
    expect(cols[2].appointments).toEqual([])
  })
  it("adds a doctor who has a booking but is not on the roster, and hides cancelled or requested visits", () => {
    const cols = boardByClinician([...list, appt({ clinician: "Dr Z" })], "2026-12-10", ["Dr A"])
    expect(cols.map((c) => c.clinician)).toContain("Dr Z")
    expect(cols.map((c) => c.clinician)).not.toContain("Dr C")
    expect(cols.flatMap((c) => c.appointments).some((a) => a.status === "Requested")).toBe(false)
  })
  it("lists the waiting room longest wait first", () => {
    const room = waitingRoom([
      appt({ status: "Arrived", arrivedAt: "2026-12-10T09:30:00Z", patientName: "Late" }),
      appt({ status: "Arrived", arrivedAt: "2026-12-10T09:10:00Z", patientName: "Early" }),
      appt({ status: "Scheduled" }),
    ], "2026-12-10")
    expect(room.map((a) => a.patientName)).toEqual(["Early", "Late"])
  })
})

describe("recall", () => {
  const now = new Date("2026-12-10T00:00:00Z")
  const p = (slug: string, lastVisit: string, status = "Active") => ({ slug, name: slug, status, lastVisit })
  it("lists active patients unseen for six months with nothing booked, longest first", () => {
    const patients = [p("old", "01 Jan 2026"), p("older", "01 Jan 2025"), p("recent", "01 Nov 2026"), p("inactive", "01 Jan 2025", "Inactive"), p("never", "Not recorded"), p("booked", "01 Jan 2025")]
    const booked = appt({ patientSlug: "booked", patientName: "booked", date: "2027-01-05" })
    expect(recallDue(patients, [booked], now).map((x) => x.slug)).toEqual(["older", "old"])
  })
})

describe("contact links", () => {
  it("builds tel and WhatsApp links, adding the Egyptian country code to local numbers", () => {
    expect(telLink("010 1234 5678")).toBe("tel:01012345678")
    expect(telLink("12")).toBeNull()
    expect(whatsappLink("010 1234 5678")).toBe("https://wa.me/201012345678")
    expect(whatsappLink("+20 101 234 5678")).toBe("https://wa.me/201012345678")
    expect(whatsappLink("0044 7700 900123")).toBe("https://wa.me/447700900123")
    expect(whatsappLink("")).toBeNull()
  })
})

describe("balances", () => {
  const inv = (id: string, slug: string, price: number, state: Invoice["state"] = "issued"): Invoice => ({
    id, number: id, patientSlug: slug, patientName: slug, items: [{ id: "i", description: "x", qty: 1, unitPrice: price }], discount: 0,
    state, issueDate: "2026-12-01", dueDate: "2026-12-15", createdAt: "2026-12-01T00:00:00Z",
  })
  const pay = (invoiceId: string, amount: number): Payment => ({ id: `p-${invoiceId}-${amount}`, invoiceId, amount, method: "cash", date: "2026-12-02", createdAt: "2026-12-02T00:00:00Z" } as Payment)
  it("adds up what each patient still owes and leaves out settled, void and draft invoices", () => {
    const map = outstandingByPatient(
      [inv("a", "ahmed", 500), inv("b", "ahmed", 200), inv("c", "sara", 300), inv("d", "sara", 100, "void"), inv("e", "omar", 50, "draft")],
      [pay("a", 200), pay("c", 300)],
    )
    expect(map.get("ahmed")).toBe(500)
    expect(map.has("sara")).toBe(false)
    expect(map.has("omar")).toBe(false)
  })
})

describe("doctor roster", () => {
  it("puts real accounts first and removes duplicates in any case", () => {
    expect(mergeClinicians(["Mohamed Tarek", "Dr Hana"], ["dr hana", "Dr Extra", "  "])).toEqual(["Mohamed Tarek", "Dr Hana", "Dr Extra"])
  })
})

describe("booking clashes", () => {
  it("explains a doctor or room clash in plain words", () => {
    expect(friendlyScheduleError(new Error('conflicting key value violates exclusion constraint "appointments_no_clinician_overlap"')).message).toMatch(/doctor was just booked/)
    expect(friendlyScheduleError(new Error('violates exclusion constraint "appointments_no_room_overlap"')).message).toMatch(/room is already in use/)
    expect(friendlyScheduleError(new Error("network down")).message).toBe("network down")
  })
})

describe("paged loading", () => {
  const source = Array.from({ length: 2350 }, (_, i) => i)
  const page = async (from: number, to: number) => source.slice(from, to + 1)
  it("returns every row, past the 1000-row server cap", async () => {
    const all = await paginate(page, 1000)
    expect(all).toHaveLength(2350)
    expect(all[2349]).toBe(2349)
  })
  it("handles an exact multiple of the page size and an empty table", async () => {
    expect(await paginate(async (f, t) => Array.from({ length: Math.max(0, Math.min(t + 1, 2000) - f) }, (_, i) => f + i), 1000)).toHaveLength(2000)
    expect(await paginate(async () => [], 1000)).toEqual([])
  })
  it("stops rather than loop forever", async () => {
    await expect(paginate(async (f, t) => Array.from({ length: t - f + 1 }, () => 1), 10, 3)).rejects.toThrow(/too large/)
  })
})

const pat = (o: Partial<Patient>): Patient => ({
  slug: "x", id: "DC-000001", name: "Ahmed Ali", fullName: "Ahmed Mohamed Ali", initials: "AA", dob: "1990-05-02", age: 36, gender: "Male",
  clinician: "Dr A", lastVisit: "", nextAppointment: "", status: "Active", address: "", email: "ahmed@x.test", phone: "+20 101 234 5678",
  nationalId: "", registeredOn: "", registeredBy: "", allergies: [], medicalHistory: "", alerts: "", ...o,
})

describe("patient search at scale", () => {
  const all = [
    pat({ slug: "a", name: "Ahmed Ali" }),
    pat({ slug: "b", name: "Sara Hassan", fullName: "Sara Hassan", id: "DC-000002", phone: "0100 555 7788", email: "sara@x.test", clinician: "Dr B" }),
    pat({ slug: "c", name: "Omar Said", fullName: "Omar Said", id: "DC-000003", phone: "", status: "Inactive", clinician: "dr a" }),
  ]
  const q = (search: string, status = "All patients", clinician = "All clinicians") => matchPatients(all, { search, status, clinician }).map((p) => p.slug)
  it("finds by any words of the name, in any order", () => {
    expect(q("ali ahmed")).toEqual(["a"])
    expect(q("SARA")).toEqual(["b"])
  })
  it("finds by phone however it was typed, by ID, and by email", () => {
    expect(q("1234 5678")).toEqual(["a"])
    expect(q("0100-555")).toEqual(["b"])
    expect(q("DC-000003")).toEqual(["c"])
    expect(q("sara@x")).toEqual(["b"])
  })
  it("filters by status and by doctor, ignoring case", () => {
    expect(q("", "Inactive")).toEqual(["c"])
    expect(q("", "All patients", "Dr A")).toEqual(["a", "c"])
  })
  it("returns everyone, in name order, for an empty search", () => {
    expect(q("")).toEqual(["a", "c", "b"])
    expect(q("nobody")).toEqual([])
  })
  it("copes with ten thousand patients", () => {
    const many = Array.from({ length: 10000 }, (_, i) => pat({ slug: `p${i}`, name: `Patient ${String(i).padStart(5, "0")}`, id: `DC-${i}`, phone: `0100${String(i).padStart(7, "0")}` }))
    const started = Date.now()
    expect(matchPatients(many, { search: "09999", status: "All patients", clinician: "All clinicians" }).map((p) => p.slug)).toEqual(["p9999"])
    expect(Date.now() - started).toBeLessThan(500)
  })
})

describe("searching a long record", () => {
  const note = (o: Partial<Parameters<typeof filterNotes>[0][number]>) => ({
    title: "Visit", findings: "Subjective:\nPain", plan: "Review", tag: "Examination", clinician: "Dr A", date: "01 Dec 2026", problemId: null, ...o,
  })
  const notes = [
    note({ title: "Extraction 46", findings: "Assessment:\nChronic periapical abscess", tag: "Procedure", problemId: "p1" }),
    note({ title: "Check-up", findings: "Objective:\nHealthy gingiva" }),
    note({ title: "Emergency", tag: "Emergency", plan: "Drain abscess", problemId: "p1" }),
  ]
  it("finds words in any section, all words required", () => {
    expect(filterNotes(notes, { query: "abscess", type: "", problemId: "" })).toHaveLength(2)
    expect(filterNotes(notes, { query: "abscess drain", type: "", problemId: "" })).toHaveLength(1)
    expect(filterNotes(notes, { query: "gingiva", type: "", problemId: "" })).toHaveLength(1)
  })
  it("filters by type and problem and keeps order", () => {
    expect(filterNotes(notes, { query: "", type: "Emergency", problemId: "" }).map((n) => n.title)).toEqual(["Emergency"])
    expect(filterNotes(notes, { query: "", type: "", problemId: "p1" }).map((n) => n.title)).toEqual(["Extraction 46", "Emergency"])
    expect(filterNotes(notes, { query: "", type: "", problemId: "" })).toHaveLength(3)
  })
})
