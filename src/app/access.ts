export const ROLES = ["admin", "dentist", "receptionist", "patient"] as const
export type AppRole = (typeof ROLES)[number]

/** All signed-in staff: administrators, dentists and the front desk. */
export const STAFF_ROLES: readonly AppRole[] = ["admin", "dentist", "receptionist"]
/** Patient records, charts, notes, plans, prescriptions and imaging. */
export const CLINICAL_ROLES: readonly AppRole[] = ["admin", "dentist"]
/** Settings page is limited to practice administrators and dentists (not receptionist). */
export const SETTINGS_ROLES: readonly AppRole[] = ["admin", "dentist"]
export const OPERATIONS_ROLES: readonly AppRole[] = ["admin", "dentist", "receptionist"]
/** Billing pages: administrators, dentists and the front desk. */
export const BILLING_ROLES: readonly AppRole[] = ["admin", "dentist", "receptionist"]

export function hasRole(role: string | undefined, allowed: readonly AppRole[]) {
  return !!role && (allowed as readonly string[]).includes(role)
}

export function canAccessClinical(role: string | undefined) {
  return hasRole(role, CLINICAL_ROLES)
}

export function canAccessSettings(role: string | undefined) {
  return hasRole(role, SETTINGS_ROLES)
}

export function canAccessBilling(role: string | undefined) {
  return hasRole(role, BILLING_ROLES)
}

export function isReceptionist(role: string | undefined) {
  return role === "receptionist"
}
