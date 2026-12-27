/** Clinical-record logic that has no UI: SOAP notes, medical history, drug–allergy
 *  checking and the merged patient timeline. Kept free of React and Supabase so it
 *  can be unit-tested. Nothing here needs a database change: SOAP sections are
 *  stored as labelled sections inside the existing note columns, and history uses
 *  the existing patient_medical_data columns. */

/* ------------------------------------------------------------------ SOAP */

export type Soap = {
  subjective: string
  objective: string
  assessment: string
  plan: string
}

export const EMPTY_SOAP: Soap = { subjective: "", objective: "", assessment: "", plan: "" }

const HEADINGS = [
  ["subjective", "Subjective"],
  ["objective", "Objective"],
  ["assessment", "Assessment"],
] as const

/** S, O and A live in the `findings` column as labelled sections; P stays in `plan`. */
export function encodeFindings(soap: Soap): string {
  return HEADINGS.map(([key, label]) => [key, label, soap[key].trim()] as const)
    .filter(([, , text]) => text)
    .map(([, label, text]) => `${label}:\n${text}`)
    .join("\n\n")
}

/** Notes written before SOAP existed have no headings — they come back as `legacy`. */
export function decodeFindings(findings: string): { sections: Partial<Soap>; legacy: string | null } {
  const sections: Partial<Soap> = {}
  const re = /^(Subjective|Objective|Assessment):\n/gm
  const marks: { key: keyof Soap; start: number; bodyStart: number }[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(findings))) {
    marks.push({ key: match[1].toLowerCase() as keyof Soap, start: match.index, bodyStart: match.index + match[0].length })
  }
  if (marks.length === 0 || marks[0].start !== 0) return { sections, legacy: findings }
  marks.forEach((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].start : findings.length
    sections[mark.key] = findings.slice(mark.bodyStart, end).trim()
  })
  return { sections, legacy: null }
}

export const NOTE_TYPES = [
  { tag: "Examination", tone: "blue" },
  { tag: "Procedure", tone: "green" },
  { tag: "Follow-up", tone: "amber" },
  { tag: "Emergency", tone: "red" },
  { tag: "Addendum", tone: "gray" },
  { tag: "Late entry", tone: "gray" },
] as const

export type NoteTone = (typeof NOTE_TYPES)[number]["tone"]

export function toneForTag(tag: string): NoteTone {
  return NOTE_TYPES.find((type) => type.tag === tag)?.tone ?? "blue"
}

/** Clock time of an entry from its database timestamp, e.g. "14:32". */
export function entryTime(createdAt?: string | null): string {
  if (!createdAt) return ""
  const parsed = new Date(createdAt)
  if (Number.isNaN(parsed.getTime())) return ""
  return `${String(parsed.getHours()).padStart(2, "0")}:${String(parsed.getMinutes()).padStart(2, "0")}`
}

/* ------------------------------------------------------- medical history */

export type History = { conditions: string; medicines: string }

const MED_MARK = "Current medicines:\n"

/** One text column holds both lists. Anything saved without markers is "conditions". */
export function encodeHistory(history: History): string {
  const conditions = history.conditions.trim()
  const medicines = history.medicines.trim()
  if (!medicines) return conditions
  return `${conditions ? conditions + "\n\n" : ""}${MED_MARK}${medicines}`
}

export function decodeHistory(text: string): History {
  const at = text.indexOf(MED_MARK)
  if (at === -1) return { conditions: text.trim(), medicines: "" }
  return {
    conditions: text.slice(0, at).trim(),
    medicines: text.slice(at + MED_MARK.length).trim(),
  }
}

/* --------------------------------------------------- drug–allergy checking */

type Allergy = { agent: string; reaction: string }

/** Allergy → drugs a clinician would want to be stopped for. Deliberately narrow:
 *  a missed alert is worse than none, so it lists well-known cross-reactions only
 *  and every hit asks the clinician to confirm rather than blocking outright. */
