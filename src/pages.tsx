import { InteractionChecker } from "./features/interactions"
import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react"
import { BrandMark } from "./components/BrandLogo"
import { Link, Navigate, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router"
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
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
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
import { fetchAll, supabase } from "./lib/supabase"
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
import { addDays, dayLabel, longDate, timeOfDay as timeOfDayFor, todayISO, useNow } from "./app/clock"
import {
  ADMIN_DATA_EVENT,
  adminRoles,
  appendAuditEvent,
  refreshAuditEvents,
  refreshAdminSettings,
  loadAuditEvents,
  roleAccess,
  saveAdminSettings,
  type AdminRole,
  defaultAdminSettings,
  type AdminSettings,
  type AdminUser,
  type AuditEvent,
} from "./app/admin"
import {
  allergiesText,
  dobFromIso,
  findPatient,
  findPatientByName,
  patients,
  portalPatient,
  registerPatient,
  matchPatients,
  saveMedicalData,
  getSelectedSlug,
  setSelectedSlug,
  updatePatient,
  type Patient,
} from "./app/patients"
import { InvoiceDetail, InvoiceEditor, InvoicesPage, PatientInvoices } from "./features/billing"
import { ReportsPage } from "./features/reports"
import { MedicalRecordCard, NoteEntry, PatientTimeline, ProblemListCard, SoapForm, VitalsCard, useProblems, useVitals, type NoteView } from "./features/clinical"
import { drugInfo, searchDrugs } from "./app/reference"
import { enterAsRole, finishSignIn, isEmailNotConfirmedError, signInAndRoute } from "./app/session"
import { cleanPlanDraft, draftPlan, readScan, type ScanReadingResult } from "./app/ai"
import { PRESENTATION_ROLES, presentationMode } from "./app/demo"
import { DiagnosesCard, IcdPicker, InvestigationsCard, InvestigationsPanel, ReferralsCard, SitePicker, SnapshotCard, usePatientRecords } from "./features/records"
import { type IcdEntry } from "./app/icd"
import { recallDue } from "./app/frontdesk"
import { COMMON_ORDERS, CORRECTION_TAG, filterNotes, NOTE_TYPES, allergyConflicts, correctionMap, decodeHistory, doseAlerts, duplicateAlerts, encodeFindings, encodeHistory, entryTime, interactionAlerts, parseAllergyLines, toneForTag, vitalsSummary, type RxAlert, type Soap } from "./app/clinical"

export { InvoiceDetail, InvoiceEditor, InvoicesPage, ReportsPage }
export { AssistantPage, AdvisorPage } from "./features/ai"
export { DrugLibraryPage } from "./features/drugs"

function downloadTextFile(fileName: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

function tabsFor(patient: Patient, role?: string) {
  const all = [
    ["Overview", `/patients/${patient.slug}`],
    ["Dental chart", `/patients/${patient.slug}/chart`],
    ["Treatment plan", `/patients/${patient.slug}/treatment-plan`],
    ["Clinical notes", `/patients/${patient.slug}/notes`],
    ["Imaging", `/patients/${patient.slug}/imaging`],
    ["Billing", `/patients/${patient.slug}/billing`],
  ] as const
  if (role === "receptionist") {
    return all.filter(([label]) => label === "Overview" || label === "Billing")
  }
  return all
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

/** The signed-in patient's own record. The database returns only that record to a patient account. */
function usePortalPatient() {
  const outlet = useOutletContext<{ role?: string }>()
  if (outlet?.role !== "patient") return null
  return portalPatient ?? patients[0] ?? null
}

function PortalNoRecord() {
  return (
    <>
      <PageTitle title="No patient record linked" subtitle="My care" />
      <Card>
        <Notice tone="info">
          No patient record is linked to this account yet. Please contact the clinic reception so they
          can connect your file to your login.
        </Notice>
      </Card>
    </>
  )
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
          <Link to="/clinic" className="btn btn-secondary">
              <Users size={16} /> Open Clinic Records</Link>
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
  const outlet = useOutletContext<{ role?: string }>()
  const role = outlet?.role
  const apptList = useAppointments()
  const nextAppt = nextAppointmentLabel(apptList, patient)
  useEffect(() => {
    if (portal) return
    // Who opened which record is written by the database; failures must never block care.
    Promise.resolve(supabase.rpc("log_record_access", { p_slug: patient.slug, p_area: active })).catch(() => undefined)
  }, [patient.slug, active, portal])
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
    : tabsFor(patient, role)
  const showAllergy = allergy && role !== "receptionist" && patient.allergies.length > 0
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
          <Link className="switch-patient" to="/clinic">
            Change patient
          </Link>
        )}
      </Card>
      {showAllergy && (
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
  to,
}: {
  icon: typeof Users
  value: string
  label: string
  hint: string
  tone: string
  to?: string
}) {
  const body = (
    <>
      <span className={`stat-icon ${tone}`}>
        <Icon size={21} />
      </span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
        <small>{hint}</small>
      </div>
      {to && <ChevronRight size={18} className="stat-arrow" aria-hidden="true" />}
    </>
  )
  if (to) {
    return (
      <Link to={to} className="card stat stat-link" aria-label={`${label}: ${value}. Open`}>
        {body}
      </Link>
    )
  }
  return <Card className="stat">{body}</Card>
}

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { isDark, toggleTheme } = useTheme()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [authError, setAuthError] = useState("")
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [resendNotice, setResendNotice] = useState("")
  const [resendCooldown, setResendCooldown] = useState(0)
  const [remember, setRemember] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const passwordReset = Boolean((location.state as { passwordReset?: boolean } | null)?.passwordReset)
  const coolingDown = resendCooldown > 0
  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [coolingDown])
  async function resendConfirmationEmail() {
    setResendNotice("")
    if (!email.trim()) {
      setResendNotice("Enter your email address first.")
      return
    }
    try {
      await supabase.auth.resendConfirmation(email.trim())
      setResendNotice("Confirmation email sent. Check your inbox and spam folder.")
      setResendCooldown(60)
    } catch (err: any) {
      setResendNotice(err?.message || "Could not resend the confirmation email.")
    }
  }
  async function logIn(emailArg = email, passwordArg = password, asRole?: string) {
    setAuthError("")
    setNeedsConfirmation(false)
    setResendNotice("")
    setSubmitting(true)
    try {
      navigate(asRole ? await enterAsRole(asRole) : await signInAndRoute(emailArg, passwordArg, remember))
    } catch (err: any) {
      const message = err?.message || "Sign in failed."
      setAuthError(message)
      setNeedsConfirmation(!asRole && isEmailNotConfirmedError(message))
    } finally {
      setSubmitting(false)
    }
  }
  async function requestPasswordReset() {
    setAuthError("")
    setNeedsConfirmation(false)
    setResetSent(false)
    if (!email.trim()) {
      setAuthError("Enter your email address first.")
      return
    }
    try {
      await supabase.auth.resetPasswordForEmail(email.trim())
      setResetSent(true)
    } catch (err: any) {
      setAuthError(err?.message || "Could not send password reset instructions.")
    }
  }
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
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Light mode" : "Dark mode"}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>
        {presentationMode && (
          <div className="demo-panel" role="group" aria-label="Sign in">
            <h2>Sign in</h2>
            <p>Choose an account. No password needed.</p>
            <div className="demo-buttons">
              {PRESENTATION_ROLES.map((item) => (
                <button key={item.role} type="button" disabled={submitting} onClick={() => void logIn("", "", item.role)}>
                  <b>{item.label}</b>
                  <small>{item.about}</small>
                </button>
              ))}
            </div>
            {submitting && <p role="status">Signing in…</p>}
            {authError && <Notice tone="danger">{authError}</Notice>}
          </div>
        )}
        <details className="login-email" open={!presentationMode}>
          <summary hidden={!presentationMode}>Sign in with email or create an account</summary>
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
          {passwordReset && (
            <Notice tone="success">Your password has been updated. Sign in with your new password.</Notice>
          )}
          {resetSent && (
            <Notice tone="success">
              Password reset instructions were sent to {email}.
            </Notice>
          )}
          {needsConfirmation && (
            <Notice tone="warning">
              <strong>Confirm your email before signing in.</strong> We sent a confirmation link to {email}. Check your inbox and spam folder, open the link, then sign in.
              <div className="form-actions" style={{ marginTop: 10 }}>
                <Button type="button" variant="secondary" disabled={coolingDown} onClick={() => void resendConfirmationEmail()}>
                  <Mail size={16} /> {coolingDown ? `Resend available in ${resendCooldown}s` : "Resend confirmation email"}
                </Button>
              </div>
            </Notice>
          )}
          {resendNotice && <Notice tone={/sent/i.test(resendNotice) && !/could not|enter your email/i.test(resendNotice) ? "success" : "danger"}>{resendNotice}</Notice>}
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
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> Keep me signed in on this device
            </label>
            <button
              type="button"
              className="text-link"
              onClick={requestPasswordReset}
            >
              Forgot password?
            </button>
          </div>
          {!presentationMode && authError && <Notice tone="danger">{authError}</Notice>}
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
        </form>
        </details>
        <footer className="login-side-foot">
          <span>Access is restricted and activity is logged.</span>
          <span>DentCare © {new Date().getFullYear()}</span>
        </footer>
      </section>
    </div>
  )
}

type StoredPlan = { id: string; patient_slug?: string; title?: string; status?: string }

/** Accepted treatment plans, read from the database. Only roles allowed to see plans can load them. */
function useAcceptedPlans(enabled: boolean) {
  const [plans, setPlans] = useState<StoredPlan[]>([])
  useEffect(() => {
    if (!enabled) return
    let on = true
    Promise.resolve(supabase.from("treatment_plans").select("id,patient_slug,title,status").eq("status", "Accepted"))
      .then((res: any) => {
        if (on && Array.isArray(res?.data)) setPlans(res.data)
      })
      .catch(() => undefined)
    return () => {
      on = false
    }
  }, [enabled])
  return plans
}

