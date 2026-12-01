import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react"
import { BrandMark } from "./components/BrandLogo"
import { Link, Navigate, useNavigate, useOutletContext, useParams } from "react-router"
import {
  OdontogramShell,
  disablePersistence,
  enablePersistence,
  exportImage,
  formatToothLabel,
  getOdontogramSummary,
  getSelectedTeeth,
  getStatusChart,
  getToothStateSummary,
  importStatus,
  onStateChange,
  openPerioOverlay,
  setPerioViewMode,
  setToothAnatomy,
} from "react-advanced-odontogram"
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Lock,
  Mail,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserRound,
  Users,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  Field,
  Notice,
  PageTitle,
  SelectField,
} from "./components/ui"
import { useTheme } from "./app/theme"
import { isSupabaseConfigured, supabase } from "./lib/supabase"
import { ManageAppointmentView, TodaySchedule, clinicianNames } from "./features/appointments"
import {
  REASONS,
  addAppointment,
  endTime,
  forPatient,
  isLive,
  nextAppointmentLabel,
  requests as requestsOf,
  updateAppointment,
  upcoming,
  useAppointments,
} from "./app/appointments"
import { money, usePractice } from "./app/practice"
import { createInvoice, invoiceBalance, invoicePaid, recordPayment, refreshBilling, useBilling } from "./app/billing"
import { addDays, dayLabel, longDate, timeOfDay as timeOfDayFor, todayISO, useNow } from "./app/clock"
import xrayRight from "./assets/images/xray-right-bitewing.webp"
import xrayLeft from "./assets/images/xray-left-bitewing.webp"
import xrayPeriapical from "./assets/images/xray-periapical-36.webp"
import {
  ADMIN_DATA_EVENT,
  adminRoles,
  appendAuditEvent,
  refreshAuditEvents,
  refreshAdminSettings,
  loadAdminSettings,
  loadAdminUsers,
  loadAuditEvents,
  roleAccess,
  saveAdminSettings,
  saveAdminUsers,
  type AdminSettings,
  type AdminUser,
} from "./app/admin"
import {
  allergiesText,
  dobFromIso,
  findPatient,
  findPatientByName,
  patients,
  portalPatient,
  registerPatient,
  getSelectedSlug,
  setSelectedSlug,
  updatePatient,
  type Patient,
} from "./app/patients"

function downloadTextFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function tabsFor(patient: Patient) {
  return [
    ["Overview", `/patients/${patient.slug}`],
    ["Dental chart", `/patients/${patient.slug}/chart`],
    ["Treatment plan", `/patients/${patient.slug}/treatment-plan`],
    ["Clinical notes", `/patients/${patient.slug}/notes`],
    ["Imaging", `/patients/${patient.slug}/imaging`],
    ["Billing", `/patients/${patient.slug}/billing`],
  ] as const
}

/** Resolves the record to work in: the URL when it carries a patient id,
 *  otherwise the clinician's last chosen patient. Pages call this instead of
 *  defaulting to a hardcoded record, so /billing or /imaging cannot quietly
 *  show someone else's data. An id that matches no record returns undefined
 *  rather than falling back, so a mistyped link never opens the wrong file. */
function usePatientContext() {
  const { patientId } = useParams()
  const fromUrl = findPatient(patientId)
  const patient = fromUrl ?? (patientId ? undefined : findPatient(getSelectedSlug()))
  useEffect(() => {
    if (fromUrl) {
      setSelectedSlug(fromUrl.slug)
    }
  }, [fromUrl])
  return patient
}

function NoPatientSelected({ purpose }: { purpose?: string } = {}) {
  const { patientId } = useParams()
  return (
    <>
      <PageTitle
        title={patientId ? "Patient not found" : "Choose a patient"}
        subtitle={
          patientId
            ? `Patients / ${patientId} · no record with that reference`
            : purpose
              ? `Patients / ${purpose} · select a record first`
              : "Patients / select a record to open"
        }
      />
      <Card>
        <SectionHead title="Patient register" action={`${patients.length} records`} />
        <Notice tone="info">
          {patientId
            ? "Check the reference and pick the patient from the register below."
            : "Patient information is only shown after you choose a record, so a clinician never opens the wrong file."}
        </Notice>
        <PatientTable caption="Pick one of the patients below to continue." />
        <div className="form-actions">
          <Link to="/patients" className="btn btn-secondary">
              <Users size={16} /> Open full patient list</Link>
        </div>
      </Card>
    </>
  )
}