const FAMILIES: { names: string[]; drugs: string[]; label: string }[] = [
  {
    label: "penicillin-type antibiotic",
    names: ["penicillin", "amoxicillin", "ampicillin", "augmentin", "co-amoxiclav", "flucloxacillin", "beta-lactam", "beta lactam"],
    drugs: ["penicillin", "amoxicillin", "amoxil", "ampicillin", "augmentin", "co-amoxiclav", "clavulanate", "flucloxacillin", "phenoxymethylpenicillin", "pen v", "cloxacillin", "piperacillin"],
  },
  {
    label: "NSAID",
    names: ["nsaid", "ibuprofen", "aspirin", "diclofenac", "naproxen", "brufen", "voltaren", "cataflam"],
    drugs: ["ibuprofen", "brufen", "diclofenac", "voltaren", "cataflam", "naproxen", "aspirin", "ketorolac", "ketoprofen", "mefenamic", "nimesulide", "celecoxib", "etoricoxib", "piroxicam", "meloxicam", "indomethacin"],
  },
  {
    label: "sulfonamide",
    names: ["sulfa", "sulpha", "sulfonamide", "bactrim", "septrin"],
    drugs: ["sulfamethoxazole", "trimethoprim", "bactrim", "septrin", "sulfadiazine", "co-trimoxazole", "cotrimoxazole"],
  },
  {
    label: "opioid",
    names: ["codeine", "opioid", "morphine", "tramadol"],
    drugs: ["codeine", "tramadol", "morphine", "oxycodone", "hydrocodone", "tramal", "dihydrocodeine"],
  },
  {
    label: "local anaesthetic",
    names: ["lidocaine", "lignocaine", "articaine", "mepivacaine", "local anaesthetic", "local anesthetic", "novocaine", "procaine", "septanest"],
    drugs: ["lidocaine", "lignocaine", "articaine", "mepivacaine", "prilocaine", "bupivacaine", "septanest", "xylocaine", "procaine"],
  },
  {
    label: "macrolide antibiotic",
    names: ["erythromycin", "azithromycin", "clarithromycin", "macrolide"],
    drugs: ["erythromycin", "azithromycin", "clarithromycin", "zithromax"],
  },
  {
    label: "cephalosporin",
    names: ["cephalosporin", "cefuroxime", "cefalexin", "cephalexin", "cefixime"],
    drugs: ["cefuroxime", "cefalexin", "cephalexin", "cefixime", "cefadroxil", "cefaclor", "ceftriaxone", "cefotaxime"],
  },
  {
    label: "metronidazole",
    names: ["metronidazole", "flagyl", "nitroimidazole"],
    drugs: ["metronidazole", "flagyl", "tinidazole"],
  },
  {
    label: "clindamycin",
    names: ["clindamycin", "dalacin"],
    drugs: ["clindamycin", "dalacin"],
  },
]

export type AllergyConflict = { allergy: Allergy; reason: string }

const norm = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim()

export function allergyConflicts(medication: string, allergies: Allergy[]): AllergyConflict[] {
  const drug = norm(medication)
  if (!drug) return []
  const found: AllergyConflict[] = []
  for (const allergy of allergies) {
    const agent = norm(allergy.agent)
    if (!agent) continue
    if (drug.includes(agent) || (drug.length >= 4 && agent.includes(drug))) {
      found.push({ allergy, reason: `Recorded allergy to ${allergy.agent}` })
      continue
    }
    const family = FAMILIES.find(
      (f) => f.names.some((name) => agent.includes(name)) && f.drugs.some((d) => drug.includes(d)),
    )
    if (family) found.push({ allergy, reason: `${allergy.agent} allergy — this is a ${family.label}` })
  }
  return found
}

/* -------------------------------------------------------------- timeline */

export type TimelineKind = "appointment" | "note" | "prescription" | "invoice" | "diagnosis" | "referral" | "investigation"

export type TimelineEvent = {
  id: string
  kind: TimelineKind
  /** ISO date or timestamp, used only for ordering */
  at: string
  title: string
  detail: string
  /** Where clicking the event goes, when there is somewhere to go */
  to?: string
}

/** Newest first; events with no usable date sink to the bottom rather than vanish. */
export function mergeTimeline(events: TimelineEvent[], limit = 12): TimelineEvent[] {
  const stamp = (event: TimelineEvent) => {
    const t = Date.parse(event.at)
    return Number.isNaN(t) ? -Infinity : t
  }
  return [...events].sort((a, b) => stamp(b) - stamp(a)).slice(0, limit)
}

