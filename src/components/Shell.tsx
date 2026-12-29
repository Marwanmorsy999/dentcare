import { useEffect, useState } from "react"
import { BrandMark } from "./BrandLogo"
import { usePractice } from "../app/practice"
import { Link, Outlet, useLocation, useNavigate } from "react-router"
import {
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  CreditCard,
  FileChartColumn,
  FileText,
  Image,
  LayoutDashboard,
  LogOut,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Sun,
  Users,
  UserRoundPlus,
  Bell,
  LockKeyhole,
  PanelLeft,
  PanelLeftClose,
  Sparkles,
  Lightbulb,
  BookOpen,
  X,
} from "lucide-react"
import { useTheme } from "../app/theme"
import { supabase } from "../lib/supabase"
import { PRESENTATION_ROLES, presentationMode, type PresentationRole } from "../app/demo"
import { enterAsRole } from "../app/session"
import { patients, refreshPatients } from "../app/patients"
import { refreshAppointments, startAppointmentSync } from "../app/appointments"
import { refreshPractice } from "../app/practice"
import {
  ADMIN_DATA_EVENT,
  loadAuditEvents,
  type AuditEvent,
} from "../app/admin"

type Role = "dentist" | "hygienist" | "receptionist" | "admin" | "patient"
const profiles = {
  dentist: { role: "Dentist", section: "Workspace" },
  hygienist: { role: "Dental hygienist", section: "Workspace" },
  receptionist: { role: "Receptionist", section: "Workspace" },
  admin: { role: "Administrator", section: "Administration" },
  patient: { role: "Patient", section: "My care" },
}
const icons = {
  dashboard: LayoutDashboard,
  patients: Users,
  appointments: CalendarDays,
  records: FileChartColumn,
  treatments: ClipboardList,
  prescriptions: FileText,
  imaging: Image,
  billing: CreditCard,
  reports: ChartNoAxesCombined,
  settings: Settings,
  users: UserRoundPlus,
  access: ShieldCheck,
  audit: FileText,
  myAppointments: CalendarDays,
  request: CalendarDays,
  myPlan: ClipboardList,
  profile: Users,
  notes: FileText,
  stethoscope: Stethoscope,
  assistant: Sparkles,
  advisor: Lightbulb,
  library: BookOpen,
}
const nav: Record<
  Role,
  {
    label: string
    to: string
    icon: keyof typeof icons
    count?: string
  }[]
> = {
  dentist: [
    { label: "Dashboard", to: "/dashboard", icon: "dashboard" },
    { label: "Front desk", to: "/front-desk", icon: "appointments" },
    { label: "Patients", to: "/patients", icon: "patients" },
    { label: "Appointments", to: "/appointments", icon: "appointments" },
    { label: "Dental Records", to: "/patients", icon: "records" },
    { label: "Treatment Plans", to: "/treatment-plans", icon: "treatments" },
    { label: "Prescriptions", to: "/prescriptions", icon: "prescriptions" },
    { label: "Drug Library", to: "/drug-library", icon: "library" },
    { label: "Imaging", to: "/imaging", icon: "imaging" },
    { label: "Billing", to: "/billing", icon: "billing" },
    { label: "Reports", to: "/reports", icon: "reports" },
    { label: "AI Assistant", to: "/assistant", icon: "assistant" },
    { label: "Doctor Advisor", to: "/advisor", icon: "advisor" },
    { label: "Settings", to: "/settings", icon: "settings" },
  ],
  hygienist: [
    { label: "Dashboard", to: "/dashboard", icon: "dashboard" },
    { label: "Front desk", to: "/front-desk", icon: "appointments" },
    { label: "Patients", to: "/patients", icon: "patients" },
    { label: "Appointments", to: "/appointments", icon: "appointments" },
    { label: "Dental Records", to: "/patients", icon: "records" },
    { label: "Treatment Plans", to: "/treatment-plans", icon: "treatments" },
    { label: "Drug Library", to: "/drug-library", icon: "library" },
    { label: "Imaging", to: "/imaging", icon: "imaging" },
    { label: "AI Assistant", to: "/assistant", icon: "assistant" },
  ],
  receptionist: [
    { label: "Dashboard", to: "/dashboard", icon: "dashboard" },
    { label: "Front desk", to: "/front-desk", icon: "appointments" },
    { label: "Patients", to: "/patients", icon: "patients" },
    { label: "Appointments", to: "/appointments", icon: "appointments" },
    { label: "Billing", to: "/billing", icon: "billing" },
    { label: "Drug Library", to: "/drug-library", icon: "library" },
    { label: "AI Assistant", to: "/assistant", icon: "assistant" },
  ],
  admin: [
    { label: "AI Assistant", to: "/assistant", icon: "assistant" },
    { label: "Drug Library", to: "/drug-library", icon: "library" },
    { label: "Manage Users", to: "/admin/users", icon: "users" },
    { label: "Access & roles", to: "/admin/roles", icon: "access" },
    { label: "Audit log", to: "/admin/audit", icon: "audit" },
    { label: "Settings", to: "/admin/settings", icon: "settings" },
  ],
  patient: [
    { label: "My dental chart", to: "/my/chart", icon: "records" },
    { label: "My imaging", to: "/my/imaging", icon: "imaging" },
    { label: "My clinical notes", to: "/my/notes", icon: "notes" },
    { label: "My appointments", to: "/my/appointments", icon: "myAppointments" },
    { label: "Request appointment", to: "/my/request-appointment", icon: "request" },
    { label: "My treatment plan", to: "/my/treatment-plan", icon: "myPlan" },
    { label: "Ask about my care", to: "/my/assistant", icon: "assistant" },
    { label: "My profile", to: "/my/profile", icon: "profile" },
  ],
}

