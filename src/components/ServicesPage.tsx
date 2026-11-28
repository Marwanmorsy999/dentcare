import { useState } from "react"
import { Link, useNavigate } from "react-router"
import {
  ArrowRight,
  Menu,
  Moon,
  Sparkles,
  Stethoscope,
  Sun,
  X,
  Activity,
  Smile,
  Bone,
  AlertCircle,
} from "lucide-react"
import { useTheme } from "../app/theme"
import "../styles/landing.css"
import "../styles/landing-redesign.css"
import "../styles/services.css"
import FloatingWidgets from "./FloatingWidgets"
import { BrandMark } from "./BrandLogo"

const services = [
  {
    icon: Activity,
    title: "Root canal treatment",
    text: "Document endodontic visits, imaging, and follow-ups on the patient record.",
  },
  {
    icon: Smile,
    title: "Cosmetic dentistry",
    text: "Track whitening, veneers, and aesthetic plans with clear next steps for patients.",
  },
  {
    icon: Bone,
    title: "Dental implants",
    text: "Keep surgical stages, referrals, and restorative plans together in one timeline.",
  },
  {
    icon: Sparkles,
    title: "Teeth whitening",
    text: "Schedule sessions and share aftercare notes through the patient portal.",
  },
  {
    icon: AlertCircle,
    title: "Emergency dentistry",
    text: "Triage urgent requests and keep same-day notes visible to the whole team.",
  },
]

const collage = [
  { src: "/dental-care-exam.png", alt: "Dental exam in clinic", className: "dc-svc-tile dc-svc-tile-a" },
  { src: "/dental-clinic-hero.png", alt: "Modern dental clinic", className: "dc-svc-tile dc-svc-tile-b" },
  { src: "/dental-care-smile.png", alt: "Patient smile after care", className: "dc-svc-tile dc-svc-tile-c" },
  { src: "/dental-care-hero.png", alt: "Dentist with patient", className: "dc-svc-tile dc-svc-tile-d" },
  { src: "/xray-periapical-36.png", alt: "Dental radiograph", className: "dc-svc-tile dc-svc-tile-e" },
]

export default function ServicesPage() {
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
    <div className="dental-site dc-services-site" id="top">
      <a className="dc-skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="dc-header">
        <div className="dc-header-inner">
          <Link className="dc-brand" to="/" aria-label="DentCare home">
            <span className="dc-brand-mark" aria-hidden="true">
              <BrandMark size={18} />
            </span>
            <span className="dc-brand-word">
              <strong>DentCare</strong>
              <small>Practice workspace</small>
            </span>
          </Link>

          <nav
            className={`dc-nav-links${menuOpen ? " is-open" : ""}`}
            id="primary-navigation"
            aria-label="Main navigation"
          >
            <Link to="/" onClick={closeMenu}>
              Platform
            </Link>
            <Link to="/services" onClick={closeMenu} aria-current="page">
              Services
            </Link>
            <a href="/#workspace" onClick={closeMenu}>
              Workspace
            </a>
            <Link to="/integrations/fohoos" onClick={closeMenu}>
              Fohoos integration
            </Link>
          </nav>

          <div className="dc-header-actions">
            <button
              className="dc-theme-toggle"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button className="dc-button dc-button-small" onClick={openWorkspace}>
              Access workspace
            </button>
            <button
              className="dc-menu-toggle"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="dc-svc-hero" aria-labelledby="svc-hero-title">
          <div className="dc-svc-collage" aria-hidden="true">
            {collage.map((tile) => (
              <figure key={tile.src} className={tile.className}>
                <img src={tile.src} alt="" loading="lazy" />
              </figure>
            ))}
          </div>
          <div className="dc-svc-hero-copy">
            <span className="dc-overline">
              <Sparkles size={14} /> Built around real dental care
            </span>
            <h1 id="svc-hero-title">
              Quality care,
              <br />
              <em>organized in one place.</em>
            </h1>
            <p>
              DentCare is practice software — not a clinic. These are the kinds
              of care pathways teams document every day: appointments, plans,
              imaging, and patient updates in a single workspace.
            </p>
            <div className="dc-svc-hero-actions">
              <button className="dc-button" onClick={openWorkspace}>
                Open the workspace <ArrowRight size={17} />
              </button>
              <a className="dc-text-link" href="#service-list">
                Browse care pathways <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        <section
          className="dc-svc-strip"
          aria-label="Care pathway types"
          id="service-list"
        >
          {services.map((item) => (
            <div className="dc-svc-strip-item" key={item.title}>
              <span className="dc-svc-strip-icon" aria-hidden="true">
                <item.icon size={22} strokeWidth={1.8} />
              </span>
              <span>{item.title}</span>
            </div>
          ))}
        </section>

        <section className="dc-section dc-svc-detail" aria-labelledby="svc-detail-title">
          <div className="dc-svc-detail-header">
            <span className="dc-overline">How teams use DentCare</span>
            <h2 id="svc-detail-title">
              Every pathway stays
              <br />
              on the patient record.
            </h2>
            <p>
              From emergency triage to implant stages, the same record holds
              visits, notes, images, and what the patient can see next.
            </p>
          </div>
          <div className="dc-svc-detail-grid">
            {services.map((item) => (
              <article className="dc-svc-card" key={item.title}>
                <span className="dc-svc-card-icon" aria-hidden="true">
                  <item.icon size={22} strokeWidth={1.8} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="dc-cta-section" aria-labelledby="svc-cta-title">
          <div className="dc-cta-inner">
            <span className="dc-overline">Ready when you are</span>
            <h2 id="svc-cta-title">Run care from one workspace.</h2>
            <p>Sign in to manage appointments, records, and the patient portal.</p>
            <button className="dc-button" onClick={openWorkspace}>
              Sign in to DentCare <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </main>

      <footer className="dc-footer">
        <Link className="dc-brand" to="/" aria-label="DentCare home">
          <span className="dc-brand-mark" aria-hidden="true">
            <BrandMark size={16} />
          </span>
          <span>DentCare</span>
        </Link>
        <p>Patient information shown in interface examples is fictional.</p>
        <Link className="dc-footer-link" to="/integrations/fohoos">
          Fohoos integration
        </Link>
        <span className="dc-footer-year">© 2026 DentCare</span>
      </footer>

      <FloatingWidgets />
    </div>
  )
}