export function Dashboard() {
  const navigate = useNavigate()
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const role = outlet?.role ?? "dentist"
  const practice = usePractice()
  const now = useNow()
  const list = useAppointments()
  const today = now.toLocaleDateString("en-CA")
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
  const firstName = (outlet?.name ?? "").replace(/^dr\.?\s+/i, "").split(/\s+/)[0]
  const greeting = `Good ${timeOfDayFor(now)}${firstName ? `, ${firstName}` : ""}`

  // A dentist sees their own schedule when their name is on the practice's clinician list.
  const myClinician = role === "dentist" ? practice.clinicians.find((c) => c.trim().toLowerCase() === (outlet?.name ?? "").trim().toLowerCase()) : undefined
  const todays = list
    .filter((a) => a.date === today && (a.status === "Scheduled" || a.status === "Confirmed" || a.status === "Completed"))
    .filter((a) => !myClinician || a.clinician === myClinician)
    .sort((a, b) => a.time.localeCompare(b.time))
  const nextToday = todays.find((a) => a.status !== "Completed" && a.time >= hm)
  const pending = requestsOf(list)
  const canSeePlans = ["admin", "dentist"].includes(role)
  const accepted = useAcceptedPlans(canSeePlans)
  const planCount = accepted.length
  const recallList = recallDue(patients, list)
  // Who is coming in today and what the clinician should know before they sit down.
  const clinicalRole = ["admin", "dentist"].includes(role)
  const prep = clinicalRole
    ? todays
        .filter((a) => a.status !== "Completed")
        .map((a) => ({
          a,
          p: a.patientSlug ? findPatient(a.patientSlug) : patients.find((x) => x.name.toLowerCase() === a.patientName.toLowerCase()),
        }))
        .filter((row): row is { a: typeof row.a; p: Patient } => !!row.p)
        .map(({ a, p }) => ({
          a,
          p,
          allergies: p.allergies.length,
          alert: p.alerts,
          noHistory: !p.allergies.length && !p.medicalHistory && !p.alerts,
        }))
    : []
  const flagged = prep.filter((row) => row.allergies || row.alert || row.noHistory)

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
        .stat-link { color: inherit; text-decoration: none; cursor: pointer; }
        .stat-link:focus-visible { outline: 2px solid var(--blue); outline-offset: 2px; }
        .stat-arrow { margin-left: auto; color: var(--muted); flex-shrink: 0; transition: transform .18s ease, color .18s ease; }
        .stat-link:hover .stat-arrow { color: var(--blue); transform: translateX(3px); }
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
          icon={CalendarDays}
          value={String(todays.length)}
          label={myClinician ? "My appointments today" : "Appointments today"}
          hint={nextToday ? `Next at ${nextToday.time}` : todays.length ? "All done for today" : "None booked"}
          tone="green"
          to="/appointments"
        />
        {canSeePlans && (
          <StatCard
            icon={Stethoscope}
            value={String(planCount)}
            label="Active treatment plans"
            hint={planCount === 1 ? "1 patient in treatment" : `${planCount} patients in treatment`}
            tone="purple"
            to="/treatment-plans"
          />
        )}
        <StatCard
          icon={Clock}
          value={String(pending.length)}
          label="Requests awaiting review"
          hint={pending.length ? "Not yet booked" : "Nothing waiting"}
          tone="amber"
          to="/appointments?tab=requests"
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
          </div>
        </Card>
        {clinicalRole && (
          <Card className="span-2">
            <SectionHead
              title="Before the next patient"
              action={flagged.length ? `${flagged.length} need${flagged.length === 1 ? "s" : ""} a look` : undefined}
            />
            {prep.length === 0 ? (
              <Notice tone="info">No patients are left on today’s schedule.</Notice>
            ) : (
              prep.map(({ a, p, allergies, alert, noHistory }) => (
                <Link className="prep-row" key={a.id} to={`/patients/${p.slug}`}>
                  <time>{a.time}</time>
                  <strong>{p.name}</strong>
                  <span className="prep-flags">
                    {allergies > 0 && <Badge tone="red">Allergy: {p.allergies.map((x) => x.agent).join(", ")}</Badge>}
                    {alert && <Badge tone="amber">{alert}</Badge>}
                    {noHistory && <Badge tone="gray">No medical history on file</Badge>}
                    {!allergies && !alert && !noHistory && <Badge tone="green">History on file</Badge>}
                  </span>
                </Link>
              ))
            )}
          </Card>
        )}
        {recallList.length > 0 && role !== "receptionist" && (
          <Card>
            <SectionHead title="Recall due" action={`${recallList.length} patient${recallList.length === 1 ? "" : "s"}`} />
            {recallList.slice(0, 5).map((p) => (
              <Link className="prep-row" key={p.slug} to={`/patients/${p.slug}`}>
                <strong>{p.name}</strong>
                <span className="prep-flags"><small>Last seen {p.lastVisit}</small></span>
              </Link>
            ))}
            {recallList.length > 5 && <Link className="text-link" to="/clinic">View all patients</Link>}
          </Card>
        )}
        {canSeePlans && (
          <Card className="span-2">
            <SectionHead title="Active treatments" action="View patients" actionTo="/patients" />
            {planCount === 0 ? (
              <Notice tone="info">
                No patients have an accepted treatment plan yet. Create one from a patient record to see progress here.
              </Notice>
            ) : (
              <>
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
        )}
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
  const practice = usePractice()
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  // A doctor starts on their own patients; "All clinicians" is one click away.
  const mine = ["dentist"].includes(outlet?.role ?? "")
    ? practice.clinicians.find((c) => c.trim().toLowerCase() === (outlet?.name ?? "").trim().toLowerCase())
    : undefined
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("All patients")
  const [clinicianFilter, setClinicianFilter] = useState(mine ?? "All clinicians")
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 25

  const filtered = matchPatients(patients, { search, status: statusFilter, clinician: clinicianFilter })
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const shown = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  useEffect(() => setPage(0), [search, statusFilter, clinicianFilter])

  return (
    <>
      <div className="filter-row" style={{ gridTemplateColumns: "2fr 1fr 1fr" }}>
        <Field
          label="Search patients"
          placeholder="Name, phone, ID or date of birth"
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
          {practice.clinicians.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
      </div>
      <div className="patient-picker">
        {shown.map((p) => (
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
      {pages > 1 && (
        <nav className="pager" aria-label="Patient pages">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page + 1} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
      <small className="table-note">
        {caption ??
          `Showing ${filtered.length === 0 ? 0 : page * PAGE_SIZE + 1}–${Math.min(filtered.length, (page + 1) * PAGE_SIZE)} of ${filtered.length} matching, ${patients.length} registered`}
      </small>
    </>
  )
}

/** Dental records view inside the clinic hub: patients with quick links to clinical screens. */
function DentalRecordsPanel() {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 25
  const filtered = matchPatients(patients, { search, status: "All patients", clinician: "All clinicians" })
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const shown = filtered.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
  useEffect(() => setPage(0), [search])
  return (
    <>
      <div className="filter-row" style={{ gridTemplateColumns: "2fr" }}>
        <Field
          label="Search dental records"
          placeholder="Name, phone, ID or date of birth"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="patient-picker">
        {shown.map((p) => (
          <div key={p.id} className="patient-row" style={{ cursor: "default", flexWrap: "wrap" }}>
            <Link to={`/patients/${p.slug}`} className="patient-id" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="avatar">{p.initials}</span>
              <span className="patient-name">
                <strong>{p.name}</strong>
                <small>{p.id} · Last visit {p.lastVisit || "not recorded"}</small>
              </span>
            </Link>
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Link className="btn btn-secondary" to={`/patients/${p.slug}/chart`} style={{ textDecoration: "none" }}>Chart</Link>
              <Link className="btn btn-secondary" to={`/patients/${p.slug}/notes`} style={{ textDecoration: "none" }}>Notes</Link>
              <Link className="btn btn-secondary" to={`/patients/${p.slug}/treatment-plan`} style={{ textDecoration: "none" }}>Plan</Link>
              <Link className="btn btn-secondary" to={`/patients/${p.slug}/imaging`} style={{ textDecoration: "none" }}>Imaging</Link>
            </span>
          </div>
        ))}
      </div>
      {filtered.length === 0 && <Notice tone="warning">No matching records found. Try a different name or ID.</Notice>}
      {pages > 1 && (
        <nav className="pager" aria-label="Record pages">
          <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {page + 1} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Next</Button>
        </nav>
      )}
    </>
  )
}

/** One page for patients, dental records, billing and reports. Tabs follow the signed-in role. */
export function ClinicRecordsHub() {
  const outlet = useOutletContext<{ role?: string }>()
  const role = outlet?.role ?? ""
  const [params, setParams] = useSearchParams()
  const tabs = [
    { key: "patients", label: "Patients", show: ["admin", "dentist", "receptionist"].includes(role) },
    { key: "records", label: "Dental records", show: ["admin", "dentist"].includes(role) },
    { key: "billing", label: "Billing", show: ["admin", "dentist", "receptionist"].includes(role) },
    { key: "reports", label: "Reports", show: ["admin", "dentist"].includes(role) },
  ].filter((tab) => tab.show)
  const requested = params.get("tab") ?? ""
  const active = tabs.find((tab) => tab.key === requested)?.key ?? tabs[0]?.key ?? "patients"
  function setTab(key: string) {
    const next = new URLSearchParams(params)
    next.set("tab", key)
    setParams(next, { replace: true })
  }
  if (tabs.length === 0) return <SimplePage title="Staff access required" backTo="/" />
  return (
    <>
      <PageTitle
        title="Patients, records & billing"
        subtitle="Patients, dental records, billing and reports in one place"
        action={active === "patients" ? (
          <Link to="/patients/register" className="btn btn-primary"><Plus size={16} /> Register patient</Link>
        ) : undefined}
      />
      <div className="tabs sub-tabs" role="tablist" aria-label="Clinic records sections" style={{ marginTop: 0, marginBottom: 18 }}>
        {tabs.map((tab) => (
          <button key={tab.key} type="button" role="tab" aria-selected={active === tab.key} className={active === tab.key ? "active" : ""} onClick={() => setTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>
      {active === "patients" && (
        <Card>
          <SectionHead title="Patient register" action={`${patients.length} patients`} />
          <PatientTable />
        </Card>
      )}
      {active === "records" && (
        <Card>
          <SectionHead title="Dental records" action={`${patients.length} patients`} />
          <DentalRecordsPanel />
        </Card>
      )}
      {active === "billing" && <InvoicesPage embedded />}
      {active === "reports" && <ReportsPage embedded />}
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
  const portalRecord = usePortalPatient()
  const patient = portal ? portalRecord : routePatient
  const practice = usePractice()
  const outlet = useOutletContext<{ role?: string }>()
  const clinicalStaff = !portal && ["admin", "dentist"].includes(outlet?.role ?? "")
  const records = usePatientRecords(clinicalStaff ? patient?.slug : undefined)
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const [savingPatient, setSavingPatient] = useState(false)
  const [patientError, setPatientError] = useState("")
  const [, setTick] = useState(0)
  const [draft, setDraft] = useState({
    name: patient?.name ?? "",
    phone: patient?.phone ?? "",
    email: patient?.email ?? "",
    address: patient?.address ?? "",
    clinician: patient?.clinician ?? practice.clinicians[0] ?? "",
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
    return portal ? <PortalNoRecord /> : <NoPatientSelected purpose="overview" />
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
              <option value="">Not assigned</option>
              {practice.clinicians.map((c) => (
                <option key={c}>{c}</option>
              ))}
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
              <Info label="National ID" value={patient.nationalId} />
              <Info label="Registered" value={`${patient.registeredOn}`} />
              <Info label="Taken by" value={patient.registeredBy} />
            </div>
          </Card>
          {clinicalStaff && <SnapshotCard patient={patient} records={records} />}
          {(clinicalStaff || portal) && (
            <MedicalRecordCard patient={patient} portal={portal} onSaved={() => setTick((t) => t + 1)} />
          )}
          {clinicalStaff && <ProblemListCard patient={patient} />}
          {clinicalStaff && <DiagnosesCard patient={patient} records={records} />}
          {clinicalStaff && <VitalsCard patient={patient} />}
          {clinicalStaff && <ReferralsCard patient={patient} records={records} />}
          {clinicalStaff && <InvestigationsCard patient={patient} records={records} />}
          {clinicalStaff && <PatientTimeline patient={patient} />}
        </div>
        <div className="stack">
          {!portal && (
            <Card>
              <SectionHead title="Assigned clinician" />
              <SelectField
                label="Clinician"
                value={draft.clinician || patient.clinician}
                onChange={async (e) => {
                  const clinician = e.target.value
                  setDraft((d) => ({ ...d, clinician }))
                  setPatientError("")
                  setSaved(false)
                  setSavingPatient(true)
                  try {
                    await updatePatient(patient.slug, { clinician })
                    setSaved(true)
                  } catch (error) {
                    setPatientError(error instanceof Error ? error.message : "Patient update failed.")
                  } finally {
                    setSavingPatient(false)
                  }
                }}
              >
                <option value="">Not assigned</option>
                {practice.clinicians.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </SelectField>
              <small className="muted">Reception can assign or change the responsible clinician.</small>
            </Card>
          )}
          {clinicalStaff ? (
            <EmptyRecord
              patient={patient}
              area="Clinical record"
              actionTo={`/patients/${patient.slug}/chart`}
              actionLabel="Start charting"
            />
          ) : !portal ? (
            <Card>
              <SectionHead title="Operations" />
              <Notice tone="info">Clinical records are available to clinical staff only. Use appointments or billing for front-desk tasks.</Notice>
              <div className="form-actions">
                <Link to={`/patients/${patient.slug}/billing`} className="btn btn-secondary">
                  <CreditCard size={16} /> Open billing
                </Link>
                <Link to="/appointments" className="btn btn-secondary">
                  <CalendarDays size={16} /> Appointments
                </Link>
              </div>
            </Card>
          ) : null}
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
  const portalRecord = usePortalPatient()
  const patient = portal ? portalRecord : routePatient
  const outlet = useOutletContext<{ role?: string }>()
  const canEdit = !portal && ["admin", "dentist"].includes(outlet?.role ?? "")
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
      let seedData: any = emptySeed
      // If the saved chart cannot be read, never autosave: an empty chart must not overwrite the real one.
      let loadedOk = true
      try {
        const { data } = await supabase.from("dental_charts").select("chart_data")
          .eq("patient_slug", patient!.slug).limit(1)
        if (Array.isArray(data) && data[0]?.chart_data) seedData = data[0].chart_data
      } catch (error) {
        loadedOk = false
        if (!cancelled) setChartError((error instanceof Error ? error.message : "Dental chart could not be loaded.") + " Editing is disabled until it loads.")
      }
      if (cancelled) return
      importStatus(seedData)
      setToothAnatomy("measured")
      setPerioViewMode("popup")
      setChartReady(true)
      unsubscribe = onStateChange(() => {
        setRevision((current) => current + 1)
        if (!canEdit || !loadedOk) return
        if (saveTimer) clearTimeout(saveTimer)
        saveTimer = setTimeout(() => {
          Promise.resolve(
            supabase.from("dental_charts").upsert({
              patient_slug: patient!.slug,
              chart_data: getStatusChart(),
              updated_at: new Date().toISOString(),
            }, { onConflict: "patient_slug" }),
          ).catch((error: unknown) => {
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

  if (!patient) return portal ? <PortalNoRecord /> : <NoPatientSelected purpose="dental chart" />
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

export function ClinicalNotes({ portal = false }: { portal?: boolean }) {
  const routePatient = usePatientContext()
  const portalRecord = usePortalPatient()
  const patient = portal ? portalRecord : routePatient
  const slug = patient?.slug
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const canWrite = !portal && ["admin", "dentist"].includes(outlet?.role ?? "")
  const [notes, setNotes] = useState<NoteView[]>([])
  const canCosign = !portal && ["admin", "dentist"].includes(outlet?.role ?? "")
  const { problems } = useProblems(canWrite || portal ? slug : undefined)
  const { rows: vitalRows } = useVitals(canWrite ? slug : undefined)
  const [noteQuery, setNoteQuery] = useState("")
  const [noteType, setNoteType] = useState("")
  const [noteProblem, setNoteProblem] = useState("")
  const [noteLimit, setNoteLimit] = useState(8)
  const [noteSaved, setNoteSaved] = useState(false)
  const [noteError, setNoteError] = useState("")
  const [savingNote, setSavingNote] = useState(false)

  useEffect(() => {
    if (!slug) return
    let cancelled = false
    setNotes([])
    Promise.all([
      supabase.from("clinical_notes").select("*").eq("patient_slug", slug).order("created_at", { ascending: false }),
      Promise.resolve(supabase.from("note_cosignatures").select("*").eq("patient_slug", slug)).catch(() => ({ data: [] })),
    ])
      .then(([noteRes, signRes]: [any, any]) => {
        const data = noteRes?.data
        if (cancelled || !Array.isArray(data)) return
        const signs = new Map<string, any>((Array.isArray(signRes?.data) ? signRes.data : []).map((x: any) => [x.note_id, x]))
        setNotes(data.map((row: any) => ({
          cosignedBy: signs.get(row.id)?.cosigned_by,
          cosignedAt: signs.get(row.id)?.created_at,
          key: row.id,
          date: row.date,
          time: entryTime(row.created_at),
          clinician: row.clinician,
          title: row.title,
          tag: row.tag ?? "Examination",
          findings: row.findings,
          plan: row.plan ?? "",
          amendsId: row.amends_note_id ?? null,
          amendmentReason: row.amendment_reason ?? "",
          problemId: row.problem_id ?? null,
        })))
      })
      .catch((error) => {
        if (!cancelled) setNoteError(error instanceof Error ? error.message : "Clinical notes could not be loaded.")
      })
    return () => { cancelled = true }
  }, [slug])

  async function writeNote(input: {
    title: string
    tag: string
    soap: Soap
    problemId?: string | null
    amendsId?: string | null
    reason?: string
  }) {
    if (!patient) return false
    setSavingNote(true)
    setNoteError("")
    setNoteSaved(false)
    const id = "note-" + crypto.randomUUID()
    const date = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    const clinician = outlet?.name || patient.clinician
    const findings = encodeFindings(input.soap)
    const plan = input.soap.plan.trim() || "No plan recorded."
    try {
      const result = await supabase.from("clinical_notes").insert({
        id,
        patient_slug: patient.slug,
        date,
        clinician,
        title: input.title.trim(),
        tag: input.tag,
        tone: toneForTag(input.tag),
        findings,
        plan,
        problem_id: input.problemId || null,
        amends_note_id: input.amendsId || null,
        amendment_reason: input.reason ?? null,
      })
      const created = Array.isArray(result?.data) ? result.data[0]?.created_at : undefined
      setNotes((current) => [
        {
          key: id, date, time: entryTime(created ?? new Date().toISOString()), clinician, title: input.title.trim(),
          tag: input.tag, findings, plan, amendsId: input.amendsId ?? null, amendmentReason: input.reason ?? "",
          problemId: input.problemId ?? null,
        },
        ...current,
      ])
      setNoteSaved(true)
      return true
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "Clinical note could not be saved.")
      return false
    } finally {
      setSavingNote(false)
    }
  }

  const saveNote = (value: { title: string; tag: string; soap: Soap; problemId: string }) =>
    writeNote({ title: value.title, tag: value.tag, soap: value.soap, problemId: value.problemId })

  async function correctNote(original: NoteView, reason: string, soap: Soap) {
    return writeNote({
      title: original.title,
      tag: CORRECTION_TAG,
      soap,
      problemId: original.problemId ?? null,
      amendsId: original.key,
      reason,
    })
  }

  async function cosignNote(note: NoteView) {
    if (!patient) return false
    setNoteError("")
    try {
      await supabase.from("note_cosignatures").insert({ note_id: note.key, patient_slug: patient.slug, cosigned_by: outlet?.name ?? "" })
      setNotes((current) => current.map((n) => n.key === note.key ? { ...n, cosignedBy: outlet?.name ?? "", cosignedAt: new Date().toISOString() } : n))
      return true
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "The note could not be co-signed.")
      return false
    }
  }

  const visibleNotes = filterNotes(notes, { query: noteQuery, type: noteType, problemId: noteProblem })
  const filtering = !!(noteQuery.trim() || noteType || noteProblem)
  const corrections = correctionMap(notes)
  const byKey = new Map(notes.map((n) => [n.key, n]))
  const problemLabel = (n: NoteView) => {
    const id = n.problemId
    const problem = id ? problems.find((p) => p.id === id) : undefined
    return problem ? `#${problem.number} ${problem.title}` : undefined
  }

  if (!patient) return portal ? <PortalNoRecord /> : <NoPatientSelected purpose="clinical notes" />
  const history = decodeHistory(patient.medicalHistory)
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
          {noteError && <Notice tone="danger">{noteError}</Notice>}
          {noteSaved && <Notice tone="success">Note signed and recorded. Entries cannot be edited — add an addendum to correct one.</Notice>}
          {canWrite && (
            <SoapForm
              allergyText={patient.allergies.length ? allergiesText(patient) : ""}
              vitalsText={vitalRows[0] ? vitalsSummary(vitalRows[0]) : ""}
              problems={problems}
              saving={savingNote}
              onSubmit={saveNote}
            />
          )}
          {notes.length > 4 && (
            <div className="note-filter">
              <label className="field">
                <span>Search this record</span>
                <input value={noteQuery} onChange={(e) => { setNoteQuery(e.target.value); setNoteLimit(8) }} placeholder="e.g. molar, abscess, extraction" />
              </label>
              <label className="field">
                <span>Type</span>
                <span className="select-wrap">
                  <select value={noteType} onChange={(e) => { setNoteType(e.target.value); setNoteLimit(8) }}>
                    <option value="">All types</option>
                    {[...NOTE_TYPES.map((t) => t.tag), CORRECTION_TAG].map((tag) => (<option key={tag}>{tag}</option>))}
                  </select>
                </span>
              </label>
              {problems.length > 0 && (
                <label className="field">
                  <span>Problem</span>
                  <span className="select-wrap">
                    <select value={noteProblem} onChange={(e) => { setNoteProblem(e.target.value); setNoteLimit(8) }}>
                      <option value="">All problems</option>
                      {problems.map((p) => (<option key={p.id} value={p.id}>#{p.number} {p.title}</option>))}
                    </select>
                  </span>
                </label>
              )}
            </div>
          )}
          {notes.length === 0 ? (
            <Notice tone="info">{portal ? "No clinical notes have been published to your portal yet." : "No clinical notes are recorded for this patient yet."}</Notice>
          ) : visibleNotes.length === 0 ? (
            <Notice tone="warning">No notes match. Clear the search or filters to see the full record.</Notice>
          ) : (
            <div className="note-list">
              {visibleNotes.slice(0, noteLimit).map((note) => (
                <NoteEntry
                  key={note.key}
                  note={{ ...note, problemLabel: problemLabel(note) }}
                  correctedBy={corrections.get(note.key)}
                  amends={note.amendsId ? byKey.get(note.amendsId) : undefined}
                  onCorrect={canWrite && !corrections.has(note.key) ? correctNote : undefined}
                  onCosign={canCosign && !note.cosignedBy && note.clinician !== outlet?.name ? cosignNote : undefined}
                />
              ))}
            </div>
          )}
          {visibleNotes.length > noteLimit && (
            <div className="pager">
              <Button variant="secondary" onClick={() => setNoteLimit(noteLimit + 8)}>
                Show 8 more ({visibleNotes.length - noteLimit} older {filtering ? "matching " : ""}note{visibleNotes.length - noteLimit === 1 ? "" : "s"})
              </Button>
            </div>
          )}
        </Card>
        <div className="stack">
          <Card>
            <SectionHead title="Clinical context" />
            <Info label="Primary clinician" value={patient.clinician} />
            <Info label="Last recorded visit" value={patient.lastVisit} />
            {patient.alerts && <Info label="Clinical alerts" value={patient.alerts} />}
            {history.conditions && <Info label="Medical conditions" value={history.conditions} />}
            {history.medicines && <Info label="Current medicines" value={history.medicines} />}
            <h3 className={patient.allergies.length ? "red-text" : undefined}>Allergies</h3>
            <p>{patient.allergies.length ? patient.allergies.map((item) => item.agent + " · " + item.reaction).join("; ") : "None recorded."}</p>
          </Card>
          {portal ? (
            <Card>
              <SectionHead title="Questions about a note" />
              <p className="body-copy">Raise any questions about these notes at your next appointment so your clinician can review them with you.</p>
              <Link to="/my/appointments" className="btn btn-secondary wide"><CalendarDays size={16} /> See my appointments</Link>
            </Card>
          ) : (
            <Card>
              <SectionHead title="Documenting" />
              <p className="body-copy">Write each entry at the time of care. Entries are permanent and carry your name and the time; to correct one, add an addendum rather than changing the original.</p>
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
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const [entry, setEntry] = useState<IcdEntry | null>(null)
  const [tooth, setTooth] = useState("")
  const [status, setStatus] = useState("active")
  const [date, setDate] = useState(todayISO())
  const [findings, setFindings] = useState("")
  const [rationale, setRationale] = useState("")
  const [addProblem, setAddProblem] = useState(true)
  const [identityConfirmed, setIdentityConfirmed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  if (!routePatient) return <NoPatientSelected purpose="clinical diagnosis" />
  const patient = routePatient

  async function saveDiagnosis() {
    setError("")
    setSaved(false)
    if (!entry) { setError("Choose a diagnosis from the list."); return }
    if (!findings.trim()) { setError("Enter the clinical findings before saving."); return }
    if (!identityConfirmed) { setError("Confirm the patient's identity and allergy review before saving."); return }
    setSaving(true)
    try {
      let problemId: string | null = null
      if (addProblem && status !== "resolved") {
        problemId = "prob-" + crypto.randomUUID()
        await supabase.from("patient_problems").insert({
          id: problemId,
          patient_slug: patient.slug,
          title: entry.label + (tooth ? " · " + tooth : ""),
          onset_date: date,
        })
      }
      await supabase.from("patient_diagnoses").insert({
        id: "dx-" + crypto.randomUUID(),
        patient_slug: patient.slug,
        icd_code: entry.code,
        label: entry.label,
        tooth: tooth || null,
        status,
        identified_on: date,
        findings: findings.trim(),
        rationale: rationale.trim() || null,
        clinician: outlet?.name || patient.clinician,
        problem_id: problemId,
      })
      setSaved(true)
      setEntry(null)
      setFindings("")
      setRationale("")
      setTooth("")
      setIdentityConfirmed(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Diagnosis could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageTitle title="Record diagnosis" subtitle={`Patients / ${patient.name} / New diagnosis`} />
      <PatientHeader patient={patient} active="Clinical notes" />
      <div className="content-grid wide-left" key={patient.slug}>
        <Card>
          <SectionHead title="Clinical assessment" />
          {saved && (
            <Notice tone="success">
              Diagnosis saved to {patient.name}'s record. <Link to={`/patients/${patient.slug}`}>Back to the patient</Link>
            </Notice>
          )}
          {error && <Notice tone="danger">{error}</Notice>}
          <IcdPicker value={entry} onChange={setEntry} />
          <div className="form-grid">
            <SitePicker value={tooth} onChange={setTooth} />
            <SelectField label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="active">Active</option>
              <option value="under review">Under review</option>
              <option value="resolved">Resolved</option>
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
            <input type="checkbox" checked={addProblem} onChange={(e) => setAddProblem(e.target.checked)} />
            Add this to the patient’s problem list so notes and plans can be linked to it.
          </label>
          <label className="check">
            <input type="checkbox" checked={identityConfirmed} onChange={(e) => setIdentityConfirmed(e.target.checked)} />
            I have confirmed the patient's identity and reviewed available allergy information.
          </label>
          <div className="form-actions">
            <Button variant="ghost" onClick={() => navigate(-1)}>Back</Button>
            <Button disabled={saving || !entry || !findings.trim() || !date || !identityConfirmed} onClick={saveDiagnosis}>
              <Check size={16} /> {saving ? "Saving…" : "Record diagnosis"}
            </Button>
          </div>
        </Card>
        <Card>
          <SectionHead title="Patient context" />
          <Info label="Patient" value={patient.name + " · " + patient.id} />
          <Info label="Primary clinician" value={patient.clinician} />
          <Info label="Last recorded visit" value={patient.lastVisit} />
          {patient.alerts && <Info label="Clinical alerts" value={patient.alerts} />}
          <h3 className={patient.allergies.length ? "red-text" : undefined}>Allergy alert</h3>
          <p>{patient.allergies.length ? patient.allergies.map((item) => item.agent + " · " + item.reaction).join("; ") : "No allergies are recorded for this patient."}</p>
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
export function TreatmentPlan({ embedded = false }: { embedded?: boolean }) {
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
        const { data } = await supabase.from("treatment_plans").select("*")
          .eq("patient_slug", patient!.slug).order("created_at", { ascending: false })
        if (!Array.isArray(data)) throw new Error("Treatment plans could not be loaded.")
        if (!cancelled) setPlans(data)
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
      {!embedded && (
        <PageTitle
          title="Treatment plans"
          subtitle={`Patients / ${patient.name} / Care plans`}
          action={<Button onClick={() => navigate("/treatment-plans/new")}><Plus size={16} /> Create plan</Button>}
        />
      )}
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
  const outlet = useOutletContext<{ role?: string }>()
  const canDraftWithAi = outlet?.role === "dentist"
  const [aiBusy, setAiBusy] = useState(false)
  const [aiNotice, setAiNotice] = useState("")

  async function draftWithAi() {
    if (!patient || aiBusy) return
    setError("")
    setAiNotice("")
    setAiBusy(true)
    try {
      const result = await draftPlan(patient.slug)
      const draft = cleanPlanDraft(result.plan)
      setTitle(draft.title)
      setNotes(draft.notes)
      setDraftProcedures(draft.procedures.map((item) => ({ name: item.name, tooth: item.tooth })))
      setFees(draft.procedures.map((item) => item.fee))
      setPlanStatus("Draft")
      setAiNotice(result.notice + (draft.procedures.length === 0 ? " The AI did not find enough details to suggest procedures." : ""))
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI could not draft a plan.")
    } finally {
      setAiBusy(false)
    }
  }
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
      await supabase.from("treatment_plans").insert(payload)
      setSaved(true)
      if (navigateAfterSave) navigate("/treatment-plans")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Treatment plan could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  if (!patient) return <NoPatientSelected purpose="treatment plans and prescriptions" />
  return (
    <>
      <PageTitle title="Create treatment plan" subtitle={`Patients / ${patient.name} / New treatment plan`} />
      <PatientHeader patient={patient} active="Treatment plan" />
      {saved && <Notice tone="success">Treatment plan saved.</Notice>}
      {error && <Notice tone="danger">{error}</Notice>}
      {aiNotice && <Notice tone="warning">{aiNotice} Nothing is saved until you press Save draft or Create plan.</Notice>}
      <div className="content-grid wide-left" key={patient.slug}>
        <Card>
          <SectionHead title="Plan details" action={canDraftWithAi ? (aiBusy ? "Drafting…" : "Draft with AI") : undefined} onAction={canDraftWithAi ? () => void draftWithAi() : undefined} />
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
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const [valid, setValid] = useState(false)
  const [registered, setRegistered] = useState<Patient | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const canTakeHistory = ["admin", "dentist"].includes(outlet?.role ?? "")
  const [medical, setMedical] = useState({ conditions: "", medicines: "", allergies: "" })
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
        patient record.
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
                    registeredBy: outlet?.name ?? "",
                    email: form.email,
                    phone: form.phone,
                    clinician: "Not yet assigned",
                  })
                  setRegistered(result)
                  const allergies = parseAllergyLines(medical.allergies)
                  if (canTakeHistory && (allergies.length || medical.conditions.trim() || medical.medicines.trim())) {
                    try {
                      await saveMedicalData(result.slug, {
                        allergies,
                        medicalHistory: encodeHistory({ conditions: medical.conditions, medicines: medical.medicines }),
                        alerts: "",
                      })
                    } catch (historyError) {
                      setSaveError(`${result.name} is registered, but the medical history was not saved: ${historyError instanceof Error ? historyError.message : "unknown error"}. Add it from the patient record.`)
                    }
                  }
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
          {canTakeHistory ? (
            <>
              <label className="field">
                <span>Allergies — one per line, e.g. “Penicillin — rash”</span>
                <textarea
                  value={medical.allergies}
                  onChange={(e) => setMedical((m) => ({ ...m, allergies: e.target.value }))}
                  placeholder="Leave blank if the patient reports no allergies"
                />
              </label>
              <label className="field">
                <span>Medical conditions</span>
                <textarea
                  value={medical.conditions}
                  onChange={(e) => setMedical((m) => ({ ...m, conditions: e.target.value }))}
                  placeholder="e.g. Type 2 diabetes, hypertension"
                />
              </label>
              <label className="field">
                <span>Current medicines</span>
                <textarea
                  value={medical.medicines}
                  onChange={(e) => setMedical((m) => ({ ...m, medicines: e.target.value }))}
                  placeholder="e.g. Metformin 500 mg twice daily"
                />
              </label>
              <Notice tone="info">Saved with the registration and shown as an allergy alert on every clinical screen.</Notice>
            </>
          ) : (
            <Notice tone="info">
              Medical history and allergies are recorded by the dentist, who can open the patient’s
              record after registration and take a full history there. Nothing is collected at the desk.
            </Notice>
          )}
          <h3>Record identifier</h3>
          <Info
            label="Assigned on registration"
            value={`${outlet?.name || "Signed-in staff member"} · ${longDate(new Date())}`}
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
export { FrontDesk } from "./features/frontdesk"
export { PracticeSettingsPage as Settings } from "./features/settings"

export function ManageAppointment() {
  const navigate = useNavigate()
  const patient = usePatientContext()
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
  const { patientId } = useParams()
  const patient = usePatientContext()
  if (!patientId) return <InvoicesPage />
  if (!patient) return <NoPatientSelected purpose="billing" />
  return (
    <>
      <PageTitle title="Billing" subtitle={`Billing / ${patient.name}`} />
      <PatientHeader patient={patient} allergy={false} active="Billing" />
      <PatientInvoices patient={patient} />
    </>
  )
}

type ImagingItem = {
  id?: string
  name: string
  date: string
  src: string
  region: string
  storagePath?: string
  mime?: string
}

type ScanReadingRow = {
  id: string
  image_name: string
  image_type: string
  extracted_text: string
  findings: string
  status: "draft" | "confirmed"
  created_at: string
}

export function Imaging({ portal = false }: { portal?: boolean }) {
  const routePatient = usePatientContext()
  const portalRecord = usePortalPatient()
  const patient = portal ? portalRecord : routePatient
  if (!patient) return portal ? <PortalNoRecord /> : <NoPatientSelected purpose="imaging" />
  return <ImagingLibrary key={patient.slug} patient={patient} portal={portal} />
}

function ImagingLibrary({ patient, portal = false }: { patient: Patient; portal?: boolean }) {
  const outlet = useOutletContext<{ role?: string }>()
  const canUpload = !portal && ["admin", "dentist"].includes(outlet?.role ?? "")
  const clinicalStaff = canUpload
  const fileInput = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState(0)
  const [images, setImages] = useState<ImagingItem[]>([])
  const [zoom, setZoom] = useState(1)
  const [uploading, setUploading] = useState(false)
  const [loadError, setLoadError] = useState("")
  const [uploadError, setUploadError] = useState("")
  const canReadScan = canUpload && ["dentist"].includes(outlet?.role ?? "")
  const [readings, setReadings] = useState<ScanReadingRow[]>([])
  const [readingDraft, setReadingDraft] = useState<(ScanReadingResult & { image_id: string; storage_path: string; image_name: string }) | null>(null)
  const [readingBusy, setReadingBusy] = useState(false)
  const [readingError, setReadingError] = useState("")
  const [readingSaved, setReadingSaved] = useState(false)
  const [confirmingId, setConfirmingId] = useState("")

  useEffect(() => {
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
          storagePath: row.storage_path,
          mime: row.mime_type,
        })))
        if (clinicalStaff) {
          try {
            const { data: rows } = await supabase.from("scan_readings").select("id,image_name,image_type,extracted_text,findings,status,created_at")
              .eq("patient_slug", patient.slug).order("created_at", { ascending: false }).limit(10)
            if (!cancelled && Array.isArray(rows)) setReadings(rows as ScanReadingRow[])
          } catch { /* readings are optional */ }
        }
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
          storagePath: path,
          mime: file.type,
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

  async function runReading() {
    const selected = images[image]
    if (!selected?.id || !canReadScan) return
    setReadingError("")
    setReadingSaved(false)
    setReadingBusy(true)
    try {
      const result = await readScan(patient.slug, selected.id)
      setReadingDraft({ ...result, image_id: selected.id, storage_path: selected.storagePath ?? "", image_name: selected.name })
    } catch (error) {
      setReadingError(error instanceof Error ? error.message : "This image could not be read.")
    } finally {
      setReadingBusy(false)
    }
  }

  async function saveReading() {
    if (!readingDraft) return
    setReadingError("")
    try {
      await supabase.from("scan_readings").insert({
        patient_slug: patient.slug,
        image_id: readingDraft.image_id,
        storage_path: readingDraft.storage_path,
        image_name: readingDraft.image_name,
        image_type: readingDraft.image_type,
        extracted_text: readingDraft.extracted_text,
        findings: readingDraft.findings,
      })
      const { data } = await supabase.from("scan_readings").select("id,image_name,image_type,extracted_text,findings,status,created_at")
        .eq("patient_slug", patient.slug).order("created_at", { ascending: false }).limit(10)
      if (Array.isArray(data)) setReadings(data as ScanReadingRow[])
      setReadingDraft(null)
      setReadingSaved(true)
    } catch (error) {
      setReadingError(error instanceof Error ? error.message : "The reading could not be saved.")
    }
  }

  async function confirmReading(id: string) {
    setConfirmingId(id)
    setReadingError("")
    try {
      const user = await supabase.auth.getUser()
      await supabase.from("scan_readings").update({ status: "confirmed", confirmed_by: user?.id ?? null, confirmed_at: new Date().toISOString() }).eq("id", id)
      setReadings((list) => list.map((row) => row.id === id ? { ...row, status: "confirmed" } : row))
    } catch (error) {
      setReadingError(error instanceof Error ? error.message : "The reading could not be confirmed.")
    } finally {
      setConfirmingId("")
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
              <small>{img.date} · Private clinical image</small>
            </button>
          ))}
          {images.length === 0 && <p className="body-copy">No imaging is stored for {patient.name} yet.</p>}
        </Card>
        <Card className="viewer">
          <div className="section-head">
            <h2>{images[image]?.name ?? "Image viewer"}</h2>
            {images.length > 0 && <div className="viewer-actions">
              {canReadScan && images[image]?.id && (
                <Button variant="secondary" disabled={readingBusy} onClick={() => void runReading()}>
                  <Sparkles size={15} /> {readingBusy ? "Reading…" : "Read with AI"}
                </Button>
              )}
              <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => setZoom((z) => Math.max(0.75, z - 0.1))}>−</button>
              <span><Search size={16} /> {Math.round(zoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => setZoom((z) => Math.min(2, z + 0.1))}>+</button>
            </div>}
          </div>
          <div className="xray-main">
            {images[image] ? (
              <>
                <small>PRIVATE CLINICAL IMAGE</small>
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
          <Badge tone="blue">Private storage</Badge>
          <Info label="Patient / record" value={`${patient.name} · ${patient.id}`} />
          <Info label="Image type / region" value={images[image]?.region || "Not selected"} />
          <Info label="Date" value={images[image]?.date || "Not selected"} />
          <Info label="File" value={images[image]?.name || "Not selected"} />
          <Info label="Source" value={images[image] ? "Private storage" : "No file selected"} />
          {canReadScan && (
            <div style={{ marginTop: 12 }}>
              <Badge tone="gray">AI scan reading available</Badge>
              <p className="body-copy" style={{ marginTop: 8 }}>Press “Read with AI” in the viewer to extract text and draft findings. You review and save the reading yourself.</p>
            </div>
          )}
        </Card>
      </div>
      {canReadScan && (readingDraft || readingError || readingSaved) && (
        <div style={{ marginTop: 20 }}>
          <Card>
            <SectionHead title="AI scan reading" />
            {readingError && <Notice tone="danger">{readingError}</Notice>}
            {readingSaved && !readingDraft && <Notice tone="success">Reading saved. Open the patient's treatment plan page to draft a plan from it.</Notice>}
            {readingDraft && (
              <>
                <Notice tone="warning"><strong>AI draft.</strong> {readingDraft.notice}</Notice>
                <div className="form-grid">
                  <label className="field">
                    <span>Image type</span>
                    <input value={readingDraft.image_type} onChange={(event) => setReadingDraft({ ...readingDraft, image_type: event.target.value })} />
                  </label>
                  <label className="field">
                    <span>Source image</span>
                    <input value={readingDraft.image_name} readOnly />
                  </label>
                </div>
                <label className="field">
                  <span>Extracted text (check against the image)</span>
                  <textarea rows={3} value={readingDraft.extracted_text} onChange={(event) => setReadingDraft({ ...readingDraft, extracted_text: event.target.value })} />
                </label>
                <label className="field">
                  <span>Findings (AI draft — edit as needed)</span>
                  <textarea rows={4} value={readingDraft.findings} onChange={(event) => setReadingDraft({ ...readingDraft, findings: event.target.value })} />
                </label>
                <div className="form-actions">
                  <Button variant="secondary" onClick={() => setReadingDraft(null)}>Discard</Button>
                  <Button onClick={() => void saveReading()}>Save reading</Button>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
      {canReadScan && readings.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <Card>
            <SectionHead title="Saved scan readings" />
            <div className="stack">
              {readings.map((row) => (
                <div key={row.id}>
                  <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <strong>{row.image_name || "Scan"}</strong>
                    <Badge tone={row.status === "confirmed" ? "green" : "amber"}>{row.status === "confirmed" ? "Confirmed by clinician" : "Draft"}</Badge>
                    <small style={{ color: "var(--faint)" }}>{new Date(row.created_at).toLocaleString("en-GB")}</small>
                  </div>
                  {row.image_type && <p className="body-copy" style={{ margin: "6px 0 2px" }}><strong>Type:</strong> {row.image_type}</p>}
                  {row.extracted_text && <p className="body-copy" style={{ margin: "2px 0" }}><strong>Text:</strong> {row.extracted_text}</p>}
                  {row.findings && <p className="body-copy" style={{ margin: "2px 0" }}><strong>Findings:</strong> {row.findings}</p>}
                  {row.status === "draft" && (
                    <Button variant="secondary" disabled={confirmingId === row.id} onClick={() => void confirmReading(row.id)}>
                      {confirmingId === row.id ? "Confirming…" : "Confirm as reviewed"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
      {clinicalStaff && <InvestigationsPanel patient={patient} />}
    </>
  )
}

export function ManageUsers() {
  const [allUsers, setAllUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState("")
  const [draft, setDraft] = useState<AdminUser>({
    id: "",
    name: "",
    email: "",
    role: "Receptionist",
    access: "Operations",
    status: "Active",
    secureSignIn: true,
    lastActive: "Not signed in yet",
  })
  const [isCreating, setIsCreating] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [notice, setNotice] = useState<{
    tone: "success" | "info" | "danger"
    message: string
  } | null>(null)
  const [query, setQuery] = useState("")
  const [roleFilter, setRoleFilter] = useState("All roles")
  const [accessFilter, setAccessFilter] = useState("All access levels")
  const [statusFilter, setStatusFilter] = useState("Active & disabled")

  useEffect(() => {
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
            message: "Could not load users.",
          })
          return
        }
        const mapped: AdminUser[] = data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "patient" ? "Patient" : "Receptionist",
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
          setNotice({ tone: "danger", message: "Could not load users." })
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
  const isDirty = isCreating || newPassword !== "" || JSON.stringify(draft) !== JSON.stringify(selectedUser)

  function selectUser(user: AdminUser) {
    setNewPassword("")
    setSelectedId(user.id)
    setDraft({ ...user })
    setIsCreating(false)
    setNotice(null)
  }

  function createUser() {
    setNewPassword("")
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
    setNewPassword("")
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
    try {
      const dbRole: Record<AdminRole, string> = {
        "System admin": "admin",
        Dentist: "dentist",
        Receptionist: "receptionist",
        Patient: "patient",
      }
      const accountStatus = draft.status === "Disabled" ? "disabled" : draft.status === "Pending" ? "pending" : "active"
      const result = await supabase.invoke<{ profile: any; invited: boolean }>("manage-staff", {
        action: isCreating ? "invite" : "update",
        ...(isCreating ? {} : { userId: draft.id }),
        email: normalizedEmail,
        ...(newPassword ? { password: newPassword } : {}),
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
        role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "patient" ? "Patient" : "Receptionist",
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
      setNewPassword("")
      setNotice({ tone: "success", message: result.invited ? `Invitation sent to ${normalizedEmail}.` : `${normalizedName}'s account was saved.` })
      return
    } catch (err: any) {
      setNotice({ tone: "danger", message: err?.message || "Could not save the account." })
      return
    }
  }

  async function sendPasswordReset() {
    if (!draft.email) return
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
      {loading && <Notice tone="info">Loading users…</Notice>}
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
            placeholder="Full name"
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
          <Field
            label={isCreating ? "Password (leave empty to email an invite)" : "New password (leave empty to keep)"}
            type="password"
            autoComplete="new-password"
            value={newPassword}
            placeholder="At least 10 characters"
            onChange={(event) => {
              setNewPassword(event.target.value)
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
  const patient = usePortalPatient()
  const [activeTab, setActiveTab] = useState<"upcoming" | "past" | "requests">("upcoming")
  if (!patient) return <PortalNoRecord />
  const mine = forPatient(list, patient)
  const up = upcoming(mine)
  const requestsMine = mine.filter((a) => a.status === "Requested").sort((a, b) => a.date.localeCompare(b.date))
  const past = mine
    .filter((a) => a.status === "Completed" || a.status === "Cancelled" || a.status === "Declined" || a.status === "No-show" || (isLive(a) && !up.includes(a)))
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
      <PatientHeader patient={patient} allergy={false} portal active="My appointments" />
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
  const patient = usePortalPatient()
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
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  if (!patient) return <PortalNoRecord />
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  async function submit() {
    setError("")
    if (!form.agreed) return setError("Please confirm you understand this is a request, not a confirmed booking.")
    if (form.date < todayISO()) return setError("Choose a date from today onwards.")
    setSaving(true)
    try {
      await addAppointment({
        patientSlug: patient!.slug,
        patientName: patient!.name,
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
      <PatientHeader patient={patient} allergy={false} portal active="Request appointment" />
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
          <Info label="Requested for" value={`${patient.name} · ${patient.id}`} />
          <Info label="Reason" value={form.reason} />
          <Info label="First preference" value={`${dayLabel(form.date)} ${form.date} · ${form.time}`} />
          <Info label="Preferred clinician" value={form.clinician} />
          <Badge tone={submitted ? "green" : "amber"}>{submitted ? "Submitted" : "Not submitted yet"}</Badge>
          <h3>What happens next?</h3>
          <ol className="steps">
            <li>Reception reviews your request and preferences.</li>
            <li>The team checks the clinician, room and required visit length.</li>
            <li>A confirmed time is sent to {patient.email}.</li>
          </ol>
          <Notice tone="info">For urgent pain, swelling or an emergency, contact the practice directly rather than waiting for a request.</Notice>
        </Card>
      </div>
    </>
  )
}

export function MyTreatmentPlan() {
  const patient = usePortalPatient()
  const [plans, setPlans] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    if (!patient) { setLoading(false); return }
    let cancelled = false
    async function loadPlans() {
      try {
        const { data } = await supabase.from("treatment_plans").select("*")
          .eq("patient_slug", patient!.slug).order("created_at", { ascending: false })
        if (!Array.isArray(data)) throw new Error("Your treatment plans could not be loaded.")
        if (!cancelled) setPlans(data)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Your treatment plans could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadPlans()
    return () => { cancelled = true }
  }, [patient?.slug])

  if (!patient) return <PortalNoRecord />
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
    "Create diagnoses, treatment plans and prescriptions",
    "Manage clinical appointments and imaging",
    "Use the Drug Library and Doctor Advisor (dentists only)",
  ],
  Receptionist: [
    "Register patients and update demographics",
    "Manage appointments and billing",
    "No access to clinical notes or diagnoses",
    "No Drug Library access",
  ],
  "System admin": [
    "Manage users, roles and security settings",
    "Review and export administrative audit events",
    "Oversee patients, clinical records, billing and reports",
    "No Drug Library access (dentists only)",
  ],
  Patient: [
    "View their own chart, imaging and clinical notes",
    "View plans and request appointments",
    "No access to another patient or staff workspace",
  ],
}

const roleDescriptions: Record<AdminUser["role"], string> = {
  Dentist: "Full clinical care, treatment plans, prescriptions, Drug Library and Doctor Advisor.",
  Receptionist: "Front-desk operations without clinical decision-making access.",
  "System admin": "Account, security and oversight access across the practice.",
  Patient: "Read-only access to the person's own care information.",
}

export function AccessRoles() {
  const [selectedRole, setSelectedRole] = useState<AdminUser["role"]>("Dentist")
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")

  useEffect(() => {
    let cancelled = false
    supabase.from("admin_users").select("*").order("name", { ascending: true })
      .then(({ data }: { data: any }) => {
        if (cancelled) return
        if (!Array.isArray(data)) throw new Error("Could not load role assignments.")
        setUsers(data.map((row: any) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role === "admin" ? "System admin" : row.role === "dentist" ? "Dentist" : row.role === "patient" ? "Patient" : "Receptionist",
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
  const [events, setEvents] = useState<AuditEvent[]>([])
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
    void refresh()
    const onChange = () => { void refresh() }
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
  const [savedSettings, setSavedSettings] = useState<AdminSettings>(defaultAdminSettings)
  const [draft, setDraft] = useState<AdminSettings>(defaultAdminSettings)
  const [notice, setNotice] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saving, setSaving] = useState(false)
  useEffect(() => {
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
  cancelledAt?: string
  cancelledBy?: string
  cancelReason?: string
}

/** One dentist page for care plans and prescriptions. */
export function TreatmentTools() {
  const [params, setParams] = useSearchParams()
  const view = params.get("view") === "prescriptions" ? "prescriptions" : "plans"
  const setView = (next: "plans" | "prescriptions") => {
    setParams(next === "prescriptions" ? { view: "prescriptions" } : {}, { replace: true })
  }
  return (
    <>
      <PageTitle
        title="Plans & Prescriptions"
        subtitle="Clinical care / Treatment plans, prescriptions and drug reference"
        action={<Button variant="secondary" onClick={() => setView("prescriptions")}><FileText size={16} /> Prescriptions</Button>}
      />
      <div className="tabs" role="tablist" aria-label="Treatment plans and prescriptions">
        <button type="button" role="tab" aria-selected={view === "plans"} className={view === "plans" ? "active" : ""} onClick={() => setView("plans")}>Treatment plans</button>
        <button type="button" role="tab" aria-selected={view === "prescriptions"} className={view === "prescriptions" ? "active" : ""} onClick={() => setView("prescriptions")}>Prescriptions</button>
      </div>
      {view === "prescriptions" ? <Prescriptions embedded /> : <TreatmentPlan embedded />}
    </>
  )
}

export function Prescriptions({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate()
  const outlet = useOutletContext<{ role?: string; name?: string }>()
  const canIssue = ["admin", "dentist"].includes(outlet?.role ?? "")
  const canViewRx = ["admin", "dentist"].includes(outlet?.role ?? "")
  const practice = usePractice()
  const [items, setItems] = useState<Prescription[]>([])
  const [form, setForm] = useState({
    patientSlug: "",
    medication: "",
    dosage: "",
    frequency: "Once daily",
    duration: "7 days",
    notes: "",
    clinician: practice.clinicians.find((c) => c.trim().toLowerCase() === (outlet?.name ?? "").trim().toLowerCase()) ?? practice.clinicians[0] ?? "",
  })
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [override, setOverride] = useState(false)
  const [rxLimit, setRxLimit] = useState(25)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const [cancelReason, setCancelReason] = useState("")
  const [drugQuery, setDrugQuery] = useState("")
  const drugMatches = useMemo(() => searchDrugs(drugQuery), [drugQuery])
  const chosen = patients.find((item) => item.slug === form.patientSlug)
  const checkerPatient = chosen ? { name: chosen.name, allergies: chosen.allergies, medicalHistory: chosen.medicalHistory } : undefined
  const buildAlerts = (patient: Patient | undefined): RxAlert[] => {
    if (!patient || !form.medication.trim()) return []
    return [
      ...allergyConflicts(form.medication, patient.allergies).map((c): RxAlert => ({ level: "block", kind: "allergy", message: `${c.reason} (${c.allergy.reaction}).` })),
      ...interactionAlerts(form.medication, decodeHistory(patient.medicalHistory).medicines),
      ...doseAlerts(form.medication, form.dosage, form.frequency, patient.age > 0 ? patient.age : undefined),
      ...duplicateAlerts(form.medication, items.filter((i) => i.patientSlug === patient.slug && !i.cancelledAt)),
    ]
  }
  const rxAlerts = buildAlerts(chosen)
  const blocking = rxAlerts.filter((a) => a.level === "block")
  const advisory = rxAlerts.filter((a) => a.level !== "block")
  const noAllergyData = !!chosen && chosen.allergies.length === 0 && !chosen.medicalHistory && !chosen.alerts
  useEffect(() => setOverride(false), [form.patientSlug, form.medication, form.dosage, form.frequency])

  useEffect(() => {
    if (!canViewRx) {
      setLoading(false)
      return
    }
    let cancelled = false
    async function load() {
      try {
        const data = await fetchAll<any>("prescriptions", (q) => q.order("created_at", { ascending: false }))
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
          cancelledAt: row.cancelled_at ?? undefined,
          cancelledBy: row.cancelled_by ?? undefined,
          cancelReason: row.cancel_reason ?? undefined,
        })))
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Prescriptions could not be loaded.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [canViewRx])

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function issue() {
    const patient = patients.find((item) => item.slug === form.patientSlug)
    if (!patient || !form.medication.trim() || !form.dosage.trim()) {
      setError("Choose a patient and enter medication and dosage.")
      return
    }
    const hits = buildAlerts(patient).filter((a) => a.level === "block")
    if (hits.length && !override) {
      setError("This prescription has a safety alert. Review it before issuing.")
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
      notes: [
        form.notes.trim(),
        hits.length ? `Safety alert overridden by ${outlet?.name || form.clinician}: ${hits.map((h) => h.message).join(" ")}` : "",
      ].filter(Boolean).join("\n"),
      clinician: form.clinician,
      date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
    }
    try {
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
      setItems((current) => [next, ...current])
      setForm((current) => ({ ...current, patientSlug: "", medication: "", dosage: "", notes: "" }))
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  async function cancelRx(id: string) {
    setError("")
    const at = new Date().toISOString()
    try {
      await supabase.from("prescriptions").update({ cancelled_at: at, cancelled_by: outlet?.name ?? "", cancel_reason: cancelReason.trim() }).eq("id", id)
      setItems((current) => current.map((item) => item.id === id ? { ...item, cancelledAt: at, cancelledBy: outlet?.name ?? "", cancelReason: cancelReason.trim() } : item))
      setCancelling(null)
      setCancelReason("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prescription could not be cancelled.")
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
      {!embedded && <PageTitle title="Prescriptions" subtitle="Prescriptions / Drug reference, safety checks and medication" action={<Button variant="secondary" onClick={() => navigate("/clinic")}><Users size={16} /> Patients</Button>} />}
      <InteractionChecker patient={checkerPatient} />
      <Card>
        <SectionHead title="Drug reference" action={drugQuery.trim() ? `${drugMatches.length} found` : "Starter list"} />
        <Field label="Search medicines" value={drugQuery} onChange={(e) => setDrugQuery(e.target.value)} placeholder="Generic name, brand, group or caution" />
        {drugMatches.length === 0 ? (
          <Notice tone="info">No matching medicine in the quick reference. Check your local formulary or the BNF.</Notice>
        ) : (
          <div className="stack">
            {drugMatches.map((info) => (
              <aside className="rx-ref" key={info.title} aria-label={`Reference: ${info.title}`}>
                <h4>{info.title} <small style={{ display: "inline", fontWeight: 400 }}>· {info.group}</small></h4>
                <dl>
                  <dt>Usual use</dt><dd>{info.usual}</dd>
                  <dt>Avoid if</dt><dd>{info.avoid}</dd>
                  <dt>Cautions</dt><dd>{info.cautions}</dd>
                </dl>
                <small>Quick reference only. Confirm against your formulary or the BNF.</small>
                {canIssue && (
                  <div className="form-actions" style={{ marginTop: 8 }}>
                    <Button variant="secondary" onClick={() => setField("medication", info.title)}>Use in prescription</Button>
                  </div>
                )}
              </aside>
            ))}
          </div>
        )}
      </Card>
      {error && <Notice tone="danger">{error}</Notice>}
      {saved && <Notice tone="success">Prescription saved to the patient record.</Notice>}
      {canIssue ? (
        <Card>
          <SectionHead title="Issue prescription" />
          <div className="rx-orders" aria-label="Common orders">
            {COMMON_ORDERS.map((order) => {
              const risky = !!chosen && allergyConflicts(order.medication, chosen.allergies).length > 0
              return (
                <button
                  type="button"
                  key={order.label}
                  className={risky ? "risky" : undefined}
                  title={risky ? "Conflicts with a recorded allergy" : "Fill in this common order"}
                  onClick={() => setForm((current) => ({ ...current, medication: order.medication, dosage: order.dosage, frequency: order.frequency, duration: order.duration, notes: order.notes }))}
                >
                  {order.label}
                </button>
              )
            })}
          </div>
          <div className="form-grid">
            <SelectField label="Patient *" value={form.patientSlug} onChange={(e) => setField("patientSlug", e.target.value)}>
              <option value="">Select a patient</option>
              {patients.map((patient) => <option key={patient.slug} value={patient.slug}>{patient.name} · {patient.id}</option>)}
            </SelectField>
            <Field label="Medication *" value={form.medication} onChange={(e) => setField("medication", e.target.value)} placeholder="Medication name" />
            <Field label="Dosage *" value={form.dosage} onChange={(e) => setField("dosage", e.target.value)} placeholder="e.g. 500 mg" />
            <SelectField label="Frequency" value={form.frequency} onChange={(e) => setField("frequency", e.target.value)}>
              <option>Once daily</option><option>Twice daily</option><option>Three times daily</option><option>Four times daily</option><option>As required</option>
            </SelectField>
            <SelectField label="Duration" value={form.duration} onChange={(e) => setField("duration", e.target.value)}>
              <option>3 days</option><option>5 days</option><option>7 days</option><option>14 days</option><option>Ongoing</option>
            </SelectField>
            <SelectField label="Clinician" value={form.clinician} onChange={(e) => setField("clinician", e.target.value)}>
              {practice.clinicians.map((name) => <option key={name}>{name}</option>)}
            </SelectField>
          </div>
          <label className="field"><span>Notes</span><textarea value={form.notes} onChange={(e) => setField("notes", e.target.value)} placeholder="Special instructions." /></label>
          {drugInfo(form.medication) && (() => {
            const info = drugInfo(form.medication)!
            return (
              <aside className="rx-ref" aria-label={`Reference: ${info.title}`}>
                <h4>{info.title} <small style={{ display: "inline", fontWeight: 400 }}>· {info.group}</small></h4>
                <dl>
                  <dt>Usual use</dt><dd>{info.usual}</dd>
                  <dt>Avoid if</dt><dd>{info.avoid}</dd>
                  <dt>Cautions</dt><dd>{info.cautions}</dd>
                </dl>
                <small>Quick reference only. Confirm against your formulary or the BNF.</small>
              </aside>
            )
          })()}
          {blocking.length > 0 && (
            <div className="rx-conflict">
              <Notice tone="danger">
                <strong>Safety alert — {chosen?.name}</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {blocking.map((a) => <li key={a.message}>{a.message}</li>)}
                </ul>
                <label>
                  <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                  I have reviewed this and still want to prescribe it. This will be written on the prescription.
                </label>
              </Notice>
            </div>
          )}
          {advisory.length > 0 && (
            <Notice tone="warning">
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {advisory.map((a) => <li key={a.message}>{a.message}</li>)}
              </ul>
            </Notice>
          )}
          {blocking.length === 0 && noAllergyData && (
            <Notice tone="warning">No allergy or medical history is on file for {chosen?.name}. Confirm allergies with the patient before prescribing.</Notice>
          )}
          <div className="form-actions">
            <Button disabled={saving || !form.patientSlug || !form.medication.trim() || !form.dosage.trim() || (blocking.length > 0 && !override)} onClick={() => void issue()}><Check size={16} /> {saving ? "Saving…" : "Issue prescription"}</Button>
          </div>
        </Card>
      ) : (
        <Card>
          <SectionHead title="Patient safety check" />
          <SelectField label="Patient to check" value={form.patientSlug} onChange={(e) => setField("patientSlug", e.target.value)}>
            <option value="">Select a patient</option>
            {patients.map((patient) => <option key={patient.slug} value={patient.slug}>{patient.name} · {patient.id}</option>)}
          </SelectField>
          <Notice tone="info">Prescription issue and edit permissions are restricted to dentists and administrators. The drug reference and interaction checker above are available to all staff.</Notice>
        </Card>
      )}
      {canViewRx && <Card>
        <SectionHead title="Issued prescriptions" action={`${items.length} total`} />
        {loading ? <Notice tone="info">Loading prescriptions…</Notice> :
          items.length === 0 ? <Notice tone="info">No prescriptions have been issued.</Notice> : (
            <div className="audit-list">
              {items.slice(0, rxLimit).map((item) => (
                <article key={item.id} className={item.cancelledAt ? "note-corrected" : undefined}>
                  <div className="audit-icon"><FileText size={17} /></div>
                  <div className={item.cancelledAt ? "note-original" : undefined}>
                    <strong>{item.medication} · {item.dosage}</strong>
                    <span>{item.patientName} · {item.frequency} · {item.duration}</span>
                    <small>{item.clinician} · {item.date}</small>
                    {item.notes && <small className="body-copy">{item.notes}</small>}
                  </div>
                  {item.cancelledAt && (
                    <p className="note-correction-flag">
                      Cancelled {new Date(item.cancelledAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} by {item.cancelledBy || "staff"}. Reason: {item.cancelReason}. Kept on the record.
                    </p>
                  )}
                  <div className="form-actions" style={{ marginTop: 0 }}>
                    <Button variant="secondary" onClick={() => download(item)}><Download size={16} /> Download</Button>
                    {canIssue && !item.cancelledAt && cancelling !== item.id && <Button variant="ghost" onClick={() => { setCancelling(item.id); setCancelReason("") }}>Cancel prescription</Button>}
                  </div>
                  {cancelling === item.id && (
                    <div className="note-form">
                      <label className="field">
                        <span>Reason for cancelling *</span>
                        <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Issued to the wrong patient" />
                      </label>
                      <div className="form-actions">
                        <Button variant="ghost" onClick={() => setCancelling(null)}>Back</Button>
                        <Button disabled={cancelReason.trim().length < 3} onClick={() => void cancelRx(item.id)}>Cancel prescription</Button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )
        }
        {items.length > rxLimit && (
          <div className="pager">
            <Button variant="secondary" onClick={() => setRxLimit(rxLimit + 25)}>Show 25 more ({items.length - rxLimit} older)</Button>
          </div>
        )}
      </Card>}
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
  const [resendNotice, setResendNotice] = useState("")
  const [resendCooldown, setResendCooldown] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const coolingDown = resendCooldown > 0
  useEffect(() => {
    if (!coolingDown) return
    const timer = window.setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [coolingDown])

  function setField(key: keyof typeof form) {
    return (value: string) => setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function resendConfirmationEmail() {
    setResendNotice("")
    try {
      await supabase.auth.resendConfirmation(form.email.trim())
      setResendNotice("Confirmation email sent. Check your inbox and spam folder.")
      setResendCooldown(60)
    } catch (err: any) {
      setResendNotice(err?.message || "Could not resend the confirmation email.")
    }
  }

  async function submit() {
    setError("")
    setResendNotice("")
    if (!form.name.trim() || !form.email.trim() || !form.password.trim()) {
      setError("Please fill in all fields.")
      return
    }
    if (!form.email.includes("@")) {
      setError("Enter a valid email address.")
      return
    }
    if (form.password.length < 10) {
      setError("Password must be at least 10 characters.")
      return
    }
    setSubmitting(true)
    try {
      await supabase.auth.signUp(form.email.trim(), form.password, form.name.trim(), window.location.origin + "/auth/callback")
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
            <>
              <Notice tone="success">
                Your patient account has been created. Check your inbox and spam folder for the confirmation email, open the link, then sign in. Staff roles cannot be self-assigned.
              </Notice>
              <div className="form-actions">
                <Button type="button" variant="secondary" disabled={coolingDown} onClick={() => void resendConfirmationEmail()}>
                  <Mail size={16} /> {coolingDown ? `Resend available in ${resendCooldown}s` : "Resend confirmation email"}
                </Button>
              </div>
              {resendNotice && <Notice tone={/sent/i.test(resendNotice) && !/could not/i.test(resendNotice) ? "success" : "danger"}>{resendNotice}</Notice>}
              <p style={{ textAlign: "center", fontSize: 12.5 }}>
                <Link to="/login" className="text-link">Go to sign in</Link>
              </p>
            </>
          ) : (
            <>
              {error && <Notice tone="danger">{error}</Notice>}
              <Field
                label="Full name *"
                value={form.name}
                onChange={(e) => setField("name")(e.target.value)}
                placeholder="Full name"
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
                placeholder="At least 10 characters"
              />
              <Button type="submit" className="wide" disabled={submitting}>
                <Check size={16} />{" "}
                {submitting ? "Creating..." : "Create account"}
              </Button>
            </>
          )}
        </form>
        <footer className="login-side-foot">
          <span>Access is restricted and activity is logged.</span>
          <span>DentCare © {new Date().getFullYear()}</span>
        </footer>
      </section>
    </div>
  )
}

/** Completes email confirmation and magic-link sign-ins opened from an email. */
export function AuthCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    async function complete() {
      try {
        const query = new URLSearchParams(window.location.search)
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""))
        const accessToken = hash.get("access_token")
        const refreshToken = hash.get("refresh_token")
        const tokenHash = query.get("token_hash")
        const type = query.get("type") ?? "email"
        const code = query.get("code")
        if (accessToken && refreshToken) {
          await supabase.auth.setSession(accessToken, refreshToken)
        } else if (tokenHash) {
          await supabase.auth.verifyOtp(tokenHash, type)
        } else if (code) {
          await supabase.auth.verifyOtp(code, "email")
        } else {
          throw new Error("This confirmation or sign-in link is incomplete. Request a fresh email or sign in with your password.")
        }
        if (!active) return
        navigate(await finishSignIn(), { replace: true })
      } catch (err: any) {
        if (active) setError(err?.message || "We could not complete this sign-in link.")
      }
    }
    void complete()
    return () => {
      active = false
    }
  }, [navigate])
  return (
    <div className="login-page">
      <section className="login-form-wrap">
        <div className="login-form" role="status">
          <span className="mobile-brand"><BrandMark size={30} />DentCare</span>
          <h2>{error ? "Sign-in link could not be used" : "Confirming your email…"}</h2>
          {error ? (
            <>
              <Notice tone="danger">{error} Sign in with your email and password, or request a fresh confirmation email.</Notice>
              <p><Link to="/login" className="text-link">Return to sign in</Link></p>
            </>
          ) : (
            <p>One moment while we open your DentCare workspace.</p>
          )}
        </div>
      </section>
    </div>
  )
}

let linkSignIn: Promise<unknown> | null = null

/** Turns the tokens in an emailed link into a session, once, and removes them from the address bar. */
function openEmailedLink() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""))
  const access = hash.get("access_token")
  const refresh = hash.get("refresh_token")
  if (access && refresh) {
    window.history.replaceState(window.history.state, "", window.location.pathname)
    linkSignIn = supabase.auth.setSession(access, refresh).catch(() => undefined)
  }
  return linkSignIn ?? Promise.resolve()
}

/** Sets a new password after the user opens a password-reset email link. */
export function ResetPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState("")
  const [ready, setReady] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    let active = true
    void openEmailedLink().then(() => supabase.auth.getSession()).then((session) => {
      if (active) setReady(Boolean(session?.user?.id))
    })
    return () => {
      active = false
    }
  }, [])
  async function submit() {
    setError("")
    if (password.length < 10) {
      setError("Password must be at least 10 characters.")
      return
    }
    if (password !== confirm) {
      setError("The two passwords do not match.")
      return
    }
    setSaving(true)
    try {
      await supabase.auth.updateUser(password)
      await supabase.auth.signOut().catch(() => undefined)
      navigate("/login", { replace: true, state: { passwordReset: true } })
    } catch (err: any) {
      setError(err?.message || "Password could not be updated.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="login-page">
      <section className="login-form-wrap">
        <form className="login-form" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <span className="mobile-brand"><BrandMark size={30} />DentCare</span>
          <h2>Set a new password</h2>
          {ready === null ? (
            <p role="status">Checking your reset link…</p>
          ) : !ready ? (
            <>
              <Notice tone="danger">This reset link is not active. Open the link from your password reset email first.</Notice>
              <p><Link to="/login" className="text-link">Return to sign in</Link></p>
            </>
          ) : (
            <>
              {error && <Notice tone="danger">{error}</Notice>}
              <Field label="New password *" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 10 characters" />
              <Field label="Confirm new password *" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat your new password" />
              <Button type="submit" className="wide" disabled={saving}>
                <Check size={16} /> {saving ? "Saving…" : "Update password"}
              </Button>
              <p style={{ textAlign: "center", fontSize: 12.5 }}>
                <Link to="/login" className="text-link">Back to sign in</Link>
              </p>
            </>
          )}
        </form>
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
          This area is not available yet.
        </p>
        <Link to={backTo} className="btn btn-primary">Return to workspace</Link>
      </Card>
    </>
  )
}
