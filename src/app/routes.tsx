import type { ComponentType, ReactNode } from "react"
import { createBrowserRouter, Navigate, useLocation, useOutletContext } from "react-router"
import { AppShell } from "../components/Shell"
import Landing from "../components/LandingPage"
import FohoosIntegrationPage from "../components/FohoosIntegrationPage"
import ServicesPage from "../components/ServicesPage"
import { type AppRole, BILLING_ROLES, CLINICAL_ROLES, OPERATIONS_ROLES, SETTINGS_ROLES, STAFF_ROLES, hasRole } from "./access"

type PagesModule = typeof import("../pages")
type PageName = {
  [K in keyof PagesModule]: PagesModule[K] extends ComponentType<any> ? K : never
}[keyof PagesModule]

/** Workspace screens load on demand so the public site stays light. */
const page = (name: PageName) => ({
  lazy: async () => ({
    Component: (await import("../pages"))[name] as ComponentType,
  }),
})

/** Where a role belongs when it is sent away from a page it cannot open. */
function homeFor(role: string | undefined) {
  return role === "patient" ? "/my/appointments" : role === "admin" ? "/admin/users" : "/dashboard"
}

function RoleGuard({
  children,
  allowed,
  Denied,
  title,
}: {
  children: ReactNode
  allowed: readonly AppRole[]
  Denied: ComponentType<{ title: string; backTo: string }>
  title: string
}) {
  const { role } = useOutletContext<{ role: string }>()
  if (!hasRole(role, allowed)) {
    return <Denied title={title} backTo={homeFor(role)} />
  }
  return <>{children}</>
}

function AdminOnly({
  children,
  Denied,
}: {
  children: ReactNode
  Denied: ComponentType<{ title: string; backTo: string }>
}) {
  return (
    <RoleGuard allowed={["admin"]} Denied={Denied} title="Administrator access required">
      {children}
    </RoleGuard>
  )
}

/** Staff-only page. A patient who types the address is sent to their own portal. */
function StaffRoute({ children, patientTo = "/my/appointments" }: { children: ReactNode; patientTo?: string }) {
  const { role } = useOutletContext<{ role: string }>()
  if (role === "patient") return <Navigate to={patientTo} replace />
  return <>{children}</>
}

/** Patient-portal page. Staff who type the address are sent back to their workspace. */
function PatientRoute({ children }: { children: ReactNode }) {
  const { role } = useOutletContext<{ role: string }>()
  if (role !== "patient") return <Navigate to={homeFor(role)} replace />
  return <>{children}</>
}

/** Clinical pages: staff without clinical access see "not allowed"; a patient is sent to their own portal page. */
function ClinicalRoute({
  children,
  Denied,
  title,
}: {
  children: ReactNode
  Denied: ComponentType<{ title: string; backTo: string }>
  title: string
}) {
  const { role } = useOutletContext<{ role: string }>()
  const { pathname } = useLocation()
  if (role === "patient") {
    const to =
      pathname.endsWith("/chart") || pathname.endsWith("/diagnosis") ? "/my/chart"
        : pathname.endsWith("/notes") ? "/my/notes"
          : pathname.endsWith("/treatment-plan") ? "/my/treatment-plan"
            : pathname.endsWith("/imaging") || pathname === "/imaging" ? "/my/imaging"
              : pathname.startsWith("/treatment-plans") ? "/my/treatment-plan"
                : "/my/profile"
    return <Navigate to={to} replace />
  }
  if (!hasRole(role, CLINICAL_ROLES)) return <Denied title={title} backTo={homeFor(role)} />
  return <>{children}</>
}

function BillingRoute({
  children,
  Denied,
}: {
  children: ReactNode
  Denied: ComponentType<{ title: string; backTo: string }>
}) {
  const { role } = useOutletContext<{ role: string }>()
  if (role === "patient") return <Navigate to="/my/profile" replace />
  if (!hasRole(role, BILLING_ROLES)) return <Denied title="Billing access required" backTo={homeFor(role)} />
  return <>{children}</>
}

/** Legacy address kept as a redirect: staff go to Clinic Records, patients to their portal. */
function LegacyRedirect({ staffTo, patientTo }: { staffTo: string; patientTo: string }) {
  const { role } = useOutletContext<{ role: string }>()
  return <Navigate to={role === "patient" ? patientTo : staffTo} replace />
}

const staffPage = (name: PageName, patientTo = "/my/appointments") => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return { Component: () => <StaffRoute patientTo={patientTo}><Page /></StaffRoute> }
  },
})

type PortalName = "PatientOverview" | "DentalChart" | "ClinicalNotes" | "Imaging"
const portalPage = (name: PortalName) => ({
  lazy: async () => {
    const Page = (await import("../pages"))[name] as ComponentType<{ portal?: boolean }>
    return { Component: () => <PatientRoute><Page portal /></PatientRoute> }
  },
})

const patientPage = (name: PageName) => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return { Component: () => <PatientRoute><Page /></PatientRoute> }
  },
})

const adminPage = (name: PageName) => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return {
      Component: () => (
        <AdminOnly Denied={m.SimplePage as ComponentType<{ title: string; backTo: string }>}>
          <Page />
        </AdminOnly>
      ),
    }
  },
})