function isNavActive(to: string, label: string, pathname: string): boolean {
  if (label === "Dental Records") {
    return (
      pathname.includes("/chart") ||
      pathname.includes("/notes") ||
      pathname.includes("/diagnosis")
    )
  }
  if (label === "Patients") {
    if (pathname === "/patients") return true
    const isPatientSubPage = pathname.startsWith("/patients/")
    if (
      isPatientSubPage &&
      !pathname.includes("/chart") &&
      !pathname.includes("/notes") &&
      !pathname.includes("/diagnosis") &&
      !pathname.includes("treatment-plan") &&
      !pathname.includes("imaging") &&
      !pathname.includes("billing")
    )
      return true
    return false
  }
  if (to === "/imaging" && pathname.includes("imaging")) return true
  if (to === "/billing" && pathname.includes("billing")) return true
  if (
    to === "/treatment-plans" &&
    (pathname.startsWith("/treatment-plans") || pathname.includes("treatment-plan"))
  )
    return true
  if (to === "/prescriptions" && pathname.includes("prescriptions")) return true
  if (to === "/appointments" && pathname.includes("appointment")) return true
  if (to === "/dashboard" && (pathname === "/" || pathname === "/dashboard"))
    return true
  return pathname === to
}

function getInitials(fullName: string) {
  const cleaned = fullName.replace(/\b(Dr|Mr|Mrs|Ms|Prof)\.?\b/gi, "").trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "NA"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const practice = usePractice()
  const { isDark, toggleTheme } = useTheme()
  // Public marketing pages — no dashboard chrome
  const isLanding =
    location.pathname === "/" ||
    location.pathname.startsWith("/landing") ||
    location.pathname.startsWith("/welcome") ||
    location.pathname === "/integrations/fohoos" ||
    location.pathname === "/services" ||
    location.pathname.startsWith("/services/")

  // The role is only trusted once the signed-in account has been verified against the database.
  const [role, setRole] = useState<Role>("patient")
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState("")
  const [userDisplayName, setUserDisplayName] = useState("")
  const [userEmail, setUserEmail] = useState("")
  const [dataError, setDataError] = useState("")
  useEffect(() => {
    if (isLanding) return
    let cancelled = false
    async function hydrateVerifiedUser() {
      const session = await supabase.auth.getSession()
      if (cancelled) return
      if (!session?.user?.id) {
        setAuthReady(true)
        if (location.pathname !== "/login" && location.pathname !== "/register") navigate("/login")
        return
      }
      let profileData: any
      try {
        const { data } = await supabase.from("user_profiles")
          .select("role,account_status,display_name,email")
          .eq("id", session.user.id).single()
        profileData = data
      } catch {
        await supabase.auth.signOut().catch(() => undefined)
        if (!cancelled) {
          setAuthReady(true)
          if (location.pathname !== "/login") navigate("/login")
        }
        return
      }
      if (!profileData || profileData.account_status !== "active") {
        await supabase.auth.signOut().catch(() => undefined)
        if (!cancelled) {
          setAuthReady(true)
          if (location.pathname !== "/login") navigate("/login")
        }
        return
      }
      const value = String(profileData.role).toLowerCase()
      const mapped: Role =
        value === "admin" ? "admin" :
        value === "receptionist" ? "receptionist" :
        value === "patient" ? "patient" :
        value === "hygienist" ? "hygienist" : "dentist"
      try {
        const refreshTasks: Promise<unknown>[] = [
          refreshPatients({ includeMedicalData: mapped !== "receptionist" }),
          refreshAppointments(),
        ]
        // Portal accounts do not have access to staff-only practice settings.
        if (mapped !== "patient") refreshTasks.push(refreshPractice())
        await Promise.all(refreshTasks)
      } catch (error) {
        if (!cancelled) setAuthError(error instanceof Error ? error.message : "Workspace records could not be loaded.")
      }
      if (cancelled) return
      setRole(mapped)
      setUserDisplayName(String(profileData.display_name ?? "").trim())
      setUserEmail(String(profileData.email ?? session.user.email ?? "").trim())
      void supabase.rpc("touch_last_active", {}).catch(() => undefined)
      setAuthReady(true)
      if (location.pathname === "/login" || location.pathname === "/register") {
        navigate(mapped === "patient" ? "/my/appointments" : mapped === "admin" ? "/admin/users" : "/dashboard")
      }
    }
    void hydrateVerifiedUser()
    return () => { cancelled = true }
  }, [isLanding, navigate])

  // Staff see colleagues' bookings and check-ins within seconds, not at the next sign-in.
  useEffect(() => {
    if (!authReady || role === "patient") return
    return startAppointmentSync()
  }, [authReady, role])

  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("dentcare-sidebar-collapsed") === "true",
  )
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 780px)").matches,
  )
  const [searchText, setSearchText] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifications, setNotifications] = useState<AuditEvent[]>(loadAuditEvents)
  const [notificationsSeen, setNotificationsSeen] = useState(0)
  const [bellOpen, setBellOpen] = useState(false)
  const profile = { ...profiles[role], name: userDisplayName || userEmail || profiles[role].role }
  const sidebarCollapsed = collapsed && !isMobile

  useEffect(() => {
    localStorage.setItem("dentcare-sidebar-collapsed", String(collapsed))
  }, [collapsed])

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 780px)")
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener("change", handler)
    return () => mq.removeEventListener("change", handler)
  }, [])

  useEffect(() => {
    const onDataError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail
      setDataError(detail || "A change could not be saved. Reload the page and try again.")
    }
    window.addEventListener("dentcare-data-error", onDataError)
    return () => window.removeEventListener("dentcare-data-error", onDataError)
  }, [])

  useEffect(() => {
    const refresh = () => setNotifications(loadAuditEvents())
    window.addEventListener(ADMIN_DATA_EVENT, refresh)
    return () => window.removeEventListener(ADMIN_DATA_EVENT, refresh)
  }, [])

  const searchableItems: {
    label: string
    route: string
    roles: Role[]
    keywords: string
  }[] = [
    {
      label: "Dashboard",
      route: "/dashboard",
      roles: ["dentist", "receptionist"],
      keywords: "overview home",
    },
    {
      label: "Patient register",
      route: "/patients",
      roles: ["dentist", "receptionist"],
      keywords: "patient profile list choose record",
    },
    {
      label: "Treatment plan",
      route: "/treatment-plans",
      roles: ["dentist"],
      keywords: "plan procedures costs",
    },
    {
      label: "Front desk",
      route: "/front-desk",
      roles: ["dentist", "hygienist", "receptionist"],
      keywords: "check in waiting room walk-in queue doctors today board recall",
    },
    {
      label: "Appointments",
      route: "/appointments",
      roles: ["dentist", "receptionist"],
      keywords: "calendar schedule booking",
    },
    {
      label: "Manage appointment",
      route: "/appointments/manage",
      roles: ["dentist", "receptionist"],
      keywords: "reschedule cancel booking",
    },
    {
      label: "Billing",
      route: "/billing",
      roles: ["dentist", "receptionist"],
      keywords: "invoice payment receipt",
    },
    {
      label: "Imaging",
      route: "/imaging",
      roles: ["dentist"],
      keywords: "xray bitewing periapical",
    },
    {
      label: "Prescriptions and drug reference",
      route: "/prescriptions",
      roles: ["dentist", "hygienist"],
      keywords: "medication interaction checker formulary drugs",
    },
    {
      label: "Manage users",
      route: "/admin/users",
      roles: ["admin"],
      keywords: "accounts access roles create edit reset",
    },
    {
      label: "Access & roles",
      route: "/admin/roles",
      roles: ["admin"],
      keywords: "permissions role matrix dentist hygienist receptionist",
    },
    {
      label: "Audit log",
      route: "/admin/audit",
      roles: ["admin"],
      keywords: "security activity account changes export",
    },
    {
      label: "Administrator settings",
      route: "/admin/settings",
      roles: ["admin"],
      keywords: "session timeout secure sign-in notifications portal",
    },
    {
      label: "My appointments",
      route: "/my/appointments",
      roles: ["patient"],
      keywords: "visits bookings",
    },
    {
      label: "Request appointment",
      route: "/my/request-appointment",
      roles: ["patient"],
      keywords: "request booking",
    },
    {
      label: "My treatment plan",
      route: "/my/treatment-plan",
      roles: ["patient"],
      keywords: "my plan costs",
    },
    ...patients.map((p) => ({
      label: `${p.name} · ${p.id}`,
      route: `/patients/${p.slug}`,
      roles: ["dentist", "receptionist"] as Role[],
      keywords: `${p.name} ${p.id} ${p.dob} patient record chart`,
    })),
  ]

  const filteredSearch = searchableItems
    .filter((item) => item.roles.includes(role))
    .filter((item) => {
      if (!searchText.trim()) return true
      const q = searchText.toLowerCase()
      return (
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
      )
    })
    .slice(0, 6)

  function navigateFromSearch(route: string) {
    navigate(route)
    setSearchOpen(false)
    setSearchText("")
  }

  function submitSearch() {
    if (filteredSearch[0]) navigateFromSearch(filteredSearch[0].route)
  }

  const [switchError, setSwitchError] = useState("")
  async function switchTo(target: PresentationRole) {
    setSwitchError("")
    try {
      await supabase.auth.signOut().catch(() => undefined)
      const path = await enterAsRole(target.role)
      // Full reload so nothing from the previous account stays in memory.
      window.location.assign(path)
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : "Could not switch account.")
    }
  }

  function signOut() {
    void supabase.auth.signOut().catch(() => undefined).finally(() => {
      // Full reload so no patient or billing data stays in memory for the next person.
      window.location.assign("/login")
    })
  }

  if (isLanding) {
    return <Outlet context={{ role }} />
  }
  if (!authReady) {
    return <main className="auth-loading" role="status">Verifying your DentCare session…</main>
  }

  return (
    <div className="app-shell">
      <style>{`
        .sidebar nav a { transition: background 150ms ease, color 150ms ease; }
        .top-search { transition: border-color 200ms ease, box-shadow 200ms ease, background 200ms ease, min-width 200ms ease; }
        .bell-button.has-unread { animation: dentcare-bell-pulse 1.6s ease-in-out infinite; }
        @keyframes dentcare-bell-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(194,72,63,.45); } 50% { box-shadow: 0 0 0 8px rgba(194,72,63,0); } }
        .sidebar-toggle { background: none; border: none; color: #b3c7c5; margin-left: auto; display: grid; place-items: center; padding: 4px; border-radius: 8px; }
        .sidebar-toggle:hover { background: rgba(255,255,255,.08); color: #fff; }
        .sidebar.collapsed { width: 64px; padding: 22px 8px; }
        .sidebar.collapsed .brand { justify-content: center; gap: 0; }
        .sidebar.collapsed .org-card, .sidebar.collapsed .nav-label, .sidebar.collapsed .sidebar-bottom { display: none; }
        .sidebar.collapsed nav a { justify-content: center; padding: 0; gap: 0; }
        .sidebar.collapsed nav a span, .sidebar.collapsed nav a small { display: none; }
        .workspace.sidebar-collapsed { margin-left: 64px; width: calc(100% - 64px); }
        @media (max-width: 780px) { .sidebar-toggle { display: none; } }
      `}</style>
      {mobileNavOpen && (
        <div
          className="mobile-overlay open"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`sidebar ${mobileNavOpen ? "mobile-open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}
      >
        <div className="brand">
          <BrandMark size={30} />
          {!sidebarCollapsed && <strong>DentCare</strong>}
          <button
            className="sidebar-toggle"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
          >
            {sidebarCollapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button className="mobile-close" onClick={() => setMobileNavOpen(false)}>
            <X size={18} />
          </button>
        </div>
        {!sidebarCollapsed && (
          <div className="org-card">
            <strong>{practice.name}</strong>
            <span>
              {role === "admin"
                ? "Administration"
                : role === "patient"
                  ? "Patient portal"
                  : "Clinical workspace"}{" "}
              · Online
            </span>
          </div>
        )}
        {!sidebarCollapsed && <span className="nav-label">{profile.section}</span>}
        <nav>
          {nav[role].map((item) => {
            const Icon = icons[item.icon]
            return (
              <Link
                key={item.label}
                to={item.to}
                title={sidebarCollapsed ? item.label : undefined}
                className={isNavActive(item.to, item.label, location.pathname) ? "active" : ""}
                aria-current={isNavActive(item.to, item.label, location.pathname) ? "page" : undefined}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {(item.count ??
                  (item.to === "/patients" ? patients.length : undefined)) && (
                  <small>
                    {item.count ??
                      (item.to === "/patients" ? patients.length : undefined)}
                  </small>
                )}
              </Link>
            )
          })}
        </nav>
        {!sidebarCollapsed && (
          <div className="sidebar-bottom">
            <div className="privacy-card">
              <LockKeyhole size={15} />
              <div>
                <strong>
                  {role === "patient"
                    ? "Your private patient portal"
                    : "Private clinical workspace"}
                </strong>
                <span>Role-based access · activity is logged</span>
              </div>
            </div>
            {practice.email && (
              <a className="help" href={`mailto:${practice.email}`}>
                <CircleHelp size={17} /> Help &amp; support
              </a>
            )}
          </div>
        )}
      </aside>

      <div className={`workspace ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
        <header className="topbar">
          <div className="top-left">
            <button
              className="hamburger"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <span />
              <span />
              <span />
            </button>
            <div
              className="top-search"
              style={
                !isMobile ? { minWidth: 480, height: 44, fontSize: 14 } : undefined
              }
            >
              <Search size={16} />
              <input
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value)
                  setSearchOpen(true)
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitSearch()
                }}
                placeholder="Search patients, pages…"
                aria-label="Search"
              />
              {searchOpen && filteredSearch.length > 0 && (
                <div className="search-results">
                  {filteredSearch.map((item) => (
                    <button
                      key={item.route + item.label}
                      type="button"
                      onClick={() => navigateFromSearch(item.route)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="top-right">
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={isDark ? "Light mode" : "Dark mode"}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <div className="profile-wrap">
              <button
                className="profile-btn"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
              >
                <span className="avatar">{getInitials(profile.name)}</span>
                <span className="profile-meta">
                  <strong>{profile.name}</strong>
                  <small>{profile.role}</small>
                </span>
                <ChevronDown size={16} />
              </button>
              {menuOpen && (
                <div className="profile-menu">
                  {presentationMode && (
                    <>
                      <small className="menu-label">Switch role</small>
                      {PRESENTATION_ROLES
                        .filter((item) => item.role !== role)
                        .map((item) => (
                          <button key={item.role} type="button" onClick={() => void switchTo(item)}>
                            {item.label}
                          </button>
                        ))}
                      {switchError && <small role="alert" className="menu-label">{switchError}</small>}
                    </>
                  )}
                  <button type="button" className="sign-out" onClick={signOut}>
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="content">
          {authError && <div role="alert" className="data-error-banner">{authError} Refresh the page to retry.</div>}
          {dataError && <div role="alert" className="data-error-banner">{dataError}</div>}
          <Outlet context={{ role, name: userDisplayName || userEmail }} />
        </main>
        <footer className="app-footer">
          <span>{practice.name}</span>
        </footer>
      </div>
    </div>
  )
}
