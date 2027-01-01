type L = Record<string, { en: string; am: string }>

export const APPT_STATUS: L = {
  SCHEDULED: { en: "Scheduled", am: "ተይዟል" },
  CHECKED_IN: { en: "Checked in", am: "ተመዝግቧል" },
  IN_PROGRESS: { en: "In consultation", am: "በምርመራ ላይ" },
  COMPLETED: { en: "Completed", am: "ተጠናቋል" },
  CANCELLED: { en: "Cancelled", am: "ተሰርዟል" },
  NO_SHOW: { en: "No show", am: "አልመጣም" },
}
export const INVOICE_STATUS: L = {
  ISSUED: { en: "Unpaid", am: "ያልተከፈለ" },
  PARTIALLY_PAID: { en: "Partly paid", am: "በከፊል የተከፈለ" },
  PAID: { en: "Paid", am: "የተከፈለ" },
  VOID: { en: "Void", am: "ተሰርዟል" },
}
export const PAY_METHOD: L = {
  CASH: { en: "Cash", am: "ጥሬ ገንዘብ" },
  CARD: { en: "Card", am: "ካርድ" },
  MOBILE_MONEY: { en: "Mobile money", am: "ሞባይል ገንዘብ" },
  BANK_TRANSFER: { en: "Bank transfer", am: "የባንክ ዝውውር" },
  INSURANCE: { en: "Insurance", am: "ኢንሹራንስ" },
}
export const GENDER: L = { MALE: { en: "Male", am: "ወንድ" }, FEMALE: { en: "Female", am: "ሴት" } }

export const pick = (map: L, key: string, lang: "am" | "en") => map[key]?.[lang] ?? key
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
export const MARITAL: L = {
  SINGLE: { en: "Single", am: "ያላገባ" },
  MARRIED: { en: "Married", am: "ያገባ" },
  DIVORCED: { en: "Divorced", am: "የፈታ" },
  WIDOWED: { en: "Widowed", am: "በሞት የተለየ" },
}
export const LANGUAGE: L = {
  AMHARIC: { en: "Amharic", am: "አማርኛ" },
  ENGLISH: { en: "English", am: "እንግሊዝኛ" },
  AFAAN_OROMO: { en: "Afaan Oromo", am: "አፋን ኦሮሞ" },
  TIGRINYA: { en: "Tigrinya", am: "ትግርኛ" },
  SOMALI: { en: "Somali", am: "ሶማሊኛ" },
  OTHER: { en: "Other", am: "ሌላ" },
}
export const VISIT_TYPE: L = {
  NEW: { en: "New complaint", am: "አዲስ ህመም" },
  FOLLOW_UP: { en: "Follow-up", am: "ተከታታይ" },
  EMERGENCY: { en: "Emergency", am: "ድንገተኛ" },
}
