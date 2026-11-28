import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Sun,
  Users,
  X,
} from "lucide-react"
import { useTheme } from "../app/theme"
import "../styles/landing.css"

const modules = [
  {
    icon: CalendarDays,
    title: "Appointments",
    text: "Schedule visits, manage requests, and keep follow-ups visible.",
  },
  {
    icon: Users,
    title: "Patient records",
    text: "Review patient details and visit history in one record.",
  },
  {
    icon: ClipboardList,
    title: "Treatment plans",
    text: "Organize proposed care and next steps for patient review.",
  },
  {
    icon: FileText,
    title: "Clinical notes",
    text: "Document decisions, visits, and progress as care continues.",
  },
  {
    icon: ImageIcon,
    title: "Imaging & diagnostics",
    text: "Keep dental images alongside the patient history and plan.",
  },
  {
    icon: ShieldCheck,
    title: "Role-based access",
    text: "Give each team role and patients an appropriate view.",
  },
]

const questions = [
  {
    question: "Can patients review their treatment plan?",
    answer:
      "Yes. The patient portal brings appointments, treatment plans, notes, and imaging into one place for patients to review.",
  },
  {
    question: "Where do clinicians find notes and imaging?",
    answer:
      "Clinical notes and images stay alongside the patient record, so the care team can review the relevant visit context together.",
  },
  {
    question: "Who handles lab and radiology bookings?",
    answer:
      "Fohoos handles provider discovery and booking. The patient-directed workflow does not sync accounts or send patient records.",
  },
  {
    question: "Does the Assistant give dental advice?",
    answer:
      "No. DentCare Assistant covers product and workflow questions. Diagnosis and treatment decisions stay with a qualified dental professional.",
  },
]

