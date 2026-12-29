export const ROLES = ["admin", "dentist", "hygienist", "receptionist", "patient"] as const
export type AppRole = (typeof ROLES)[number]

export const STAFF_ROLES: readonly AppRole[] = ["admin", "dentist", "hygienist", "receptionist"]
export const CLINICAL_ROLES: readonly AppRole[] = ["admin", "dentist", "hygienist"]
/** Settings page is limited to practice administrators and dentists (not receptionist/hygienist). */
export const SETTINGS_ROLES: readonly AppRole[] = ["admin", "dentist"]
export const OPERATIONS_ROLES: readonly AppRole[] = ["admin", "dentist", "hygienist", "receptionist"]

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
  return hasRole(role, ["admin", "dentist", "receptionist"])
}

export function isReceptionist(role: string | undefined) {
  return role === "receptionist"
}
