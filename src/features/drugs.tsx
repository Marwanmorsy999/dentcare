import { useEffect, useMemo, useState } from "react"
import { BookOpen, Pill, Search } from "lucide-react"
import { PageTitle } from "../components/ui"
import { supabase } from "../lib/supabase"
import { filterDrugs, type DrugRow } from "../app/drugs"

const DRUG_STYLES = `
.dl-page { display: flex; flex-direction: column; gap: 18px; }
.dl-note {
  display: flex; gap: 11px; align-items: flex-start; padding: 12px 16px; font-size: 12.5px; line-height: 1.55;
  border: 1px solid var(--tint-line); border-radius: var(--r-md); background: var(--tint-blue); color: var(--blue-ink);
}
.dl-note svg { flex-shrink: 0; margin-top: 1px; }
.dl-grid { display: grid; grid-template-columns: minmax(280px, 380px) minmax(0, 1fr); gap: 20px; align-items: start; }
.dl-list-card, .dl-detail-card {
  background: var(--panel); border: 1px solid var(--border-soft); border-radius: var(--r-lg);
  box-shadow: var(--sh-1); overflow: hidden;
}
.dl-search { display: flex; align-items: center; gap: 10px; padding: 0 16px; border-bottom: 1px solid var(--border-soft); background: var(--panel-2); }
.dl-search svg { color: var(--faint); flex-shrink: 0; }
.dl-search input { flex: 1; min-width: 0; height: 48px; border: 0; background: transparent; outline: none; font-size: 14px; color: var(--ink); }
.dl-count { padding: 9px 16px; font-size: 11.5px; color: var(--faint); border-bottom: 1px solid var(--border-soft); }
.dl-list { max-height: calc(100vh - 330px); min-height: 280px; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 4px; }
.dl-item {
  display: flex; flex-direction: column; gap: 3px; width: 100%; text-align: left; padding: 10px 12px;
  border: 1px solid transparent; border-radius: 11px; background: transparent; cursor: pointer; color: var(--ink);
}
.dl-item:hover { background: var(--sunken); }
.dl-item.active { background: var(--tint-blue); border-color: var(--tint-line); }
.dl-item strong { font-size: 13.5px; font-weight: 600; text-transform: capitalize; }
.dl-item small { font-size: 12px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dl-empty { padding: 28px 16px; text-align: center; font-size: 13px; color: var(--muted); }
.dl-detail { padding: 24px 26px; display: flex; flex-direction: column; gap: 16px; min-height: 320px; }
.dl-detail-head { display: flex; gap: 13px; align-items: flex-start; }
.dl-detail-icon {
  display: grid; place-items: center; width: 42px; height: 42px; flex-shrink: 0; border-radius: 12px;
  background: var(--tint-blue); color: var(--blue-ink); border: 1px solid var(--tint-line);
}
.dl-detail-head h2 { margin: 0 0 4px; font-size: 20px; text-transform: capitalize; color: var(--ink); }
.dl-detail-head p { margin: 0; font-size: 13px; color: var(--muted); }
.dl-brands { display: flex; flex-wrap: wrap; gap: 6px; }
.dl-brand { font-size: 12px; padding: 4px 10px; border-radius: 999px; background: var(--sunken); border: 1px solid var(--border-soft); color: var(--ink-2); }
.dl-section { border-top: 1px solid var(--border-soft); padding-top: 14px; }
.dl-section h3 { margin: 0 0 6px; font-size: 11px; font-weight: 650; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
.dl-section p { margin: 0; font-size: 13.5px; line-height: 1.65; color: var(--ink-2); overflow-wrap: anywhere; }
.dl-section.dl-warn p { color: var(--amber-ink); }
.dl-placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; flex: 1; padding: 40px 20px; text-align: center; color: var(--muted); font-size: 13.5px; }
.dl-placeholder strong { color: var(--ink); font-size: 15px; }
@media (max-width: 980px) {
  .dl-grid { grid-template-columns: 1fr; }
  .dl-list { max-height: 300px; }
}
`