/** The app stores some dates as "05 Dec 2026"; turn those into something sortable. */
export function parseDisplayDate(value: string): string {
  const t = Date.parse(value)
  return Number.isNaN(t) ? "" : new Date(t).toISOString()
}

/* ----------------------------------------------- allergy text <-> records */

/** "Penicillin — rash" per line (dash, hyphen or colon all accepted). */
export function parseAllergyLines(text: string): Allergy[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const split = line.split(/\s*(?:—|–|:|\s-\s)\s*/)
      const agent = (split.shift() ?? "").trim()
      return { agent, reaction: split.join(" — ").trim() || "Reaction not recorded" }
    })
    .filter((a) => a.agent)
}

export function formatAllergyLines(allergies: Allergy[]): string {
  return allergies.map((a) => (a.reaction ? `${a.agent} — ${a.reaction}` : a.agent)).join("\n")
}

/* ------------------------------------------------------------ corrections */

export const CORRECTION_TAG = "Correction"

/** Who corrected what. Notes are never edited; a correction is a new note that
 *  points at the one it replaces, and the original stays readable. */
export function correctionMap<T extends { key: string; amendsId?: string | null }>(notes: T[]): Map<string, T> {
  const map = new Map<string, T>()
  for (const note of notes) if (note.amendsId) map.set(note.amendsId, note)
  return map
}

/* ----------------------------------------------------------------- vitals */

export type VitalsInput = {
  systolic?: number
  diastolic?: number
  pulse?: number
  temperatureC?: number
  spo2?: number
  weightKg?: number
}

export type VitalsIssue = { level: "error" | "warning"; message: string }

/** Empty box -> undefined, anything unreadable -> NaN (caught by checkVitals). */
export function readNumber(text: string): number | undefined {
  const t = text.trim()
  return t === "" ? undefined : Number(t)
}

const LIMITS: [keyof VitalsInput, string, number, number][] = [
  ["systolic", "Systolic pressure", 50, 260],
  ["diastolic", "Diastolic pressure", 30, 160],
  ["pulse", "Pulse", 25, 220],
  ["temperatureC", "Temperature", 30, 45],
  ["spo2", "Oxygen saturation", 50, 100],
  ["weightKg", "Weight", 1, 400],
]

/** Range, consistency and change-since-last checks (lecture 4: data validation).
 *  Errors stop the save; warnings are shown but the reading is still recorded. */
export function checkVitals(v: VitalsInput, previous?: VitalsInput): VitalsIssue[] {
  const issues: VitalsIssue[] = []
  const given = LIMITS.filter(([key]) => v[key] !== undefined)
  if (given.length === 0) return [{ level: "error", message: "Enter at least one measurement." }]

  for (const [key, label, min, max] of given) {
    const value = v[key] as number
    if (!Number.isFinite(value)) issues.push({ level: "error", message: `${label} must be a number.` })
    else if (value < min || value > max) issues.push({ level: "error", message: `${label} must be between ${min} and ${max}.` })
  }
  if ((v.systolic === undefined) !== (v.diastolic === undefined)) {
    issues.push({ level: "error", message: "Enter both systolic and diastolic pressure." })
  }
  if (v.systolic !== undefined && v.diastolic !== undefined && v.systolic <= v.diastolic) {
    issues.push({ level: "error", message: "Systolic must be higher than diastolic. Check the two numbers aren’t swapped." })
  }
  if (issues.some((i) => i.level === "error")) return issues

  if (v.systolic !== undefined && v.diastolic !== undefined) {
    const bp = bpCategory(v.systolic, v.diastolic)
    if (bp.tone !== "green") issues.push({ level: "warning", message: `Blood pressure ${v.systolic}/${v.diastolic}: ${bp.label.toLowerCase()}.` })
  }
  if (v.pulse !== undefined && (v.pulse > 100 || v.pulse < 50)) {
    issues.push({ level: "warning", message: `Pulse ${v.pulse} bpm is ${v.pulse > 100 ? "fast" : "slow"}.` })
  }
  if (v.temperatureC !== undefined && v.temperatureC >= 38) {
    issues.push({ level: "warning", message: `Temperature ${v.temperatureC} °C: fever.` })
  }
  if (v.spo2 !== undefined && v.spo2 < 94) {
    issues.push({ level: "warning", message: `Oxygen saturation ${v.spo2}% is low.` })
  }
  if (previous) {
    if (v.systolic !== undefined && previous.systolic !== undefined && Math.abs(v.systolic - previous.systolic) >= 40) {
      issues.push({ level: "warning", message: `Systolic changed by ${Math.abs(v.systolic - previous.systolic)} since the last reading. Re-check the entry.` })
    }
    if (v.weightKg !== undefined && previous.weightKg !== undefined && Math.abs(v.weightKg - previous.weightKg) >= 5) {
      issues.push({ level: "warning", message: `Weight changed by ${Math.abs(Math.round((v.weightKg - previous.weightKg) * 10) / 10)} kg since the last reading. Re-check the entry.` })
    }
  }
  return issues
}

