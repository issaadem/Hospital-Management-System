export type RoleCode =
  | "SUPER_ADMIN"
  | "BRANCH_ADMIN"
  | "DOCTOR"
  | "NURSE"
  | "RECEPTIONIST"
  | "PHARMACIST"
  | "LAB_TECHNICIAN"
  | "ACCOUNTANT"
  | "HR_OFFICER"
  | "PATIENT"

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

const ADMINS: RoleCode[] = ["SUPER_ADMIN", "BRANCH_ADMIN"]

export const MODULES: { id: string; en: string; am: string; roles: RoleCode[] }[] = [
  { id: "patients", en: "Patients", am: "ታካሚዎች", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST"] },
  { id: "appointments", en: "Appointments", am: "ቀጠሮዎች", roles: [...ADMINS, "DOCTOR", "NURSE", "RECEPTIONIST", "PATIENT"] },
  { id: "laboratory", en: "Laboratory", am: "ላቦራቶሪ", roles: [...ADMINS, "DOCTOR", "NURSE", "LAB_TECHNICIAN"] },
  { id: "pharmacy", en: "Pharmacy", am: "ፋርማሲ", roles: [...ADMINS, "DOCTOR", "PHARMACIST"] },
  { id: "billing", en: "Billing", am: "ክፍያና ሂሳብ", roles: [...ADMINS, "RECEPTIONIST", "ACCOUNTANT"] },
  { id: "hr", en: "HR and payroll", am: "የሰው ሃይል", roles: [...ADMINS, "HR_OFFICER"] },
  { id: "admin", en: "Administration", am: "አስተዳደር", roles: ADMINS },
]