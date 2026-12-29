/** Point-of-care drug reference (lecture 4: knowledge access). A short, conservative
 *  summary of common dental medicines. It supports, and never replaces, the
 *  clinician's formulary (BNF or local guideline). */

export type DrugInfo = {
  names: string[]
  title: string
  group: string
  usual: string
  avoid: string
  cautions: string
}

export const DRUG_INFO: DrugInfo[] = [
  {
    names: ["paracetamol", "acetaminophen", "panadol", "adol", "cetal"],
    title: "Paracetamol",
    group: "Pain and fever relief",
    usual: "Adults: 500 mg to 1 g every 4 to 6 hours. Maximum 4 g in 24 hours.",
    avoid: "Known allergy.",
    cautions: "Liver disease, heavy alcohol use or low body weight need lower doses. Check other medicines that already contain paracetamol.",
  },
  {
    names: ["ibuprofen", "brufen", "advil"],
    title: "Ibuprofen",
    group: "NSAID (anti-inflammatory pain relief)",
    usual: "Adults: 200 to 400 mg three or four times a day, with food. Maximum 2.4 g a day.",
    avoid: "Stomach ulcer or bleeding, kidney failure, severe heart failure, aspirin or NSAID-triggered asthma, late pregnancy.",
    cautions: "Raises bleeding risk with blood thinners and can weaken blood-pressure tablets. Use the shortest course.",
  },
  {
    names: ["diclofenac", "voltaren", "cataflam"],
    title: "Diclofenac",
    group: "NSAID (anti-inflammatory pain relief)",
    usual: "Adults: 50 mg up to three times a day, with food. Maximum 150 mg a day.",
    avoid: "Stomach ulcer or bleeding, heart disease, stroke, severe kidney or liver disease, NSAID-triggered asthma.",
    cautions: "Same interaction cautions as ibuprofen. Shortest possible course.",
  },
  {
    names: ["naproxen"],
    title: "Naproxen",
    group: "NSAID (anti-inflammatory pain relief)",
    usual: "Adults: 250 to 500 mg twice a day, with food.",
    avoid: "Stomach ulcer or bleeding, kidney failure, NSAID-triggered asthma, late pregnancy.",
    cautions: "Same interaction cautions as ibuprofen.",
  },
  {
    names: ["amoxicillin", "amoxil"],
    title: "Amoxicillin",
    group: "Penicillin antibiotic",
    usual: "Adults, dental infection: 500 mg three times a day, usually for up to 5 days.",
    avoid: "Penicillin allergy (including a past rash or swelling after penicillin).",
    cautions: "May cause diarrhoea or rash. Reduce the dose in severe kidney impairment. Antibiotics do not replace draining or removing the source of infection.",
  },
  {
    names: ["metronidazole", "flagyl"],
    title: "Metronidazole",
    group: "Antibiotic for anaerobic infection",
    usual: "Adults: 400 mg three times a day, usually for up to 5 days.",
    avoid: "Known allergy.",
    cautions: "No alcohol during the course or for 48 hours after. Greatly increases the effect of warfarin. Can cause nausea and a metallic taste.",
  },
  {
    names: ["clindamycin", "dalacin"],
    title: "Clindamycin",
    group: "Lincosamide antibiotic",
    usual: "Adults: 150 to 300 mg four times a day. Often used when penicillin cannot be.",
    avoid: "Known allergy.",
    cautions: "Can cause severe diarrhoea (C. difficile colitis). Stop and review the patient if diarrhoea is severe or bloody.",
  },
  {
    names: ["chlorhexidine", "corsodyl", "peridex"],
    title: "Chlorhexidine mouthwash",
    group: "Antiseptic mouthwash",
    usual: "10 ml of 0.2% rinsed for 1 minute, twice a day, for up to about 2 weeks. Spit out.",
    avoid: "Known allergy.",
    cautions: "May stain teeth and tongue and change taste. Use after brushing, not straight after toothpaste.",
  },
  {
    names: ["azithromycin", "zithromax"],
    title: "Azithromycin",
    group: "Macrolide antibiotic",
    usual: "Adults: 500 mg once a day for 3 days, or as prescribed for dental infection when penicillin cannot be used.",
    avoid: "Macrolide allergy, existing heart rhythm problems or with medicines that prolong the QT interval.",
    cautions: "Can cause nausea and diarrhoea and may affect heart rhythm. Can raise the effect of warfarin. Antibiotics do not replace draining the source of infection.",
  },
  {
    names: ["aspirin", "aspro", "disprin"],
    title: "Aspirin",
    group: "Antiplatelet / NSAID",
    usual: "Adults: 75 to 300 mg once a day when prescribed for clot prevention; do not start for dental pain without review.",
    avoid: "Aspirin or NSAID-triggered asthma, stomach ulcer or bleeding, bleeding disorders, children and teenagers with viral illness, late pregnancy.",
    cautions: "Raises bleeding risk with blood thinners and other NSAIDs and can irritate the stomach. Patients taking aspirin for heart protection should not stop it without medical advice.",
  },
  {
    names: ["lidocaine", "lignocaine", "xylocaine"],
    title: "Lidocaine",
    group: "Local anaesthetic",
    usual: "Dental infiltration or block: 2% solution, dose by weight (maximum about 7 mg/kg, up to 500 mg for adults). Aspirate before injecting.",
    avoid: "Known allergy to amide local anaesthetics, severe liver failure or uncontrolled heart block.",
    cautions: "Overdose causes tingling, drowsiness, confusion or seizures. Reduce the dose in low body weight, liver disease or heart failure; check for intravascular injection.",
  },
  {
    names: ["articaine", "septanest", "ultracain"],
    title: "Articaine",
    group: "Local anaesthetic",
    usual: "Dental infiltration or block: 4% solution with adrenaline, dose by weight (maximum about 7 mg/kg). Aspirate before injecting.",
    avoid: "Known allergy to amide local anaesthetics or sulfites, severe uncontrolled hypertension or arrhythmia.",
    cautions: "Dose limit by weight; avoid intravascular injection. Higher risk of temporary nerve palsy with mandibular block. Caution in patients taking tricyclic antidepressants.",
  },
  {
    names: ["warfarin", "coumadin", "marevan"],
    title: "Warfarin",
    group: "Anticoagulant",
    usual: "Taken by patients for clot prevention; dose is individual and adjusted by INR. DentCare does not prescribe or adjust it.",
    avoid: "Do not change or stop the dose without advice from the prescribing clinician.",
    cautions: "Many dental drugs interact: NSAIDs and aspirin raise bleeding risk; metronidazole, fluconazole and macrolides can sharply increase warfarin effect. Check recent INR before invasive treatment.",
  },
  {
    names: ["fluconazole", "diflucan"],
    title: "Fluconazole",
    group: "Antifungal",
    usual: "Adults, oral thrush: 50 mg once a day for 7 to 14 days, or 150 mg as a single dose.",
    avoid: "Known azole allergy, pregnancy, or with medicines that prolong the QT interval.",
    cautions: "Raises the effect of warfarin and some statins and can affect liver enzymes and heart rhythm. Clear oral thrush is not always the cause of a white patch — review persistent lesions.",
  },
  {
    names: ["nystatin", "mycostatin", "nilstat"],
    title: "Nystatin",
    group: "Antifungal mouthwash",
    usual: "Adults, oral thrush: 100,000 units/ml, 4 to 6 ml swished around the mouth four times a day for 7 to 14 days.",
    avoid: "Known allergy.",
    cautions: "Not absorbed from the mouth, so fewer systemic interactions than fluconazole. Swish for as long as possible then swallow or spit as directed; continue for 48 hours after symptoms clear.",
  },
]

export function drugInfo(medication: string): DrugInfo | undefined {
  const m = medication.toLowerCase()
  if (m.trim().length < 3) return undefined
  return DRUG_INFO.find((d) => d.names.some((n) => m.includes(n)))
}

/** Search the point-of-care reference by generic or brand name, group or cautions.
 *  Name/group hits come first; empty query returns a starter list, no match returns []. */
export function searchDrugs(query: string): DrugInfo[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return DRUG_INFO.slice(0, 8)
  const primary = (d: DrugInfo) => [d.title, ...d.names, d.group].join(" ").toLowerCase()
  const full = (d: DrugInfo) => `${primary(d)} ${d.usual} ${d.avoid} ${d.cautions}`.toLowerCase()
  return DRUG_INFO.filter((d) => terms.every((term) => full(d).includes(term))).sort((a, b) => {
    const rank = (d: DrugInfo) => (terms.every((term) => primary(d).includes(term)) ? 0 : 1)
    return rank(a) - rank(b)
  })
}