export function bpCategory(systolic: number, diastolic: number): { label: string; tone: "green" | "amber" | "red" | "blue" } {
  if (systolic >= 180 || diastolic >= 110) return { label: "Severely raised — review before treatment", tone: "red" }
  if (systolic >= 140 || diastolic >= 90) return { label: "Raised", tone: "amber" }
  if (systolic < 90 || diastolic < 60) return { label: "Low", tone: "blue" }
  return { label: "Normal", tone: "green" }
}

export function vitalsSummary(v: VitalsInput): string {
  const parts: string[] = []
  if (v.systolic !== undefined && v.diastolic !== undefined) parts.push(`BP ${v.systolic}/${v.diastolic} mmHg`)
  if (v.pulse !== undefined) parts.push(`pulse ${v.pulse}`)
  if (v.temperatureC !== undefined) parts.push(`${v.temperatureC} °C`)
  if (v.spo2 !== undefined) parts.push(`SpO₂ ${v.spo2}%`)
  if (v.weightKg !== undefined) parts.push(`${v.weightKg} kg`)
  return parts.join(" · ")
}

/* ------------------------------------------- prescribing: doses & checks */

export type RxAlert = {
  /** block = needs an explicit override; warn = shown plainly; info = quiet note */
  level: "block" | "warn" | "info"
  kind: "allergy" | "interaction" | "dose" | "duplicate" | "child"
  message: string
}

type DoseEntry = { names: string[]; maxSingleMg: number; maxDailyMg: number }

/** Adult maximums for common dental medicines. Deliberately short and conservative;
 *  a drug that is not listed is simply not checked. */
const DOSES: DoseEntry[] = [
  { names: ["paracetamol", "acetaminophen", "panadol", "adol", "cetal"], maxSingleMg: 1000, maxDailyMg: 4000 },
  { names: ["ibuprofen", "brufen", "advil"], maxSingleMg: 800, maxDailyMg: 2400 },
  { names: ["diclofenac", "voltaren", "cataflam"], maxSingleMg: 75, maxDailyMg: 150 },
  { names: ["naproxen"], maxSingleMg: 550, maxDailyMg: 1250 },
  { names: ["amoxicillin", "amoxil"], maxSingleMg: 1000, maxDailyMg: 3000 },
  { names: ["metronidazole", "flagyl"], maxSingleMg: 800, maxDailyMg: 2400 },
  { names: ["clindamycin", "dalacin"], maxSingleMg: 600, maxDailyMg: 1800 },
  { names: ["azithromycin", "zithromax"], maxSingleMg: 500, maxDailyMg: 500 },
]

const findDose = (medication: string) => {
  const drug = norm(medication)
  if (/[+/]/.test(drug)) return undefined // combinations: strengths are ambiguous
  return DOSES.find((d) => d.names.some((n) => drug.includes(n)))
}

