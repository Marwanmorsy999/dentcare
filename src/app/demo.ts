/** Presentation mode: role buttons that sign straight in as the existing account for
 *  that role, so a demo needs no typing. The sign-in itself happens in the
 *  presentation-login edge function; no email or password is stored in this code.
 *
 *  On by default. Set VITE_PRESENTATION_MODE=off to hide the buttons, or delete the
 *  presentation-login function in Supabase to stop it working at all. */

export type PresentationRole = { role: "admin" | "dentist" | "receptionist" | "patient"; label: string; about: string }

export const PRESENTATION_ROLES: PresentationRole[] = [
  { role: "admin", label: "Admin", about: "Manage staff, settings and reports" },
  { role: "dentist", label: "Dentist", about: "Patients, charts, X-rays and prescriptions" },
  { role: "receptionist", label: "Receptionist", about: "Bookings, check-in and billing" },
  { role: "patient", label: "Patient", about: "Own appointments and records" },
]

export const isPresentationEnabled = (flag: string | undefined) => (flag ?? "").trim().toLowerCase() !== "off"

export const presentationMode = isPresentationEnabled(import.meta.env.VITE_PRESENTATION_MODE)
