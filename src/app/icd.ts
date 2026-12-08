/** Coded diagnoses (lecture 5: standard terminology). A working subset of the WHO
 *  ICD-10 dental and oral chapter (K00-K14) plus tooth fracture, enough for day-to-day
 *  general dentistry. Free text can't be searched or reported on; a code can. */

export type IcdEntry = { code: string; label: string; keywords?: string }

export const ICD_CODES: IcdEntry[] = [
  { code: "K00.1", label: "Supernumerary teeth", keywords: "extra tooth mesiodens" },
  { code: "K00.6", label: "Disturbances in tooth eruption", keywords: "teething delayed eruption natal" },
  { code: "K01.1", label: "Impacted teeth", keywords: "wisdom third molar impaction" },
  { code: "K02.0", label: "Caries limited to enamel", keywords: "white spot early cavity decay" },
  { code: "K02.1", label: "Caries of dentine", keywords: "cavity decay" },
  { code: "K02.2", label: "Caries of cementum", keywords: "root caries cavity decay" },
  { code: "K02.3", label: "Arrested dental caries", keywords: "cavity decay" },
  { code: "K02.9", label: "Dental caries, unspecified", keywords: "cavity decay" },
  { code: "K03.0", label: "Excessive attrition of teeth", keywords: "wear grinding bruxism" },
  { code: "K03.1", label: "Abrasion of teeth", keywords: "wear brushing" },
  { code: "K03.2", label: "Erosion of teeth", keywords: "acid wear" },
  { code: "K03.5", label: "Ankylosis of teeth" },
  { code: "K03.6", label: "Deposits on teeth (plaque, calculus)", keywords: "tartar stain accretions" },
  { code: "K03.8", label: "Other specified diseases of hard tissues of teeth", keywords: "sensitive dentine hypersensitivity" },
  { code: "K04.0", label: "Pulpitis", keywords: "toothache nerve reversible irreversible" },
  { code: "K04.1", label: "Necrosis of pulp", keywords: "dead tooth nerve" },
  { code: "K04.4", label: "Acute apical periodontitis of pulpal origin", keywords: "tender to bite" },
  { code: "K04.5", label: "Chronic apical periodontitis", keywords: "periapical granuloma" },
  { code: "K04.6", label: "Periapical abscess with sinus", keywords: "fistula gumboil" },
  { code: "K04.7", label: "Periapical abscess without sinus", keywords: "dental abscess swelling" },
  { code: "K04.8", label: "Radicular cyst", keywords: "periapical cyst" },
  { code: "K05.0", label: "Acute gingivitis", keywords: "gum inflammation" },
  { code: "K05.1", label: "Chronic gingivitis", keywords: "gum inflammation bleeding" },
  { code: "K05.2", label: "Acute periodontitis", keywords: "periodontal abscess gum" },
  { code: "K05.3", label: "Chronic periodontitis", keywords: "gum disease bone loss pocket" },
  { code: "K06.0", label: "Gingival recession", keywords: "receding gums" },
  { code: "K06.1", label: "Gingival enlargement", keywords: "swollen gums overgrowth" },
  { code: "K07.3", label: "Anomalies of tooth position", keywords: "crowding malocclusion rotated" },
  { code: "K07.6", label: "Temporomandibular joint disorders", keywords: "tmj jaw pain click" },
  { code: "K08.1", label: "Loss of teeth due to accident, extraction or periodontal disease", keywords: "missing tooth edentulous" },
  { code: "K08.3", label: "Retained dental root", keywords: "broken tooth root" },
  { code: "K08.8", label: "Other specified disorders of teeth and supporting structures", keywords: "toothache" },
  { code: "K08.9", label: "Disorder of teeth and supporting structures, unspecified" },
  { code: "K10.2", label: "Inflammatory conditions of jaws", keywords: "osteitis dry socket osteomyelitis" },
  { code: "K12.0", label: "Recurrent oral aphthae", keywords: "mouth ulcer canker" },
  { code: "K12.2", label: "Cellulitis and abscess of mouth", keywords: "spreading infection swelling" },
  { code: "S02.5", label: "Fracture of tooth", keywords: "chipped cracked broken trauma" },
]

const clean = (s: string) => s.toLowerCase().trim()

/** Matches code prefix, label words and keywords; code matches rank first. */
export function searchIcd(query: string, limit = 8): IcdEntry[] {
  const q = clean(query)
  if (!q) return ICD_CODES.slice(0, limit)
  const words = q.split(/\s+/)
  return ICD_CODES.map((entry) => {
    const code = entry.code.toLowerCase()
    const hay = `${entry.label} ${entry.keywords ?? ""}`.toLowerCase()
    if (code === q) return { entry, score: 100 }
    if (code.startsWith(q)) return { entry, score: 90 }
    return words.every((w) => hay.includes(w)) ? { entry, score: 10 + words.filter((w) => entry.label.toLowerCase().includes(w)).length } : { entry, score: 0 }
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.code.localeCompare(b.entry.code))
    .slice(0, limit)
    .map((x) => x.entry)
}

export const findIcd = (code: string) => ICD_CODES.find((e) => e.code === code)

/** FDI two-digit notation: permanent 11-48 and primary 51-85, plus whole-mouth options. */
export const TEETH: string[] = (() => {
  const out: string[] = []
  for (const q of [1, 2, 3, 4]) for (let n = 1; n <= 8; n++) out.push(`${q}${n}`)
  for (const q of [5, 6, 7, 8]) for (let n = 1; n <= 5; n++) out.push(`${q}${n}`)
  return out
})()
export const TOOTH_SCOPES = ["Full mouth", "Upper arch", "Lower arch", "Upper right", "Upper left", "Lower left", "Lower right"]

export const isValidSite = (site: string) => TEETH.includes(site) || TOOTH_SCOPES.includes(site)
