import { useState } from "react"
import { useNavigate } from "react-router"
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
  HeartHandshake,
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
    text: "A clear view of upcoming visits, requests, and the day ahead.",
  },
  {
    icon: Users,
    title: "Patient records",
    text: "The details your care team needs, together in one place.",
  },
  {
    icon: ClipboardList,
    title: "Treatment plans",
    text: "Keep recommendations, costs, and next steps easy to follow.",
  },
  {
    icon: FileText,
    title: "Clinical notes",
    text: "A thoughtful record of care, built around each patient.",
  },
]

const questions = [
  {
    question: "Is this a live dental clinic or booking service?",
    answer:
      "DentCare is an educational product demo, not a live clinic. All patient records and appointments are fictional, and the demo does not accept real bookings.",
  },
  {
    question: "What can I explore in the workspace?",
    answer:
      "Try the dentist, reception, administrator, and patient views. Each role has a different set of screens and permissions, including scheduling, records, treatment plans, and the patient portal.",
  },
  {
    question: "Does the patient portal show care plans and visits?",
    answer:
      "Yes. The sample patient view brings appointments, clinical notes, imaging, and treatment plans together so it is easy to understand what comes next.",
  },
  {
    question: "Can I use the demo on a phone?",
    answer:
      "The experience is responsive and works in modern mobile and desktop browsers.",
  },
]