/** "500 mg" -> 500, "1 g" -> 1000, "1.5g" -> 1500. Anything else -> null. */
export function parseDoseMg(dosage: string): number | null {
  const m = norm(dosage).match(/(\d+(?:[.,]\d+)?)\s*(mg|g|gm|gram|grams|mcg)\b/)
  if (!m) return null
  const n = Number(m[1].replace(",", "."))
  if (!Number.isFinite(n)) return null
  return m[2] === "mg" ? n : m[2] === "mcg" ? n / 1000 : n * 1000
}

/** "Three times daily" -> 3, "every 8 hours" -> 3, "As required" -> null. */
export function timesPerDay(frequency: string): number | null {
  const f = norm(frequency)
  if (/as (required|needed)|prn/.test(f)) return null
  const hours = f.match(/every\s*(\d+)\s*(?:h|hr|hrs|hours?)\b/) ?? f.match(/\bq(\d+)h\b/)
  if (hours && Number(hours[1]) > 0) return Math.floor(24 / Number(hours[1]))
  const times = f.match(/(\d+)\s*(?:x|times?)\b/)
  if (times) return Number(times[1])
  if (/\b(four times|qid|qds|q\.i\.d)/.test(f)) return 4
  if (/\b(three times|thrice|tid|tds|t\.d\.s)/.test(f)) return 3
  if (/\b(twice|bid|bd|b\.i\.d)\b/.test(f)) return 2
  if (/\b(once|daily|od|qd)\b/.test(f)) return 1
  return null
}

export function doseAlerts(medication: string, dosage: string, frequency: string, ageYears?: number): RxAlert[] {
  const entry = findDose(medication)
  if (!entry) return []
  if (ageYears !== undefined && ageYears < 12) {
    return [{ level: "warn", kind: "child", message: `Patient is ${ageYears}: adult dose limits are not applied. Calculate the dose by weight.` }]
  }
  const mg = parseDoseMg(dosage)
  if (mg === null) return []
  const out: RxAlert[] = []
  if (mg > entry.maxSingleMg) {
    const severe = mg > entry.maxSingleMg * 2
    out.push({
      level: severe ? "block" : "warn",
      kind: "dose",
      message: `${mg} mg in one dose is above the usual adult maximum of ${entry.maxSingleMg} mg${severe ? " — check for a typing error" : ""}.`,
    })
  }
  const per = timesPerDay(frequency)
  if (per !== null) {
    const daily = mg * per
    if (daily > entry.maxDailyMg) {
      out.push({
        level: daily > entry.maxDailyMg * 1.5 ? "block" : "warn",
        kind: "dose",
        message: `${mg} mg × ${per} a day is ${daily} mg, above the usual adult maximum of ${entry.maxDailyMg} mg a day.`,
      })
    }
  }
  return out
}

const NSAIDS = ["ibuprofen", "brufen", "diclofenac", "voltaren", "cataflam", "naproxen", "aspirin", "ketorolac", "ketoprofen", "mefenamic", "celecoxib", "etoricoxib", "meloxicam", "piroxicam"]
export const ANTICOAGULANTS = ["warfarin", "acenocoumarol", "sintrom", "rivaroxaban", "xarelto", "apixaban", "eliquis", "dabigatran", "heparin", "enoxaparin", "clexane"]
const ANTIPLATELETS = ["aspirin", "clopidogrel", "plavix"]
const MACROLIDES = ["erythromycin", "azithromycin", "clarithromycin", "zithromax"]
const ACE_ARB = ["lisinopril", "enalapril", "ramipril", "captopril", "perindopril", "losartan", "valsartan", "candesartan", "telmisartan", "irbesartan"]
const SEDATIVES = ["diazepam", "alprazolam", "clonazepam", "lorazepam", "bromazepam", "xanax", "valium"]
const OPIOIDS = ["codeine", "tramadol", "morphine", "oxycodone", "tramal"]

