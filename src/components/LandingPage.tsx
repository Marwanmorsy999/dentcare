import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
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

const capabilities = [
  {
    icon: CalendarDays,
    title: "Appointments",
    text: "See the day clearly, from booking to follow-up.",
  },
  {
    icon: Users,
    title: "Patient records",
    text: "Keep details and visit history together.",
  },
  {
    icon: ClipboardList,
    title: "Treatment plans",
    text: "Make proposed care and next steps easy to follow.",
  },
  {
    icon: FileText,
    title: "Clinical notes",
    text: "Keep decisions and progress close to the record.",
  },
  {
    icon: ImageIcon,
    title: "Imaging",
    text: "Review dental images in their clinical context.",
  },
  {
    icon: ShieldCheck,
    title: "Patient access",
    text: "Give teams and patients the right view of care.",
  },
]

const questions = [
  {
    question: "Can patients review their treatment plan?",
    answer:
      "Yes. The patient portal shows appointments and treatment steps patients can review.",
  },
  {
    question: "Where do clinicians find notes and imaging?",
    answer:
      "They stay alongside the patient record, keeping relevant visit context together.",
  },
  {
    question: "How does Fohoos fit into the workflow?",
    answer:
      "Fohoos manages provider discovery and bookings. Patient records are not synced.",
  },
  {
    question: "Does DentCare Assistant give dental advice?",
    answer:
      "No. It answers product questions; clinical decisions stay with the care team.",
  },
]

function ProductScreenshot({
  src,
  alt,
  label,
  className = "",
  priority = false,
}: {
  src: string
  alt: string
  label: string
  className?: string
  priority?: boolean
}) {
  return (
    <figure className={`dc-product-shot ${className}`}>
      <div className="dc-product-chrome" aria-hidden="true">
        <span className="dc-product-status-dot" />
        <span className="dc-product-chrome-label">DentCare workspace</span>
        <span className="dc-product-chrome-mode">Sample view</span>
      </div>
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
      />
      <figcaption>
        <span>{label}</span>
        <span>Fictional sample data</span>
      </figcaption>
    </figure>
  )
}

