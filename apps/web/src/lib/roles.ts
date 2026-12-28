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

export const NAV: { href: string; en: string; am: string; group: "overview" | "clinical" | "ops"; roles: RoleCode[] }[] = [
  { href: "/dashboard", en: "Dashboard", am: "ዳሽቦርድ", group: "overview", roles: ALL },
  { href: "/portal", en: "Patient portal", am: "የታካሚ ፖርታል", group: "overview", roles: [...ADMINS, "PATIENT"] },
  { href: "/analytics", en: "Analytics", am: "ትንታኔ", group: "overview", roles: [...ADMINS, "ACCOUNTANT", "HR_OFFICER", "DOCTOR"] },
  { href: "/patients", en: "Patients", am: "ታካሚዎች", group: "clinical", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR", "ACCOUNTANT"] },
  { href: "/appointments", en: "Appointments", am: "ቀጠሮዎች", group: "clinical", roles: [...ADMINS, "RECEPTIONIST", "NURSE", "DOCTOR"] },
  { href: "/queue", en: "Queue", am: "ወረፋ", group: "clinical", roles: [...FRONT_DESK, "DOCTOR"] },
  { href: "/emergency", en: "Emergency", am: "ድንገተኛ", group: "clinical", roles: [...CLINICAL, "RECEPTIONIST", "ACCOUNTANT"] },
  { href: "/records", en: "History & print", am: "ታሪክና ህትመት", group: "clinical", roles: [...new Set([...CLINICAL, ...BILLING])] },
  { href: "/lab", en: "Laboratory", am: "ላብራቶሪ", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { href: "/radiology", en: "Radiology", am: "ራዲዮሎጂ", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN", "RECEPTIONIST", "ACCOUNTANT"] },
  { href: "/blood-bank", en: "Blood bank", am: "የደም ባንክ", group: "clinical", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { href: "/pharmacy", en: "Pharmacy", am: "ፋርማሲ", group: "clinical", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "PHARMACIST"] },
  { href: "/inpatient", en: "Inpatient", am: "ተኝቶ ህክምና", group: "clinical", roles: CLINICAL },
  { href: "/ot", en: "Operating theatre", am: "ቀዶ ጥገና", group: "clinical", roles: [...CLINICAL, "ACCOUNTANT"] },
  { href: "/maternity", en: "Maternity", am: "እናቶችና ወሊድ", group: "clinical", roles: [...CLINICAL, "ACCOUNTANT"] },
  { href: "/billing", en: "Billing", am: "ክፍያና ሂሳብ", group: "ops", roles: BILLING },
  { href: "/finance", en: "Finance", am: "ፋይናንስ", group: "ops", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"] },
  { href: "/hr", en: "HR & payroll", am: "ሰራተኛና ደመወዝ", group: "ops", roles: ["SUPER_ADMIN", "BRANCH_ADMIN", "HR_OFFICER"] },
  { href: "/admin", en: "Admin", am: "አስተዳደር", group: "ops", roles: ["SUPER_ADMIN", "BRANCH_ADMIN"] },
]

export const MODULES: { id: string; en: string; am: string; roles: RoleCode[]; href?: string }[] = [
  { id: "portal", en: "Patient portal", am: "የታካሚ ፖርታል", href: "/portal", roles: [...ADMINS, "PATIENT"] },
  { id: "analytics", en: "Analytics dashboard", am: "የትንታኔ ዳሽቦርድ", href: "/analytics", roles: [...ADMINS, "ACCOUNTANT", "HR_OFFICER", "DOCTOR"] },
  { id: "emergency", en: "Emergency / Casualty", am: "ድንገተኛ ህክምና", href: "/emergency", roles: [...CLINICAL, "RECEPTIONIST", "ACCOUNTANT"] },
  { id: "patients", en: "Patients", am: "ታካሚዎች", href: "/patients", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST", "ACCOUNTANT"] },
  { id: "appointments", en: "Appointments & OPD", am: "ቀጠሮና የተመላላሽ ህክምና", href: "/appointments", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST"] },
  { id: "queue", en: "Live queue", am: "የቀጥታ ወረፋ", href: "/queue", roles: [...FRONT_DESK, "DOCTOR"] },
  { id: "records", en: "History & print", am: "ታሪክና ህትመት", href: "/records", roles: [...new Set([...CLINICAL, ...BILLING])] },
  { id: "laboratory", en: "Laboratory", am: "ላብራቶሪ", href: "/lab", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { id: "radiology", en: "Radiology / Imaging", am: "ራዲዮሎጂ", href: "/radiology", roles: [...CLINICAL, "LAB_TECHNICIAN", "RECEPTIONIST", "ACCOUNTANT"] },
  { id: "blood-bank", en: "Blood bank", am: "የደም ባንክ", href: "/blood-bank", roles: [...CLINICAL, "LAB_TECHNICIAN"] },
  { id: "pharmacy", en: "Pharmacy", am: "ፋርማሲ", href: "/pharmacy", roles: [...ADMINS, "PHARMACIST"] },
  { id: "inpatient", en: "Inpatient & beds", am: "ተኝቶ ህክምና", href: "/inpatient", roles: CLINICAL },
  { id: "ot", en: "Operating theatre", am: "ቀዶ ጥገና", href: "/ot", roles: [...CLINICAL, "ACCOUNTANT"] },
  { id: "maternity", en: "Maternity", am: "እናቶችና ወሊድ", href: "/maternity", roles: [...CLINICAL, "ACCOUNTANT"] },
  { id: "billing", en: "Billing", am: "ክፍያና ሂሳብ", href: "/billing", roles: BILLING },
  { id: "finance", en: "Finance & insurance", am: "ፋይናንስና ኢንሹራንስ", href: "/finance", roles: [...ADMINS, "ACCOUNTANT"] },
  { id: "hr", en: "HR & payroll", am: "ሰራተኛና ደመወዝ", href: "/hr", roles: [...ADMINS, "HR_OFFICER"] },
  { id: "admin", en: "Administration", am: "አስተዳደር", href: "/admin", roles: ADMINS },
]