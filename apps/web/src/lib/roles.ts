import type { IconName } from "@/components/NavIcon"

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
const STAFF: RoleCode[] = [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN", "ACCOUNTANT", "HR_OFFICER"]
const ALL: RoleCode[] = [...STAFF, "PATIENT"]

export const NAV: { href: string; en: string; am: string; icon: IconName; group: "overview" | "clinical" | "ops"; roles: RoleCode[] }[] = [
  { href: "/dashboard", en: "Dashboard", am: "ዳሽቦርድ", icon: "dashboard", group: "overview", roles: ALL },
  { href: "/portal", en: "Patient portal", am: "የታካሚ ፖርታል", icon: "portal", group: "overview", roles: [...ADMINS, "PATIENT"] },
  { href: "/analytics", en: "Analytics", am: "ትንታኔ", icon: "analytics", group: "overview", roles: [...ADMINS, "ACCOUNTANT", "HR_OFFICER", "DOCTOR"] },
  { href: "/patients", en: "Patients", am: "ታካሚዎች", icon: "patients", group: "clinical", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR", "ACCOUNTANT"] },
  { href: "/appointments", en: "Appointments", am: "ቀጠሮዎች", icon: "appointments", group: "clinical", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR"] },
  { href: "/queue", en: "Queue", am: "ወረፋ", icon: "queue", group: "clinical", roles: [...FRONT_DESK, "DOCTOR"] },
  { href: "/emergency", en: "Emergency", am: "ድንገተኛ", icon: "emergency", group: "clinical", roles: [...CLINICAL, "RECEPTIONIST", "ACCOUNTANT"] },
  { href: "/records", en: "History & print", am: "ታሪክና ህትመት", icon: "records", group: "clinical", roles: [...new Set([...CLINICAL, ...BILLING])] },
  { href: "/lab", en: "Laboratory", am: "ላብራቶሪ", icon: "lab", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { href: "/radiology", en: "Radiology", am: "ራዲዮሎጂ", icon: "radiology", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN", "RECEPTIONIST", "ACCOUNTANT"] },
  { href: "/blood-bank", en: "Blood bank", am: "የደም ባንክ", icon: "blood", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { href: "/pharmacy", en: "Pharmacy", am: "ፋርማሲ", icon: "pharmacy", group: "clinical", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "PHARMACIST"] },
  { href: "/inpatient", en: "Inpatient", am: "ተኝቶ ህክምና", icon: "inpatient", group: "clinical", roles: CLINICAL },
  { href: "/ot", en: "Operating theatre", am: "ቀዶ ጥገና", icon: "ot", group: "clinical", roles: [...CLINICAL, "ACCOUNTANT"] },
  { href: "/maternity", en: "Maternity", am: "እናቶችና ወሊድ", icon: "maternity", group: "clinical", roles: [...CLINICAL, "ACCOUNTANT"] },
  { href: "/billing", en: "Billing", am: "ክፍያና ሂሳብ", icon: "billing", group: "ops", roles: BILLING },
  { href: "/finance", en: "Finance", am: "ፋይናንስ", icon: "finance", group: "ops", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"] },
  { href: "/hr", en: "HR & payroll", am: "ሰራተኛና ደመወዝ", icon: "hr", group: "ops", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "HR_OFFICER"] },
  { href: "/equipment", en: "Equipment", am: "መሳሪያዎች", icon: "equipment", group: "ops", roles: STAFF },
  { href: "/quality", en: "Quality & safety", am: "ጥራትና ደህንነት", icon: "quality", group: "ops", roles: STAFF },
  { href: "/admin", en: "Admin", am: "አስተዳደር", icon: "admin", group: "ops", roles: ADMINS },
]

export const MODULES: { id: string; en: string; am: string; icon: IconName; roles: RoleCode[]; href?: string }[] = NAV
  .filter((n) => n.href !== "/dashboard")
  .map((n) => ({ id: n.href.slice(1), en: n.en, am: n.am, icon: n.icon, href: n.href, roles: n.roles }))