function HeroSection({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  return (
    <section className="dc-home-hero" aria-labelledby="hero-title">
      <div className="dc-home-hero-inner">
        <div className="dc-home-hero-copy">
          <span className="dc-home-eyebrow">
            <Stethoscope size={15} aria-hidden="true" />
            Practice management, made clear
          </span>
          <h1 id="hero-title">
            Your entire practice <em>in one calm workspace.</em>
          </h1>
          <p className="dc-home-hero-description">
            Manage appointments, patient records, treatment plans, and imaging —
            all organized around the patient, not the software.
          </p>
          <div className="dc-home-actions">
            <button
              className="dc-home-button dc-home-button-primary"
              onClick={onOpenWorkspace}
            >
              Open the workspace <ArrowRight size={17} aria-hidden="true" />
            </button>
            <Link className="dc-home-text-link" to="/integrations/fohoos">
              See how Fohoos fits in <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="dc-home-human-note">
            <img src="/dental-care-exam.png" alt="" aria-hidden="true" />
            <span>
              <strong>Built around the people behind every visit</strong>
              <small>A more considered day for your whole team.</small>
            </span>
          </div>
        </div>

        <ProductScreenshot
          className="dc-home-hero-shot"
          src="/dentcare-workspace-preview.png"
          alt="DentCare practice dashboard showing today's schedule and clinical actions, using fictional sample data."
          label="A clear view of the day"
          priority
        />
      </div>

      <div className="dc-home-proof" aria-label="DentCare highlights">
        <div className="dc-home-proof-point">
          <Users size={19} aria-hidden="true" />
          <span>Built for dental teams</span>
        </div>
        <div className="dc-home-proof-point">
          <ShieldCheck size={19} aria-hidden="true" />
          <span>Patient portal included</span>
        </div>
        <div className="dc-home-proof-point">
          <FlaskConical size={19} aria-hidden="true" />
          <span>Clear handoff to diagnostics</span>
        </div>
      </div>
    </section>
  )
}

function CareSection() {
  return (
    <section className="dc-home-care" id="care" aria-labelledby="care-title">
      <div className="dc-home-care-inner">
        <ProductScreenshot
          className="dc-home-record-shot"
          src="/dentcare-patient-record-preview.png"
          alt="DentCare patient record with a care summary, record tabs, and clinical history. The displayed patient information is fictional."
          label="The patient record, in context"
        />

        <div className="dc-home-care-copy">
          <span className="dc-home-eyebrow">One record, a clearer picture</span>
          <h2 id="care-title">
            Less time finding things. <em>More time for care.</em>
          </h2>
          <p>
            The workspace follows the patient journey, so the details your team
            needs stay close to the work at hand.
          </p>
          <ul className="dc-home-capabilities">
            {capabilities.map((capability) => (
              <li key={capability.title}>
                <span className="dc-home-capability-icon">
                  <capability.icon size={17} aria-hidden="true" />
                </span>
                <span>
                  <strong>{capability.title}</strong>
                  <small>{capability.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

function PatientPortalCard() {
  return (
    <div
      className="dc-home-portal-card"
      role="img"
      aria-label="Sample patient portal showing an upcoming appointment, a two-step care plan, and a message from the practice."
    >
      <div className="dc-home-portal-header">
        <span className="dc-home-portal-brand">
          <span className="dc-home-portal-mark">
            <Stethoscope size={14} aria-hidden="true" />
          </span>
          DentCare <small>Patient portal</small>
        </span>
        <span className="dc-home-portal-avatar" aria-hidden="true">
          M
        </span>
      </div>
      <div className="dc-home-portal-body">
        <span className="dc-home-portal-kicker">YOUR CARE, AT A GLANCE</span>
        <h3>Your next visit</h3>
        <div className="dc-home-visit-card">
          <span className="dc-home-visit-icon">
            <CalendarDays size={19} aria-hidden="true" />
          </span>
          <span>
            <small>MONDAY · 9:30 AM</small>
            <strong>Routine check-up</strong>
            <small>With your dental care team</small>
          </span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </div>
        <div className="dc-home-plan-card">
          <div className="dc-home-plan-heading">
            <strong>Your care plan</strong>
            <span>Step 1 of 2</span>
          </div>
          <div className="dc-home-plan-step is-complete">
            <span aria-hidden="true">1</span>
            <span>Examination and imaging</span>
            <small>Reviewed</small>
          </div>
          <div className="dc-home-plan-step">
            <span aria-hidden="true">2</span>
            <span>Discuss next steps</span>
            <small>Upcoming</small>
          </div>
        </div>
        <div className="dc-home-portal-message">
          <span className="dc-home-message-dot" />
          Your practice has shared an update
          <ArrowRight size={14} aria-hidden="true" />
        </div>
      </div>
    </div>
  )
}

function PatientExperienceSection() {
  return (
    <section
      className="dc-home-patient-band"
      id="workspace"
      aria-labelledby="patient-title"
    >
      <div className="dc-home-patient-inner">
        <div className="dc-home-patient-copy">
          <span className="dc-home-eyebrow">
            <Users size={15} aria-hidden="true" /> A portal for the patient
          </span>
          <h2 id="patient-title">
            Help patients see <em>what comes next.</em>
          </h2>
          <p>
            Give patients a calmer way to follow appointments and care plans,
            while your team keeps the full clinical picture in DentCare.
          </p>
          <ul className="dc-home-patient-points">
            <li>Upcoming appointments and care steps</li>
            <li>Notes and imaging in one patient view</li>
            <li>A clear line between team and patient access</li>
          </ul>
        </div>
        <PatientPortalCard />
      </div>
    </section>
  )
}

const fohoosSteps = [
  {
    number: "01",
    title: "Find a provider",
    text: "The patient uses Fohoos to find a lab or radiology provider.",
  },
  {
    number: "02",
    title: "Manage the booking",
    text: "Fohoos handles provider details and the booking itself.",
  },
  {
    number: "03",
    title: "Continue care in DentCare",
    text: "The practice keeps the care plan and clinical record in DentCare.",
  },
]

function FohoosSection() {
  return (
    <section
      className="dc-home-fohoos"
      id="integrations"
      aria-labelledby="fohoos-title"
    >
      <div className="dc-home-fohoos-heading">
        <div>
          <span className="dc-home-eyebrow">
            <FlaskConical size={15} aria-hidden="true" /> Connected care
          </span>
          <h2 id="fohoos-title">
            A clear handoff to <em>diagnostic services.</em>
          </h2>
        </div>
        <p>
          Patients can use Fohoos to find and book diagnostic services. The
          handoff stays patient-directed: DentCare does not sync accounts or
          send patient records.
        </p>
      </div>

      <ol className="dc-home-fohoos-steps">
        {fohoosSteps.map((step) => (
          <li key={step.number}>
            <span className="dc-home-step-number">{step.number}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>

      <Link className="dc-home-button dc-home-button-secondary" to="/integrations/fohoos">
        Explore the integration <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </section>
  )
}

function AssistantSection() {
  return (
    <section
      className="dc-home-assistant"
      id="assistant"
      aria-labelledby="assistant-title"
    >
      <div className="dc-home-assistant-intro">
        <span className="dc-home-eyebrow">
          <Sparkles size={15} aria-hidden="true" /> DentCare Assistant
        </span>
        <h2 id="assistant-title">
          Product answers, <em>plain and simple.</em>
        </h2>
        <p>
          Quick guidance on the workspace, patient access, and connected care.
          Clinical decisions stay with qualified professionals.
        </p>
        <span className="dc-home-assistant-note">
          <ShieldCheck size={16} aria-hidden="true" />
          Product guidance, not a diagnosis
        </span>
      </div>
      <div className="dc-home-answer-grid">
        {questions.map((item) => (
          <article className="dc-home-answer" key={item.question}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function FinalCallToAction({ onOpenWorkspace }: { onOpenWorkspace: () => void }) {
  return (
    <section className="dc-home-cta" aria-labelledby="cta-title">
      <span className="dc-home-eyebrow">Care, connected around the patient</span>
      <h2 id="cta-title">Continue to your workspace.</h2>
      <p>Appointments, records, plans, and imaging — in one calm place.</p>
      <button
        className="dc-home-button dc-home-button-primary"
        onClick={onOpenWorkspace}
      >
        Open the workspace <ArrowRight size={17} aria-hidden="true" />
      </button>
      <small>
        Already using DentCare? <Link to="/login">Sign in</Link>
      </small>
    </section>
  )
}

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
    <div className="dental-site dc-home" id="top">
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
              The workspace
            </a>
            <a href="#workspace" onClick={closeMenu}>
              Patient portal
            </a>
            <a href="#integrations" onClick={closeMenu}>
              Fohoos
            </a>
            <a href="#assistant" onClick={closeMenu}>
              Questions
            </a>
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
              {isDark ? (
                <Sun size={17} aria-hidden="true" />
              ) : (
                <Moon size={17} aria-hidden="true" />
              )}
            </button>
            <button
              className="dc-button dc-button-small"
              onClick={openWorkspace}
            >
              Open workspace <ArrowUpRight size={16} aria-hidden="true" />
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
              {menuOpen ? (
                <X size={20} aria-hidden="true" />
              ) : (
                <Menu size={20} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        <HeroSection onOpenWorkspace={openWorkspace} />
        <CareSection />
        <PatientExperienceSection />
        <FohoosSection />
        <AssistantSection />
        <FinalCallToAction onOpenWorkspace={openWorkspace} />
      </main>

      <footer className="dc-footer">
        <a className="dc-brand" href="#top" aria-label="DentCare, back to top">
          <span className="dc-brand-mark" aria-hidden="true">
            <Stethoscope size={18} />
          </span>
          <span>DentCare</span>
        </a>
        <p>Screenshots use fictional example data.</p>
        <Link className="dc-footer-link" to="/integrations/fohoos">
          Fohoos integration
        </Link>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>
    </div>
  )
}