type Rule = { when: string[]; with: string[]; level: "block" | "warn"; message: string }
const RULES: Rule[] = [
  { when: NSAIDS, with: ANTICOAGULANTS, level: "block", message: "raises the risk of serious bleeding" },
  { when: NSAIDS, with: ANTIPLATELETS, level: "warn", message: "adds to the bleeding and stomach risk" },
  { when: ["metronidazole", "flagyl", "fluconazole", "miconazole", ...MACROLIDES], with: ["warfarin", "acenocoumarol", "sintrom"], level: "block", message: "can sharply raise the effect of warfarin" },
  { when: NSAIDS, with: ["methotrexate"], level: "block", message: "can cause methotrexate toxicity" },
  { when: ["trimethoprim", "sulfamethoxazole", "bactrim", "septrin", "co-trimoxazole"], with: ["methotrexate", "warfarin"], level: "block", message: "can cause toxicity or bleeding" },
  { when: OPIOIDS, with: SEDATIVES, level: "block", message: "together can slow breathing dangerously" },
  { when: NSAIDS, with: NSAIDS, level: "warn", message: "doubles up on anti-inflammatories, raising stomach and kidney risk" },
  { when: NSAIDS, with: ACE_ARB, level: "warn", message: "can weaken blood-pressure control and strain the kidneys" },
  { when: NSAIDS, with: ["prednisolone", "prednisone", "dexamethasone", "hydrocortisone"], level: "warn", message: "raises the risk of stomach bleeding" },
]

const hasAny = (text: string, words: string[]) => words.some((w) => text.includes(w))

/** Checks a new prescription against the patient's recorded current medicines. */
export function interactionAlerts(medication: string, currentMedicines: string): RxAlert[] {
  const drug = norm(medication)
  const current = norm(currentMedicines)
  if (!drug || !current) return []
  const out: RxAlert[] = []
  for (const rule of RULES) {
    if (!hasAny(drug, rule.when)) continue
    const hit = rule.with.find((w) => current.includes(w) && !drug.includes(w)) // never flag a drug against itself
    if (!hit) continue
    out.push({ level: rule.level, kind: "interaction", message: `${medication.trim()} with ${hit} (on the patient's medicines) ${rule.message}.` })
  }
  return out
}

export const DRUG_NAMES = [...new Set(RULES.flatMap((r) => [...r.when, ...r.with]))].sort()

/** Interaction alerts between two medicines, whichever order they are typed in. */
export function checkPair(first: string, second: string): RxAlert[] {
  const forward = interactionAlerts(first, second)
  const found = forward.length ? forward : interactionAlerts(second, first)
  return found.map((a) => ({ ...a, message: a.message.replace(" (on the patient's medicines)", "") }))
}

/** Same drug already prescribed to this patient in the last two weeks. */
export function duplicateAlerts(medication: string, recent: { medication: string; date: string }[], now = Date.now()): RxAlert[] {
  const drug = norm(medication)
  if (drug.length < 3) return []
  const first = drug.split(" ")[0]
  const hit = recent.find((r) => {
    const t = Date.parse(r.date)
    return !Number.isNaN(t) && now - t >= 0 && now - t <= 14 * 86400000 && norm(r.medication).split(" ")[0] === first
  })
  return hit ? [{ level: "warn", kind: "duplicate", message: `${hit.medication} was already prescribed to this patient on ${hit.date}.` }] : []
}

export type CommonOrder = { label: string; medication: string; dosage: string; frequency: string; duration: string; notes: string }

/** One-click pre-built orders (lecture 4): confirm or change instead of typing. */
export const COMMON_ORDERS: CommonOrder[] = [
  { label: "Amoxicillin 500 mg", medication: "Amoxicillin", dosage: "500 mg", frequency: "Three times daily", duration: "5 days", notes: "Complete the course." },
  { label: "Ibuprofen 400 mg", medication: "Ibuprofen", dosage: "400 mg", frequency: "Three times daily", duration: "3 days", notes: "Take after food." },
  { label: "Paracetamol 1 g", medication: "Paracetamol", dosage: "1000 mg", frequency: "Four times daily", duration: "3 days", notes: "Maximum 4 doses in 24 hours." },
  { label: "Metronidazole 400 mg", medication: "Metronidazole", dosage: "400 mg", frequency: "Three times daily", duration: "5 days", notes: "Avoid alcohol during the course and for 48 hours after." },
  { label: "Clindamycin 300 mg", medication: "Clindamycin", dosage: "300 mg", frequency: "Four times daily", duration: "5 days", notes: "For penicillin-allergic patients. Report severe diarrhoea." },
  { label: "Chlorhexidine 0.2% rinse", medication: "Chlorhexidine 0.2% mouthwash", dosage: "10 ml", frequency: "Twice daily", duration: "7 days", notes: "Rinse for 1 minute, then spit out. Do not swallow." },
]