export default function LandingPage() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)

  function openWorkspace() {
    setMenuOpen(false)
    navigate("/login")
  }

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="dental-site" id="top">
      <a className="dc-skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="dc-header">
        <div className="dc-header-inner">
          <a className="dc-brand" href="#top" aria-label="DentCare home">
            <span className="dc-brand-mark" aria-hidden="true">
              <Stethoscope size={19} strokeWidth={2.1} />
            </span>
            <span>DentCare</span>
          </a>

          <nav
            className={`dc-nav-links${menuOpen ? " is-open" : ""}`}
            id="primary-navigation"
            aria-label="Main navigation"
          >
            <a href="#care" onClick={closeMenu}>
              Platform
            </a>
            <a href="#workspace" onClick={closeMenu}>
              Workspace
            </a>
            <a href="#assistant" onClick={closeMenu}>
              Assistant
            </a>
            <Link to="/integrations/fohoos" onClick={closeMenu}>
              Fohoos integration
            </Link>
          </nav>

          <div className="dc-header-actions">
            <button
              className="dc-theme-toggle"
              onClick={toggleTheme}
              aria-label={
                isDark ? "Switch to light mode" : "Switch to dark mode"
              }
              title={isDark ? "Light mode" : "Dark mode"}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="dc-button dc-button-small"
              onClick={openWorkspace}
            >
              Access workspace <ArrowUpRight size={16} />
            </button>
            <button
              className="dc-menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={
                menuOpen ? "Close navigation menu" : "Open navigation menu"
              }
              aria-expanded={menuOpen}
              aria-controls="primary-navigation"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="dc-hero" aria-labelledby="hero-title">
          <div className="dc-hero-inner">
            <img
              className="dc-hero-image"
              src="/dental-care-hero.png"
              alt="A patient smiling during a gentle dental checkup"
              fetchPriority="high"
            />
            <div className="dc-hero-copy">
              <span className="dc-eyebrow">
                <Stethoscope size={15} /> Practice management for dental teams
              </span>
              <h1 id="hero-title">
                Your practice,
                <br />
                <em>in one workspace.</em>
              </h1>
              <p className="dc-hero-description">
                Manage appointments, patient records, treatment plans, and
                imaging with focused views for your team and your patients.
              </p>
              <div className="dc-hero-actions">
                <button className="dc-button" onClick={openWorkspace}>
                  Open the workspace <ArrowRight size={17} />
                </button>
                <Link className="dc-text-link" to="/integrations/fohoos">
                  Explore the Fohoos workflow <ArrowRight size={16} />
                </Link>
              </div>
            </div>
            <div className="dc-hero-caption">
              <CalendarDays size={17} />
              <span>Appointments · records · care plans</span>
            </div>
          </div>
          <div className="dc-hero-bottom" aria-label="Platform highlights">
            <span>
              <Check size={15} /> Practice and patient workspaces
            </span>
            <span>
              <Check size={15} /> Notes, plans, and imaging
            </span>
            <span>
              <Check size={15} /> Patient-directed Fohoos handoff
            </span>
          </div>
        </section>

        <section
          className="dc-section dc-care-section"
          id="care"
          aria-labelledby="care-title"
        >
          <div className="dc-section-heading">
            <div>
              <span className="dc-overline">Practice tools, in one place</span>
              <h2 id="care-title">
                One patient record.
                <br />
                <em>Every part of care.</em>
              </h2>
            </div>
            <p>
              Schedule visits, document care, and keep treatment plans and
              imaging together around the patient record.
            </p>
          </div>
          <div className="dc-module-grid">
            {modules.map((module, index) => (
              <article className="dc-module-card" key={module.title}>
                <div className="dc-module-topline">
                  <span className="dc-module-icon">
                    <module.icon size={21} />
                  </span>
                  <span className="dc-module-index">0{index + 1}</span>
                </div>
                <h3>{module.title}</h3>
                <p>{module.text}</p>
                <span className="dc-module-arrow" aria-hidden="true">
                  <ArrowUpRight size={17} />
                </span>
              </article>
            ))}
          </div>
        </section>

        <section
          className="dc-workspace-section"
          id="workspace"
          aria-labelledby="workspace-title"
        >
          <div className="dc-workspace-inner">
            <div className="dc-workspace-copy">
              <span className="dc-overline">A patient view of the plan</span>
              <h2 id="workspace-title">
                Help patients see
                <br />
                <em>what comes next.</em>
              </h2>
              <p>
                Share upcoming visits and treatment steps through a focused
                patient portal, while your team manages care in the workspace.
              </p>
              <ul className="dc-benefits">
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  See upcoming appointments
                </li>
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  Review plans and clinical notes
                </li>
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  Access profile details and imaging
                </li>
              </ul>
            </div>

            <div
              className="dc-portal-preview"
              role="img"
              aria-label="Sample patient portal showing an upcoming appointment and a two-step treatment plan"
            >
              <div className="dc-preview-topbar">
                <span className="dc-preview-brand">
                  <span className="dc-preview-mark">
                    <Stethoscope size={14} />
                  </span>{" "}
                  DentCare
                </span>
                <span className="dc-preview-avatar" aria-hidden="true">
                  A
                </span>
              </div>
              <div className="dc-preview-content">
                <span className="dc-preview-kicker">
                  PATIENT PORTAL · SAMPLE VIEW
                </span>
                <h3>Appointments and care plan</h3>
                <div className="dc-preview-appointment">
                  <span className="dc-preview-calendar">
                    <CalendarDays size={19} />
                  </span>
                  <span>
                    <small>UPCOMING VISIT</small>
                    <strong>Your next appointment</strong>
                  </span>
                  <ArrowUpRight size={17} />
                </div>
                <div className="dc-preview-plan">
                  <div className="dc-plan-heading">
                    <span>Treatment plan</span>
                    <span>2 steps</span>
                  </div>
                  <div className="dc-plan-row completed">
                    <span>
                      <Check size={12} />
                    </span>
                    <span>Exam &amp; imaging</span>
                    <small>Complete</small>
                  </div>
                  <div className="dc-plan-row upcoming">
                    <span>2</span>
                    <span>Follow-up visit</span>
                    <small>Next</small>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className="dc-integration-section"
          id="integrations"
          aria-labelledby="integration-title"
        >
          <div className="dc-integration-inner">
            <div className="dc-integration-copy">
              <span className="dc-overline">Fohoos referral workflow</span>
              <h2 id="integration-title">
                A clear handoff to
                <br />
                <em>diagnostic services.</em>
              </h2>
              <p>
                Patients can use Fohoos to find and book lab tests or radiology.
                Fohoos manages the booking; DentCare does not sync accounts or
                send patient records in this workflow.
              </p>
              <Link className="dc-button" to="/integrations/fohoos">
                Explore the integration <ArrowRight size={17} />
              </Link>
            </div>
            <div className="dc-integration-card">
              <div className="dc-integration-card-head">
                <span className="dc-integration-icon">
                  <FlaskConical size={20} />
                </span>
                <span className="dc-integration-status">Workflow overview</span>
              </div>
              <strong>
                DentCare <ArrowRight size={15} /> Fohoos
              </strong>
              <p>
                Care plans stay in DentCare. Patients use Fohoos to find a
                provider and manage bookings.
              </p>
              <Link
                to="/integrations/fohoos"
                aria-label="View the Fohoos integration overview"
              >
                View workflow <ArrowUpRight size={15} />
              </Link>
            </div>
          </div>
        </section>

        <section
          className="dc-section dc-assistant-section"
          id="assistant"
          aria-labelledby="assistant-title"
        >
          <div className="dc-assistant-intro">
            <span className="dc-overline">
              <Sparkles size={15} /> DentCare Assistant
            </span>
            <h2 id="assistant-title">
              Product answers,
              <br />
              <em>plain and simple.</em>
            </h2>
            <p>
              Find quick guidance on appointments, patient records, and the
              Fohoos workflow. Clinical decisions stay with the care team.
            </p>
            <div className="dc-assistant-note">
              <ShieldCheck size={16} /> Product and workflow guidance—not a
              diagnosis.
            </div>
          </div>
          <div className="dc-answer-grid">
            {questions.map((item) => (
              <article className="dc-answer-card" key={item.question}>
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="dc-cta-section" aria-labelledby="cta-title">
          <span className="dc-overline">For current users</span>
          <h2 id="cta-title">Continue to your workspace.</h2>
          <p>
            Sign in to open your practice tools or patient portal.
          </p>
          <button className="dc-button" onClick={openWorkspace}>
            Sign in to DentCare <ArrowRight size={17} />
          </button>
        </section>
      </main>

      <footer className="dc-footer">
        <a className="dc-brand" href="#top" aria-label="DentCare, back to top">
          <span className="dc-brand-mark" aria-hidden="true">
            <Stethoscope size={18} />
          </span>
          <span>DentCare</span>
        </a>
        <p>Patient information shown in interface examples is fictional.</p>
        <Link className="dc-footer-link" to="/integrations/fohoos">
          Fohoos integration
        </Link>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>
    </div>
  )
}
