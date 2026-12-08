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
    names: ["chlorhexidine"],
    title: "Chlorhexidine mouthwash",
    group: "Antiseptic mouthwash",
    usual: "10 ml of 0.2% rinsed for 1 minute, twice a day, for up to about 2 weeks. Spit out.",
    avoid: "Known allergy.",
    cautions: "May stain teeth and tongue and change taste. Use after brushing, not straight after toothpaste.",
  },
]

export function drugInfo(medication: string): DrugInfo | undefined {
  const m = medication.toLowerCase()
  if (m.trim().length < 3) return undefined
  return DRUG_INFO.find((d) => d.names.some((n) => m.includes(n)))
}
