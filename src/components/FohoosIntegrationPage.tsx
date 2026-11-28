import { useState } from "react"
import { Link } from "react-router"
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ExternalLink,
  FlaskConical,
  Image as ImageIcon,
  Menu,
  Moon,
  ShieldCheck,
  Stethoscope,
  Sun,
  Upload,
  Users,
  X,
} from "lucide-react"
import { useTheme } from "../app/theme"
import "../styles/landing.css"

const workflowSteps = [
  {
    icon: Stethoscope,
    number: "01",
    title: "The care team recommends",
    text: "Document the clinical recommendation in DentCare and explain what the patient needs to arrange next.",
  },
  {
    icon: Users,
    number: "02",
    title: "The patient stays in control",
    text: "Share a clear next step. Patients can review the recommendation with their care team before choosing a provider.",
  },
  {
    icon: FlaskConical,
    number: "03",
    title: "Booking continues with Fohoos",
    text: "Fohoos helps people compare diagnostic providers and arrange lab tests or radiology directly with the service.",
  },
]

export default function FohoosIntegrationPage() {
  const { isDark, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="dental-site fohoos-site" id="top">
      <a className="dc-skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="dc-header">
        <div className="dc-header-inner">
          <Link className="dc-brand" to="/" aria-label="DentCare home">
            <span className="dc-brand-mark" aria-hidden="true">
              <Stethoscope size={19} strokeWidth={2.1} />
            </span>
            <span>DentCare</span>
          </Link>
          <nav
            className={`dc-nav-links${menuOpen ? " is-open" : ""}`}
            id="integration-navigation"
            aria-label="Integration page navigation"
          >
            <Link to="/" onClick={closeMenu}>
              Platform
            </Link>
            <a href="#workflow" onClick={closeMenu}>
              How it works
            </a>
            <a href="#scope" onClick={closeMenu}>
              Connection scope
            </a>
          </nav>
          <div className="dc-header-actions">
            <button
              className="dc-theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label={
                isDark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={isDark ? "Light mode" : "Dark mode"}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link className="dc-button dc-button-small" to="/">
              Back to DentCare <ArrowUpRight size={16} />
            </Link>
            <button
              className="dc-menu-toggle"
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={
                menuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              aria-expanded={menuOpen}
              aria-controls="integration-navigation"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="fh-main">
        <div className="fh-breadcrumb">
          <Link to="/">DentCare</Link>
          <span aria-hidden="true">/</span>
          <span>Fohoos integration</span>
        </div>
        <section className="fh-hero" aria-labelledby="fh-title">
          <div className="fh-hero-copy">
            <span className="fh-eyebrow">
              <span className="fh-eyebrow-dot" /> Integration overview
            </span>
            <h1 id="fh-title">
              From a care plan to a <em>clear next step.</em>
            </h1>
            <p>
              Fohoos helps people find and book lab tests and radiology. This
              integration overview maps a patient-directed handoff from dental
              recommendations to diagnostic services.
            </p>
            <div className="fh-hero-actions">
              <a
                className="dc-button"
                href="https://fohoos.com/"
                target="_blank"
                rel="noreferrer"
              >
                Visit Fohoos <ExternalLink size={16} />
              </a>
              <a className="dc-text-link" href="#workflow">
                See the workflow <ArrowRight size={16} />
              </a>
            </div>
            <div className="fh-hero-note">
              <ShieldCheck size={16} /> No patient records are transferred in
              this preview.
            </div>
          </div>

          <div
            className="fh-overview-card"
            role="group"
            aria-label="Illustrative DentCare to Fohoos handoff"
          >
            <div className="fh-overview-top">
              <span className="fh-overview-label">
                PATIENT-DIRECTED WORKFLOW
              </span>
              <span className="fh-overview-state">
                <span /> Overview
              </span>
            </div>
            <div className="fh-flow-node">
              <span className="fh-flow-icon">
                <Stethoscope size={19} />
              </span>
              <span>
                <small>CARE PLAN</small>
                <strong>Recommendation recorded</strong>
              </span>
              <Check size={16} />
            </div>
            <div className="fh-flow-connector" aria-hidden="true" />
            <div className="fh-flow-node">
              <span className="fh-flow-icon">
                <ImageIcon size={19} />
              </span>
              <span>
                <small>PATIENT CHOICE</small>
                <strong>Review the next step</strong>
              </span>
              <ArrowRight size={16} />
            </div>
            <div className="fh-flow-connector" aria-hidden="true" />
            <div className="fh-flow-node fh-flow-node-last">
              <span className="fh-flow-icon">
                <FlaskConical size={19} />
              </span>
              <span>
                <small>EXTERNAL BOOKING</small>
                <strong>Compare on Fohoos</strong>
              </span>
              <ExternalLink size={15} />
            </div>
            <div className="fh-overview-foot">
              <ShieldCheck size={15} /> Care records stay in DentCare
            </div>
          </div>
        </section>

        <section className="fh-capabilities" aria-label="Fohoos services">
          <div className="fh-capability">
            <span>
              <FlaskConical size={18} />
            </span>
            <div>
              <strong>Lab tests</strong>
              <small>Provider discovery and booking</small>
            </div>
          </div>
          <div className="fh-capability">
            <span>
              <ImageIcon size={18} />
            </span>
            <div>
              <strong>Radiology</strong>
              <small>Find diagnostic imaging services</small>
            </div>
          </div>
          <div className="fh-capability">
            <span>
              <Upload size={18} />
            </span>
            <div>
              <strong>Prescription upload</strong>
              <small>Fohoos describes prescription review</small>
            </div>
          </div>
        </section>

        <section
          className="fh-workflow"
          id="workflow"
          aria-labelledby="workflow-title"
        >
          <div className="fh-section-head">
            <div>
              <span className="dc-overline">
                A simple, patient-first handoff
              </span>
              <h2 id="workflow-title">
                A clear path between
                <br />
                <em>care and booking.</em>
              </h2>
            </div>
            <p>
              Keep clinical decisions with the dental team and provider
              selection with the patient.
            </p>
          </div>
          <div className="fh-step-grid">
            {workflowSteps.map((step) => (
              <article className="fh-step-card" key={step.number}>
                <div className="fh-step-top">
                  <span className="fh-step-icon">
                    <step.icon size={20} />
                  </span>
                  <span>{step.number}</span>
                </div>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="fh-scope" id="scope" aria-labelledby="scope-title">
          <div className="fh-scope-copy">
            <span className="dc-overline">Clear boundaries matter</span>
            <h2 id="scope-title">
              Designed to keep care
              <br />
              <em>in the right hands.</em>
            </h2>
            <p>
              DentCare is the dental practice workspace. Fohoos is the external
              destination for diagnostic provider discovery and booking.
            </p>
            <a className="fh-contact-link" href="mailto:admin@fohoos.com">
              Discuss an integration with Fohoos <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="fh-scope-list">
            <div>
              <span className="fh-scope-check">
                <Check size={14} />
              </span>
              <p>
                <strong>Clinical context</strong>
                <small>Remains with the care team in DentCare.</small>
              </p>
            </div>
            <div>
              <span className="fh-scope-check">
                <Check size={14} />
              </span>
              <p>
                <strong>Provider choice</strong>
                <small>Patients continue to Fohoos to explore services.</small>
              </p>
            </div>
            <div>
              <span className="fh-scope-check">
                <Check size={14} />
              </span>
              <p>
                <strong>Booking details</strong>
                <small>Are handled by Fohoos, not this DentCare preview.</small>
              </p>
            </div>
          </div>
        </section>

        <section className="fh-status" aria-labelledby="scope-note-title">
          <span className="fh-status-icon">
            <ShieldCheck size={20} />
          </span>
          <div>
            <strong id="scope-note-title">
              Integration overview—not a live connection
            </strong>
            <p>
              This page does not connect accounts, create bookings, or transmit
              clinical or patient information. A production integration would
              require an approved Fohoos interface and an agreed privacy and
              consent flow.
            </p>
          </div>
          <a
            href="https://fohoos.com/"
            target="_blank"
            rel="noreferrer"
            aria-label="Open Fohoos website in a new tab"
          >
            fohoos.com <ArrowUpRight size={15} />
          </a>
        </section>
      </main>

      <footer className="dc-footer fh-footer">
        <Link className="dc-brand" to="/" aria-label="DentCare home">
          <span className="dc-brand-mark" aria-hidden="true">
            <Stethoscope size={18} />
          </span>
          <span>DentCare</span>
        </Link>
        <p>Product preview · No live patient data is shared.</p>
        <a
          className="dc-footer-link"
          href="https://fohoos.com/"
          target="_blank"
          rel="noreferrer"
        >
          Visit Fohoos <ArrowUpRight size={14} />
        </a>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>
    </div>
  )
}
