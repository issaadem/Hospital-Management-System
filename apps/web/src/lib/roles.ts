export type RoleCode = "SUPER_ADMIN" | "BRANCH_ADMIN" | "DOCTOR" | "NURSE" | "RECEPTIONIST" | "PHARMACIST" | "LAB_TECHNICIAN" | "ACCOUNTANT" | "HR_OFFICER" | "PATIENT"

export const ROLE_LABELS: Record<RoleCode, { en: string; am: string }> = {
  SUPER_ADMIN: { en: "Super admin", am: "ዋና አስተዳዳሪ" },
  BRANCH_ADMIN: { en: "Branch admin", am: "የቅርንጫፍ አስተዳዳሪ" },
  DOCTOR: { en: "Doctor", am: "ሐኪም" },
  NURSE: { en: "Nurse", am: "ነርስ" },
  RECEPTIONIST: { en: "Receptionist", am: "ተቀባይ" },
  PHARMACIST: { en: "Pharmacist", am: "ፋርማሲስት" },
  LAB_TECHNICIAN: { en: "Lab technician", am: "የላቦራቶሪ ባለሙያ" },
  ACCOUNTANT: { en: "Accountant", am: "የሂሳብ ባለሙያ" },
  HR_OFFICER: { en: "HR officer", am: "የሰው ሃይል ባለሙያ" },
  PATIENT: { en: "Patient", am: "ታካሚ" },
}

export const ADMINS: RoleCode[] = ["SUPER_ADMIN", "BRANCH_ADMIN"]
export const FRONT_DESK: RoleCode[] = [...ADMINS, "RECEPTIONIST", "NURSE"]
export const CLINICAL: RoleCode[] = [...ADMINS, "DOCTOR", "NURSE"]
export const BILLING: RoleCode[] = [...ADMINS, "RECEPTIONIST", "ACCOUNTANT"]
const ALL: RoleCode[] = [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN", "ACCOUNTANT", "HR_OFFICER", "PATIENT"]

export const NAV: { href: string; en: string; am: string; roles: RoleCode[] }[] = [
  { href: "/dashboard", en: "Dashboard", am: "ዳሽቦርድ", roles: ALL },
  { href: "/patients", en: "Patients", am: "ታካሚዎች", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR", "ACCOUNTANT"] },
  { href: "/appointments", en: "Appointments", am: "ቀጠሮዎች", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR"] },
  { href: "/queue", en: "Queue", am: "ወረፋ", roles: [...FRONT_DESK, "DOCTOR"] },
  { href: "/records", en: "History & print", am: "ታሪክና ህትመት", roles: [...new Set([...CLINICAL, ...BILLING])] },
  { href: "/pharmacy", en: "Pharmacy", am: "ፋርማሲ", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "PHARMACIST"] },
  { href: "/inpatient", en: "Inpatient", am: "ተኝቶ ህክምና", roles: CLINICAL },
  { href: "/admin", en: "Admin", am: "አስተዳደር", roles: ["SUPER_ADMIN", "BRANCH_ADMIN"] },
  { href: "/finance", en: "Finance", am: "ፋይናንስ", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"] },
  { href: "/hr", en: "HR & payroll", am: "ሰራተኛና ደመወዝ", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "HR_OFFICER"] },
  { href: "/lab", en: "Laboratory", am: "ላብራቶሪ", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { href: "/billing", en: "Billing", am: "ክፍያና ሂሳብ", roles: BILLING },
]

export const MODULES: { id: string; en: string; am: string; roles: RoleCode[]; href?: string }[] = [
  { id: "patients", en: "Patients", am: "ታካሚዎች", href: "/patients", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST", "ACCOUNTANT"] },
  { id: "appointments", en: "Appointments and OPD", am: "ቀጠሮና የተመላላሽ ህክምና", href: "/appointments", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST"] },
  { id: "billing", en: "Billing", am: "ክፍያና ሂሳብ", href: "/billing", roles: BILLING },
  { id: "laboratory", en: "Laboratory", am: "ላቦራቶሪ", roles: [...ADMINS, "DOCTOR", "NURSE", "LAB_TECHNICIAN"] },
  { id: "pharmacy", en: "Pharmacy", am: "ፋርማሲ", roles: [...ADMINS, "DOCTOR", "PHARMACIST"] },
  { id: "hr", en: "HR and payroll", am: "የሰው ሃይል", roles: [...ADMINS, "HR_OFFICER"] },
]