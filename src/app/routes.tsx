import type { ComponentType, ReactNode } from "react"
import { createBrowserRouter, Navigate, useOutletContext } from "react-router"
import { AppShell } from "../components/Shell"
import Landing from "../components/LandingPage"
import FohoosIntegrationPage from "../components/FohoosIntegrationPage"
import ServicesPage from "../components/ServicesPage"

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

function AdminOnly({
  children,
  Denied,
}: {
  children: ReactNode
  Denied: ComponentType<{ title: string; backTo: string }>
}) {
  const { role } = useOutletContext<{ role: string }>()
  if (role !== "admin") {
    return (
      <Denied
        title="Administrator access required"
        backTo={role === "patient" ? "/my/appointments" : "/dashboard"}
      />
    )
  }
  return <>{children}</>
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

const HydrateFallback = () => null

export const router = createBrowserRouter([
  { path: "/auth/callback", HydrateFallback, lazy: async () => ({ Component: (await import("../components/AuthCallback")).default }) },
  { path: "/auth/confirm", HydrateFallback, lazy: async () => ({ Component: (await import("../components/AuthConfirm")).default }) },
  { path: "/login", HydrateFallback, ...page("Login") },
  { path: "/register", HydrateFallback, ...page("RegisterAccount") },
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
      { path: "patients", ...page("Patients") },
      { path: "patients/register", ...page("RegisterPatient") },
      { path: "patients/:patientId", ...page("PatientOverview") },
      { path: "patients/:patientId/chart", ...page("DentalChart") },
      { path: "patients/:patientId/notes", ...page("ClinicalNotes") },
      { path: "patients/:patientId/diagnosis", ...page("RecordDiagnosis") },
      {
        path: "patients/:patientId/treatment-plan",
        ...page("TreatmentPlan"),
      },
      { path: "patients/:patientId/imaging", ...page("Imaging") },
      { path: "patients/:patientId/billing", ...page("BillingPage") },
      { path: "treatment-plans", ...page("TreatmentPlan") },
      { path: "treatment-plans/new", ...page("CreateTreatmentPlan") },
      { path: "front-desk", ...page("FrontDesk") },
      { path: "appointments", ...page("Appointments") },
      { path: "appointments/manage", ...page("ManageAppointment") },
      { path: "billing", ...page("InvoicesPage") },
      { path: "billing/new", ...page("InvoiceEditor") },
      { path: "billing/:invoiceId", ...page("InvoiceDetail") },
      { path: "imaging", ...page("Imaging") },
      { path: "prescriptions", ...page("Prescriptions") },
      { path: "reports", ...page("ReportsPage") },
      { path: "admin/users", ...adminPage("ManageUsers") },
      { path: "admin/roles", ...adminPage("AccessRoles") },
      { path: "admin/audit", ...adminPage("AuditLog") },
      { path: "admin/settings", ...adminPage("AdministratorSettings") },
      { path: "settings", ...page("Settings") },
      { path: "my/profile", ...portalPage("PatientOverview") },
      { path: "my/chart", ...portalPage("DentalChart") },
      { path: "my/notes", ...portalPage("ClinicalNotes") },
      { path: "my/imaging", ...portalPage("Imaging") },
      { path: "my/appointments", ...page("MyAppointments") },
      { path: "my/treatment-plan", ...page("MyTreatmentPlan") },
      { path: "my/request-appointment", ...page("RequestAppointment") },
      { path: "request-appointment", element: <Navigate to="/my/request-appointment" replace /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
])
