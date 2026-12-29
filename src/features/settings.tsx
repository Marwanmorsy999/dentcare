import { useEffect, useState } from "react"
import { Check, Plus, X } from "lucide-react"
import { useOutletContext } from "react-router"
import { Button, Card, Field, Notice, PageTitle, SelectField } from "../components/ui"
import { currentPosition } from "../app/notify"
import { CURRENCIES, DAY_KEYS, DAY_NAMES, DEFAULTS, getPractice, savePractice, usePractice, type PracticeSettings } from "../app/practice"
import { canAccessSettings } from "../app/access"

const TIMES = Array.from({ length: 29 }, (_, i) => {
  const mins = 6 * 60 + i * 30
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`
})

export function PracticeSettingsPage() {
  const outlet = useOutletContext<{ role?: string }>()
  const canSave = canAccessSettings(outlet?.role)
  const saved = usePractice()
  const [s, setS] = useState<PracticeSettings>(saved)
  const [notice, setNotice] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saving, setSaving] = useState(false)
  const [newClinician, setNewClinician] = useState("")
  const dirty = JSON.stringify(s) !== JSON.stringify(saved)
  // Follow server-side updates (e.g. directory changes) unless the user is mid-edit.
  useEffect(() => {
    setS((current) => (JSON.stringify(current) === JSON.stringify(saved) ? saved : current))
  }, [saved])
  const set = <K extends keyof PracticeSettings>(k: K, v: PracticeSettings[K]) => {
    setS((x) => ({ ...x, [k]: v }))
    setNotice(false)
  }

  if (!canSave) {
    return (
      <>
        <PageTitle title="Settings" subtitle="Practice details, opening hours and defaults" />
        <Notice tone="danger">You do not have permission to view or change practice settings.</Notice>
      </>
    )
  }

  function addClinician() {
    const name = newClinician.trim()
    if (!name || s.clinicians.some((c) => c.toLowerCase() === name.toLowerCase())) return
    set("clinicians", [...s.clinicians, name])
    setNewClinician("")
  }

  return (
    <>
      <PageTitle
        title="Settings"
        subtitle="Practice details, opening hours and defaults"
        action={
          <Button
            onClick={async () => {
              setSaving(true)
              setSaveError("")
              try {
                await savePractice({ ...s, name: s.name.trim() || DEFAULTS.name })
                setS(getPractice())
                setNotice(true)
              } catch (error) {
                setNotice(false)
                setSaveError(error instanceof Error ? error.message : "Settings could not be saved.")
              } finally {
                setSaving(false)
              }
            }}
            disabled={!dirty || saving}
          >
            <Check size={16} /> {saving ? "Saving…" : "Save changes"}
          </Button>
        }
      />
      {saveError && <Notice tone="danger">{saveError}</Notice>}
      {notice && <Notice tone="success">Settings saved. They apply across the workspace straight away.</Notice>}
      <div className="content-grid wide-left">
        <div className="stack">
          <Card>
            <div className="section-head">
              <h2>Practice details</h2>
            </div>
            <div className="form-grid">
              <Field label="Practice name" value={s.name} onChange={(e) => set("name", e.target.value)} />
              <Field label="Phone" value={s.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+20 10 0000 0000" />
              <Field label="Email" type="email" value={s.email} onChange={(e) => set("email", e.target.value)} placeholder="reception@yourpractice.com" />
              <Field label="Address" value={s.address} onChange={(e) => set("address", e.target.value)} placeholder="Street, area, city" />
              <Field label="Clinic location (latitude, longitude)" value={s.location} onChange={(e) => set("location", e.target.value)} placeholder="Paste from Google Maps" />
              <button type="button" className="text-link" onClick={() => void currentPosition().then((p) => p && set("location", `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`))}>I am at the clinic: use my current location</button>
            </div>
          </Card>
          <Card>
            <div className="section-head">
              <h2>Opening hours</h2>
              <span className="section-meta">Booking slots follow these hours</span>
            </div>
            <div className="hours-list">
              {DAY_KEYS.map((d) => {
                const h = s.hours[d]
                const upd = (patch: Partial<typeof h>) => set("hours", { ...s.hours, [d]: { ...h, ...patch } })
                return (
                  <div className="hours-row" key={d}>
                    <label className="check">
                      <input type="checkbox" checked={h.open} onChange={(e) => upd({ open: e.target.checked })} />
                      <strong>{DAY_NAMES[d]}</strong>
                    </label>
                    {h.open ? (
                      <div className="hours-times">
                        <span className="select-wrap">
                          <select aria-label={`${DAY_NAMES[d]} opens`} value={h.from} onChange={(e) => upd({ from: e.target.value })}>
                            {[...new Set([...TIMES, h.from])].sort().map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </span>
                        <span>to</span>
                        <span className="select-wrap">
                          <select aria-label={`${DAY_NAMES[d]} closes`} value={h.to} onChange={(e) => upd({ to: e.target.value })}>
                            {[...new Set([...TIMES, h.to])].sort().filter((t) => t > h.from).map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                          </select>
                        </span>
                      </div>
                    ) : (
                      <span className="hours-closed">Closed</span>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
        <div className="stack">
          <Card>
            <div className="section-head">
              <h2>Defaults</h2>
            </div>
            <SelectField label="Currency" value={s.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
            <SelectField label="Default appointment length" value={String(s.defaultDuration)} onChange={(e) => set("defaultDuration", Number(e.target.value))}>
              {[15, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </SelectField>
          </Card>
          <Card>
            <div className="section-head">
              <h2>Clinicians</h2>
              <span className="section-meta">{s.clinicians.length}</span>
            </div>
            <ul className="chip-list">
              {s.clinicians.map((c) => (
                <li key={c}>
                  <span>{c}</span>
                  {s.clinicians.length > 1 && (
                    <button type="button" aria-label={`Remove ${c}`} onClick={() => set("clinicians", s.clinicians.filter((x) => x !== c))}>
                      <X size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div className="chip-add">
              <Field
                label="Add a clinician"
                value={newClinician}
                onChange={(e) => setNewClinician(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addClinician()}
                placeholder="e.g. Dr Sara Hassan"
              />
              <Button variant="secondary" onClick={addClinician}>
                <Plus size={16} /> Add
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
