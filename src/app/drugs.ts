/** Drug library helpers. Pure so they can be tested without a server. */
export type DrugRow = {
  name: string
  drug_class: string
  used_for: string
  caution: string
  brand_list: string
  brand_names?: string[]
  interactions: string
  dosage: string
  source: string
}

/** Matches every search word against name, brands, class and uses. Name matches rank first. */
export function filterDrugs(drugs: DrugRow[], query: string): DrugRow[] {
  const words = query.toLowerCase().split(/\s+/).map((w) => w.trim()).filter(Boolean)
  if (words.length === 0) return drugs
  const scored: { drug: DrugRow; rank: number }[] = []
  for (const drug of drugs) {
    const name = drug.name.toLowerCase()
    const brands = (drug.brand_list || (drug.brand_names ?? []).join(",")).toLowerCase()
    const haystack = `${name} ${brands} ${drug.drug_class} ${drug.used_for}`.toLowerCase()
    if (!words.every((w) => haystack.includes(w))) continue
    const first = words[0]
    const rank = name === first ? 0 : name.startsWith(first) ? 1 : brands.split(",").some((b) => b.trim().startsWith(first)) ? 2 : 3
    scored.push({ drug, rank })
  }
  return scored.sort((a, b) => a.rank - b.rank || a.drug.name.localeCompare(b.drug.name)).map((s) => s.drug)
}