const guardedPage = (name: PageName, allowed: readonly AppRole[], title: string) => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return {
      Component: () => (
        <RoleGuard
          allowed={allowed}
          Denied={m.SimplePage as ComponentType<{ title: string; backTo: string }>}
          title={title}
        >
          <Page />
        </RoleGuard>
      ),
    }
  },
})

const clinicalPage = (name: PageName, title = "Clinical access required") => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return {
      Component: () => (
        <ClinicalRoute Denied={m.SimplePage as ComponentType<{ title: string; backTo: string }>} title={title}>
          <Page />
        </ClinicalRoute>
      ),
    }
  },
})

const billingPage = (name: PageName) => ({
  lazy: async () => {
    const m = await import("../pages")
    const Page = m[name] as ComponentType
    return {
      Component: () => (
        <BillingRoute Denied={m.SimplePage as ComponentType<{ title: string; backTo: string }>}>
          <Page />
        </BillingRoute>
      ),
    }
  },
})

const clinicalDenied = "Clinical access required"
const settingsDenied = "Settings access required"
const prescriptionsTo = "/treatment-plans?view=prescriptions"

const HydrateFallback = () => null

export const router = createBrowserRouter([
  { path: "/login", HydrateFallback, ...page("Login") },
  { path: "/register", HydrateFallback, ...page("RegisterAccount") },
  { path: "/auth/callback", HydrateFallback, ...page("AuthCallback") },
  { path: "/reset-password", HydrateFallback, ...page("ResetPassword") },
  {
    path: "/",
    Component: AppShell,
    HydrateFallback,
    children: [
      { index: true, Component: Landing },
      { path: "landing", Component: Landing },
      { path: "welcome", Component: Landing },
      { path: "integrations/fohoos", Component: FohoosIntegrationPage },
      { path: "services", Component: ServicesPage },
      { path: "dashboard", ...staffPage("Dashboard") },
      { path: "clinic", ...guardedPage("ClinicRecordsHub", OPERATIONS_ROLES, "Staff access required") },
      { path: "patients", element: <LegacyRedirect staffTo="/clinic" patientTo="/my/appointments" /> },
      { path: "patients/register", ...guardedPage("RegisterPatient", OPERATIONS_ROLES, "Staff access required") },
      { path: "patients/:patientId", ...staffPage("PatientOverview", "/my/profile") },
      { path: "patients/:patientId/chart", ...clinicalPage("DentalChart") },
      { path: "patients/:patientId/notes", ...clinicalPage("ClinicalNotes") },
      { path: "patients/:patientId/diagnosis", ...clinicalPage("RecordDiagnosis") },
      { path: "patients/:patientId/treatment-plan", ...clinicalPage("TreatmentPlan") },
      { path: "patients/:patientId/imaging", ...clinicalPage("Imaging") },
      { path: "patients/:patientId/billing", ...billingPage("BillingPage") },
      { path: "treatment-plans", ...clinicalPage("TreatmentTools") },
      { path: "treatment-plans/new", ...clinicalPage("CreateTreatmentPlan") },
      { path: "front-desk", ...staffPage("FrontDesk") },
      { path: "appointments", ...staffPage("Appointments") },
      { path: "appointments/manage", ...staffPage("ManageAppointment") },
      { path: "billing", ...billingPage("InvoicesPage") },
      { path: "billing/new", ...billingPage("InvoiceEditor") },
      { path: "billing/:invoiceId", ...billingPage("InvoiceDetail") },
      { path: "imaging", ...clinicalPage("Imaging") },
      { path: "assistant", lazy: async () => ({ Component: (await import("../features/assistant")).Assistant }) },
      { path: "prescriptions", element: <Navigate to={prescriptionsTo} replace /> },
      { path: "clinic-tools", element: <Navigate to={prescriptionsTo} replace /> },
      { path: "reports", ...clinicalPage("ReportsPage") },
      { path: "assistant", ...staffPage("AssistantPage", "/my/assistant") },
      { path: "advisor", ...guardedPage("AdvisorPage", ["dentist"], "Dentist access required") },
      { path: "drug-library", ...guardedPage("DrugLibraryPage", ["dentist"], "Dentist access required") },
      { path: "admin/users", ...adminPage("ManageUsers") },
      { path: "admin/roles", ...adminPage("AccessRoles") },
      { path: "admin/audit", ...adminPage("AuditLog") },
      { path: "admin/settings", ...adminPage("AdministratorSettings") },
      { path: "settings", ...guardedPage("Settings", SETTINGS_ROLES, settingsDenied) },
      { path: "my/profile", ...portalPage("PatientOverview") },
      { path: "my/chart", ...portalPage("DentalChart") },
      { path: "my/notes", ...portalPage("ClinicalNotes") },
      { path: "my/imaging", ...portalPage("Imaging") },
      { path: "my/appointments", ...patientPage("MyAppointments") },
      { path: "my/treatment-plan", ...patientPage("MyTreatmentPlan") },
      { path: "my/request-appointment", ...patientPage("RequestAppointment") },
      { path: "my/assistant", ...patientPage("AssistantPage") },
      { path: "request-appointment", element: <Navigate to="/my/request-appointment" replace /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
])