/** True when the patient's recorded medicines include a blood thinner that affects clotting. */
export function takesAnticoagulant(medicines: string): string | null {
  const text = norm(medicines)
  return ANTICOAGULANTS.find((a) => text.includes(a)) ?? null
}

/* ------------------------------------------------------------ abbreviations */

/** Lecture 3: use only approved abbreviations. These are the ones that cause harm
 *  when misread, so they are flagged (not blocked) while a note is written. */
export type AbbreviationIssue = { term: string; advice: string }

const DO_NOT_USE: { pattern: RegExp; term: string; advice: string }[] = [
  { pattern: /\b\d+\s*U\b(?!\.?[a-z])/, term: "U", advice: "Write “units” in full. “U” is misread as 0 or 4." },
  { pattern: /\bIU\b/, term: "IU", advice: "Write “international units”. “IU” is misread as IV or 10." },
  { pattern: /\bQ\.?D\.?\b/, term: "QD", advice: "Write “daily”. “QD” is misread as QID." },
  { pattern: /\bQ\.?O\.?D\.?\b/, term: "QOD", advice: "Write “every other day”." },
  { pattern: /\bMS(O4)?\b/, term: "MS / MSO4", advice: "Write “morphine sulfate” or “magnesium sulfate”. They are confused." },
  { pattern: /\bMgSO4\b/i, term: "MgSO4", advice: "Write “magnesium sulfate”." },
  { pattern: /\b\d+\.0\s*(mg|g|ml|mcg)\b/i, term: "trailing zero", advice: "Don’t write 5.0 mg. It can be read as 50 mg. Write 5 mg." },
  { pattern: /(^|[^\d])\.\d+\s*(mg|g|ml|mcg)\b/i, term: "missing leading zero", advice: "Write 0.5 mg, not .5 mg. A missed decimal point makes a 10-fold error." },
]

export function checkAbbreviations(text: string): AbbreviationIssue[] {
  const found: AbbreviationIssue[] = []
  for (const rule of DO_NOT_USE) {
    if (rule.pattern.test(text)) found.push({ term: rule.term, advice: rule.advice })
  }
  return found
}

export const APPROVED_ABBREVIATIONS: [string, string][] = [
  ["BP", "blood pressure"], ["Hx", "history"], ["Dx", "diagnosis"], ["Tx", "treatment"], ["Rx", "prescription"],
  ["LA", "local anaesthetic"], ["GA", "general anaesthetic"], ["RCT", "root canal treatment"], ["PA", "periapical radiograph"],
  ["BWX", "bitewing radiograph"], ["OPG", "panoramic radiograph"], ["CBCT", "cone-beam CT"], ["BPE", "basic periodontal examination"],
  ["OHI", "oral hygiene instruction"], ["FDI", "FDI tooth numbering"], ["TMJ", "temporomandibular joint"], ["NAD", "no abnormality detected"],
  ["MOD", "mesio-occluso-distal"], ["DO", "disto-occlusal"], ["MO", "mesio-occlusal"], ["O", "occlusal"], ["B", "buccal"], ["L", "lingual"],
]

/* ------------------------------------------------- finding things in a long record */

export type NoteSearch = { query: string; type: string; problemId: string }

/** Narrows a patient's notes by words, entry type and problem. Every word must appear
 *  somewhere in the note, whichever section it is in. Order is kept (newest first). */
export function filterNotes<
  T extends { title: string; findings: string; plan: string; tag: string; clinician: string; date: string; problemId?: string | null },
>(notes: T[], search: NoteSearch): T[] {
  const words = search.query.toLowerCase().split(/\s+/).filter(Boolean)
  return notes.filter((n) => {
    if (search.type && n.tag !== search.type) return false
    if (search.problemId && n.problemId !== search.problemId) return false
    if (words.length === 0) return true
    const hay = `${n.title} ${n.findings} ${n.plan} ${n.tag} ${n.clinician} ${n.date}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
