import { isLive, upcoming, forPatient, type ApptStatus, type Appointment } from "./appointments"

/** What a front-desk click can do to an appointment, by its current status. */
export function nextSteps(status: ApptStatus): { to: ApptStatus; label: string }[] {
  switch (status) {
    case "Scheduled":
    case "Confirmed":
      return [
        { to: "Arrived", label: "Check in" },
        { to: "No-show", label: "No-show" },
      ]
    case "Arrived":
      return [{ to: "In chair", label: "Start" }]
    case "In chair":
      return [{ to: "Completed", label: "Finish" }]
    default:
      return []
  }
}

export type DoctorColumn = { clinician: string; appointments: Appointment[] }

/** One column per doctor for a day: everyone on the roster, plus any doctor who has a
 *  booking but is not on it. Cancelled and declined visits are left out. */
export function boardByClinician(list: Appointment[], date: string, roster: string[]): DoctorColumn[] {
  const shown = list.filter((a) => a.date === date && a.status !== "Cancelled" && a.status !== "Declined" && a.status !== "Requested")
  const names: string[] = []
  const seen = new Set<string>()
  for (const name of [...roster, ...shown.map((a) => a.clinician)]) {
    const key = name.trim().toLowerCase()
    if (key && !seen.has(key)) {
      seen.add(key)
      names.push(name.trim())
    }
  }
  return names
    .map((clinician) => ({
      clinician,
      appointments: shown
        .filter((a) => a.clinician.trim().toLowerCase() === clinician.toLowerCase())
        .sort((a, b) => a.time.localeCompare(b.time)),
    }))
    .sort((a, b) => b.appointments.length - a.appointments.length || a.clinician.localeCompare(b.clinician))
}

/** Checked-in patients, longest wait first. */
export function waitingRoom(list: Appointment[], date: string): Appointment[] {
  return list
    .filter((a) => a.date === date && a.status === "Arrived")
    .sort((a, b) => (a.arrivedAt ?? a.time).localeCompare(b.arrivedAt ?? b.time))
}

/** Active patients not seen for six months with nothing booked, longest gap first. */
export function recallDue<P extends { slug: string; name: string; status: string; lastVisit: string }>(
  patients: P[],
  appointments: Appointment[],
  now = new Date(),
): P[] {
  const cutoff = new Date(now)
  cutoff.setMonth(cutoff.getMonth() - 6)
  return patients
    .filter((p) => {
      const last = Date.parse(p.lastVisit)
      return p.status === "Active" && !Number.isNaN(last) && last < cutoff.getTime() && upcoming(forPatient(appointments, p)).length === 0
    })
    .sort((a, b) => Date.parse(a.lastVisit) - Date.parse(b.lastVisit))
}

export const todaysLoad = (col: DoctorColumn) => col.appointments.filter((a) => isLive(a) || a.status === "Completed").length

/** Phone number as a tel: link. */
export function telLink(phone: string): string | null {
  const digits = phone.replace(/[^\d+]/g, "")
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null
}

/** WhatsApp chat link; local numbers starting with 0 get the country code (Egypt, 20, by default). */
export function whatsappLink(phone: string, countryCode = "20"): string | null {
  let digits = phone.replace(/\D/g, "")
  if (digits.startsWith("00")) digits = digits.slice(2)
  else if (digits.startsWith("0")) digits = countryCode + digits.slice(1)
  return digits.length >= 8 ? `https://wa.me/${digits}` : null
}