/** Staff drug reference: wide library searchable by name, brand or class. */
export function DrugLibraryPage() {
  const [drugs, setDrugs] = useState<DrugRow[]>([])
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const { data } = await supabase.from("drugs")
          .select("name,drug_class,used_for,caution,brand_list,brand_names,interactions,dosage,source")
          .order("name", { ascending: true }).limit(1000)
        if (!Array.isArray(data)) throw new Error("The drug library could not be loaded.")
        if (!cancelled) {
          setDrugs(data as DrugRow[])
          setError("")
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "The drug library could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const results = useMemo(() => filterDrugs(drugs, query), [drugs, query])
  const active = results.find((d) => d.name === selected) ?? results[0] ?? drugs.find((d) => d.name === selected) ?? null

  return (
    <>
      <style>{DRUG_STYLES}</style>
      <div className="dl-page">
        <PageTitle title="Drug Library" subtitle="Reference / Search by generic name, brand or class" />
        <div className="dl-note" role="note">
          <BookOpen size={16} aria-hidden="true" />
          <span><strong>Reference only.</strong> Entries come from openFDA drug labels and a short dental list. Always confirm dose and interactions in a current formulary before prescribing.</span>
        </div>
        {error && <div className="ai-error" role="alert" style={{ margin: 0 }}>{error}</div>}
        <div className="dl-grid">
          <section className="dl-list-card" aria-label="Drug list">
            <div className="dl-search">
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search drug, brand or class…"
                aria-label="Search drugs"
              />
            </div>
            <div className="dl-count">
              {loading ? "Loading library…" : `${results.length} of ${drugs.length} drugs`}
            </div>
            <div className="dl-list">
              {!loading && results.length === 0 && <div className="dl-empty">No drug matches “{query}”. Try the generic name, for example “amoxicillin”.</div>}
              {results.map((drug) => (
                <button
                  key={drug.name}
                  type="button"
                  className={`dl-item ${active?.name === drug.name ? "active" : ""}`}
                  onClick={() => setSelected(drug.name)}
                >
                  <strong>{drug.name}</strong>
                  <small>{drug.drug_class}{drug.brand_list ? ` · ${drug.brand_list.split(",").slice(0, 3).join(", ")}` : ""}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="dl-detail-card" aria-label="Drug details">
            {active ? (
              <div className="dl-detail">
                <div className="dl-detail-head">
                  <span className="dl-detail-icon"><Pill size={19} aria-hidden="true" /></span>
                  <div>
                    <h2>{active.name}</h2>
                    <p>{active.drug_class}</p>
                  </div>
                </div>
                {active.brand_list && (
                  <div className="dl-section" style={{ borderTop: 0, paddingTop: 0 }}>
                    <h3>Brand names</h3>
                    <div className="dl-brands">
                      {active.brand_list.split(",").filter(Boolean).map((brand) => <span className="dl-brand" key={brand}>{brand.trim()}</span>)}
                    </div>
                  </div>
                )}
                <div className="dl-section">
                  <h3>Used for</h3>
                  <p>{active.used_for || "Not listed in the source label."}</p>
                </div>
                <div className="dl-section">
                  <h3>Dose notes</h3>
                  <p>{active.dosage || "Not listed in the source label. Follow current prescribing guidance."}</p>
                </div>
                <div className="dl-section dl-warn">
                  <h3>Cautions</h3>
                  <p>{active.caution || "Not listed in the source label. Check allergy and medical history."}</p>
                </div>
                <div className="dl-section">
                  <h3>Interactions</h3>
                  <p>{active.interactions || "Not listed in the source label. Check interactions with current medicines."}</p>
                </div>
                <div className="dl-section">
                  <h3>Source</h3>
                  <p>{active.source || "DentCare dental list"}</p>
                </div>
              </div>
            ) : (
              <div className="dl-placeholder">
                <Pill size={22} aria-hidden="true" />
                <strong>{loading ? "Loading drug library…" : "Search for a drug"}</strong>
                <span>Pick a drug from the list to see its class, uses, dose notes, cautions and interactions.</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
