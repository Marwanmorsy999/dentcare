import { shortDate } from "./clock"
/** Patient register for the whole app. Everything here comes from the database
 *  after sign-in; nothing is bundled or stored in the browser. */

import { fetchAll, supabase } from "../lib/supabase"

export type Allergy = { agent: string; reaction: string }

export type Patient = {
  slug: string
  id: string
  name: string
  fullName: string
  initials: string
  dob: string
  age: number
  gender: string
  clinician: string
  lastVisit: string
  nextAppointment: string
  status: "Active" | "Inactive"
  address: string
  email: string
  phone: string
  nationalId: string
  registeredOn: string
  registeredBy: string
  portalUserId?: string
  populated?: boolean
  allergies: Allergy[]
  /** Conditions and current medicines, as saved (see decodeHistory). Empty when
   *  none is recorded, or when the signed-in role cannot read medical data. */
  medicalHistory: string
  /** Short clinical flags such as "anticoagulants" or "needs antibiotic cover". */
  alerts: string
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

/** Ages and "registered on" dates use the real current date. */
export const TODAY = new Date()

function parseDob(value: string) {
  const [day, month, year] = value.split(" ")
  return new Date(Number(year), MONTHS.indexOf(month), Number(day))
}

function ageAt(dob: string) {
  const born = parseDob(dob)
  const years = TODAY.getFullYear() - born.getFullYear()
  const hadBirthday =
    TODAY.getMonth() > born.getMonth() ||
    (TODAY.getMonth() === born.getMonth() && TODAY.getDate() >= born.getDate())
  return years - (hadBirthday ? 0 : 1)
}

function initialsOf(name: string) {
  const parts = name.replace(/\bDr\.?\b/gi, "").trim().split(/\s+/)
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function slugOf(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}

type Seed = Omit<
  Patient,
  "slug" | "initials" | "age" | "fullName" | "registeredOn" | "registeredBy" | "portalUserId" | "populated" | "medicalHistory" | "alerts"
> &
  Partial<Pick<Patient, "fullName" | "registeredOn" | "registeredBy" | "medicalHistory" | "alerts">>

function build(seed: Seed): Patient {
  return {
    slug: slugOf(seed.name),
    fullName: seed.fullName ?? seed.name,
    initials: initialsOf(seed.name),
    age: ageAt(seed.dob),
    registeredOn: seed.lastVisit === "Not recorded" ? shortDate(TODAY) : seed.lastVisit,
    registeredBy: "",
    portalUserId: undefined,
    populated: false,
    medicalHistory: "",
    alerts: "",
    ...seed,
  }
}

/** The register, loaded from the database after sign-in. */
export const patients: Patient[] = []
export let portalPatient: Patient | null = null

export async function refreshPatients(options: { includeMedicalData?: boolean } = {}) {
  try {
    // Read page by page: one response is silently capped at 1000 rows, which would
    // drop patients (and their allergies) from a larger clinic without any warning.
    const [data, medicalData] = await Promise.all([
      fetchAll<any>("patients", (q) => q.order("name"), "*", "id"),
      options.includeMedicalData === false
        ? Promise.resolve([] as any[])
        : fetchAll<any>("patient_medical_data", undefined, "*", "patient_slug"),
    ])
    const medicalBySlug = new Map(
      (Array.isArray(medicalData) ? medicalData : []).map((row: any) => [row.patient_slug, row]),
    )
    const mapped: Patient[] = (Array.isArray(data) ? data : []).map((row: any) => {
      const medical = medicalBySlug.get(row.slug) as any
      return {
        slug: row.slug,
        id: row.id,
        name: row.name,
        fullName: row.full_name,
        initials: row.initials ?? initialsOf(row.name),
        dob: row.dob ?? "",
        age: row.age ?? (row.dob ? ageAt(row.dob) : 0),
        gender: row.gender ?? "",
        clinician: row.clinician ?? "Not yet assigned",
        lastVisit: row.last_visit ?? "Not recorded",
        nextAppointment: row.next_appointment ?? "None booked",
        status: row.status ?? "Active",
        address: row.address ?? "",
        email: row.email ?? "",
        phone: row.phone ?? "",
        nationalId: row.national_id ?? "Not recorded",
        registeredOn: row.registered_on ?? shortDate(TODAY),
        registeredBy: row.registered_by ?? "",
        portalUserId: row.portal_user_id ?? undefined,
        populated: Boolean(row.populated),
        allergies: medical?.allergies ?? [],
        medicalHistory: medical?.medical_history ?? "",
        alerts: medical?.alerts ?? "",
      }
    })
    patients.splice(0, patients.length, ...mapped)
    const session = await supabase.auth.getSession()
    portalPatient = session?.user?.id
      ? patients.find((patient) => patient.portalUserId === session.user.id)
        ?? patients.find((patient) => patient.email.toLowerCase() === session.user.email?.toLowerCase()) ?? null
      : null
  } catch (error) {
    console.error("Could not refresh patient records", error)
    throw error
  }
}

export async function registerPatient(input: {
  name: string
  dob: string
  gender: string
  address: string
  email: string
  phone: string
  clinician: string
  /** Name of the signed-in staff member, recorded on the patient. */
  registeredBy: string
}): Promise<Patient> {
  const normalizedEmail = input.email.trim().toLowerCase()
  if (patients.some((item) => item.email.toLowerCase() === normalizedEmail && normalizedEmail)) {
    throw new Error("A patient with this email address is already registered.")
  }
  const id = `DC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
  const patient = build({
    id,
    name: input.name.trim(),
    dob: input.dob,
    gender: input.gender,
    clinician: input.clinician,
    lastVisit: "Not recorded",
    nextAppointment: "None booked",
    status: "Active",
    address: input.address,
    email: normalizedEmail,
    phone: input.phone,
    nationalId: "Not recorded",
    allergies: [],
    registeredBy: input.registeredBy.trim(),
  })
  // Slugs are route/FK identifiers, so names alone are not unique enough.
  // Keep them readable while making same-name and concurrent registrations safe.
  patient.slug = `${slugOf(patient.name) || "patient"}-${id.toLowerCase()}`
  await supabase.from("patients").insert({
    id: patient.id,
    slug: patient.slug,
    name: patient.name,
    full_name: patient.fullName,
    initials: patient.initials,
    dob: patient.dob,
    age: patient.age,
    gender: patient.gender,
    clinician: patient.clinician,
    last_visit: patient.lastVisit,
    next_appointment: patient.nextAppointment,
    status: patient.status,
    address: patient.address,
    email: patient.email,
    phone: patient.phone,
    national_id: null,
    registered_on: patient.registeredOn,
    registered_by: patient.registeredBy || null,
  })
  patients.push(patient)
  return patient
}

/** Saves allergies, history and alerts to patient_medical_data (clinicians only —
 *  the database refuses anyone else) and updates the in-memory record on success. */
export async function saveMedicalData(
  slug: string,
  input: { allergies: Allergy[]; medicalHistory: string; alerts: string },
) {
  const patient = patients.find((item) => item.slug === slug)
  if (!patient) throw new Error("Patient record not found.")
  const allergies = input.allergies
    .map((a) => ({ agent: a.agent.trim(), reaction: a.reaction.trim() }))
    .filter((a) => a.agent)
  const result = await supabase.from("patient_medical_data").upsert(
    {
      patient_slug: slug,
      allergies,
      medical_history: input.medicalHistory.trim(),
      alerts: input.alerts.trim(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "patient_slug" },
  )
  if (!Array.isArray(result.data) || result.data.length !== 1) {
    throw new Error("The medical record was not confirmed by the database.")
  }
  patient.allergies = allergies
  patient.medicalHistory = input.medicalHistory.trim()
  patient.alerts = input.alerts.trim()
  return patient
}

export type PatientQuery = { search: string; status: string; clinician: string }

/** Every word typed must appear in the name, ID, date of birth, email or phone; digits match
 *  a phone number however it was written. Results are in name order. */
export function matchPatients(list: Patient[], query: PatientQuery): Patient[] {
  const words = query.search.toLowerCase().split(/\s+/).filter(Boolean)
  const digits = query.search.replace(/\D/g, "")
  const wantsPhone = digits.length >= 3
  return list
    .filter((p) => {
      if (query.status !== "All patients" && p.status !== query.status) return false
      if (query.clinician !== "All clinicians" && p.clinician.trim().toLowerCase() !== query.clinician.trim().toLowerCase()) return false
      if (words.length === 0) return true
      const hay = `${p.name} ${p.fullName} ${p.id} ${p.dob} ${p.email}`.toLowerCase()
      if (words.every((w) => hay.includes(w))) return true
      return wantsPhone && p.phone.replace(/\D/g, "").includes(digits)
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function findPatient(slug?: string): Patient | undefined {
  if (!slug) {
    return undefined
  }
  return patients.find((p) => p.slug === slug)
}

export function findPatientByName(name: string) {
  return patients.find((p) => p.name === name)
}

export async function updatePatient(
  slug: string,
  updates: Partial<Pick<Patient, "name" | "fullName" | "phone" | "email" | "address" | "status" | "clinician">>,
) {
  const patient = patients.find((item) => item.slug === slug)
  if (!patient) throw new Error("Patient record not found.")
  const next = {
    ...patient,
    ...updates,
    email: updates.email?.trim().toLowerCase() ?? patient.email,
  }
  // Slugs are stable record keys. Renaming a patient must not break foreign keys.
  const result = await supabase.from("patients").update({
    name: next.name,
    full_name: next.fullName,
    phone: next.phone,
    email: next.email,
    address: next.address,
    status: next.status,
    clinician: next.clinician,
  }).eq("slug", slug)
  if (!Array.isArray(result.data) || result.data.length !== 1) {
    throw new Error("Patient update was not confirmed by the database.")
  }
  Object.assign(patient, next, { slug })
  patient.initials = initialsOf(patient.name)
  return patient
}

/** "1995-05-19" from a date input to the register's display format. */
export function dobFromIso(iso: string) {
  const [year, month, day] = iso.split("-")
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`
}

/** The account the patient portal signs in as. */

/** The record a clinician is currently working in. Session-scoped so top-level
 *  nav (Imaging, Billing) can send the user at their chosen patient instead of
 *  defaulting to whoever happens to be first in the register. */
const SELECTION_KEY = "dentcare-selected-patient"

export function getSelectedSlug() {
  return sessionStorage.getItem(SELECTION_KEY) ?? undefined
}

export function setSelectedSlug(slug: string) {
  sessionStorage.setItem(SELECTION_KEY, slug)
}

export function allergiesText(patient: Patient) {
  return patient.allergies.map((a) => `${a.agent} — ${a.reaction}`).join("   •   ")
}
