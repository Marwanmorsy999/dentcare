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
  HeartHandshake,
  Image as ImageIcon,
  Menu,
  Moon,
  Quote,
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
    text: "Keep the schedule, visit requests, and follow-ups in clear view.",
  },
  {
    icon: Users,
    title: "Patient records",
    text: "Bring the right patient history and care details together.",
  },
  {
    icon: ClipboardList,
    title: "Treatment plans",
    text: "Make recommendations and next steps easier to understand.",
  },
  {
    icon: FileText,
    title: "Clinical notes",
    text: "Keep a readable record of decisions, visits, and progress.",
  },
  {
    icon: ImageIcon,
    title: "Imaging & diagnostics",
    text: "Keep dental images close to the patient record and care plan.",
  },
  {
    icon: ShieldCheck,
    title: "Role-based access",
    text: "Give clinicians, reception, administrators, and patients focused views.",
  },
]

const patientStories = [
  "The visit plan made it easier to understand what would happen next.",
  "Having appointments and care notes together made everything feel simpler.",
  "I could review the next step at my own pace before my visit.",
]

const questions = [
  {
    question: "Is DentCare a live dental clinic?",
    answer:
      "DentCare is a dental practice management platform. The records shown in this preview are fictional, and this public site does not accept real appointment bookings.",
  },
  {
    question: "What can the workspace help a practice manage?",
    answer:
      "Appointments, patient details, clinical notes, imaging, treatment plans, billing, and role-specific views for the care team and patients.",
  },
  {
    question: "How does the Fohoos connection work?",
    answer:
      "Fohoos helps people find and book lab tests and radiology. The integration page describes a patient-directed handoff; this preview does not sync accounts or send patient records.",
  },
  {
    question: "Does the DentCare Assistant provide clinical advice?",
    answer:
      "No. Assistant answers cover common product questions only. Diagnosis and treatment decisions always belong to a qualified dental professional.",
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
            <button className="dc-sign-in" onClick={openWorkspace}>
              Sign in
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
                <Sparkles size={15} /> A more thoughtful dental experience
              </span>
              <h1 id="hero-title">
                Every smile,
                <br />
                <em>well cared for.</em>
              </h1>
              <p className="dc-hero-description">
                Bring appointments, patient histories, treatment plans, and
                imaging into one calm, connected workspace.
              </p>
              <div className="dc-hero-actions">
                <button className="dc-button" onClick={openWorkspace}>
                  Explore DentCare <ArrowRight size={17} />
                </button>
                <Link className="dc-text-link" to="/integrations/fohoos">
                  See how Fohoos fits <ArrowRight size={16} />
                </Link>
              </div>
              <div className="dc-hero-note">
                <ShieldCheck size={17} />
                <span>Clear next steps for teams and patients</span>
              </div>
            </div>
            <div className="dc-hero-caption">
              <HeartHandshake size={18} />
              <span>Every visit, a little more personal</span>
            </div>
          </div>
          <div className="dc-hero-bottom" aria-label="Platform highlights">
            <span>
              <Check size={15} /> Practice + patient views
            </span>
            <span>
              <Check size={15} /> Plans, notes + imaging
            </span>
            <span>
              <Check size={15} /> One clearer care journey
            </span>
          </div>
        </section>

        <section className="dc-about-section" aria-labelledby="about-title">
          <div className="dc-about-copy">
            <span className="dc-overline">A simpler way to stay in sync</span>
            <h2 id="about-title">
              Thoughtful care,
              <br />
              <em>from first visit on.</em>
            </h2>
            <p>
              Keep the details of each visit connected—from the first
              appointment to a treatment plan patients can follow with
              confidence.
            </p>
            <button className="dc-button" onClick={openWorkspace}>
              Discover the workspace <ArrowRight size={17} />
            </button>
          </div>
          <div className="dc-about-mosaic">
            <figure className="dc-about-photo dc-about-photo-tall">
              <img
                src="/dental-care-exam.png"
                alt="A dentist gently examining a patient in a bright clinic"
                loading="lazy"
              />
            </figure>
            <figure className="dc-about-photo dc-about-photo-wide">
              <img
                src="/dental-care-smile.png"
                alt="A patient smiling during a routine dental exam"
                loading="lazy"
              />
            </figure>
            <div className="dc-about-stat">
              <span>Designed around</span>
              <strong>Every step</strong>
              <p>Care plans, visits, and follow-ups in one clear view.</p>
            </div>
            <figure className="dc-about-photo dc-about-photo-team">
              <img
                src="/dental-clinic-hero.png"
                alt="A dental professional in a welcoming modern practice"
                loading="lazy"
              />
            </figure>
          </div>
        </section>

        <section
          className="dc-section dc-care-section"
          id="care"
          aria-labelledby="care-title"
        >
          <div className="dc-section-heading">
            <div>
              <span className="dc-overline">
                One platform, every part of the visit
              </span>
              <h2 id="care-title">
                The daily work of care,
                <br />
                <em>made clearer.</em>
              </h2>
            </div>
            <p>
              Give every role a focused view of the information they need—from
              the first appointment request to the next treatment step.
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
              <span className="dc-overline">
                One clinical picture, shared clearly
              </span>
              <h2 id="workspace-title">
                Built around how
                <br />
                <em>care happens.</em>
              </h2>
              <p>
                Keep the practice team aligned and give patients a more
                understandable view of visits, plans, and what comes next.
              </p>
              <ul className="dc-benefits">
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  Clear, role-specific workspaces
                </li>
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  Records and imaging kept together
                </li>
                <li>
                  <span>
                    <Check size={14} />
                  </span>{" "}
                  Patient-friendly treatment plans
                </li>
              </ul>
              <button
                className="dc-button dc-button-light"
                onClick={openWorkspace}
              >
                Step inside <ArrowRight size={17} />
              </button>
            </div>

            <div
              className="dc-portal-preview"
              role="img"
              aria-label="Illustration of a patient portal"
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
                  YOUR CARE, AT A GLANCE
                </span>
                <h3>A clear view of what&apos;s next.</h3>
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
                  <div className="dc-plan-line">
                    <span>
                      <Check size={12} />
                    </span>
                    <i />
                  </div>
                  <div className="dc-plan-line upcoming">
                    <span>2</span>
                    <i />
                  </div>
                </div>
                <div className="dc-preview-foot">
                  <ShieldCheck size={15} /> Your information, organized in one
                  place
                </div>
              </div>
              <span className="dc-preview-caption">
                A sample view from the patient portal
              </span>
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
              <span className="dc-overline">
                A diagnostic pathway with Fohoos
              </span>
              <h2 id="integration-title">
                Make the next step
                <br />
                <em>easier to find.</em>
              </h2>
              <p>
                Fohoos helps people find and book lab tests and radiology.
                Explore a patient-directed workflow designed to connect a care
                plan with the next step—without hiding who handles the booking.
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
                Care plan in DentCare. Provider discovery and booking with
                Fohoos.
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
              Quick answers.
              <br />
              <em>Already here.</em>
            </h2>
            <p>
              Common product questions, answered in plain language so patients
              and practice teams can find their footing quickly.
            </p>
            <div className="dc-assistant-note">
              <ShieldCheck size={16} /> Product guidance only—not clinical
              advice.
            </div>
          </div>
          <div className="dc-answer-grid">
            {questions.map((item) => (
              <article className="dc-answer-card" key={item.question}>
                <div className="dc-answer-card-head">
                  <span className="dc-answer-icon">
                    <Sparkles size={15} />
                  </span>
                  <span>READY ANSWER</span>
                </div>
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="dc-testimonials-section"
          aria-labelledby="testimonials-title"
        >
          <div className="dc-testimonials-inner">
            <div className="dc-testimonials-heading">
              <span className="dc-overline">A more reassuring experience</span>
              <h2 id="testimonials-title">
                Good care starts
                <br />
                <em>with clarity.</em>
              </h2>
              <p>
                A sample of the kind of calmer, more connected patient journey
                DentCare is designed to support.
              </p>
            </div>
            <div className="dc-testimonial-grid">
              {patientStories.map((story, index) => (
                <article className="dc-testimonial-card" key={story}>
                  <div className="dc-testimonial-topline">
                    <span className="dc-quote-icon" aria-hidden="true">
                      <Quote size={18} />
                    </span>
                    <span>Illustrative feedback · 0{index + 1}</span>
                  </div>
                  <blockquote>“{story}”</blockquote>
                  <p>Sample patient experience</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="dc-cta-section" aria-labelledby="cta-title">
          <div className="dc-cta-decoration" aria-hidden="true">
            <Sparkles size={32} />
          </div>
          <span className="dc-overline">
            A better day for the whole care team
          </span>
          <h2 id="cta-title">See a clearer way to run care.</h2>
          <p>
            Explore the DentCare workspace, from practice operations to the
            patient portal.
          </p>
          <button className="dc-button" onClick={openWorkspace}>
            Access the workspace <ArrowRight size={17} />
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
        <p>Product preview · Sample patient information is fictional.</p>
        <Link className="dc-footer-link" to="/integrations/fohoos">
          Fohoos integration
        </Link>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>
    </div>
  )
}
