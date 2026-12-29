import { useEffect, useRef, useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardList,
  FlaskConical,
  Image as ImageIcon,
  Lightbulb,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from "lucide-react"
import { useTheme } from "../app/theme"
import "../styles/site.css"
import FloatingWidgets from "./FloatingWidgets"
import { BrandMark } from "./BrandLogo"

const capabilities = [
  {
    icon: CalendarDays,
    title: "Appointments",
    text: "Book, reschedule and track visits, with patient requests waiting for review.",
  },
  {
    icon: Users,
    title: "Clinic Records",
    text: "Patients, dental records, billing and reports in one hub.",
  },
  {
    icon: ClipboardList,
    title: "Plans & prescriptions",
    text: "Plan care, set fees, publish to the patient and issue prescriptions with allergy checks.",
  },
  {
    icon: ImageIcon,
    title: "Notes & imaging",
    text: "SOAP notes, addenda, radiographs and confirmed scan readings on the record.",
  },
  {
    icon: Sparkles,
    title: "AI Assistant",
    text: "Ask about clinic data or tell it to do a task: book a visit, add a note, prescription, plan, stock change or lab order.",
  },
  {
    icon: Lightbulb,
    title: "Doctor Advisor",
    text: "Dentist-only review of patients who need attention, with every point linked to a fact in the record.",
  },
  {
    icon: BookOpen,
    title: "Drug Library",
    text: "Dentist-only reference of 400+ medicines from openFDA, with interaction and allergy checks.",
  },
  {
    icon: ShieldCheck,
    title: "Four roles, clear limits",
    text: "Administrator, dentist, receptionist and patient each see only their own area.",
  },
]

const questions = [
  {
    question: "What can the AI Assistant do?",
    answer:
      "It answers from clinic data and completes tasks you ask for: books or updates appointments, adds clinical notes and prescriptions, creates treatment plans, changes stock and adds lab orders. It uses your own permissions and logs every action.",
  },
  {
    question: "Who can use which AI features?",
    answer:
      "Every role has its own questions and limits. Dentists get the Doctor Advisor, AI scan reading, plan drafting and the Drug Library. Reception works with bookings, billing and stock. Patients can ask about their own record and request an appointment.",
  },
  {
    question: "How is safety handled?",
    answer:
      "A prescription is refused when it matches a recorded allergy. Plans start as Draft until a dentist saves or publishes them. A patient request is not a confirmed booking. AI drafts need a clinician to review them.",
  },
  {
    question: "Does the AI replace the dentist?",
    answer:
      "No. It reads the record and prepares drafts or suggestions. Clinical decisions stay with the dentist, and patients see only their own published information.",
  },
]

/** Fades sections in as they scroll into view; skipped for reduced motion. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const targets = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]"))
    if (!("IntersectionObserver" in window)) return
    el.classList.add("reveal-ready")
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible")
            io.unobserve(e.target)
          }
        }),
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    )
    targets.forEach((t) => io.observe(t))
    return () => io.disconnect()
  }, [])
  return root
}

export default function LandingPage() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const rootRef = useReveal()

  function openWorkspace() {
    setMenuOpen(false)
    navigate("/login")
  }

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="dental-site" id="top" ref={rootRef}>
      <a className="dc-skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="dc-header">
        <div className="dc-header-inner">
          <a className="dc-brand" href="#top" aria-label="DentCare home">
            <BrandMark size={34} />
            <span className="dc-wordmark">DentCare</span>
          </a>

          <nav
            className={`dc-nav-links${menuOpen ? " is-open" : ""}`}
            id="primary-navigation"
            aria-label="Main navigation"
          >
            <a href="#care" onClick={closeMenu}>Platform</a>
            <Link to="/services" onClick={closeMenu}>Services</Link>
            <a href="#workspace" onClick={closeMenu}>Workspace</a>
            <a href="#assistant" onClick={closeMenu}>Assistant</a>
            <Link to="/integrations/fohoos" onClick={closeMenu}>Fohoos integration</Link>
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
            <button className="dc-button dc-button-small" onClick={openWorkspace}>
              Access workspace <ArrowUpRight size={16} />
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
              <span className="dc-eyebrow">Practice management for dental teams</span>
              <h1 id="hero-title">Your practice, in one workspace.</h1>
              <p className="dc-hero-description">
                Manage appointments, clinic records, billing, treatment plans
                and imaging, with an AI assistant that answers from clinic data
                and completes tasks, in focused views for your team and your
                patients.
              </p>
              <div className="dc-hero-actions">
                <button className="dc-button dc-button-lg" onClick={openWorkspace}>
                  Open the workspace <ArrowRight size={18} />
                </button>
                <Link className="dc-text-link" to="/integrations/fohoos">
                  Explore the Fohoos workflow <ArrowRight size={16} />
                </Link>
              </div>
            </div>
            <figure className="dc-hero-media">
              <img
                src="/dental-care-smile.webp"
                alt="A patient smiling during a gentle dental checkup"
                fetchPriority="high"
              />
            </figure>
          </div>
          <div className="dc-hero-bottom" aria-label="Platform highlights">
            <span><Check size={16} /> Practice and patient workspaces</span>
            <span><Check size={16} /> Notes, plans, prescriptions and imaging</span>
            <span><Check size={16} /> AI assistant that does tasks</span>
            <span><Check size={16} /> Patient-directed Fohoos handoff</span>
          </div>
        </section>

        <section className="dc-showcase" aria-labelledby="showcase-title">
          <div className="dc-showcase-inner">
            <div className="dc-showcase-head" data-reveal>
              <span className="dc-overline">The workspace</span>
              <h2 id="showcase-title">A calm view of the whole day.</h2>
              <p className="dc-lead">
                Key counts, today's schedule and quick actions are the first
                thing your team sees when they sign in.
              </p>
            </div>
            <figure className="dc-browser" data-reveal>
              <div className="dc-browser-bar" aria-hidden="true">
                <span /><span /><span />
                <small>DentCare · Dashboard</small>
              </div>
              <img
                src="/workspace-dashboard.webp"
                width={1800}
                height={1025}
                loading="lazy"
                alt="The DentCare dashboard showing today's schedule, key counts, and quick actions"
              />
            </figure>
          </div>
        </section>

        <section className="dc-care" id="care" aria-labelledby="care-title">
          <div className="dc-care-inner">
            <div className="dc-care-aside" data-reveal>
              <span className="dc-overline">What stays together</span>
              <h2 id="care-title">One patient record. Everything around it.</h2>
              <p className="dc-lead">
                Scheduling, documentation, plans, prescriptions, billing and
                imaging live in the same place so the team stops hunting across
                tools.
              </p>
              <figure className="dc-care-photo">
                <img
                  src="/dental-clinic-hero.webp"
                  alt="A calm, modern dental treatment room"
                  loading="lazy"
                />
              </figure>
            </div>
            <ol className="dc-feature-list">
              {capabilities.map((item, i) => (
                <li className="dc-feature" key={item.title} data-reveal>
                  <span className="dc-feature-num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3>
                      <item.icon size={18} strokeWidth={1.6} aria-hidden="true" />
                      {item.title}
                    </h3>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="dc-portal" id="workspace" aria-labelledby="workspace-title">
          <div className="dc-split">
            <div className="dc-split-copy" data-reveal>
              <span className="dc-overline">Patient portal</span>
              <h2 id="workspace-title">Patients see what happens next.</h2>
              <p>
                Upcoming visits, treatment steps, notes and imaging in a focused
                view. Patients open their own record directly and can ask the
                AI about their own care. Your team works in the full workspace;
                patients get only what they need.
              </p>
              <ul className="dc-benefits">
                <li><span><Check size={14} /></span>Upcoming appointments and visit requests</li>
                <li><span><Check size={14} /></span>Treatment plan steps</li>
                <li><span><Check size={14} /></span>Clinical notes, imaging and their own profile</li>
                <li><span><Check size={14} /></span>Ask about my care, answered from their own record</li>
              </ul>
            </div>

            <div
              className="dc-portal-preview"
              data-reveal
              role="img"
              aria-label="Sample patient portal showing an upcoming appointment and a two-step treatment plan"
            >
              <div className="dc-preview-topbar">
                <span className="dc-preview-brand">
                  <BrandMark size={24} />
                  DentCare
                </span>
                <span className="dc-preview-avatar" aria-hidden="true">A</span>
              </div>
              <div className="dc-preview-content">
                <span className="dc-preview-kicker">Patient portal</span>
                <h3>Appointments & care plan</h3>
                <div className="dc-preview-appointment">
                  <span className="dc-preview-calendar"><CalendarDays size={18} /></span>
                  <span>
                    <small>Upcoming</small>
                    <strong>Your next appointment</strong>
                  </span>
                  <ArrowUpRight size={16} />
                </div>
                <div className="dc-preview-plan">
                  <div className="dc-preview-plan-head">
                    <span>Treatment plan</span>
                    <span>2 steps</span>
                  </div>
                  <div className="dc-preview-step is-done">
                    <span className="dc-step-num">1</span>
                    <span>Exam & imaging</span>
                    <span className="dc-step-status">Done</span>
                  </div>
                  <div className="dc-preview-step">
                    <span className="dc-step-num">2</span>
                    <span>Follow-up visit</span>
                    <span className="dc-step-status">Next</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="dc-split" aria-labelledby="fohoos-title">
          <div className="dc-split-copy" data-reveal>
            <span className="dc-overline">Referral workflow</span>
            <h2 id="fohoos-title">A clear handoff to diagnostics.</h2>
            <p>
              Patients use Fohoos to find and book lab tests or radiology.
              Fohoos owns the booking. DentCare keeps the care plan. No account
              syncing, no record transfer.
            </p>
            <Link className="dc-button" to="/integrations/fohoos">
              Explore the integration <ArrowRight size={16} />
            </Link>
          </div>

          <div className="dc-fohoos-card" data-reveal>
            <div className="dc-fohoos-card-top">
              <span className="dc-fohoos-icon"><FlaskConical size={26} strokeWidth={1.5} /></span>
              <span className="dc-fohoos-badge">Workflow</span>
            </div>
            <p className="dc-fohoos-flow">
              DentCare <span><ArrowRight size={16} /></span> Fohoos
            </p>
            <p className="dc-fohoos-desc">
              Care plan stays here. Patient discovers a provider and books on Fohoos.
            </p>
            <Link className="dc-text-link" to="/integrations/fohoos">
              View workflow <ArrowUpRight size={15} />
            </Link>
          </div>
        </section>

        <section className="dc-section" id="assistant" aria-labelledby="assistant-title">
          <div className="dc-section-head" data-reveal>
            <span className="dc-overline">AI in DentCare</span>
            <h2 id="assistant-title">Answers from your data. Tasks done for you.</h2>
            <p className="dc-lead">
              The clinic AI Assistant works inside each role's permissions. Ask
              a question or tell it to do a task. Every action is logged, and
              clinical decisions stay with the dentist.
            </p>
          </div>
          <div className="dc-qa-list">
            {questions.map((item) => (
              <article className="dc-qa-item" key={item.question} data-reveal>
                <h3>{item.question}</h3>
                <p>{item.answer}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="dc-cta-section" aria-labelledby="cta-title" data-reveal>
          <div className="dc-cta-inner">
            <div>
              <span className="dc-overline">Ready when you are</span>
              <h2 id="cta-title">Open your workspace.</h2>
              <p>Sign in to the practice tools or patient portal.</p>
            </div>
            <button className="dc-button dc-button-light dc-button-lg" onClick={openWorkspace}>
              Sign in to DentCare <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </main>

      <footer className="dc-footer">
        <a className="dc-brand" href="#top" aria-label="DentCare, back to top">
          <BrandMark size={28} />
          <span className="dc-wordmark">DentCare</span>
        </a>
        <Link className="dc-footer-link" to="/integrations/fohoos">Fohoos integration</Link>
        <span>© 2026 DentCare</span>
      </footer>

      <FloatingWidgets />
    </div>
  )
}