function PatientHeader({
  patient,
  active = "Overview",
  allergy = true,
  portal = false,
  showTabs = true,
}: {
  patient: Patient
  active?: string
  allergy?: boolean
  portal?: boolean
  showTabs?: boolean
}) {
  const apptList = useAppointments()
  const nextAppt = nextAppointmentLabel(apptList, patient)
  const tabs: readonly (readonly [string, string])[] = portal
    ? [
        ["Overview", "/my/profile"],
        ["Dental chart", "/my/chart"],
        ["Imaging", "/my/imaging"],
        ["Clinical notes", "/my/notes"],
        ["My appointments", "/my/appointments"],
        ["My treatment plan", "/my/treatment-plan"],
        ["Request appointment", "/my/request-appointment"],
      ]
    : tabsFor(patient)
  return (
    <>
      <Card className="patient-strip">
        <div className="patient-id">
          <div className="avatar">{patient.initials}</div>
          <div className="patient-name">
            <strong>{patient.name}</strong>
            <small>
              {patient.id} · DOB {patient.dob} · {patient.age} years ·{" "}
              {patient.gender}
            </small>
          </div>
        </div>
        <div>
          <small>Primary clinician</small>
          <strong>{patient.clinician}</strong>
        </div>
        <div>
          <small>Last visit</small>
          <strong>{patient.lastVisit}</strong>
        </div>
        <div>
          <small>Next appointment</small>
          <strong>{nextAppt}</strong>
        </div>
        <Badge tone={patient.status === "Active" ? "green" : "gray"}>
          {patient.status === "Active" ? "Active patient" : "Inactive patient"}
        </Badge>
        {!portal && (
          <Link className="switch-patient" to="/patients">
            Change patient
          </Link>
        )}
      </Card>
      {allergy && patient.allergies.length > 0 && (
        <div className="allergy">
          <AlertTriangle size={17} />
          <strong>ALLERGY ALERT</strong>
          <span>{allergiesText(patient)}</span>
          <small>Verify before prescribing · use latex-free supplies</small>
        </div>
      )}
      {showTabs && (
        <div className="tabs">
          {tabs.map(([label, to]) => (
            <Link
              className={active === label ? "active" : ""}
              key={label}
              to={to}
            >
              {label}
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

/** Shown in place of clinical content for a record that has no data yet. */
function EmptyRecord({
  patient,
  area,
  actionTo,
  actionLabel,
}: {
  patient: Patient
  area: string
  actionTo?: string
  actionLabel?: string
}) {
  return (
    <Card className="empty-state">
      <ClipboardCheck size={34} />
      <h2>No {area.toLowerCase()} yet</h2>
      <p>
        {patient.name} ({patient.id}) is registered but this part of the clinical
        record has not been started. Nothing here is inferred or reused from
        another patient.
      </p>
      {actionTo && actionLabel && (
        <Link to={actionTo} className="btn btn-primary">
            <Plus size={16} /> {actionLabel}</Link>
      )}
    </Card>
  )
}

function StatCard({
  icon: Icon,
  value,
  label,
  hint,
  tone,
}: {
  icon: typeof Users
  value: string
  label: string
  hint: string
  tone: string
}) {
  return (
    <Card className="stat">
      <span className={`stat-icon ${tone}`}>
        <Icon size={21} />
      </span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
        <small>{hint}</small>
      </div>
    </Card>
  )
}

export function Login() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [authError, setAuthError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const demoRole = email.toLowerCase().includes("fady")
    ? "receptionist"
    : email.toLowerCase().includes("marwan")
      ? "admin"
      : email.toLowerCase().includes("ahmed")
        ? "patient"
        : "dentist"
  async function logIn() {
    setAuthError("")
    setSubmitting(true)
    try {
      if (isSupabaseConfigured) {
        await supabase.auth.signInWithPassword(email.trim(), password)
        const session = await supabase.auth.getSession()
        if (!session?.user?.id) throw new Error("Could not verify your sign-in session.")
        const { data } = await supabase.from("user_profiles").select("role,account_status").eq("id", session.user.id).single()
        if (!data || data.account_status !== "active") {
          await supabase.auth.signOut()
          throw new Error("This account is disabled or has not been activated.")
        }
        const role = String(data.role).toLowerCase()
        navigate(role === "patient" ? "/my/appointments" : role === "admin" ? "/admin/users" : "/dashboard")
      } else {
        localStorage.setItem("dentcare-role", demoRole)
        navigate(demoRole === "patient" ? "/my/appointments" : demoRole === "admin" ? "/admin/users" : "/dashboard")
      }
    } catch (err: any) {
      setAuthError(err?.message || "Sign in failed.")
    } finally {
      setSubmitting(false)
    }
  }
  async function requestPasswordReset() {
    setAuthError("")
    setResetSent(false)
    if (!email.trim()) {
      setAuthError("Enter your email address first.")
      return
    }
    if (!isSupabaseConfigured) {
      setAuthError("Password reset is unavailable in offline demo mode.")
      return
    }
    try {
      await supabase.auth.resetPasswordForEmail(email.trim())
      setResetSent(true)
    } catch (err: any) {
      setAuthError(err?.message || "Could not send password reset instructions.")
    }
  }
  const demos = [
    ["Dentist", "mohamed.tareq@practice.example"],
    ["Receptionist", "fady.morkos@practice.example"],
    ["System admin", "marwan.morsy@practice.example"],
    ["Patient", "ahmed.ali@example.com"],
  ]
  return (
    <div className="login-page">
      <section className="login-art">
        <div className="brand large">
          <BrandMark size={32} />
          <strong>DentCare</strong>
        </div>
        <div className="login-copy">
          <h1>Better records. Better dental care.</h1>
          <p>
            Patient history, treatment planning and imaging, together in one
            clear, secure workspace.
          </p>
          <ul className="login-points">
            <li>
              <ShieldCheck size={18} />
              <span>Role-based access for clinicians, reception and patients</span>
            </li>
            <li>
              <ClipboardCheck size={18} />
              <span>One complete record, from diagnosis to review</span>
            </li>
          </ul>
        </div>
        <div className="login-art-foot">
          <small>Configurable for any dental practice</small>
        </div>
      </section>
      <section className="login-form-wrap">
        <header className="login-side-head">
          <span>
            <Link to="/landing" className="text-link">
              ← Back to website
            </Link>
          </span>
          <span>
            Need assistance?{" "}
            <a href="mailto:help@dentcare.example">Contact support</a>
          </span>
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>
        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault()
            logIn()
          }}
        >
          <span className="mobile-brand"><BrandMark size={30} />DentCare</span>
          <span className="practice">
            <Building2 size={14} /> {usePractice().name}
          </span>
          <h2>Welcome back</h2>
          <p>Sign in to your DentCare workspace.</p>
          {resetSent && (
            <Notice tone="success">
              Password reset instructions were sent to {email}.
            </Notice>
          )}
          <label className="field">
            <span>Email address</span>
            <span className="with-icon">
              <Mail size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </span>
          </label>
          <label className="field">
            <span>Password</span>
            <span className="with-icon">
              <Lock size={16} />
              <input
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="reveal"
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>
          <div className="form-row">
            <label className="check">
              <input type="checkbox" /> Remember me
            </label>
            <button
              type="button"
              className="text-link"
              onClick={requestPasswordReset}
            >
              Forgot password?
            </button>
          </div>
          {authError && <Notice tone="danger">{authError}</Notice>}
          <Button type="submit" className="wide" disabled={submitting}>
            {submitting ? "Signing in…" : "Log in"} <ArrowRight size={17} />
          </Button>
          <p className="secure-line">
            <ShieldCheck size={15} /> Authorized staff and patients only
          </p>
          <p style={{ textAlign: "center", marginTop: 12, fontSize: 12.5 }}>
            No account?{" "}
            <Link to="/register" className="text-link">
              Create one
            </Link>
          </p>
          {!isSupabaseConfigured && <div className="demo">
            <span>Demo as</span>
            <div>
              {demos.map(([name, value]) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => {
                    setEmail(value)
                    setPassword("DentCare2026")
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>}
        </form>
        <footer className="login-side-foot">
          <span>
            Educational environment · All patient information is fictional.
          </span>
          <span>DentCare © 2026</span>
        </footer>
      </section>
    </div>
  )
}

type StoredPlan = { id: string; patient_slug?: string; title?: string; status?: string }

function readStoredPlans(): StoredPlan[] {
  try {
    const raw = JSON.parse(localStorage.getItem("dentcare-treatment-plans") ?? "[]")
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

const DASH_NAMES: Record<string, string> = {
  dentist: "Mohamed",
  receptionist: "Fady",
  admin: "Marwan",
  patient: "Ahmed",
}

export function Dashboard() {
  const navigate = useNavigate()
  /* Read the live role from the shell's outlet context so switching account
     updates the greeting immediately. */
  const outlet = useOutletContext<{ role?: string }>()
  const role =
    outlet?.role ??
    (localStorage.getItem("dentcare-role") as string | null) ??
    "dentist"
  const now = useNow()
  const list = useAppointments()
  const today = now.toLocaleDateString("en-CA")
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
  const greeting = `Good ${timeOfDayFor(now)}, ${DASH_NAMES[role] || ""}`.trim()

  const myClinician = role === "dentist" ? "Dr Mohamed Tareq" : undefined
  const todays = list
    .filter((a) => a.date === today && (a.status === "Scheduled" || a.status === "Confirmed" || a.status === "Completed"))
    .filter((a) => !myClinician || a.clinician === myClinician)
    .sort((a, b) => a.time.localeCompare(b.time))
  const nextToday = todays.find((a) => a.status !== "Completed" && a.time >= hm)
  const pending = requestsOf(list)
  const plans = readStoredPlans()
  const accepted = plans.filter((p) => p.status === "Accepted")
  const baselinePlans = patients.filter((p) => p.populated).length
  const planCount = baselinePlans + accepted.length
  const sixMonthsAgo = new Date(now)
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  const recallsDue = patients.filter((p) => {
    const last = Date.parse(p.lastVisit)
    return (
      p.status === "Active" &&
      !Number.isNaN(last) &&
      last < sixMonthsAgo.getTime() &&
      upcoming(forPatient(list, p)).length === 0
    )
  }).length

  return (
    <>
      <style>{`
        .schedule-empty {
          display: flex; flex-direction: column; align-items: center; gap: 6px;
          padding: 36px 16px; text-align: center; color: var(--muted);
        }
        .schedule-empty strong { color: var(--ink); font-size: 15px; }
        .schedule-empty p { margin: 0 0 8px; font-size: 13px; max-width: 320px; line-height: 1.5; }
        .schedule-empty svg { color: var(--blue); margin-bottom: 4px; }
        .treatment-progress { align-items: center; }
        .treatment-progress b { font-variant-numeric: tabular-nums; }
      `}</style>
      <div className="dashboard-welcome">
        <PageTitle
          title={greeting}
          subtitle={`${longDate(now)} · Here's what's happening today.`}
          action={
            <Button onClick={() => navigate("/appointments")}>
              <Plus size={16} /> New appointment
            </Button>
          }
        />
      </div>
      <div className="stats-grid">
        <StatCard
          icon={Users}
          value={String(patients.length)}
          label="Registered patients"
          hint={`${patients.filter((p) => p.status === "Active").length} active`}
          tone="blue"
        />
        <StatCard
          icon={CalendarDays}
          value={String(todays.length)}
          label={myClinician ? "My appointments today" : "Appointments today"}
          hint={nextToday ? `Next at ${nextToday.time}` : todays.length ? "All done for today" : "None booked"}
          tone="green"
        />
        <StatCard
          icon={Stethoscope}
          value={String(planCount)}
          label="Active treatment plans"
          hint={planCount === 1 ? "1 patient in treatment" : `${planCount} patients in treatment`}
          tone="purple"
        />
        <StatCard
          icon={Clock}
          value={String(pending.length)}
          label="Requests awaiting review"
          hint={pending.length ? "Not yet booked" : "Nothing waiting"}
          tone="amber"
        />
      </div>
      <div className="dashboard-grid">
        <Card className="span-2">
          <SectionHead
            title={myClinician ? "My schedule today" : "Schedule today"}
            action="View full schedule"
            actionTo="/appointments"
          />
          <TodaySchedule clinician={myClinician} />
        </Card>
        <Card>
          <SectionHead title="Quick actions" />
          <div className="quick-actions">
            <Link to="/patients/register">
              <UserRound />
              <span>Register patient</span>
              <ChevronRight />
            </Link>
            <Link to="/appointments">
              <CalendarDays />
              <span>Book appointment</span>
              <ChevronRight />
            </Link>
            <Link to="/treatment-plans/new">
              <FileText />
              <span>Create treatment plan</span>
              <ChevronRight />
            </Link>
            <Link to="/imaging">
              <ImageIcon />
              <span>Open imaging</span>
              <ChevronRight />
            </Link>
          </div>
        </Card>
        <Card>
          <SectionHead title="Waiting on reception" action="Manage" actionTo="/appointments" />
          <div className="follow">
            <b>{pending.length}</b>
            <span>Booking requests awaiting review</span>
          </div>
          <div className="follow">
            <b>{accepted.length}</b>
            <span>Accepted plans to schedule</span>
          </div>
          <div className="follow">
            <b>{recallsDue}</b>
            <span>Recall appointments due</span>
          </div>
        </Card>
        <Card className="span-2">
          <SectionHead title="Active treatments" action="View patients" actionTo="/patients" />
          {planCount === 0 ? (
            <Notice tone="info">
              No patients have an accepted treatment plan yet. Create one from a patient record to see progress here.
            </Notice>
          ) : (
            <>
              {patients.some((p) => p.populated) && (
                <Link className="treatment-progress" to="/patients/ahmed-ali/treatment-plan">
                  <span>Ahmed Ali · Caries management</span>
                  <b>2 of 4 scheduled (50%)</b>
                  <i>
                    <em />
                  </i>
                </Link>
              )}
              {accepted.slice(0, 4).map((pl) => {
                const pt = patients.find((x) => x.slug === pl.patient_slug)
                return (
                  <Link className="follow" key={pl.id} to={pt ? `/patients/${pt.slug}/treatment-plan` : "/patients"}>
                    <b>{pt?.initials ?? "—"}</b>
                    <span>
                      {pt?.name ?? "Patient"} · {pl.title ?? "Treatment plan"}
                    </span>
                  </Link>
                )
              })}
            </>
          )}
        </Card>
      </div>
    </>
  )
}
function SectionHead({
  title,
  action,
  actionTo,
  onAction,
}: {
  title: string
  action?: string
  actionTo?: string
  onAction?: () => void
}) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action &&
        (actionTo ? (
          <Link className="text-link" to={actionTo}>
            {action} <ChevronRight size={14} />
          </Link>
        ) : onAction ? (
          <button type="button" onClick={onAction}>
            {action} <ChevronRight size={14} />
          </button>
        ) : (
          <span className="section-meta">{action}</span>
        ))}
    </div>
  )
}
function PatientTable({ caption }: { caption?: string }) {
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("All patients")
  const [clinicianFilter, setClinicianFilter] = useState("All clinicians")

  const filtered = patients.filter((p) => {
    const matchesQuery =
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.id.includes(search) ||
      p.dob.includes(search)
    const matchesStatus =
      statusFilter === "All patients" || p.status === statusFilter
    const matchesClinician =
      clinicianFilter === "All clinicians" || p.clinician === clinicianFilter
    return matchesQuery && matchesStatus && matchesClinician
  })

  return (
    <>
      <div className="filter-row" style={{ gridTemplateColumns: "2fr 1fr 1fr" }}>
        <Field
          label="Search patients"
          placeholder="Name, ID or date of birth"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <SelectField
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option>All patients</option>
          <option>Active</option>
          <option>Inactive</option>
        </SelectField>
        <SelectField
          label="Clinician"
          value={clinicianFilter}
          onChange={(e) => setClinicianFilter(e.target.value)}
        >
          <option>All clinicians</option>
          <option>Dr Mohamed Tareq</option>
        </SelectField>
      </div>
      <div className="patient-picker">
        {filtered.map((p) => (
          <Link
            key={p.id}
            to={`/patients/${p.slug}`}
            className="patient-row"
          >
            <span className="patient-id">
              <span className="avatar">{p.initials}</span>
              <span className="patient-name">
                <strong>{p.name}</strong>
                <small>
                  {p.id} · DOB {p.dob}
                </small>
              </span>
            </span>
            <span className="patient-clinician">{p.clinician}</span>
            <Badge tone={p.status === "Active" ? "green" : "gray"}>
              {p.status}
            </Badge>
            <ChevronRight className="row-arrow" size={17} />
          </Link>
        ))}
      </div>
      {filtered.length === 0 && (
        <Notice tone="warning">
          No matching patients found. Try a different name or ID.
        </Notice>
      )}
      <small className="table-note">
        {caption ??
          `Showing ${filtered.length} of ${patients.length} registered patients · Fictional records`}
      </small>
    </>
  )
}

/** Patients list page — the entry point every clinician must pass through. */
export function Patients() {
  return (
    <>
      <PageTitle
        title="Patients"
        subtitle="Select a patient to open their record"
        action={
          <Link to="/patients/register" className="btn btn-primary">
              <Plus size={16} /> Register patient</Link>
        }
      />
      <Card>
        <SectionHead
          title="Patient register"
          action={`${patients.length} patients`}
        />
        <PatientTable />
      </Card>
    </>
  )
}

export function PatientOverview({ portal = false }: { portal?: boolean }) {
  const routePatient = usePatientContext()
  const patient = portal ? portalPatient : routePatient
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const [savingPatient, setSavingPatient] = useState(false)
  const [patientError, setPatientError] = useState("")
  const [draft, setDraft] = useState({
    name: patient?.name ?? "",
    phone: patient?.phone ?? "",
    email: patient?.email ?? "",
    address: patient?.address ?? "",
    clinician: patient?.clinician ?? "Dr Mohamed Tareq",
    status: (patient?.status ?? "Active") as "Active" | "Inactive",
  })

  useEffect(() => {
    if (patient) {
      setDraft({
        name: patient.name,
        phone: patient.phone,
        email: patient.email,
        address: patient.address,
        clinician: patient.clinician,
        status: patient.status,
      })
    }
  }, [patient])

  if (!patient) {
    return <NoPatientSelected purpose="overview" />
  }

  return (
    <>
      <PageTitle
        title={portal ? "My profile" : "Patient profile"}
        subtitle={
          portal
            ? "Your personal and clinical information"
            : `Patients / ${patient.name} / Overview`
        }
        action={
          !portal && (
            <Button
              variant="secondary"
              onClick={() => {
                setEditing((v) => !v)
                setSaved(false)
              }}
            >
              {editing ? "Cancel" : "Edit patient"}
            </Button>
          )
        }
      />
      {patientError && <Notice tone="danger">{patientError}</Notice>}
      {saved && (
        <Notice tone="success">Patient details saved.</Notice>
      )}
      {editing && (
        <Card>
          <SectionHead title="Edit patient details" />
          <div className="form-grid">
            <Field
              label="Full name *"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            />
            <Field
              label="Phone"
              value={draft.phone}
              onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
            />
            <Field
              label="Email"
              type="email"
              value={draft.email}
              onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
            />
            <Field
              label="Address"
              value={draft.address}
              onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))}
            />
            <SelectField
              label="Clinician"
              value={draft.clinician}
              onChange={(e) => setDraft((d) => ({ ...d, clinician: e.target.value }))}
            >
              <option>Dr Mohamed Tareq</option>
            </SelectField>
            <SelectField
              label="Status"
              value={draft.status}
              onChange={(e) =>
                setDraft((d) => ({ ...d, status: e.target.value as "Active" | "Inactive" }))
              }
            >
              <option>Active</option>
              <option>Inactive</option>
            </SelectField>
          </div>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button
              disabled={savingPatient}
              onClick={async () => {
                setSavingPatient(true)
                setPatientError("")
                try {
                  await updatePatient(patient.slug, {
                    name: draft.name.trim() || patient.name,
                    fullName: draft.name.trim() || patient.fullName,
                    phone: draft.phone.trim() || patient.phone,
                    email: draft.email.trim() || patient.email,
                    address: draft.address.trim() || patient.address,
                    clinician: draft.clinician,
                    status: draft.status,
                  })
                  setEditing(false)
                  setSaved(true)
                } catch (error) {
                  setPatientError(error instanceof Error ? error.message : "Patient update failed.")
                } finally {
                  setSavingPatient(false)
                }
              }}
            >
              <Check size={16} /> {savingPatient ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </Card>
      )}
      <PatientHeader
        patient={patient}
        active="Overview"
        allergy={!portal}
        portal={portal}
      />
      <div className="content-grid">
        <div className="stack">
          <Card>
            <SectionHead title="Patient details" />
            <div className="detail-grid">
              <Info label="Full name" value={patient.fullName} />
              <Info
                label="Date of birth"
                value={`${patient.dob} (${patient.age})`}
              />
              <Info label="Phone" value={patient.phone} />
              <Info label="Email" value={patient.email} />
              <Info label="Address" value={patient.address} />
              <Info label="National ID" value={patient.nhsNumber} />
              <Info label="Registered" value={`${patient.registeredOn}`} />
              <Info label="Taken by" value={patient.registeredBy} />
            </div>
          </Card>
          {patient.populated ? (
            <>
              <Card>
                <SectionHead title="Medical history" />
                <p className="body-copy">
                  Mild intermittent asthma. No hospital admissions. Patient
                  carries salbutamol inhaler.
                </p>
                <Notice tone="info">
                  Medical history verified with patient on 24 Sep 2026.
                </Notice>
              </Card>
              <Card>
                <SectionHead title="Dental history" />
                <div className="detail-grid">
                  <Info label="Last examination" value="24 Sep 2026" />
                  <Info label="Oral hygiene" value="Fair" />
                  <Info label="Recall interval" value="6 months" />
                  <Info label="Radiographs" value="Bitewings · 24 Sep 2026" />
                </div>
              </Card>
            </>
          ) : (
            <Card>
              <SectionHead title="Medical & dental history" />
              <p className="body-copy">
                No history has been taken for {patient.name} yet. Nothing is
                carried over from another record.
              </p>
              <Notice tone="warning">
                Ask the patient to complete a medical questionnaire before the
                first appointment.
              </Notice>
            </Card>
          )}
        </div>
        <div className="stack">
          <Card>
            <SectionHead title="Allergies & medications" />
            {patient.allergies.length > 0 ? (
              patient.allergies.map((a) => (
                <h3 className="red-text" key={a.agent}>
                  {a.agent} — {a.reaction}
                </h3>
              ))
            ) : (
              <p className="body-copy">No allergies recorded.</p>
            )}
            {patient.populated && (
              <>
                <hr />
                <Info
                  label="Current medication"
                  value="Salbutamol inhaler · as required"
                />
              </>
            )}
          </Card>
          {patient.populated ? (
            <>
              <Card>
                <SectionHead title="Active diagnoses" />
                <p>
                  <Badge tone="red">Active</Badge> Dental caries · tooth 16
                </p>
                <p>
                  <Badge tone="amber">Monitor</Badge> Localized gingivitis
                </p>
              </Card>
              <Card>
                <SectionHead
                  title="Latest clinical note"
                  action="View all notes"
                  actionTo={`/patients/${patient.slug}/notes`}
                />
                <small>24 Sep 2026 · {patient.clinician}</small>
                <p className="body-copy">
                  Routine examination. Bitewings reviewed. Occlusal caries
                  identified on 16; discussed restorative options and
                  prevention.
                </p>
              </Card>
            </>
          ) : (
            <EmptyRecord
              patient={patient}
              area="Clinical record"
              actionTo={`/patients/${patient.slug}/chart`}
              actionLabel="Start charting"
            />
          )}
        </div>
      </div>
    </>
  )
}
function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  )
}

/** Ahmed Ali's findings on record, in the engine's FDI-keyed payload shape. */
const mayaSeed = {
  version: "2.22",
  globals: { wisdomVisible: true },
  teeth: {
    "16": { caries: ["caries-occlusal"], cariesSeverity: { occlusal: 3 } },
    "11": {
      toothSubstrate: "crownprep",
      restorationType: "crown",
      restorationMaterial: "zircon",
    },
    "26": {
      fillingSurfaces: ["occlusal", "mesial"],
      fillingSurfaceMaterials: { occlusal: "composite", mesial: "composite" },
    },
    "36": {
      endo: "endo-filling",
      toothSubstrate: "crownprep",
      restorationType: "crown",
      restorationMaterial: "metal-ceramic",
    },
    "46": { toothSelection: "none" },
  },
}

/** Every other registered patient starts from a blank odontogram. */
const emptySeed = {
  version: "2.22",
  globals: { wisdomVisible: true },
  teeth: {},
}

type ShellProps = ComponentProps<typeof OdontogramShell>

const chartThemes: Record<"light" | "dark", ShellProps["themeConfig"]> = {
  light: {
    colors: {
      background: "#faf9f6",
      panel: "#ffffff",
      card: "#f6f5f1",
      text: "#14201f",
      muted: "#58645f",
      line: "#e4e0d7",
      accent: "var(--blue)",
      accent2: "#b89558",
    },
    tooth: { body: "#f3f1ec", dentin: "#f4e6c8", outline: "#9a9a8f" },
  },
  dark: {
    colors: {
      background: "#0d1a1c",
      panel: "#112023",
      card: "#152729",
      text: "#eef3f1",
      muted: "#9aaaa6",
      line: "#223a3d",
      accent: "var(--blue)",
      accent2: "#c9a96a",
    },
    tooth: { body: "#1c3033", dentin: "#5a4826", outline: "#7f9a96" },
  },
}

export function DentalChart({ portal = false }: { portal?: boolean }) {
  const { isDark } = useTheme()
  const routePatient = usePatientContext()
  const patient = portal ? portalPatient : routePatient
  const outlet = useOutletContext<{ role?: string }>()
  const canEdit = !portal && (!isSupabaseConfigured || ["admin", "dentist", "hygienist"].includes(outlet?.role ?? ""))
  const [language, setLanguage] = useState<ShellProps["language"]>("en")
  const [numbering, setNumbering] = useState<ShellProps["numberingSystem"]>("FDI")
  const [revision, setRevision] = useState(0)
  const [chartReady, setChartReady] = useState(false)
  const [chartError, setChartError] = useState("")
  const slug = patient?.slug

  useEffect(() => {
    if (!patient) return
    let cancelled = false
    let saveTimer: ReturnType<typeof setTimeout> | null = null
    let unsubscribe = () => {}
    disablePersistence()
    setChartReady(false)
    setChartError("")

    async function seed() {
      let seedData: any = !isSupabaseConfigured && patient!.populated ? mayaSeed : emptySeed
      if (isSupabaseConfigured) {
        try {
          const { data } = await supabase.from("dental_charts").select("chart_data")
            .eq("patient_slug", patient!.slug).limit(1)
          if (Array.isArray(data) && data[0]?.chart_data) seedData = data[0].chart_data
          else seedData = emptySeed
        } catch (error) {
          if (!cancelled) setChartError(error instanceof Error ? error.message : "Dental chart could not be loaded.")
          seedData = emptySeed
        }
      }
      if (cancelled) return
      importStatus(seedData)
      if (!isSupabaseConfigured && canEdit) {
        enablePersistence({ key: "dentcare-chart-" + patient!.slug })
      }
      setToothAnatomy("measured")
      setPerioViewMode("popup")
      setChartReady(true)
      unsubscribe = onStateChange(() => {
        setRevision((current) => current + 1)
        if (!canEdit || !isSupabaseConfigured) return
        if (saveTimer) clearTimeout(saveTimer)
        saveTimer = setTimeout(() => {
          supabase.from("dental_charts").upsert({
            patient_slug: patient!.slug,
            chart_data: getStatusChart(),
            updated_at: new Date().toISOString(),
          }, { onConflict: "patient_slug" }).catch((error) => {
            setChartError(error instanceof Error ? error.message : "Dental chart could not be saved.")
          })
        }, 800)
      })
    }
    void seed()
    return () => {
      cancelled = true
      if (saveTimer) clearTimeout(saveTimer)
      unsubscribe()
      disablePersistence()
    }
  }, [slug, portal, canEdit])

  const chart = useMemo(() => ({
    selected: getSelectedTeeth(),
    details: getSelectedTeeth().slice(0, 4).map((toothNo) => ({
      toothNo,
      lines: getToothStateSummary(toothNo),
    })),
    summary: getOdontogramSummary(),
  }), [revision])

  if (!patient) return <NoPatientSelected purpose="dental chart" />
  return (
    <>
      <PageTitle
        title={portal ? "My dental chart" : "Dental chart"}
        subtitle={portal ? "My care / Adult odontogram" : "Patients / " + patient.name + " / Adult odontogram"}
        action={!portal && canEdit ? <Button onClick={() => exportImage("png")}><Download size={16} /> Export image</Button> : undefined}
      />
      <PatientHeader patient={patient} active="Dental chart" portal={portal} />
      {chartError && <Notice tone="danger">{chartError}</Notice>}
      {!chartReady && <Notice tone="info">Loading this patient's dental chart…</Notice>}
      <div className="chart-layout">
        <Card className="odontogram">
          <div className="section-head">
            <h2>Adult dentition · {numbering} notation</h2>
            <div className="chart-tools">
              <p className="chart-hint">
                {portal || !canEdit ? "This chart is read-only. Contact the clinical team to correct a finding." : "Chart findings only after confirming the patient's identity."}
              </p>
            </div>
          </div>
          {portal && <Notice tone="info">This chart shows the record your clinical team has saved for your account.</Notice>}
          {!isSupabaseConfigured && !patient.populated && <Notice tone="info">This is a blank demonstration chart. It is not a clinical record.</Notice>}
          <div className={"odon-scope" + (isDark ? " dark" : "") + (portal ? " chart-portal" : "")}>
            {chartReady && <OdontogramShell
              language={language}
              onLanguageChange={setLanguage}
              numberingSystem={numbering}
              onNumberingChange={setNumbering}
              darkMode={isDark}
              enableNotes={canEdit}
              toothInfo={false}
              selectionColor={isDark ? "#8fd0ca" : "var(--blue)"}
              themeConfig={chartThemes[isDark ? "dark" : "light"]}
            />}
          </div>
        </Card>
        <Card className="tooth-panel">
          <SectionHead title={chart.selected.length ? "Teeth selected · " + chart.selected.length : "Tooth detail"} />
          {chart.details.length === 0 ? <p className="body-copy">No tooth selected. Select a tooth to review saved findings.</p> :
            chart.details.map(({ toothNo, lines }) => (
              <div key={toothNo} className="chart-tooth">
                <strong>{formatToothLabel(toothNo)}</strong>
                {lines.length ? <ul className="chart-findings">{lines.map((line) => <li key={line}>{line}</li>)}</ul> : <p className="body-copy">No active findings for this tooth.</p>}
              </div>
            ))
          }
          <div className="chart-overview">
            <SectionHead title="Whole-mouth summary" />
            <p className="body-copy">{chart.summary.overview}</p>
            {chart.summary.sections.filter((section) => section.items.length > 0).map((section) => (
              <div key={section.key} className="chart-tooth">
                <strong>{section.heading}</strong>
                <ul className="chart-findings">{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}

type ClinicalNote = {
  date: string
  clinician: string
  title: string
  tag: string
  tone: "blue" | "green" | "amber" | "red" | "gray"
  findings: string
  plan: string
}

/** Examination history for the showcase record, newest first. Every entry is
 *  backed by something already visible elsewhere: the 24 Sep bitewings, the
 *  caries on 16, the root filling and crown on 36, the 12 Apr 2024 radiograph. */
const mayaNotes: readonly ClinicalNote[] = [
  {
    date: "24 Sep 2026",
    clinician: "Dr Mohamed Tareq",
    title: "Routine examination · caries diagnosis",
    tag: "Active problem",
    tone: "amber",
    findings:
      "Routine examination. Bitewings reviewed. Occlusal caries identified on 16; discussed restorative options and prevention.",
    plan: "Composite restoration 16 · oral hygiene instruction · 6-month recall",
  },
  {
    date: "24 Sep 2026",
    clinician: "Dr Mohamed Tareq",
    title: "Bitewing radiograph review",
    tag: "Imaging",
    tone: "blue",
    findings:
      "Upper right and left bitewings taken. Caries limited to enamel occlusally on 16. Existing margins on 26 sound, no recurrent decay. Bone levels within normal limits.",
    plan: "Diagnosis recorded as K02.0 · no additional imaging required at this visit",
  },
  {
    date: "12 Apr 2024",
    clinician: "Dr Mohamed Tareq",
    title: "Endodontic and crown review · tooth 36",
    tag: "Resolved",
    tone: "green",
    findings:
      "Periapical radiograph of 36. Root filling well condensed to length, no periapical radiolucency. Metal-ceramic crown margins intact, probing depths within healthy range.",
    plan: "No treatment indicated · review at routine recall",
  },
  {
    date: "06 Feb 2023",
    clinician: "Dr Mohamed Tareq",
    title: "Crown placement · tooth 11",
    tag: "Resolved",
    tone: "green",
    findings:
      "Tooth prepared and zirconia crown cemented. Occlusion checked with articulating foil, patient comfortable on articulation and excursive movements.",
    plan: "Annual margin check · avoid biting hard foods on the restored incisor",
  },
]

export function ClinicalNotes({ portal = false }: { portal?: boolean }) {
  const routePatient = usePatientContext()
  const patient = portal ? portalPatient : routePatient
  const slug = patient?.slug
  const [extraNotes, setExtraNotes] = useState<ClinicalNote[]>(() => {
    if (isSupabaseConfigured || !slug) return []
    try {
      return JSON.parse(localStorage.getItem("dentcare-notes-" + slug) ?? "[]") as ClinicalNote[]
    } catch { return [] }
  })
  const [noteForm, setNoteForm] = useState({
    title: "",
    findings: "",
    plan: "",
    tag: "Active problem",
    tone: "blue" as ClinicalNote["tone"],
  })
  const [noteSaved, setNoteSaved] = useState(false)
  const [noteError, setNoteError] = useState("")
  const [savingNote, setSavingNote] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured || !slug) return
    let cancelled = false
    supabase.from("clinical_notes").select("*").eq("patient_slug", slug)
      .order("created_at", { ascending: false })
      .then(({ data }: { data: any }) => {
        if (cancelled || !Array.isArray(data)) return
        setExtraNotes(data.map((row: any) => ({
          date: row.date,
          clinician: row.clinician,
          title: row.title,
          tag: row.tag,
          tone: row.tone,
          findings: row.findings,
          plan: row.plan,
        })))
      })
      .catch((error) => {
        if (!cancelled) setNoteError(error instanceof Error ? error.message : "Clinical notes could not be loaded.")
      })
    return () => { cancelled = true }
  }, [slug])

  async function saveNote() {
    if (!patient || !noteForm.title.trim() || !noteForm.findings.trim()) return
    setSavingNote(true)
    setNoteError("")
    setNoteSaved(false)
    const next: ClinicalNote = {
      date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      clinician: patient.clinician,
      title: noteForm.title.trim(),
      tag: noteForm.tag,
      tone: noteForm.tone,
      findings: noteForm.findings.trim(),
      plan: noteForm.plan.trim() || "No plan recorded.",
    }
    try {
      if (isSupabaseConfigured) {
        await supabase.from("clinical_notes").insert({
          id: "note-" + crypto.randomUUID(),
          patient_slug: patient.slug,
          date: next.date,
          clinician: next.clinician,
          title: next.title,
          tag: next.tag,
          tone: next.tone,
          findings: next.findings,
          plan: next.plan,
        })
      } else {
        localStorage.setItem("dentcare-notes-" + patient.slug, JSON.stringify([next, ...extraNotes]))
      }
      setExtraNotes((current) => [next, ...current])
      setNoteForm({ title: "", findings: "", plan: "", tag: "Active problem", tone: "blue" })
      setNoteSaved(true)
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "Clinical note could not be saved.")
    } finally {
      setSavingNote(false)
    }
  }

  if (!patient) return <NoPatientSelected purpose="clinical notes" />
  const notes = [...extraNotes, ...(!isSupabaseConfigured && patient.populated ? mayaNotes : [])]
  return (
    <>
      <PageTitle
        title={portal ? "My clinical notes" : "Clinical notes"}
        subtitle={portal ? "My care / Note history" : `Patients / ${patient.name} / Note history`}
        action={portal ? undefined : (
          <Link to={`/patients/${patient.slug}/diagnosis`} className="btn btn-primary">
            <Plus size={16} /> Record diagnosis
          </Link>
        )}
      />
      <PatientHeader patient={patient} active="Clinical notes" portal={portal} />
      <div className="content-grid wide-left" key={patient.slug}>
        <Card>
          <SectionHead title="Note history" action={`${notes.length} entries`} />
          {!portal && (
            <div className="note-form" style={{ marginBottom: 16 }}>
              {noteError && <Notice tone="danger">{noteError}</Notice>}
              {noteSaved && <Notice tone="success">Note recorded.</Notice>}
              <Field
                label="Title *"
                value={noteForm.title}
                onChange={(e) => setNoteForm((value) => ({ ...value, title: e.target.value }))}
                placeholder="e.g. Routine examination"
              />
              <label className="field">
                <span>Clinical findings *</span>
                <textarea
                  value={noteForm.findings}
                  onChange={(e) => setNoteForm((value) => ({ ...value, findings: e.target.value }))}
                  placeholder="Describe what you examined and found."
                />
              </label>
              <label className="field">
                <span>Plan</span>
                <textarea
                  value={noteForm.plan}
                  onChange={(e) => setNoteForm((value) => ({ ...value, plan: e.target.value }))}
                  placeholder="Treatment plan."
                />
              </label>
              <div className="form-actions">
                <Button disabled={!noteForm.title.trim() || !noteForm.findings.trim() || savingNote} onClick={saveNote}>
                  <Check size={16} /> {savingNote ? "Saving…" : "Record note"}
                </Button>
              </div>
            </div>
          )}
          {notes.length === 0 ? (
            <Notice tone="info">{portal ? "No clinical notes have been published to your portal yet." : "No clinical notes are recorded for this patient yet."}</Notice>
          ) : (
            <div className="note-list">
              {notes.map((note, index) => (
                <article className="note-entry" key={`${note.date}-${note.title}-${index}`}>
                  <header className="note-head">
                    <strong>{note.date}</strong>
                    <small>{note.clinician}</small>
                    <Badge tone={note.tone}>{note.tag}</Badge>
                  </header>
                  <h3 className="note-title">{note.title}</h3>
                  <p className="body-copy">{note.findings}</p>
                  <p className="note-plan"><span>Plan</span> {note.plan}</p>
                </article>
              ))}
            </div>
          )}
        </Card>
        <div className="stack">
          <Card>
            <SectionHead title="Clinical context" />
            <Info label="Primary clinician" value={patient.clinician} />
            <Info label="Last recorded visit" value={patient.lastVisit} />
            <h3>Allergy alert</h3>
            <p>{patient.allergies.length ? patient.allergies.map((item) => item.agent + " · " + item.reaction).join("; ") : "No allergy data available in this view."}</p>
          </Card>
          {portal ? (
            <Card>
              <SectionHead title="Questions about a note" />
              <p className="body-copy">Raise any questions about these notes at your next appointment so your clinician can review them with you.</p>
              <Link to="/my/appointments" className="btn btn-secondary wide"><CalendarDays size={16} /> See my appointments</Link>
            </Card>
          ) : (
            <Card>
              <SectionHead title="Clinical record" />
              <p className="body-copy">Record findings after confirming the patient's identity and reviewing the available medical history.</p>
            </Card>
          )}
        </div>
      </div>
    </>
  )
}

export function RecordDiagnosis() {
  const navigate = useNavigate()
  const routePatient = usePatientContext()
  const [diagnosis, setDiagnosis] = useState("Dental caries")
  const [tooth, setTooth] = useState("16")
  const [status, setStatus] = useState("Active")
  const [date, setDate] = useState(todayISO())
  const [findings, setFindings] = useState("")
  const [rationale, setRationale] = useState("")
  const [identityConfirmed, setIdentityConfirmed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  if (!routePatient) return <NoPatientSelected purpose="clinical diagnosis" />
  const patient = routePatient

  async function saveDiagnosis() {
    setError("")
    setSaved(false)
    if (!findings.trim()) { setError("Enter the clinical findings before saving."); return }
    if (!identityConfirmed) { setError("Confirm the patient's identity and allergy review before saving."); return }
    setSaving(true)
    try {
      const note = {
        id: "diagnosis-" + crypto.randomUUID(),
        patient_slug: patient.slug,
        date: date,
        clinician: patient.clinician,
        title: diagnosis + " · tooth " + tooth,
        tag: status,
        tone: status === "Resolved" ? "green" : status === "Under review" ? "amber" : "blue",
        findings: findings.trim(),
        plan: rationale.trim() || "No additional rationale recorded.",
      }
      if (isSupabaseConfigured) {
        await supabase.from("clinical_notes").insert(note)
      } else {
        const key = "dentcare-notes-" + patient.slug
        const existing = JSON.parse(localStorage.getItem(key) ?? "[]")
        localStorage.setItem(key, JSON.stringify([{ ...note, clinician: patient.clinician }, ...existing]))
      }
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Diagnosis could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle title="Record diagnosis" subtitle={`Patients / ${patient.name} / Clinical notes / New diagnosis`} />
      <PatientHeader patient={patient} active="Clinical notes" />
      <div className="content-grid wide-left" key={patient.slug}>
        <Card>
          <SectionHead title="Clinical assessment" />
          {saved && <Notice tone="success">Diagnosis saved to {patient.name}'s clinical record.</Notice>}
          {error && <Notice tone="danger">{error}</Notice>}
          <SelectField label="Diagnosis *" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)}>
            <option>Dental caries</option>
            <option>Localized gingivitis</option>
            <option>Periapical periodontitis</option>
          </SelectField>
          <div className="form-grid">
            <SelectField label="Tooth" value={tooth} onChange={(e) => setTooth(e.target.value)}>
              <option>16</option><option>26</option><option>36</option><option>46</option><option>Full mouth</option>
            </SelectField>
            <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option>Active</option><option>Under review</option><option>Resolved</option>
            </SelectField>
          </div>
          <Field label="Date identified *" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <label className="field">
            <span>Clinical findings *</span>
            <textarea value={findings} onChange={(e) => setFindings(e.target.value)} placeholder="Describe what you examined and found." />
          </label>
          <label className="field">
            <span>Assessment and rationale</span>
            <textarea value={rationale} onChange={(e) => setRationale(e.target.value)} placeholder="Why this diagnosis and what it means for treatment." />
          </label>
          <label className="check">
            <input type="checkbox" checked={identityConfirmed} onChange={(e) => setIdentityConfirmed(e.target.checked)} />
            I have confirmed the patient's identity and reviewed available allergy information.
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>
            <Button disabled={saving || !findings.trim() || !date || !identityConfirmed} onClick={saveDiagnosis}>
              <Check size={16} /> {saving ? "Saving…" : "Record diagnosis"}
            </Button>
          </div>
        </Card>
        <Card>
          <SectionHead title="Patient context" />
          <Info label="Patient" value={patient.name + " · " + patient.id} />
          <Info label="Primary clinician" value={patient.clinician} />
          <Info label="Last recorded visit" value={patient.lastVisit} />
          <h3>Medical history</h3>
          <p className="body-copy">Review the patient's medical history in the clinical record before treatment. No unverified sample history is displayed here.</p>
          <h3 className={patient.allergies.length ? "red-text" : undefined}>Allergy alert</h3>
          <p>{patient.allergies.length ? patient.allergies.map((item) => item.agent + " · " + item.reaction).join("; ") : "No allergies are available in this view."}</p>
        </Card>
      </div>
    </>
  )
}

const procedures = [
  ["Composite restoration", "16", money(180.00), "Scheduled", "08 Oct · 09:30"],
  ["Restoration polish", "26", money(40.00), "Planned", "15 Oct · proposed"],
  [
    "Scale & oral hygiene instruction",
    "Full mouth",
    money(90.00),
    "Planned",
    "15 Oct · proposed",
  ],
  ["Endodontic review", "36", money(60.00), "Scheduled", "22 Oct · 09:30"],
]
function ProcedureTable({ patient = false }: { patient?: boolean }) {
  return (
    <div className="procedure-table">
      <div className="table-head">
        <span>
          {patient ? "Procedure / what it means" : "Procedure / indication"}
        </span>
        <span>Tooth</span>
        <span>Cost</span>
        <span>Status</span>
        <span>Visit</span>
      </div>
      {procedures.map((r, i) => (
        <div className="table-row" key={r[0]}>
          <span>
            <strong>
              {r[0]}
              {i === 0 && " · tooth 16"}
            </strong>
            <small>
              {
                [
                  "A tooth-coloured filling for decay",
                  "Smooth an existing filling",
                  "Remove plaque and support gum health",
                  "Check an existing root canal and crown",
                ][i]
              }
            </small>
          </span>
          <span>{r[1]}</span>
          <span>{r[2]}</span>
          <span>
            <Badge tone={r[3] === "Scheduled" ? "blue" : "gray"}>{r[3]}</Badge>
          </span>
          <span className="link">{r[4]}</span>
        </div>
      ))}
    </div>
  )
}
export function TreatmentPlan() {
  const navigate = useNavigate()
  const patient = usePatientContext()
  const [plans, setPlans] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    if (!patient) { setLoading(false); return }
    let cancelled = false
    async function loadPlans() {
      try {
        if (isSupabaseConfigured) {
          const { data } = await supabase.from("treatment_plans").select("*")
            .eq("patient_slug", patient!.slug).order("created_at", { ascending: false })
          if (!Array.isArray(data)) throw new Error("Treatment plans could not be loaded.")
          if (!cancelled) setPlans(data)
        } else {
          const data = JSON.parse(localStorage.getItem("dentcare-treatment-plans") ?? "[]")
          if (!cancelled) setPlans(data.filter((item: any) => item.patient_slug === patient!.slug))
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Treatment plans could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadPlans()
    return () => { cancelled = true }
  }, [patient?.slug])

  if (!patient) return <NoPatientSelected purpose="treatment plans" />
  return (
    <>
      <PageTitle
        title="Treatment plans"
        subtitle={`Patients / ${patient.name} / Care plans`}
        action={<Button onClick={() => navigate("/treatment-plans/new")}><Plus size={16} /> Create plan</Button>}
      />
      <PatientHeader patient={patient} active="Treatment plan" />
      {error && <Notice tone="danger">{error}</Notice>}
      {loading ? <Notice tone="info">Loading treatment plans…</Notice> :
        plans.length === 0 ? (
          <Card>
            <SectionHead title="No treatment plans recorded" />
            <p className="body-copy">Create a plan after documenting the patient's assessment and discussing the proposed care.</p>
            <Button onClick={() => navigate("/treatment-plans/new")}><Plus size={16} /> Create first plan</Button>
          </Card>
        ) : (
          <div className="stack">
            {plans.map((plan: any) => {
              const detail = plan.data ?? {}
              const items = Array.isArray(detail.procedures) ? detail.procedures : []
              const fees = Array.isArray(detail.fees) ? detail.fees : []
              return (
                <Card key={plan.id}>
                  <SectionHead title={plan.title} action={plan.status} />
                  <div className="detail-grid">
                    <Info label="Plan reference" value={plan.id} />
                    <Info label="Estimated total" value={money(Number(plan.total ?? 0))} />
                    <Info label="Responsible clinician" value={detail.clinician ?? "Not recorded"} />
                    <Info label="Created" value={plan.created_at ? new Date(plan.created_at).toLocaleDateString("en-GB") : "Not recorded"} />
                  </div>
                  {items.length > 0 && <ul className="permission-list">
                    {items.map((item: any, index: number) => (
                      <li key={index}><Check size={15} /> {item.name} · {item.tooth} · {money(Number(fees[index] ?? 0))}</li>
                    ))}
                  </ul>}
                  {detail.notes && <p className="body-copy">{detail.notes}</p>}
                </Card>
              )
            })}
          </div>
        )
      }
    </>
  )
}

export function CreateTreatmentPlan() {
  const navigate = useNavigate()
  const patient = usePatientContext()
  const practice = usePractice()
  const [title, setTitle] = useState("")
  const [planStatus, setPlanStatus] = useState<"Draft" | "Proposed" | "Accepted">("Draft")
  const [clinician, setClinician] = useState(patient?.clinician ?? "")
  const [draftProcedures, setDraftProcedures] = useState<{ name: string; tooth: string }[]>([])
  const [fees, setFees] = useState<number[]>([])
  const [consent, setConsent] = useState("Not yet discussed")
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)
  const total = fees.reduce((sum, fee) => sum + (Number.isFinite(fee) ? fee : 0), 0)

  function addProcedure() {
    setDraftProcedures((current) => [...current, { name: "", tooth: "" }])
    setFees((current) => [...current, 0])
  }
  function updateProcedure(index: number, patch: Partial<{ name: string; tooth: string }>) {
    setDraftProcedures((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item))
  }
  function removeProcedure(index: number) {
    setDraftProcedures((current) => current.filter((_, i) => i !== index))
    setFees((current) => current.filter((_, i) => i !== index))
  }

  async function savePlan(navigateAfterSave: boolean) {
    setError("")
    setSaved(false)
    if (!patient) { setError("Select a patient first."); return }
    if (!title.trim()) { setError("Enter a plan title."); return }
    if (draftProcedures.length === 0 || draftProcedures.some((item, i) => !item.name.trim() || !item.tooth.trim() || !Number.isFinite(fees[i]) || fees[i] < 0)) {
      setError("Add at least one procedure with a name, tooth/area, and a valid fee.")
      return
    }
    if (planStatus === "Accepted" && consent !== "Patient accepted") {
      setError("Record patient acceptance before marking this plan as accepted.")
      return
    }
    setSaving(true)
    const id = "TP-" + crypto.randomUUID()
    const payload = {
      id,
      patient_slug: patient.slug,
      title: title.trim(),
      total,
      status: planStatus,
      data: {
        procedures: draftProcedures,
        fees,
        consent,
        notes: notes.trim(),
        clinician: clinician.trim(),
        currency: practice.currency,
      },
    }
    try {
      if (isSupabaseConfigured) {
        await supabase.from("treatment_plans").insert(payload)
      } else {
        const current = JSON.parse(localStorage.getItem("dentcare-treatment-plans") ?? "[]")
        localStorage.setItem("dentcare-treatment-plans", JSON.stringify([payload, ...current]))
      }
      setSaved(true)
      if (navigateAfterSave) navigate("/treatment-plans")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Treatment plan could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  if (!patient) return <NoPatientSelected purpose="new treatment plan" />
  return (
    <>
      <PageTitle title="Create treatment plan" subtitle={`Patients / ${patient.name} / New treatment plan`} />
      <PatientHeader patient={patient} active="Treatment plan" />
      {saved && <Notice tone="success">Treatment plan saved.</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="content-grid wide-left" key={patient.slug}>
        <Card>
          <SectionHead title="Plan details" />
          <Field label="Plan title *" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Preventive and restorative care" />
          <div className="form-grid">
            <SelectField label="Plan status" value={planStatus} onChange={(event) => setPlanStatus(event.target.value as "Draft" | "Proposed" | "Accepted")}>
              <option>Draft</option><option>Proposed</option><option>Accepted</option>
            </SelectField>
            <SelectField label="Responsible clinician" value={clinician} onChange={(event) => setClinician(event.target.value)}>
              {[...new Set([patient.clinician, ...practice.clinicians].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}
            </SelectField>
          </div>
          <h3>Procedures</h3>
          {draftProcedures.map((item, index) => (
            <div className="editable-procedure" key={index}>
              <div className="stack">
                <Field label="Procedure name *" value={item.name} onChange={(event) => updateProcedure(index, { name: event.target.value })} placeholder="Procedure or treatment" />
                <Field label="Tooth / area *" value={item.tooth} onChange={(event) => updateProcedure(index, { tooth: event.target.value })} placeholder="e.g. 16 or full mouth" />
              </div>
              <label className="field">
                <span>Fee ({practice.currency})</span>
                <input type="number" min="0" step="0.01" value={fees[index] ?? 0} onChange={(event) => setFees((current) => current.map((fee, i) => i === index ? Number(event.target.value) : fee))} />
              </label>
              <Button variant="ghost" onClick={() => removeProcedure(index)}>Remove</Button>
            </div>
          ))}
          <Button variant="secondary" onClick={addProcedure}><Plus size={15} /> Add procedure</Button>
          <label className="field">
            <span>Plan notes</span>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Clinical rationale, sequencing, and patient guidance." />
          </label>
        </Card>
        <Card>
          <SectionHead title="Summary" />
          <div className="total"><span>Estimated total</span><strong>{money(total, practice.currency)}</strong></div>
          <SelectField label="Consent status" value={consent} onChange={(event) => setConsent(event.target.value)}>
            <option>Not yet discussed</option><option>Discussed · pending</option><option>Patient accepted</option>
          </SelectField>
          {consent !== "Patient accepted" && <Notice tone="warning">The plan should not be marked accepted until patient consent is recorded.</Notice>}
          <div className="form-actions">
            <Button variant="secondary" disabled={saving} onClick={() => void savePlan(false)}>{saving ? "Saving…" : "Save draft"}</Button>
            <Button disabled={saving} onClick={() => void savePlan(true)}>{saving ? "Saving…" : "Create plan"}</Button>
          </div>
        </Card>
      </div>
    </>
  )
}

export function RegisterPatient() {
  const [valid, setValid] = useState(false)
  const [registered, setRegistered] = useState<Patient | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    dob: "",
    sex: "Female",
    phone: "",
    email: "",
    address: "",
    postcode: "",
  })
  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }))
  const navigate = useNavigate()
  return (
    <>
      <PageTitle
        title="Register patient"
        subtitle="Patients / New registration · Reception workspace"
        action={<Badge tone="amber">New patient · unsaved</Badge>}
      />
      <Notice tone="info">
        Complete required fields (*) and confirm consent before creating the
        patient record. Fictional new registration.
      </Notice>
      {saveError && <Notice tone="danger">{saveError}</Notice>}
      {registered && (
        <Notice tone="success">
          {registered.name} ({registered.id}) is on the register.{" "}
          <Link className="text-link" to={`/patients/${registered.slug}`}>
            Open the record →
          </Link>
        </Notice>
      )}
      <div className="content-grid wide-left">
        <Card>
          <SectionHead title="Demographics & contact" />
          <div className="form-grid">
            <Field
              label="First name *"
              value={form.firstName}
              onChange={(e) => set("firstName")(e.target.value)}
            />
            <Field
              label="Last name *"
              value={form.lastName}
              onChange={(e) => set("lastName")(e.target.value)}
            />
            <Field
              label="Date of birth *"
              type="date"
              value={form.dob}
              onChange={(e) => set("dob")(e.target.value)}
            />
            <SelectField
              label="Sex"
              value={form.sex}
              onChange={(e) => set("sex")(e.target.value)}
            >
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
            </SelectField>
            <Field label="Preferred name" />
            <Field
              label="Mobile number *"
              value={form.phone}
              onChange={(e) => set("phone")(e.target.value)}
            />
            <Field
              label="Email address *"
              type="email"
              value={form.email}
              onChange={(e) => set("email")(e.target.value)}
            />
            <Field
              label="Address *"
              value={form.address}
              onChange={(e) => set("address")(e.target.value)}
            />
            <Field
              label="City / area *"
              value={form.postcode}
              onChange={(e) => set("postcode")(e.target.value)}
            />
          </div>
          <h3>Emergency contact</h3>
          <div className="form-grid three">
            <Field label="Contact name *" />
            <SelectField label="Relationship">
              <option>Sibling</option>
              <option>Parent</option>
              <option>Spouse</option>
              <option>Friend</option>
            </SelectField>
            <Field label="Contact phone *" />
          </div>
          <div className="form-grid">
            <SelectField label="Communication preference">
              <option>Email reminders</option>
              <option>SMS reminders</option>
              <option>No reminders</option>
            </SelectField>
            <SelectField label="Payment category">
              <option>Self-pay</option>
              <option>Insurance</option>
              <option>Corporate plan</option>
            </SelectField>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={valid}
              onChange={(e) => setValid(e.target.checked)}
            />{" "}
            Patient agrees to storage and use of their information for dental
            care *
          </label>
          <label className="check">
            <input type="checkbox" defaultChecked /> Patient agrees to
            appointment reminders
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              disabled={!valid || saving || !form.firstName.trim() || !form.lastName.trim() || !form.dob || !form.email.includes("@") || !form.phone.trim() || !form.address.trim() || !form.postcode.trim()}
              onClick={async () => {
                setSaving(true)
                setSaveError("")
                try {
                  const result = await registerPatient({
                    name: `${form.firstName} ${form.lastName}`,
                    dob: dobFromIso(form.dob),
                    gender: form.sex,
                    address: `${form.address}, ${form.postcode}`,
                    email: form.email,
                    phone: form.phone,
                    clinician: "Not yet assigned",
                  })
                  setRegistered(result)
                } catch (error) {
                  setSaveError(error instanceof Error ? error.message : "Could not register this patient.")
                } finally {
                  setSaving(false)
                }
              }}
            >
              <Check size={16} /> {saving ? "Saving…" : "Register patient"}
            </Button>
          </div>
          {valid && (
            <small className="green-text" style={{ marginTop: 8 }}>
              No duplicate found · Required fields complete
            </small>
          )}
        </Card>
        <Card>
          <SectionHead title="Medical history & allergies" />
          <label className="field">
            <span>Medical conditions *</span>
            <textarea placeholder="No medical conditions reported" />
          </label>
          <label className="field">
            <span>Current medicines</span>
            <textarea placeholder="No regular medicines reported" />
          </label>
          <SelectField label="Allergies *">
            <option>No known allergies reported</option>
            <option>Yes — details recorded</option>
          </SelectField>
          <Field
            label="Allergy / reaction details"
            placeholder="Not applicable"
          />
          <label className="check">
            <input type="checkbox" defaultChecked /> Medical history provided by
            patient
          </label>
          <Notice tone="warning">
            Reception records patient-reported history. A clinician must review
            it before treatment.
          </Notice>
          <h3>Record identifier</h3>
          <Info
            label="Assigned on registration"
            value="Fady Morkos · 08 Oct 2026"
          />
          <small>
            Registration does not create an appointment or a treatment plan.
          </small>
        </Card>
      </div>
    </>
  )
}

export { Appointments } from "./features/appointments"
export { PracticeSettingsPage as Settings } from "./features/settings"

export function ManageAppointment() {
  const navigate = useNavigate()
  const patient = usePatientContext() ?? portalPatient
  if (!patient) {
    return <NoPatientSelected purpose="manage appointment" />
  }
  return (
    <>
      <PageTitle
        title="Manage appointment"
        subtitle={`Appointments / ${patient.name} / Booking details`}
        action={
          <Button variant="secondary" onClick={() => navigate("/appointments")}>
            ← Back to calendar
          </Button>
        }
      />
      <PatientHeader patient={patient} allergy={false} showTabs={false} />
      <ManageAppointmentView patient={patient} />
    </>
  )
}

export function BillingPage() {
  const patient = usePatientContext() ?? portalPatient
  const { invoices, payments } = useBilling()
  const practice = usePractice()
  const [description, setDescription] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [unitPrice, setUnitPrice] = useState("")
  const [discount, setDiscount] = useState("0")
  const [dueAt, setDueAt] = useState("")
  const [notes, setNotes] = useState("")
  const [selectedInvoice, setSelectedInvoice] = useState("")
  const [paymentAmount, setPaymentAmount] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<"Cash" | "Card" | "Bank transfer" | "Wallet" | "Other">("Cash")
  const [reference, setReference] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  useEffect(() => { refreshBilling().catch((err) => setError(err?.message || "Could not load billing data.")) }, [])
  const patientInvoices = patient ? invoices.filter((invoice) => invoice.patientSlug === patient.slug) : invoices
  const activeInvoice = invoices.find((invoice) => invoice.id === selectedInvoice)
  const fmt = (value: number) => money(value, practice.currency)
  async function issueInvoice() {
    setError(""); setMessage("")
    try {
      if (!patient) throw new Error("Choose a patient before creating an invoice.")
      const q = Number(quantity), price = Number(unitPrice), off = Number(discount)
      const invoice = await createInvoice({
        patientSlug: patient.slug, patientName: patient.name,
        issuedAt: new Date().toISOString().slice(0,10), dueAt: dueAt || new Date(Date.now()+14*86400000).toISOString().slice(0,10),
        currency: practice.currency, lines: [{ description, quantity: q, unitPrice: price }],
        subtotal: q*price, discount: off, total: q*price-off, notes,
      })
      setDescription(""); setUnitPrice(""); setDiscount("0"); setNotes("")
      setSelectedInvoice(invoice.id); setMessage(`Invoice ${invoice.number} issued.`)
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create invoice.") }
  }
  async function addPayment() {
    setError(""); setMessage("")
    try {
      if (!activeInvoice) throw new Error("Select an invoice first.")
      await recordPayment({ invoiceId: activeInvoice.id, amount: Number(paymentAmount), method: paymentMethod, reference: reference.trim(), receivedAt: new Date().toISOString(), notes: "" })
      setMessage("Payment recorded in the billing ledger."); setPaymentAmount(""); setReference("")
    } catch (e) { setError(e instanceof Error ? e.message : "Could not record payment.") }
  }
  return <>
    <PageTitle title="Billing" subtitle={patient ? `Patient account · ${patient.name}` : "Practice invoices and payments"} />
    {error && <Notice tone="warning">{error}</Notice>}
    {message && <Notice tone="success">{message}</Notice>}
    <div className="stats-grid">
      <StatCard icon={FileText} value={String(patientInvoices.length)} label="Invoices" hint="Invoices in this view" tone="blue" />
      <StatCard icon={CircleDollarSign} value={fmt(patientInvoices.reduce((s,i)=>s+i.total,0))} label="Invoiced" hint="Excludes void invoices" tone="green" />
      <StatCard icon={Check} value={fmt(patientInvoices.reduce((s,i)=>s+invoicePaid(i.id),0))} label="Collected" hint="Recorded payments" tone="gold" />
      <StatCard icon={Clock} value={fmt(patientInvoices.reduce((s,i)=>s+invoiceBalance(i),0))} label="Outstanding" hint="Remaining balance" tone="amber" />
    </div>
    <div className="content-grid wide-left">
      <Card>
        <SectionHead title="Create invoice" />
        {patient ? <Notice tone="info">Bill to {patient.name} · {patient.id}</Notice> : <Notice tone="warning">Select a patient from the Patient register before creating an invoice.</Notice>}
        <Field label="Description" value={description} onChange={(e)=>setDescription(e.target.value)} placeholder="Consultation, cleaning, restoration…" />
        <div className="detail-grid">
          <Field label="Quantity" inputMode="decimal" value={quantity} onChange={(e)=>setQuantity(e.target.value)} />
          <Field label={`Unit price (${practice.currency})`} inputMode="decimal" value={unitPrice} onChange={(e)=>setUnitPrice(e.target.value)} placeholder="0.00" />
          <Field label="Discount" inputMode="decimal" value={discount} onChange={(e)=>setDiscount(e.target.value)} />
          <Field label="Due date" type="date" value={dueAt} onChange={(e)=>setDueAt(e.target.value)} />
        </div>
        <Field label="Notes" value={notes} onChange={(e)=>setNotes(e.target.value)} placeholder="Optional invoice notes" />
        <div className="form-actions"><Button disabled={!patient || !description.trim() || !unitPrice || Number(quantity)<=0 || Number(unitPrice)<0} onClick={issueInvoice}>Create & issue invoice</Button></div>
      </Card>
      <Card>
        <SectionHead title="Record payment" />
        <label className="field"><span>Invoice</span><select value={selectedInvoice} onChange={(e)=>setSelectedInvoice(e.target.value)}><option value="">Choose an issued invoice</option>{invoices.filter(i=>i.status!=="Draft"&&i.status!=="Void"&&invoiceBalance(i)>0).map(i=><option key={i.id} value={i.id}>{i.number} · {i.patientName} · {fmt(invoiceBalance(i))} due</option>)}</select></label>
        {activeInvoice && <Notice tone="info">Outstanding balance: {fmt(invoiceBalance(activeInvoice))}</Notice>}
        <Field label={`Amount received (${practice.currency})`} value={paymentAmount} onChange={(e)=>setPaymentAmount(e.target.value)} placeholder="0.00" />
        <label className="field"><span>Payment method</span><select value={paymentMethod} onChange={(e)=>setPaymentMethod(e.target.value as typeof paymentMethod)}>{["Cash","Card","Bank transfer","Wallet","Other"].map(m=><option key={m}>{m}</option>)}</select></label>
        <Field label="Transaction reference" value={reference} onChange={(e)=>setReference(e.target.value)} placeholder="Optional reference / receipt number" />
        <div className="form-actions"><Button disabled={!activeInvoice || !paymentAmount || Number(paymentAmount)<=0} onClick={addPayment}>Record payment</Button></div>
        <small className="body-copy">Record only payments actually received. Payments are immutable ledger entries; corrections should be handled as a separate refund workflow.</small>
      </Card>
    </div>
    <Card>
      <SectionHead title="Invoice register" action={`${patientInvoices.length} records`} />
      {patientInvoices.length===0 ? <Notice tone="info">No invoices yet. Create the first invoice above.</Notice> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Invoice</th><th>Patient</th><th>Issued</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th><th>Action</th></tr></thead><tbody>{patientInvoices.map(i=><tr key={i.id}><td><strong>{i.number}</strong></td><td>{i.patientName}</td><td>{i.issuedAt}</td><td>{fmt(i.total)}</td><td>{fmt(invoicePaid(i.id))}</td><td>{fmt(invoiceBalance(i))}</td><td><Badge tone={i.status==="Paid"?"green":i.status==="Void"?"gray":i.status==="Partially paid"?"blue":"amber"}>{i.status}</Badge></td><td><Button size="sm" variant="secondary" onClick={()=>setSelectedInvoice(i.id)}>Select</Button></td></tr>)}</tbody></table></div>}
    </Card>
    <Card>
      <SectionHead title="Recent payments" action={`${payments.length} entries`} />
      {payments.length===0 ? <Notice tone="info">No payments recorded yet.</Notice> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Date</th><th>Invoice</th><th>Method</th><th>Reference</th><th>Amount</th></tr></thead><tbody>{payments.filter(p=>patientInvoices.some(i=>i.id===p.invoiceId)).map(p=>{const i=invoices.find(x=>x.id===p.invoiceId);return <tr key={p.id}><td>{new Date(p.receivedAt).toLocaleString()}</td><td>{i?.number??p.invoiceId}</td><td>{p.method}</td><td>{p.reference||"—"}</td><td>{fmt(p.amount)}</td></tr>})}</tbody></table></div>}
    </Card>
  </>
}

export function ReportsPage() {
  const { invoices, payments } = useBilling()
  const practice = usePractice()
  useEffect(() => { refreshBilling() }, [])
  const valid = invoices.filter(i=>i.status!=="Void")
  const collected = payments.reduce((sum,p)=>sum+p.amount,0)
  const outstanding = valid.reduce((sum,i)=>sum+invoiceBalance(i),0)
  const thisMonth = new Date().toISOString().slice(0,7)
  const monthly = payments.filter(p=>p.receivedAt.slice(0,7)===thisMonth).reduce((sum,p)=>sum+p.amount,0)
  const byMethod = ["Cash","Card","Bank transfer","Wallet","Other"].map(method=>({method,amount:payments.filter(p=>p.method===method).reduce((sum,p)=>sum+p.amount,0)}))
  const fmt=(value:number)=>money(value,practice.currency)
  function exportCsv() {
    const rows=[["Invoice","Patient","Issued","Due","Status","Total","Paid","Balance"],...valid.map(i=>[i.number,i.patientName,i.issuedAt,i.dueAt,i.status,String(i.total),String(invoicePaid(i.id)),String(invoiceBalance(i))])]
    const csv=rows.map(row=>row.map(cell=>`"${String(cell).replace(/"/g,'""')}"`).join(",")).join("\r\n")
    downloadTextFile(`dentcare-financial-report-${thisMonth}.csv`,csv)
  }
  return <>
    <PageTitle title="Financial reports" subtitle="Live summaries calculated from issued invoices and recorded payments" action={<Button variant="secondary" onClick={exportCsv}><Download size={16}/> Export invoices CSV</Button>} />
    <div className="stats-grid">
      <StatCard icon={FileText} value={String(valid.length)} label="Valid invoices" hint="Drafts and voids excluded" tone="blue" />
      <StatCard icon={CircleDollarSign} value={fmt(valid.reduce((s,i)=>s+i.total,0))} label="Invoiced revenue" hint="Issued invoice totals" tone="green" />
      <StatCard icon={Check} value={fmt(collected)} label="Collected payments" hint="All recorded payments" tone="gold" />
      <StatCard icon={Clock} value={fmt(outstanding)} label="Outstanding" hint="Unpaid invoice balances" tone="amber" />
    </div>
    <div className="content-grid">
      <Card><SectionHead title="Collection this month" /><strong className="report-number">{fmt(monthly)}</strong><p className="body-copy">Payments received during {new Date().toLocaleDateString(undefined,{month:"long",year:"numeric"})}.</p></Card>
      <Card><SectionHead title="Payment methods" />{byMethod.map(row=><div className="report-row" key={row.method}><span>{row.method}</span><strong>{fmt(row.amount)}</strong></div>)}</Card>
    </div>
    <Card><SectionHead title="Patient balances" /><div className="table-wrap"><table className="data-table"><thead><tr><th>Patient</th><th>Invoices</th><th>Invoiced</th><th>Collected</th><th>Balance</th></tr></thead><tbody>{Array.from(new Set(valid.map(i=>i.patientSlug))).map(slug=>{const list=valid.filter(i=>i.patientSlug===slug);const paid=list.reduce((s,i)=>s+invoicePaid(i.id),0);return <tr key={slug}><td>{list[0].patientName}</td><td>{list.length}</td><td>{fmt(list.reduce((s,i)=>s+i.total,0))}</td><td>{fmt(paid)}</td><td>{fmt(list.reduce((s,i)=>s+invoiceBalance(i),0))}</td></tr>})}</tbody></table></div>{valid.length===0&&<Notice tone="info">Reports will populate when invoices are issued and payments are recorded.</Notice>}</Card>
  </>
}

type ImagingItem = {
  id?: string
  name: string
  date: string
  src: string
  region: string
  fictional?: boolean
}

export function Imaging({ portal = false }: { portal?: boolean }) {
  const routePatient = usePatientContext()
  const patient = portal ? portalPatient : routePatient ?? portalPatient
  if (!patient) return <NoPatientSelected purpose="imaging" />
  return <ImagingLibrary key={patient.slug} patient={patient} portal={portal} />
}

function ImagingLibrary({ patient, portal = false }: { patient: Patient; portal?: boolean }) {
  const outlet = useOutletContext<{ role?: string }>()
  const canUpload = !portal && ["admin", "dentist", "hygienist"].includes(outlet?.role ?? "")
  const fileInput = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState(0)
  const [images, setImages] = useState<ImagingItem[]>(() => isSupabaseConfigured ? [] : [
    { name: "Right bitewing", date: "24 Sep 2026", src: xrayRight, region: "Bitewing · Upper right (16)", fictional: true },
    { name: "Left bitewing", date: "24 Sep 2026", src: xrayLeft, region: "Bitewing · Upper left", fictional: true },
    { name: "Periapical · tooth 36", date: "12 Apr 2024", src: xrayPeriapical, region: "Periapical · Tooth 36", fictional: true },
  ])
  const [zoom, setZoom] = useState(1)
  const [uploading, setUploading] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [uploadError, setUploadError] = useState("")

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false
    async function loadImages() {
      try {
        const { data } = await supabase.from("patient_images").select("*")
          .eq("patient_slug", patient.slug).order("created_at", { ascending: false })
        if (!Array.isArray(data)) throw new Error("Imaging records could not be loaded.")
        const mapped = await Promise.all(data.map(async (row: any) => ({
          id: row.id,
          name: row.original_name,
          date: row.created_at ? new Date(row.created_at).toLocaleDateString("en-GB") : "",
          src: await supabase.storage.createSignedUrl("dental-imaging", row.storage_path, 3600),
          region: "Uploaded clinical image",
          fictional: false,
        })))
        if (!cancelled) {
          setImages(mapped)
          setImage(0)
          setLoadError("")
        }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Imaging records could not be loaded.")
      }
    }
    void loadImages()
    return () => { cancelled = true }
  }, [patient.slug])

  async function uploadImage(file: File) {
    setUploadError("")
    if (!canUpload) { setUploadError("Only authorized clinical staff can upload imaging."); return }
    const allowed = ["image/jpeg", "image/png", "image/webp"]
    if (!allowed.includes(file.type)) { setUploadError("Choose a JPEG, PNG, or WEBP image."); return }
    if (file.size <= 0 || file.size > 20 * 1024 * 1024) { setUploadError("Image must be smaller than 20 MB."); return }
    setUploading(true)
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_")
    const path = patient.slug + "/" + crypto.randomUUID() + "-" + safeName
    try {
      await supabase.storage.upload("dental-imaging", path, file)
      try {
        const id = "IMG-" + crypto.randomUUID()
        await supabase.from("patient_images").insert({
          id,
          patient_slug: patient.slug,
          storage_path: path,
          original_name: file.name,
          mime_type: file.type,
          file_size: file.size,
        })
        const src = await supabase.storage.createSignedUrl("dental-imaging", path, 3600)
        const next: ImagingItem = {
          id,
          name: file.name,
          date: new Date().toLocaleDateString("en-GB"),
          src,
          region: "Uploaded clinical image",
          fictional: false,
        }
        setImages((current) => [next, ...current])
        setImage(0)
      } catch (error) {
        await supabase.storage.remove("dental-imaging", path).catch(() => undefined)
        throw error
      }
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Image upload failed.")
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ""
    }
  }

  return (
    <>
      <PageTitle
        title={portal ? "My dental imaging" : "Dental imaging"}
        subtitle={portal ? "My care / Imaging library" : `Patients / ${patient.name} / Imaging library`}
        action={canUpload ? (
          <Button disabled={uploading} onClick={() => fileInput.current?.click()}>
            <Plus size={16} /> {uploading ? "Uploading…" : "Upload image"}
          </Button>
        ) : undefined}
      />
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          if (file) void uploadImage(file)
        }}
      />
      <PatientHeader patient={patient} active="Imaging" portal={portal} />
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {uploadError && <Notice tone="danger">{uploadError}</Notice>}
      <div className="imaging-layout">
        <Card className="gallery">
          <SectionHead title="Image gallery" action={`${images.length} images`} />
          {images.map((img, i) => (
            <button className={image === i ? "active" : ""} onClick={() => setImage(i)} key={img.id ?? img.src}>
              <img className="xray-thumb" src={img.src} alt={img.name} />
              <strong>{img.name}</strong>
              <small>{img.date}{img.fictional ? " · Synthetic sample" : " · Private clinical image"}</small>
            </button>
          ))}
          {images.length === 0 && <p className="body-copy">No imaging is stored for {patient.name} yet.</p>}
        </Card>
        <Card className="viewer">
          <div className="section-head">
            <h2>{images[image]?.name ?? "Image viewer"}</h2>
            {images.length > 0 && <div className="viewer-actions">
              <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.75, z - 0.1))}>−</button>
              <span><Search size={16} /> {Math.round(zoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((z) => Math.min(2, z + 0.1))}>+</button>
            </div>}
          </div>
          <div className="xray-main">
            {images[image] ? (
              <>
                <small>{images[image].fictional ? "SYNTHETIC · EDUCATIONAL IMAGE" : "PRIVATE CLINICAL IMAGE"}</small>
                <img
                  className="xray-full"
                  style={{ transform: `scale(${zoom})` }}
                  src={images[image].src}
                  alt={images[image].name}
                  onError={() => setLoadError("This signed image link may have expired. Reload the imaging page to request a new one.")}
                />
              </>
            ) : <p className="body-copy">Select an image from the gallery to view it here.</p>}
          </div>
        </Card>
        <Card>
          <SectionHead title="Image metadata" />
          <Badge tone={images[image]?.fictional ? "amber" : "blue"}>{images[image]?.fictional ? "Educational sample" : "Private storage"}</Badge>
          <Info label="Patient / record" value={`${patient.name} · ${patient.id}`} />
          <Info label="Image type / region" value={images[image]?.region || "Not selected"} />
          <Info label="Date" value={images[image]?.date || "Not selected"} />
          <Info label="File" value={images[image]?.name || "Not selected"} />
          <Info label="Source" value={images[image]?.fictional ? "Synthetic educational illustration" : images[image] ? "Private Supabase Storage" : "No file selected"} />
        </Card>
      </div>
    </>
  )
}

export function ManageUsers() {
  const [allUsers, setAllUsers] = useState<AdminUser[]>(() => isSupabaseConfigured ? [] : loadAdminUsers())
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [selectedId, setSelectedId] = useState(() => isSupabaseConfigured ? "" : loadAdminUsers()[0]?.id ?? "")
  const [draft, setDraft] = useState<AdminUser>(() =>
    loadAdminUsers()[0] ?? {
      id: "",
      name: "",
      email: "",
      role: "Receptionist",
      access: "Operations",
      status: "Active",
      secureSignIn: true,
      lastActive: "Not signed in yet",
    },
  )
  const [isCreating, setIsCreating] = useState(false)
  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "danger"
    message: string
  } | null>(null)
  const [query, setQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState("All roles")
  const [accessFilter, setAccessFilter] = useState("All access levels")
  const [statusFilter, setStatusFilter] = useState("Active & disabled")

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return
    }
    let cancelled = false
    setLoading(true)
    supabase
      .from("admin_users")
      .select("*")
      .order("name", { ascending: true })
      .then(({ data, error }: { data: any; error: any }) => {
        if (cancelled) return
        setLoading(false)
        if (error || !Array.isArray(data)) {
          setNotice({
            tone: "danger",
            message: "Could not load users from Supabase.",
          })
          return
        }
        const mapped: AdminUser[] = data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "hygienist" ? "Dental hygienist" : row.role === "patient" ? "Patient" : "Receptionist",
          access: row.access,
          status: row.status,
          secureSignIn: row.secure_sign_in ?? row.secureSignIn ?? true,
          lastActive: row.last_active ?? row.lastActive ?? "Not signed in yet",
        }))
        setAllUsers(mapped)
        if (mapped[0]) {
          setSelectedId(mapped[0].id)
          setDraft({ ...mapped[0] })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoading(false)
          setNotice({ tone: "danger", message: "Could not load users from Supabase." })
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const selectedUser = allUsers.find((user) => user.id === selectedId)
  const filteredUsers = allUsers.filter((user) => {
    const normalizedQuery = query.trim().toLowerCase()
    const matchesQuery =
      !normalizedQuery ||
      user.name.toLowerCase().includes(normalizedQuery) ||
      user.email.toLowerCase().includes(normalizedQuery)
    const matchesRole = roleFilter === "All roles" || user.role === roleFilter
    const matchesAccess =
      accessFilter === "All access levels" || user.access === accessFilter
    const matchesStatus =
      statusFilter === "Active & disabled" ||
      (statusFilter === "Active only" && user.status === "Active") ||
      (statusFilter === "Disabled only" && user.status === "Disabled") ||
      (statusFilter === "Pending only" && user.status === "Pending")
    return matchesQuery && matchesRole && matchesAccess && matchesStatus
  })
  const activeCount = allUsers.filter((user) => user.status === "Active").length
  const disabledCount = allUsers.length - activeCount
  const isDirty = isCreating || JSON.stringify(draft) !== JSON.stringify(selectedUser)

  function selectUser(user: AdminUser) {
    setSelectedId(user.id)
    setDraft({ ...user })
    setIsCreating(false)
    setNotice(null)
  }

  function createUser() {
    setSelectedId("")
    setDraft({
      id: `usr-${Date.now()}`,
      name: "",
      email: "",
      role: "Receptionist",
      access: "Operations",
      status: "Active",
      secureSignIn: true,
      lastActive: "Not signed in yet",
    })
    setIsCreating(true)
    setNotice(null)
  }

  function cancelChanges() {
    if (isCreating) {
      const fallback = allUsers[0]
      if (fallback) {
        setSelectedId(fallback.id)
        setDraft({ ...fallback })
      } else {
        setSelectedId("")
      }
      setIsCreating(false)
    } else if (selectedUser) {
      setDraft({ ...selectedUser })
    }
    setNotice(null)
  }

  async function saveUser() {
    const normalizedName = draft.name.trim()
    const normalizedEmail = draft.email.trim().toLowerCase()
    if (!normalizedName || !normalizedEmail.includes("@")) {
      setNotice({ tone: "danger", message: "Enter a full name and a valid email address before saving." })
      return
    }
    if (isSupabaseConfigured) {
      try {
        const dbRole: Record<AdminRole, string> = {
          "System admin": "admin",
          Dentist: "dentist",
          "Dental hygienist": "hygienist",
          Receptionist: "receptionist",
          Patient: "patient",
        }
        const accountStatus = draft.status === "Disabled" ? "disabled" : draft.status === "Pending" ? "pending" : "active"
        const result = await supabase.invoke<{ profile: any; invited: boolean }>("manage-staff", {
          action: isCreating ? "invite" : "update",
          ...(isCreating ? { email: normalizedEmail } : { userId: draft.id }),
          displayName: normalizedName,
          role: dbRole[draft.role],
          accountStatus,
        })
        const { data } = await supabase.from("admin_users").select("*").order("name", { ascending: true })
        if (!Array.isArray(data)) throw new Error("Staff action completed, but users could not be reloaded.")
        const mapped: AdminUser[] = data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "hygienist" ? "Dental hygienist" : row.role === "patient" ? "Patient" : "Receptionist",
          access: row.access,
          status: row.status,
          secureSignIn: true,
          lastActive: row.last_active ?? "Not signed in yet",
        }))
        setAllUsers(mapped)
        const selected = mapped.find((user) => user.id === result.profile?.id) ?? mapped[0]
        if (selected) {
          setSelectedId(selected.id)
          setDraft({ ...selected })
        }
        setIsCreating(false)
        setNotice({ tone: "success", message: result.invited ? `Invitation sent to ${normalizedEmail}.` : `${normalizedName}'s account was updated.` })
        return
      } catch (err: any) {
        setNotice({ tone: "danger", message: err?.message || "Could not save the account." })
        return
      }
    }

    const savedUser = { ...draft, name: normalizedName, email: normalizedEmail }
    const nextUsers = isCreating
      ? [...allUsers, savedUser]
      : allUsers.map((user) => user.id === savedUser.id ? savedUser : user)
    saveAdminUsers(nextUsers)
    appendAuditEvent({
      actor: "Demo administrator",
      action: isCreating ? "Demo account created" : "Demo account updated",
      target: savedUser.name,
      detail: `${savedUser.role} · ${savedUser.access} access.`,
    })
    setAllUsers(nextUsers)
    setSelectedId(savedUser.id)
    setDraft({ ...savedUser })
    setIsCreating(false)
    setNotice({ tone: "success", message: `${savedUser.name} was saved in this browser demo.` })
  }

  async function sendPasswordReset() {
    if (!draft.email) return
    if (!isSupabaseConfigured) {
      setNotice({ tone: "info", message: "Password reset is available only with Supabase configured." })
      return
    }
    try {
      await supabase.auth.resetPasswordForEmail(draft.email)
      setNotice({ tone: "success", message: `Password reset instructions were sent to ${draft.email}.` })
    } catch (err: any) {
      setNotice({ tone: "danger", message: err?.message || "Could not send password reset instructions." })
    }
  }

  return (
    <>
      <PageTitle
        title="Manage users"
        subtitle="Administration / Users · Manage role-based access to this workspace"
        action={
          <Button onClick={createUser}>
            <Plus size={16} /> Create user
          </Button>
        }
      />
      {loading && <Notice tone="info">Loading users from Supabase…</Notice>}
      <div className="filter-row">
        <Field
          label="Search users"
          placeholder="Name or email address"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <SelectField
          label="Role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option>All roles</option>
          {adminRoles.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </SelectField>
        <SelectField
          label="Access"
          value={accessFilter}
          onChange={(e) => setAccessFilter(e.target.value)}
        >
          <option>All access levels</option>
          <option>Clinical</option>
          <option>Operations</option>
          <option>Administration</option>
          <option>Own information</option>
          <option>No access</option>
        </SelectField>
        <SelectField
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option>Active & disabled</option>
          <option>Active only</option>
          <option>Disabled only</option>
          <option>Pending only</option>
        </SelectField>
      </div>
      <div className="content-grid wide-left">
        <Card>
          <SectionHead
            title="Practice users"
            action={`${filteredUsers.length} of ${allUsers.length} users`}
          />
          <Notice tone="info">
            Administrator access is limited to account administration. Clinical
            records are not available here.
          </Notice>
          <div className="user-table">
            <div className="table-head">
              <span>User / email</span>
              <span>Role</span>
              <span>Access</span>
              <span>Status</span>
            </div>
            {filteredUsers.map((user) => (
              <button
                type="button"
                key={user.id}
                onClick={() => selectUser(user)}
                className={!isCreating && selectedId === user.id ? "selected" : ""}
              >
                <span>
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                </span>
                <span>{user.role}</span>
                <span>{user.access}</span>
                <Badge tone={user.status === "Active" ? "green" : "gray"}>
                  {user.status}
                </Badge>
              </button>
            ))}
          </div>
          {filteredUsers.length === 0 && (
            <Notice tone="warning">No users match your current filters.</Notice>
          )}
          <p className="user-counts">
            <span className="green-text">{activeCount} active</span> ·{" "}
            {disabledCount} disabled
          </p>
        </Card>
        <Card className="user-editor">
          <SectionHead
            title={isCreating ? "Create user" : `Edit user · ${draft.name}`}
            action={isDirty ? "Unsaved changes" : "Up to date"}
          />
          {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
          <Badge tone={draft.status === "Active" ? "green" : "gray"}>
            {draft.status}
          </Badge>
          <Field
            label="Full name *"
            value={draft.name}
            placeholder="e.g. Ahmed Ali"
            onChange={(event) => {
              setDraft((current) => ({ ...current, name: event.target.value }))
              setNotice(null)
            }}
          />
          <Field
            label="Email address *"
            type="email"
            value={draft.email}
            placeholder="name@practice.example"
            onChange={(event) => {
              setDraft((current) => ({ ...current, email: event.target.value }))
              setNotice(null)
            }}
          />
          <div className="form-grid">
            <SelectField
              label="Role *"
              value={draft.role}
              onChange={(event) => {
                const role = event.target.value as AdminUser["role"]
                setDraft((current) => ({
                  ...current,
                  role,
                  access: roleAccess[role],
                }))
                setNotice(null)
              }}
            >
              {adminRoles.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </SelectField>
            <SelectField
              label="Account status *"
              value={draft.status}
              onChange={(event) => {
                setDraft((current) => ({
                  ...current,
                  status: event.target.value as AdminUser["status"],
                }))
                setNotice(null)
              }}
            >
              <option>Active</option>
              <option>Disabled</option>
            </SelectField>
          </div>
          <Info
            label="Access granted by role"
            value={`${draft.role} permissions · ${roleAccess[draft.role] ?? "No access"}`}
          />
          <Info label="Last active" value={draft.lastActive} />
          <Notice tone="info">
            Sign-in is handled by Supabase Auth. Multi-factor authentication is not configured,
            and this account screen does not enable or enforce MFA.
          </Notice>
          <Notice tone="warning">
            Disabling this account prevents sign-in. It does not delete past
            activity.
          </Notice>
          {!isCreating && (
            <button
              type="button"
              className="text-link"
              onClick={sendPasswordReset}
              disabled={draft.status === "Disabled"}
            >
              Send password reset email →
            </button>
          )}
          <div className="form-actions">
            <Button variant="ghost" onClick={cancelChanges} disabled={!isDirty}>
              Cancel
            </Button>
            <Button onClick={saveUser} disabled={!isDirty}>
              <Check size={16} /> {isCreating ? "Create user" : "Save user"}
            </Button>
          </div>
        </Card>
      </div>
    </>
  )
}

export function MyAppointments() {
  const list = useAppointments()
  const now = useNow()
  const [activeTab, setActiveTab] = useState<"upcoming" | "past" | "requests">("upcoming")
  if (!portalPatient) {
    return <NoPatientSelected purpose="my appointments" />
  }
  const mine = forPatient(list, portalPatient)
  const up = upcoming(mine)
  const requestsMine = mine.filter((a) => a.status === "Requested").sort((a, b) => a.date.localeCompare(b.date))
  const past = mine
    .filter((a) => a.status === "Completed" || a.status === "Cancelled" || a.status === "Declined" || (isLive(a) && !up.includes(a)))
    .sort((a, b) => (a.date === b.date ? b.time.localeCompare(a.time) : b.date.localeCompare(a.date)))
  const shown = activeTab === "upcoming" ? up : activeTab === "past" ? past : requestsMine
  const next = up[0]
  return (
    <>
      <PageTitle
        title="My appointments"
        subtitle={`Your appointments · ${longDate(now)}`}
        action={
          <Link to="/my/request-appointment" className="btn btn-primary">
            <CalendarDays size={16} /> Request appointment
          </Link>
        }
      />
      <PatientHeader patient={portalPatient} allergy={false} portal active="My appointments" />
      <div className="tabs sub-tabs">
        {([
          ["upcoming", `Upcoming (${up.length})`],
          ["past", `Past visits (${past.length})`],
          ["requests", `Requests (${requestsMine.length})`],
        ] as const).map(([key, label]) => (
          <button type="button" key={key} className={activeTab === key ? "active" : ""} onClick={() => setActiveTab(key)}>
            {label}
          </button>
        ))}
      </div>
      <div className="content-grid wide-left">
        <Card>
          <SectionHead title={activeTab === "upcoming" ? "Upcoming appointments" : activeTab === "past" ? "Past visits" : "Your requests"} />
          {shown.length === 0 ? (
            <div className="schedule-empty">
              <CalendarDays size={34} />
              <strong>
                {activeTab === "upcoming" ? "No upcoming appointments" : activeTab === "past" ? "No past visits yet" : "No requests"}
              </strong>
              <p>
                {activeTab === "requests"
                  ? "Requests you send to the practice show here until reception confirms them."
                  : "When the practice books you in, it will appear here."}
              </p>
              <Link className="btn btn-secondary" to="/my/request-appointment">
                Request an appointment
              </Link>
            </div>
          ) : (
            <ul className="agenda">
              {shown.map((a) => (
                <li className={`agenda-row ${a.status.toLowerCase()}`} key={a.id}>
                  <div className="agenda-time">
                    <strong>{a.time}</strong>
                    <small>{dayLabel(a.date)}</small>
                  </div>
                  <div className="agenda-body">
                    <strong>{a.reason}</strong>
                    <small>
                      {a.clinician}
                      {a.location ? ` · ${a.location}` : ""}
                    </small>
                  </div>
                  <Badge
                    tone={a.status === "Confirmed" ? "green" : a.status === "Requested" ? "amber" : a.status === "Scheduled" ? "blue" : a.status === "Completed" ? "gray" : "red"}
                  >
                    {a.status === "Requested" ? "Awaiting confirmation" : a.status}
                  </Badge>
                  {(a.status === "Requested" || isLive(a)) && (
                    <div className="agenda-actions">
                      <Button variant="ghost" onClick={() => updateAppointment(a.id, { status: "Cancelled" })}>
                        {a.status === "Requested" ? "Withdraw" : "Cancel"}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <SectionHead title="Next appointment" />
          {next ? (
            <>
              <Badge tone={next.status === "Confirmed" ? "green" : "blue"}>{next.status}</Badge>
              <Info label="When" value={`${dayLabel(next.date)} · ${next.time}–${endTime(next)}`} />
              <Info label="Treatment" value={next.reason} />
              <Info label="Clinician" value={`${next.clinician}${next.location ? ` · ${next.location}` : ""}`} />
              <Notice tone="info">Please arrive 10 minutes early. If you need to change this visit, contact reception.</Notice>
            </>
          ) : (
            <Notice tone="info">You have nothing booked. Send a request and reception will confirm a time.</Notice>
          )}
          <h3>Need to change your visit?</h3>
          <small className="body-copy">Contact reception to reschedule a confirmed appointment, or withdraw a request here.</small>
        </Card>
      </div>
    </>
  )
}

export function RequestAppointment() {
  const navigate = useNavigate()
  const clinicians = clinicianNames()
  const [form, setForm] = useState({
    reason: REASONS[0],
    clinician: clinicians[0],
    date: addDays(todayISO(), 1),
    time: "09:00",
    notes: "",
    agreed: false,
  })
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState("")
  if (!portalPatient) {
    return <NoPatientSelected purpose="request appointment" />
  }
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  async function submit() {
    setError("")
    if (!form.agreed) return setError("Please confirm you understand this is a request, not a confirmed booking.")
    if (form.date < todayISO()) return setError("Choose a date from today onwards.")
    setSaving(true)
    try {
      await addAppointment({
        patientSlug: portalPatient!.slug,
        patientName: portalPatient!.name,
        clinician: form.clinician,
        date: form.date,
        time: form.time,
        reason: form.reason,
        notes: form.notes.trim() || undefined,
        status: "Requested",
        source: "patient",
      })
      setSubmitted(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : "Appointment request could not be submitted.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <PageTitle
        title="Request appointment"
        subtitle="My appointments / New request · Reception will confirm your booking"
        action={<Badge tone="amber">Request · not a booking</Badge>}
      />
      <PatientHeader patient={portalPatient} allergy={false} portal active="Request appointment" />
      <div className="content-grid wide-left">
        <Card>
          <SectionHead title="Your appointment preferences" />
          {submitted ? (
            <Notice tone="success">Request submitted. Reception will contact you to confirm a time.</Notice>
          ) : (
            <Notice tone="warning">Sending a request does not reserve a time. Wait for confirmation before attending.</Notice>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          <SelectField label="Reason for visit *" value={form.reason} onChange={(e) => set("reason", e.target.value)} disabled={submitted}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </SelectField>
          <div className="form-grid">
            <SelectField label="Preferred clinician" value={form.clinician} onChange={(e) => set("clinician", e.target.value)} disabled={submitted}>
              {clinicians.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </SelectField>
            <Field label="Preferred date *" type="date" min={todayISO()} value={form.date} onChange={(e) => set("date", e.target.value)} disabled={submitted} />
            <SelectField label="Preferred time *" value={form.time} onChange={(e) => set("time", e.target.value)} disabled={submitted}>
              {["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"].map((t) => (
                <option key={t} value={t}>
                  {t} · {Number(t.slice(0, 2)) < 12 ? "Morning" : Number(t.slice(0, 2)) < 15 ? "Midday" : "Afternoon"}
                </option>
              ))}
            </SelectField>
          </div>
          <label className="field">
            <span>Anything we should know?</span>
            <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} disabled={submitted} placeholder="Preferred times, symptoms, or anything else that helps us plan." />
          </label>
          <label className="check">
            <input type="checkbox" checked={form.agreed} onChange={(e) => set("agreed", e.target.checked)} disabled={submitted} /> I understand this is a request, not a confirmed appointment *
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => navigate("/my/appointments")}>
              {submitted ? "Back to my appointments" : "Cancel"}
            </Button>
            {!submitted && (
              <Button disabled={saving} onClick={() => void submit()}>
                <Check size={16} /> {saving ? "Submitting…" : "Submit request"}
              </Button>
            )}
          </div>
        </Card>
        <Card>
          <SectionHead title="Request summary" />
          <Info label="Requested for" value={`${portalPatient.name} · ${portalPatient.id}`} />
          <Info label="Reason" value={form.reason} />
          <Info label="First preference" value={`${dayLabel(form.date)} ${form.date} · ${form.time}`} />
          <Info label="Preferred clinician" value={form.clinician} />
          <Badge tone={submitted ? "green" : "amber"}>{submitted ? "Submitted" : "Not submitted yet"}</Badge>
          <h3>What happens next?</h3>
          <ol className="steps">
            <li>Reception reviews your request and preferences.</li>
            <li>The team checks the clinician, room and required visit length.</li>
            <li>A confirmed time is sent to {portalPatient.email}.</li>
          </ol>
          <Notice tone="info">For urgent pain, swelling or an emergency, contact the practice directly rather than waiting for a request.</Notice>
        </Card>
      </div>
    </>
  )
}

export function MyTreatmentPlan() {
  const patient = portalPatient
  const [plans, setPlans] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    if (!patient) { setLoading(false); return }
    let cancelled = false
    async function loadPlans() {
      try {
        if (isSupabaseConfigured) {
          const { data } = await supabase.from("treatment_plans").select("*")
            .eq("patient_slug", patient!.slug).order("created_at", { ascending: false })
          if (!Array.isArray(data)) throw new Error("Your treatment plans could not be loaded.")
          if (!cancelled) setPlans(data)
        } else {
          const data = JSON.parse(localStorage.getItem("dentcare-treatment-plans") ?? "[]")
          if (!cancelled) setPlans(data.filter((item: any) => item.patient_slug === patient!.slug))
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Your treatment plans could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadPlans()
    return () => { cancelled = true }
  }, [patient?.slug])

  if (!patient) return <NoPatientSelected purpose="my treatment plan" />
  return (
    <>
      <PageTitle title="My treatment plans" subtitle="My care / Treatment plan history" />
      <PatientHeader patient={patient} allergy={false} portal active="My treatment plan" />
      {error && <Notice tone="danger">{error}</Notice>}
      {loading ? <Notice tone="info">Loading your plans…</Notice> :
        plans.length === 0 ? (
          <Card>
            <SectionHead title="No treatment plans published" />
            <p className="body-copy">Your clinician has not published a treatment plan to your portal yet.</p>
          </Card>
        ) : (
          <div className="stack">
            {plans.filter((plan: any) => plan.status !== "Draft" && plan.status !== "Declined").map((plan: any) => {
              const detail = plan.data ?? {}
              const items = Array.isArray(detail.procedures) ? detail.procedures : []
              const fees = Array.isArray(detail.fees) ? detail.fees : []
              return (
                <Card key={plan.id}>
                  <SectionHead title={plan.title} action={plan.status} />
                  <div className="detail-grid">
                    <Info label="Estimated total" value={money(Number(plan.total ?? 0), detail.currency ?? "EGP")} />
                    <Info label="Clinician" value={detail.clinician ?? "Your care team"} />
                    <Info label="Created" value={plan.created_at ? new Date(plan.created_at).toLocaleDateString("en-GB") : "Not recorded"} />
                  </div>
                  {items.length > 0 && <ul className="permission-list">
                    {items.map((item: any, index: number) => (
                      <li key={index}><Check size={15} /> {item.name} · {item.tooth} · {money(Number(fees[index] ?? 0), detail.currency ?? "EGP")}</li>
                    ))}
                  </ul>}
                  {detail.notes && <p className="body-copy">{detail.notes}</p>}
                  <Notice tone="info">Your care team will confirm appointment dates separately. An accepted plan does not mean a procedure has already been completed.</Notice>
                </Card>
              )
            })}
          </div>
        )
      }
    </>
  )
}

const rolePermissions: Record<AdminUser["role"], string[]> = {
  Dentist: [
    "View and update patient records",
    "Create diagnoses and treatment plans",
    "Manage clinical appointments and imaging",
  ],
  "Dental hygienist": [
    "View assigned patient records",
    "Record periodontal and hygiene care",
    "Manage assigned clinical appointments",
  ],
  Receptionist: [
    "Register patients and update demographics",
    "Manage appointments and billing",
    "No access to clinical notes or diagnoses",
  ],
  "System admin": [
    "Manage users, roles and security settings",
    "Review and export administrative audit events",
    "No access to patient clinical records",
  ],
  Patient: [
    "View their own chart, imaging and clinical notes",
    "View plans and request appointments",
    "No access to another patient or staff workspace",
  ],
}

const roleDescriptions: Record<AdminUser["role"], string> = {
  Dentist: "Full clinical care for patients assigned to the practice.",
  "Dental hygienist": "Preventive and periodontal care within assigned records.",
  Receptionist: "Front-desk operations without clinical decision-making access.",
  "System admin": "Account and security administration without clinical access.",
  Patient: "Read-only access to the person's own care information.",
}

export function AccessRoles() {
  const [selectedRole, setSelectedRole] = useState<AdminUser["role"]>("Dentist")
  const [users, setUsers] = useState<AdminUser[]>(() => isSupabaseConfigured ? [] : loadAdminUsers())
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false
    supabase.from("admin_users").select("*").order("name", { ascending: true })
      .then(({ data }: { data: any }) => {
        if (cancelled) return
        if (!Array.isArray(data)) throw new Error("Could not load role assignments.")
        setUsers(data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "hygienist" ? "Dental hygienist" : row.role === "patient" ? "Patient" : "Receptionist",
          access: row.access,
          status: row.status,
          secureSignIn: false,
          lastActive: row.last_active ?? "Not signed in yet",
        })))
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Could not load role assignments.")
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  return (
    <>
      <PageTitle
        title="Access & roles"
        subtitle="Administration / Access · Review role-based permissions"
        action={
          <Link to="/admin/settings" className="btn btn-secondary">
            <ShieldCheck size={16} /> Administrator preferences
          </Link>
        }
      />
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {loading && <Notice tone="info">Loading role assignments…</Notice>}
      <div className="admin-summary-grid">
        <Card>
          <small>Defined roles</small>
          <strong>{adminRoles.length}</strong>
          <span>Clinical, operational and portal access</span>
        </Card>
        <Card>
          <small>Active accounts</small>
          <strong>{users.filter((user) => user.status === "Active").length}</strong>
          <span>Across staff and patient access</span>
        </Card>
        <Card>
          <small>MFA enforcement</small>
          <strong>Not configured</strong>
          <span>Supabase Auth password sign-in is active; multi-factor enforcement is not enabled</span>
        </Card>
      </div>
      <div className="content-grid wide-left">
        <Card>
          <SectionHead title="Role directory" action="Select a role to inspect" />
          <div className="role-list">
            {adminRoles.map((role) => {
              const count = users.filter((user) => user.role === role).length
              return (
                <button
                  type="button"
                  key={role}
                  className={selectedRole === role ? "selected" : ""}
                  onClick={() => setSelectedRole(role)}
                >
                  <span>
                    <strong>{role}</strong>
                    <small>{roleDescriptions[role]}</small>
                  </span>
                  <span>{count} users</span>
                  <ChevronRight size={16} />
                </button>
              )
            })}
          </div>
          {users.length === 0 && !loading && <Notice tone="info">No user accounts have been created yet.</Notice>}
        </Card>
        <Card>
          <SectionHead title={selectedRole} action={roleAccess[selectedRole]} />
          <Badge tone={selectedRole === "System admin" ? "amber" : "blue"}>
            {roleAccess[selectedRole]} access
          </Badge>
          <p className="body-copy">{roleDescriptions[selectedRole]}</p>
          <h3>Included permissions</h3>
          <ul className="permission-list">
            {rolePermissions[selectedRole].map((permission) => (
              <li key={permission}>
                <Check size={15} /> {permission}
              </li>
            ))}
          </ul>
          <Notice tone="info">
            Permissions are enforced by PostgreSQL RLS. Change an account's role from Manage
            users to update its access consistently.
          </Notice>
          <Link to="/admin/users" className="btn btn-secondary wide">
            Manage user roles
          </Link>
        </Card>
      </div>
    </>
  )
}

function formatAuditDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value))
}

function escapeCsv(value: string) {
  return `"${value.replace(/"/g, '""')}"`
}

export function AuditLog() {
  const [events, setEvents] = useState<AuditEvent[]>(isSupabaseConfigured ? [] : loadAuditEvents())
  const [loadError, setLoadError] = useState("")
  const [query, setQuery] = useState("")
  const [actionFilter, setActionFilter] = useState("All actions")

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      try {
        const result = await refreshAuditEvents()
        if (!cancelled) { setEvents(result); setLoadError("") }
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Could not load audit history.")
      }
    }
    if (isSupabaseConfigured) void refresh()
    const onChange = () => { if (isSupabaseConfigured) void refresh(); else setEvents(loadAuditEvents()) }
    window.addEventListener(ADMIN_DATA_EVENT, onChange)
    return () => { cancelled = true; window.removeEventListener(ADMIN_DATA_EVENT, onChange) }
  }, [])

  const actions = useMemo(
    () => [...new Set(events.map((event) => event.action))].sort(),
    [events],
  )
  const filteredEvents = events.filter((event) => {
    const searchable = `${event.actor} ${event.action} ${event.target} ${event.detail}`
    return (
      (actionFilter === "All actions" || event.action === actionFilter) &&
      searchable.toLowerCase().includes(query.trim().toLowerCase())
    )
  })

  function exportAuditLog() {
    const rows = filteredEvents.map((event) =>
      [event.at, event.actor, event.action, event.target, event.detail]
        .map(escapeCsv)
        .join(","),
    )
    downloadTextFile(
      "dentcare-administration-audit.csv",
      ["Timestamp,Actor,Action,Target,Detail", ...rows].join("\n"),
    )
  }

  return (
    <>
      <PageTitle
        title="Audit log"
        subtitle="Administration / Audit · Account and security activity"
        action={
          <Button variant="secondary" onClick={exportAuditLog}>
            <Download size={16} /> Export visible events
          </Button>
        }
      />
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      <div className="audit-filters">
        <Field
          label="Search activity"
          placeholder="Actor, user or event"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <SelectField
          label="Action"
          value={actionFilter}
          onChange={(event) => setActionFilter(event.target.value)}
        >
          <option>All actions</option>
          {actions.map((action) => (
            <option key={action}>{action}</option>
          ))}
        </SelectField>
      </div>
      <Card>
        <SectionHead
          title="Administrative activity"
          action={`${filteredEvents.length} events`}
        />
        <Notice tone="info">
          This log records account and security changes. It does not expose patient
          clinical activity.
        </Notice>
        <div className="audit-list">
          {filteredEvents.map((event) => (
            <article key={event.id}>
              <div className="audit-icon">
                <ShieldCheck size={17} />
              </div>
              <div>
                <strong>{event.action}</strong>
                <span>{event.detail}</span>
                <small>
                  {event.actor} · {formatAuditDate(event.at)}
                </small>
              </div>
              <Badge tone={event.action.includes("disabled") ? "amber" : "blue"}>
                {event.target}
              </Badge>
            </article>
          ))}
        </div>
        {filteredEvents.length === 0 && (
          <Notice tone="warning">No audit events match the current filters.</Notice>
        )}
      </Card>
    </>
  )
}

export function AdministratorSettings() {
  const [savedSettings, setSavedSettings] = useState<AdminSettings>(loadAdminSettings)
  const [draft, setDraft] = useState<AdminSettings>(loadAdminSettings)
  const [notice, setNotice] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false
    refreshAdminSettings().then((settings) => {
      if (!cancelled) { setSavedSettings(settings); setDraft(settings) }
    }).catch((error) => {
      if (!cancelled) setSaveError(error instanceof Error ? error.message : "Could not load administrator settings.")
    })
    return () => { cancelled = true }
  }, [])
  const isDirty = JSON.stringify(draft) !== JSON.stringify(savedSettings)

  function updateSetting<K extends keyof AdminSettings>(
    key: K,
    value: AdminSettings[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice(false)
  }

  async function saveSettings() {
    setSaving(true)
    setSaveError("")
    try {
      await saveAdminSettings(draft)
      appendAuditEvent({
        actor: "Administrator",
        action: "Administrator preferences updated",
        target: "Administration workspace",
        detail: "Saved administrator preference values. Runtime enforcement and notification delivery are not configured."
      })
      setSavedSettings({ ...draft })
      setNotice(true)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save administrator settings.")
    } finally {
      setSaving(false)
    }
  }

  function cancelSettings() {
    setDraft({ ...savedSettings })
    setNotice(false)
  }

  return (
    <>
      <PageTitle
        title="Administrator settings"
        subtitle="Administration / Settings · Sign-in, alerts and portal controls"
      />
      <div className="content-grid wide-left admin-settings">
        <Card>
          <SectionHead title="Administrator preferences" action={isDirty ? "Unsaved" : "Saved"} />
          {saveError && <Notice tone="danger">{saveError}</Notice>}
          {notice && <Notice tone="success">Administrator preferences saved.</Notice>}
          <Notice tone="warning">
            These values are stored as preferences only. Session timeout enforcement, MFA,
            patient-portal disablement, and email/security alert delivery are not connected
            to authentication or database access. Do not rely on these options as security controls.
          </Notice>
          <SelectField
            label="Inactive session timeout (preference only)"
            value={draft.sessionTimeout}
            onChange={(event) =>
              updateSetting(
                "sessionTimeout",
                event.target.value as AdminSettings["sessionTimeout"],
              )
            }
          >
            <option>15 minutes</option>
            <option>30 minutes</option>
            <option>1 hour</option>
            <option>4 hours</option>
          </SelectField>
          <div className="settings-options">
            <label>
              <input
                type="checkbox"
                checked={draft.requireSecureSignIn}
                onChange={(event) =>
                  updateSetting("requireSecureSignIn", event.target.checked)
                }
              />
              <span>
                <strong>Require secure sign-in for privileged accounts</strong>
                <small>Applies to clinical, operations and administration users.</small>
              </span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.allowPatientPortal}
                onChange={(event) =>
                  updateSetting("allowPatientPortal", event.target.checked)
                }
              />
              <span>
                <strong>Allow patient portal access</strong>
                <small>Patients can view only their own published care information.</small>
              </span>
            </label>
          </div>
          <div className="form-actions">
            <Button variant="ghost" onClick={cancelSettings} disabled={!isDirty}>
              Cancel
            </Button>
            <Button onClick={saveSettings} disabled={!isDirty || saving}>
              <Check size={16} /> {saving ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </Card>
        <Card>
          <SectionHead title="Administrator notifications" />
          <div className="settings-options">
            <label>
              <input
                type="checkbox"
                checked={draft.notifyAccountChanges}
                onChange={(event) =>
                  updateSetting("notifyAccountChanges", event.target.checked)
                }
              />
              <span>
                <strong>Account-change alerts</strong>
                <small>Notify administrators when accounts or roles change.</small>
              </span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.notifyFailedSignIns}
                onChange={(event) =>
                  updateSetting("notifyFailedSignIns", event.target.checked)
                }
              />
              <span>
                <strong>Failed sign-in alerts</strong>
                <small>Surface security events that may require review.</small>
              </span>
            </label>
          </div>
          {!isSupabaseConfigured && <Notice tone="warning">
            This demo stores settings in this browser only. No real accounts or
            messages are created.
          </Notice>}
          <Link to="/admin/audit" className="btn btn-secondary wide">
              Review security activity</Link>
        </Card>
      </div>
    </>
  )
}

type Prescription = {
  id: string
  patientSlug?: string
  patientName: string
  medication: string
  dosage: string
  frequency: string
  duration: string
  notes: string
  clinician: string
  date: string
}

const PRESCRIPTIONS_KEY = "dentcare-prescriptions"
function loadPrescriptions(): Prescription[] {
  if (isSupabaseConfigured) return []
  try { return JSON.parse(localStorage.getItem(PRESCRIPTIONS_KEY) ?? "[]") }
  catch { return [] }
}

export function Prescriptions() {
  const navigate = useNavigate()
  const outlet = useOutletContext<{ role?: string }>()
  const canIssue = !isSupabaseConfigured || ["admin", "dentist"].includes(outlet?.role ?? "")
  const practice = usePractice()
  const [items, setItems] = useState<Prescription[]>(loadPrescriptions)
  const [form, setForm] = useState({
    patientSlug: "",
    medication: "",
    dosage: "",
    frequency: "Once daily",
    duration: "7 days",
    notes: "",
    clinician: practice.clinicians[0] ?? "",
  })
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let cancelled = false
    async function load() {
      try {
        const { data } = await supabase.from("prescriptions").select("*").order("created_at", { ascending: false })
        if (!Array.isArray(data)) throw new Error("Prescriptions could not be loaded.")
        if (!cancelled) setItems(data.map((row: any) => ({
          id: row.id,
          patientSlug: row.patient_slug ?? undefined,
          patientName: row.patient_name,
          medication: row.medication,
          dosage: row.dosage,
          frequency: row.frequency ?? "",
          duration: row.duration ?? "",
          notes: row.notes ?? "",
          clinician: row.clinician ?? "",
          date: row.date ?? "",
        })))
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Prescriptions could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [])

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function issue() {
    const patient = patients.find((item) => item.slug === form.patientSlug)
    if (!patient || !form.medication.trim() || !form.dosage.trim()) {
      setError("Choose a patient and enter medication and dosage.")
      return
    }
    setError("")
    setSaved(false)
    setSaving(true)
    const next: Prescription = {
      id: "RX-" + crypto.randomUUID(),
      patientSlug: patient.slug,
      patientName: patient.name,
      medication: form.medication.trim(),
      dosage: form.dosage.trim(),
      frequency: form.frequency,
      duration: form.duration,
      notes: form.notes.trim(),
      clinician: form.clinician,
      date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    }
    try {
      if (isSupabaseConfigured) {
        await supabase.from("prescriptions").insert({
          id: next.id,
          patient_slug: next.patientSlug,
          patient_name: next.patientName,
          medication: next.medication,
          dosage: next.dosage,
          frequency: next.frequency,
          duration: next.duration,
          notes: next.notes,
          clinician: next.clinician,
          date: next.date,
        })
      } else {
        localStorage.setItem(PRESCRIPTIONS_KEY, JSON.stringify([next, ...items]))
      }
      setItems((current) => [next, ...current])
      setForm((current) => ({ ...current, patientSlug: "", medication: "", dosage: "", notes: "" }))
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: string) {
    setError("")
    try {
      if (isSupabaseConfigured) await supabase.from("prescriptions").delete().eq("id", id)
      const updated = items.filter((item) => item.id !== id)
      if (!isSupabaseConfigured) localStorage.setItem(PRESCRIPTIONS_KEY, JSON.stringify(updated))
      setItems(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription could not be removed.")
    }
  }

  function download(item: Prescription) {
    downloadTextFile(`${item.id}.txt`, [
      "DentCare · Prescription",
      `Reference: ${item.id}`,
      `Date: ${item.date}`,
      `Patient: ${item.patientName}`,
      `Clinician: ${item.clinician}`,
      "",
      `Medication: ${item.medication}`,
      `Dosage: ${item.dosage}`,
      `Frequency: ${item.frequency}`,
      `Duration: ${item.duration}`,
      "",
      `Notes: ${item.notes || "None"}`,
    ].join("\n"))
  }

  return (
    <>
      <PageTitle title="Prescriptions" subtitle="Prescriptions / Issue and review medication" action={<Button variant="secondary" onClick={() => navigate("/patients")}><Users size={16} /> Patients</Button>} />
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && <Notice tone="success">Prescription saved to the patient record.</Notice>}
      {canIssue ? (
        <Card>
          <SectionHead title="Issue prescription" />
          <div className="form-grid">
            <SelectField label="Patient *" value={form.patientSlug} onChange={(e) => setField("patientSlug", e.target.value)}>
              <option value="">Select a patient</option>
              {patients.map((patient) => <option key={patient.slug} value={patient.slug}>{patient.name} · {patient.id}</option>)}
            </SelectField>
            <Field label="Medication *" value={form.medication} onChange={(e) => setField("medication", e.target.value)} placeholder="Medication name" />
            <Field label="Dosage *" value={form.dosage} onChange={(e) => setField("dosage", e.target.value)} placeholder="e.g. 500 mg" />
            <SelectField label="Frequency" value={form.frequency} onChange={(e) => setField("frequency", e.target.value)}>
              <option>Once daily</option><option>Twice daily</option><option>Three times daily</option><option>As required</option>
            </SelectField>
            <SelectField label="Duration" value={form.duration} onChange={(e) => setField("duration", e.target.value)}>
              <option>3 days</option><option>5 days</option><option>7 days</option><option>14 days</option><option>Ongoing</option>
            </SelectField>
            <SelectField label="Clinician" value={form.clinician} onChange={(e) => setField("clinician", e.target.value)}>
              {practice.clinicians.map((name) => <option key={name}>{name}</option>)}
            </SelectField>
          </div>
          <label className="field"><span>Notes</span><textarea value={form.notes} onChange={(e) => setField("notes", e.target.value)} placeholder="Special instructions." /></label>
          <div className="form-actions">
            <Button disabled={saving || !form.patientSlug || !form.medication.trim() || !form.dosage.trim()} onClick={() => void issue()}><Check size={16} /> {saving ? "Saving…" : "Issue prescription"}</Button>
          </div>
        </Card>
      ) : <Notice tone="info">Prescription issue and edit permissions are restricted to dentists and administrators.</Notice>}
      <Card>
        <SectionHead title="Issued prescriptions" action={`${items.length} total`} />
        {loading ? <Notice tone="info">Loading prescriptions…</Notice> :
          items.length === 0 ? <Notice tone="info">No prescriptions have been issued.</Notice> : (
            <div className="audit-list">
              {items.map((item) => (
                <article key={item.id}>
                  <div className="audit-icon"><FileText size={17} /></div>
                  <div>
                    <strong>{item.medication} · {item.dosage}</strong>
                    <span>{item.patientName} · {item.frequency} · {item.duration}</span>
                    <small>{item.clinician} · {item.date}</small>
                    {item.notes && <small className="body-copy">{item.notes}</small>}
                  </div>
                  <div className="form-actions" style={{ marginTop: 0 }}>
                    <Button variant="secondary" onClick={() => download(item)}><Download size={16} /> Download</Button>
                    {canIssue && <Button variant="ghost" onClick={() => void remove(item.id)}>Remove</Button>}
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </Card>
    </>
  )
}

export function RegisterAccount() {
  const { isDark, toggleTheme } = useTheme()
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  })
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  function setField(key: keyof typeof form) {
    return (value: string) => setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function submit() {
    setError("")
    if (!form.name.trim() || !form.email.trim() || !form.password.trim()) {
      setError("Please fill in all fields.")
      return
    }
    if (!form.email.includes("@")) {
      setError("Enter a valid email address.")
      return
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.")
      return
    }
    setSubmitting(true)
    try {
      if (!isSupabaseConfigured) {
        throw new Error("Account registration requires a configured Supabase project. Offline demo mode does not create or store passwords.")
      }
      await supabase.auth.signUp(form.email.trim(), form.password, form.name.trim())
      setSuccess(true)
    } catch (err: any) {
      setError(err?.message || "Registration failed.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <section className="login-art" aria-hidden="true">
        <div className="brand large">
          <BrandMark size={32} />
          <strong>DentCare</strong>
        </div>
        <div className="login-copy">
          <span className="eyebrow">Join the workspace</span>
          <h1>
            One account.
            <br />
            Every record in place.
          </h1>
          <p>
            Register for the DentCare workspace — clinical, reception and
            patient views share the same clear, consistent interface.
          </p>
        </div>
        <div className="login-art-foot">
          <span className="rule" />
          <strong>Designed for thoughtful clinical practice.</strong>
          <small>Configurable for any dental practice</small>
        </div>
      </section>
      <section className="login-form-wrap">
        <header className="login-side-head">
          <span>
            <Link to="/landing" className="text-link">
              ← Back to website
            </Link>
          </span>
          <span>
            Already registered?{" "}
            <Link to="/login" className="text-link">
              Sign in
            </Link>
          </span>
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>
        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <span className="mobile-brand"><BrandMark size={30} />DentCare</span>
          <span className="practice">
            <Building2 size={14} /> {usePractice().name}
          </span>
          <h2>Create account</h2>
          <p>
            Create a patient account. Staff access is provisioned only by an administrator.
          </p>
          {success ? (
            <Notice tone="success">
              Your patient account has been created. Complete any email confirmation requested by the practice, then sign in. Staff roles cannot be self-assigned.
            </Notice>
          ) : (
            <>
              {error && <Notice tone="danger">{error}</Notice>}
              <Field
                label="Full name *"
                value={form.name}
                onChange={(e) => setField("name")(e.target.value)}
                placeholder="e.g. Ahmed Ali"
              />
              <Field
                label="Email address *"
                type="email"
                value={form.email}
                onChange={(e) => setField("email")(e.target.value)}
                placeholder="you@example.com"
              />
              <Field
                label="Password *"
                type="password"
                value={form.password}
                onChange={(e) => setField("password")(e.target.value)}
                placeholder="At least 6 characters"
              />
              <Button type="submit" className="wide" disabled={submitting}>
                <Check size={16} />{" "}
                {submitting ? "Creating..." : "Create account"}
              </Button>
            </>
          )}
        </form>
        <footer className="login-side-foot">
          <span>
            Educational environment · All patient information is fictional.
          </span>
          <span>DentCare © 2026</span>
        </footer>
      </section>
    </div>
  )
}

export function SimplePage({
  title,
  backTo = "/dashboard",
}: {
  title: string
  backTo?: string
}) {
  return (
    <>
      <PageTitle title={title} subtitle="DentCare workspace" />
      <Card className="empty-state">
        <ShieldCheck size={36} />
        <h2>{title}</h2>
        <p>
          This secure workspace is ready for the next workflow. All displayed
          information is fictional and for educational use only.
        </p>
        <Link to={backTo} className="btn btn-primary">Return to workspace</Link>
      </Card>
    </>
  )
}
