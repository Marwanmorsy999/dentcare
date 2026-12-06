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

export type TimelineKind = "appointment" | "note" | "prescription" | "invoice"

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