export default function LandingPage() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()
  const [openQuestion, setOpenQuestion] = useState<number | null>(0)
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
            <a href="#care" onClick={closeMenu}>Your care</a>
            <a href="#workspace" onClick={closeMenu}>The workspace</a>
            <a href="#faq" onClick={closeMenu}>FAQ</a>
          </nav>

          <div className="dc-header-actions">
            <button
              className="dc-theme-toggle"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              title={isDark ? "Light mode" : "Dark mode"}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button className="dc-sign-in" onClick={openWorkspace}>
              Sign in
            </button>
            <button className="dc-button dc-button-small" onClick={openWorkspace}>
              Explore the demo <ArrowUpRight size={16} />
            </button>
            <button
              className="dc-menu-toggle"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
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
            <div className="dc-hero-copy">
              <span className="dc-eyebrow">
                <Sparkles size={15} /> A more thoughtful dental experience
              </span>
              <h1 id="hero-title">
                Dental care,
                <br />
                with a <em>clearer</em> plan.
              </h1>
              <p className="dc-hero-description">
                Appointments, treatment plans, and records—thoughtfully connected
                in one calm, easy-to-use place.
              </p>
              <div className="dc-hero-actions">
                <button className="dc-button" onClick={openWorkspace}>
                  Explore the workspace <ArrowRight size={17} />
                </button>
                <a className="dc-text-link" href="#care">
                  Take a look around <ArrowRight size={16} />
                </a>
              </div>
              <div className="dc-hero-note">
                <ShieldCheck size={17} />
                <span>One connected view for your care team and patients</span>
              </div>
            </div>

            <div className="dc-hero-visual">
              <img
                src="/dental-clinic-hero.png"
                alt="A dentist welcoming a patient in a bright, modern clinic"
                fetchPriority="high"
              />
              <div className="dc-photo-label">
                <span className="dc-photo-icon"><HeartHandshake size={18} /></span>
                <span>
                  <strong>Care, made more connected</strong>
                  <small>From first visit to follow-up</small>
                </span>
              </div>
              <div className="dc-photo-stamp" aria-hidden="true">
                <span>Made for</span>
                <strong>better<br />care days</strong>
                <Sparkles size={18} />
              </div>
            </div>
          </div>
          <div className="dc-hero-bottom" aria-label="Platform highlights">
            <span><Check size={15} /> Appointments in view</span>
            <span><Check size={15} /> Care plans made clear</span>
            <span><Check size={15} /> Your records, together</span>
          </div>
        </section>

        <section className="dc-section dc-care-section" id="care" aria-labelledby="care-title">
          <div className="dc-section-heading">
            <div>
              <span className="dc-overline">A calmer way to stay in sync</span>
              <h2 id="care-title">The details of care,<br /><em>all in one place.</em></h2>
            </div>
            <p>
              The right information should feel easy to find. DentCare brings the
              everyday parts of a dental visit into one considered experience.
            </p>
          </div>
          <div className="dc-module-grid">
            {modules.map((module, index) => (
              <article className="dc-module-card" key={module.title}>
                <div className="dc-module-topline">
                  <span className="dc-module-icon"><module.icon size={21} /></span>
                  <span className="dc-module-index">0{index + 1}</span>
                </div>
                <h3>{module.title}</h3>
                <p>{module.text}</p>
                <span className="dc-module-arrow" aria-hidden="true"><ArrowUpRight size={17} /></span>
              </article>
            ))}
          </div>
        </section>

        <section className="dc-workspace-section" id="workspace" aria-labelledby="workspace-title">
          <div className="dc-workspace-inner">
            <div className="dc-workspace-copy">
              <span className="dc-overline">For every side of the visit</span>
              <h2 id="workspace-title">One workspace.<br /><em>More peace of mind.</em></h2>
              <p>
                A thoughtful experience for the people providing care and the
                people receiving it. Clear next steps, without the extra noise.
              </p>
              <ul className="dc-benefits">
                <li><span><Check size={14} /></span> Purpose-built views for each role</li>
                <li><span><Check size={14} /></span> Clinical records and imaging together</li>
                <li><span><Check size={14} /></span> Treatment plans that are easy to follow</li>
              </ul>
              <button className="dc-button dc-button-light" onClick={openWorkspace}>
                Step inside <ArrowRight size={17} />
              </button>
            </div>

            <div className="dc-portal-preview" role="img" aria-label="Illustration of a patient portal">
              <div className="dc-preview-topbar">
                <span className="dc-preview-brand"><span className="dc-preview-mark"><Stethoscope size={14} /></span> DentCare</span>
                <span className="dc-preview-avatar" aria-hidden="true">A</span>
              </div>
              <div className="dc-preview-content">
                <span className="dc-preview-kicker">YOUR CARE, AT A GLANCE</span>
                <h3>A clear view of what&apos;s next.</h3>
                <div className="dc-preview-appointment">
                  <span className="dc-preview-calendar"><CalendarDays size={19} /></span>
                  <span><small>UPCOMING VISIT</small><strong>Your next appointment</strong></span>
                  <ArrowUpRight size={17} />
                </div>
                <div className="dc-preview-plan">
                  <div className="dc-plan-heading"><span>Treatment plan</span><span>2 steps</span></div>
                  <div className="dc-plan-line"><span><Check size={12} /></span><i /></div>
                  <div className="dc-plan-line upcoming"><span>2</span><i /></div>
                </div>
                <div className="dc-preview-foot"><ShieldCheck size={15} /> Your information, organized in one place</div>
              </div>
              <span className="dc-preview-caption">A sample view from the patient portal</span>
            </div>
          </div>
        </section>

        <section className="dc-section dc-faq-section" id="faq" aria-labelledby="faq-title">
          <div className="dc-faq-intro">
            <span className="dc-overline">A few helpful answers</span>
            <h2 id="faq-title">Good to know.</h2>
            <p>New here? Start with the essentials.</p>
          </div>
          <div className="dc-faq-list">
            {questions.map((item, index) => {
              const isOpen = openQuestion === index
              const answerId = `dc-faq-answer-${index}`
              return (
                <article className={`dc-faq-item${isOpen ? " is-open" : ""}`} key={item.question}>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={answerId}
                      onClick={() => setOpenQuestion(isOpen ? null : index)}
                    >
                      {item.question}
                      <span className="dc-faq-chevron"><ArrowRight size={16} /></span>
                    </button>
                  </h3>
                  {isOpen && <p id={answerId} className="dc-faq-answer">{item.answer}</p>}
                </article>
              )
            })}
          </div>
        </section>

        <section className="dc-cta-section" aria-labelledby="cta-title">
          <div className="dc-cta-decoration" aria-hidden="true"><Sparkles size={32} /></div>
          <span className="dc-overline">A better view of dental care</span>
          <h2 id="cta-title">See how it all fits together.</h2>
          <p>Explore the DentCare demo, from the practice desk to the patient portal.</p>
          <button className="dc-button" onClick={openWorkspace}>
            Explore the workspace <ArrowRight size={17} />
          </button>
        </section>
      </main>

      <footer className="dc-footer">
        <a className="dc-brand" href="#top" aria-label="DentCare, back to top">
          <span className="dc-brand-mark" aria-hidden="true"><Stethoscope size={18} /></span>
          <span>DentCare</span>
        </a>
        <p>Educational demo · All patient information is fictional.</p>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>
    </div>
  )
}
