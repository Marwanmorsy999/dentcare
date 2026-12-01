import { shortDate } from "./clock"
/** Patient register for the whole app. One record is fully populated so the
 *  clinical features have something to show; every other row is genuinely
 *  empty, so the app never claims findings it does not have. */

import { isSupabaseConfigured, supabase } from "../lib/supabase"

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
  nhsNumber: string
  registeredOn: string
  registeredBy: string
  allergies: Allergy[]
  /** True only for the record that carries charting, planning and billing data. */
  populated: boolean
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
  "slug" | "initials" | "age" | "fullName" | "populated" | "registeredOn" | "registeredBy"
> &
  Partial<Pick<Patient, "fullName" | "populated" | "registeredOn" | "registeredBy">>

function build(seed: Seed): Patient {
  return {
    slug: slugOf(seed.name),
    fullName: seed.fullName ?? seed.name,
    initials: initialsOf(seed.name),
    age: ageAt(seed.dob),
    populated: false,
    registeredOn: seed.lastVisit === "Not recorded" ? shortDate(TODAY) : seed.lastVisit,
    registeredBy: "Fady Morkos",
    ...seed,
  }
}

const demoPatients: Patient[] = [
  build({
    id: "DC-001284",
    name: "Ahmed Ali",
    fullName: "Ahmed Ali",
    dob: "14 Feb 1992",
    gender: "Male",
    clinician: "Dr Mohamed Tareq",
    lastVisit: "24 Sep 2026",
    nextAppointment: "Today, 09:30 · Restoration",
    status: "Active",
    address: "18 Road 9, Maadi, Cairo",
    email: "ahmed.ali@example.com",
    phone: "+20 100 555 0284",
    nhsNumber: "29202141234567",
    registeredOn: "12 Jan 2019",
    registeredBy: "Fady Morkos",
    allergies: [
      { agent: "Penicillin", reaction: "urticaria" },
      { agent: "Latex", reaction: "contact dermatitis" },
    ],
    populated: true,
  }),
  /* The two reception-request patients referenced by the appointment manager:
     registered with empty records so their slugs resolve to real files. */
  build({
    id: "DC-001198",
    name: "Liam Turner",
    dob: "02 Jun 1987",
    gender: "Male",
    clinician: "Dr Mohamed Tareq",
    lastVisit: "18 Aug 2026",
    nextAppointment: "None booked",
    status: "Active",
    address: "7 Mohandessin Street, Giza",
    email: "liam.turner@example.com",
    phone: "+20 100 555 0118",
    nhsNumber: "28706021234568",
    allergies: [],
  }),
  build({
    id: "DC-001076",
    name: "Isla Hughes",
    dob: "27 Nov 1994",
    gender: "Female",
    clinician: "Dr Mohamed Tareq",
    lastVisit: "03 Jul 2026",
    nextAppointment: "None booked",
    status: "Active",
    address: "42 Corniche Road, Alexandria",
    email: "isla.hughes@example.com",
    phone: "+20 100 555 0230",
    nhsNumber: "29511051234569",
    allergies: [],
  }),
]

const basePatients: Patient[] = isSupabaseConfigured ? [] : demoPatients

const EXTRA_KEY = "dentcare-registered-patients"

function readExtra(): Patient[] {
  if (isSupabaseConfigured) return []
  try {
    return JSON.parse(localStorage.getItem(EXTRA_KEY) ?? "[]") as Patient[]
  } catch {
    return []
  }
}

/** Register rows plus anything the demo's registration form has added. Kept in
 *  localStorage so a newly registered patient survives a refresh and can be
 *  opened like any other record. */
export const patients: Patient[] = [...basePatients, ...readExtra()]
export let portalPatient: Patient | null = patients[0] ?? null

export async function refreshPatients(options: { includeMedicalData?: boolean } = {}) {
  if (!isSupabaseConfigured) return
  try {
    const patientQuery = supabase.from("patients").select("*")
    const medicalQuery = options.includeMedicalData === false
      ? Promise.resolve({ data: [] as any[] })
      : supabase.from("patient_medical_data").select("*")
    const [{ data }, { data: medicalData }] = await Promise.all([patientQuery, medicalQuery])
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
        nhsNumber: row.national_id ?? "Not recorded",
        registeredOn: row.registered_on ?? shortDate(TODAY),
        registeredBy: row.registered_by ?? "",
        allergies: medical?.allergies ?? [],
        populated: row.populated ?? false,
      }
    })
    patients.splice(0, patients.length, ...mapped)
    const session = await supabase.auth.getSession()
    portalPatient = session?.user?.id
      ? patients.find((patient) => patient.email.toLowerCase() === session.user.email?.toLowerCase()) ?? null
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
    nhsNumber: "Not recorded",
    allergies: [],
  })
  // Slugs are route/FK identifiers, so names alone are not unique enough.
  // Keep them readable while making same-name and concurrent registrations safe.
  patient.slug = `${slugOf(patient.name) || "patient"}-${id.toLowerCase()}`
  if (isSupabaseConfigured) {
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
      registered_by: "Current user",
      populated: false,
    })
  } else {
    const next = [...patients, patient]
    try { localStorage.setItem(EXTRA_KEY, JSON.stringify(next.slice(basePatients.length))) }
    catch { /* browser demo only */ }
  }
  patients.push(patient)
  return patient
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
  if (isSupabaseConfigured) {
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
  }
  Object.assign(patient, next, { slug })
  patient.initials = initialsOf(patient.name)
  if (!isSupabaseConfigured) {
    try {
      localStorage.setItem(EXTRA_KEY, JSON.stringify(patients.slice(basePatients.length)))
    } catch { /* browser demo only */ }
  }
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
