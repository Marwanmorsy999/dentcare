import type { ComponentType, ReactNode } from "react"
import { createBrowserRouter, Navigate, useOutletContext } from "react-router"
import { AppShell } from "../components/Shell"
import Landing from "../components/LandingPage"
import FohoosIntegrationPage from "../components/FohoosIntegrationPage"
import ServicesPage from "../components/ServicesPage"
import { type AppRole, CLINICAL_ROLES, OPERATIONS_ROLES, SETTINGS_ROLES, hasRole } from "./access"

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
    return (
      <Denied
        title={title}
        backTo={role === "patient" ? "/my/appointments" : role === "admin" ? "/admin/users" : "/dashboard"}
      />
    )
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

type PortalName = "PatientOverview" | "DentalChart" | "ClinicalNotes" | "Imaging"
const portalPage = (name: PortalName) => ({
  lazy: async () => {
    const Page = (await import("../pages"))[name] as ComponentType<{ portal?: boolean }>
    return { Component: () => <Page portal /> }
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

const clinicalDenied = "Clinical access required"
const settingsDenied = "Settings access required"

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
      { path: "dashboard", ...page("Dashboard") },
      { path: "clinic", ...guardedPage("ClinicRecordsHub", OPERATIONS_ROLES, "Staff access required") },
      { path: "patients", ...page("Patients") },
      { path: "patients/register", ...page("RegisterPatient") },
      { path: "patients/:patientId", ...page("PatientOverview") },
      { path: "patients/:patientId/chart", ...guardedPage("DentalChart", CLINICAL_ROLES, clinicalDenied) },
      { path: "patients/:patientId/notes", ...guardedPage("ClinicalNotes", CLINICAL_ROLES, clinicalDenied) },
      { path: "patients/:patientId/diagnosis", ...guardedPage("RecordDiagnosis", CLINICAL_ROLES, clinicalDenied) },
      {
        path: "patients/:patientId/treatment-plan",
        ...guardedPage("TreatmentPlan", CLINICAL_ROLES, clinicalDenied),
      },
      { path: "patients/:patientId/imaging", ...guardedPage("Imaging", CLINICAL_ROLES, clinicalDenied) },
      { path: "patients/:patientId/billing", ...page("BillingPage") },
      { path: "treatment-plans", ...guardedPage("TreatmentPlan", CLINICAL_ROLES, clinicalDenied) },
      { path: "treatment-plans/new", ...guardedPage("CreateTreatmentPlan", CLINICAL_ROLES, clinicalDenied) },
      { path: "front-desk", ...page("FrontDesk") },
      { path: "appointments", ...page("Appointments") },
      { path: "appointments/manage", ...page("ManageAppointment") },
      { path: "billing", ...page("InvoicesPage") },
      { path: "billing/new", ...page("InvoiceEditor") },
      { path: "billing/:invoiceId", ...page("InvoiceDetail") },
      { path: "imaging", ...guardedPage("Imaging", CLINICAL_ROLES, clinicalDenied) },
      { path: "prescriptions", ...guardedPage("Prescriptions", CLINICAL_ROLES, clinicalDenied) },
      { path: "clinic-tools", element: <Navigate to="/prescriptions" replace /> },
      { path: "reports", ...guardedPage("ReportsPage", CLINICAL_ROLES, clinicalDenied) },
      { path: "assistant", ...page("AssistantPage") },
      { path: "advisor", ...guardedPage("AdvisorPage", ["dentist"], "Dentist access required") },
      { path: "drug-library", ...guardedPage("DrugLibraryPage", OPERATIONS_ROLES, "Staff access required") },
      { path: "admin/users", ...adminPage("ManageUsers") },
      { path: "admin/roles", ...adminPage("AccessRoles") },
      { path: "admin/audit", ...adminPage("AuditLog") },
      { path: "admin/settings", ...adminPage("AdministratorSettings") },
      { path: "settings", ...guardedPage("Settings", SETTINGS_ROLES, settingsDenied) },
      { path: "my/profile", ...portalPage("PatientOverview") },
      { path: "my/chart", ...portalPage("DentalChart") },
      { path: "my/notes", ...portalPage("ClinicalNotes") },
      { path: "my/imaging", ...portalPage("Imaging") },
      { path: "my/appointments", ...page("MyAppointments") },
      { path: "my/treatment-plan", ...page("MyTreatmentPlan") },
      { path: "my/request-appointment", ...page("RequestAppointment") },
      { path: "my/assistant", ...page("AssistantPage") },
      { path: "request-appointment", element: <Navigate to="/my/request-appointment" replace /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
])
