export type Gender = "MALE" | "FEMALE"

export interface PatientLite {
  id: string
  mrn: string
  fullName: string
  fullNameAm: string | null
  phone: string | null
  gender?: Gender
  dateOfBirth?: string
  createdAt?: string
  city?: string | null
  bloodGroup?: string | null
  allergies?: string | null
  appointments?: { scheduledAt: string }[]
  visits?: { createdAt: string }[]
}

export interface DoctorRef {
  specialty: string
  user: { fullName: string; fullNameAm: string | null }
}

export interface PatientRecord extends PatientLite {
  gender: Gender
  dateOfBirth: string
  nationalId: string | null
  address: string | null
  emergencyContactName: string | null
  emergencyContactPhone: string | null
  bloodGroup: string | null
  allergies: string | null
  insuranceProvider: string | null
  insuranceNumber: string | null
  email: string | null
  maritalStatus: string | null
  occupation: string | null
  preferredLanguage: string | null
  city: string | null
  subCity: string | null
  woreda: string | null
  houseNumber: string | null
  emergencyContactRelation: string | null
  chronicConditions?: string | null
  currentMedications?: string | null
  pastSurgeries?: string | null
  familyHistory?: string | null
  createdAt: string
  branchId: string
  branch: { code: string; name: string }
}

export interface VisitExtras {
  visitType: string | null
  symptomDuration: string | null
  painScore: number | null
  bloodSugar: number | null
  reviewOfSystems: string | null
  secondaryDiagnosis: string | null
  proceduresDone: string | null
  patientAdvice: string | null
  referredTo: string | null
  referralReason: string | null
}

export interface LabOrderRef {
  id: string
  testName: string
  result: string | null
}

export interface Vitals {
  temperatureC: number | null
  pulse: number | null
  systolic: number | null
  diastolic: number | null
  respiratoryRate: number | null
  spo2: number | null
  weightKg: number | null
  heightCm: number | null
}

export interface PatientAppointment {
  id: string
  scheduledAt: string
  status: string
  reason: string | null
  durationMin: number
  queueNumber: number | null
  checkedInAt: string | null
  doctor: DoctorRef
  visit?: { id: string; diagnosis: string | null } | null
}

export interface PatientVisit extends Vitals, VisitExtras {
  id: string
  createdAt: string
  closedAt: string | null
  status: string
  chiefComplaint: string
  diagnosis: string | null
  icdCode: string | null
  plan: string | null
  followUpDate: string | null
  doctor: DoctorRef
  prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string }[]
  labOrders: LabOrderRef[]
}

export interface PatientDetailData extends Omit<PatientRecord, "appointments" | "visits"> {
  appointments: PatientAppointment[]
  visits?: PatientVisit[]
}

export interface DoctorListItem {
  id: string
  specialty: string
  user: { fullName: string; fullNameAm: string | null }
}

export interface AppointmentRow {
  id: string
  scheduledAt: string
  status: string
  reason: string | null
  queueNumber: number | null
  priority: boolean
  durationMin: number
  createdAt: string
  checkedInAt: string | null
  patient: PatientLite & { allergies?: string | null; bloodGroup?: string | null }
  doctor: DoctorRef & { id: string }
  visit: { id: string; status: string; createdAt: string; closedAt: string | null } | null
}

export interface VisitData extends VisitExtras {
  id: string
  createdAt: string
  closedAt: string | null
  doctor: DoctorRef & { id: string }
  labOrders: LabOrderRef[]
  status: "OPEN" | "CLOSED"
  chiefComplaint: string
  temperatureC: number | null
  pulse: number | null
  systolic: number | null
  diastolic: number | null
  respiratoryRate: number | null
  spo2: number | null
  weightKg: number | null
  heightCm: number | null
  history: string | null
  examination: string | null
  diagnosis: string | null
  icdCode: string | null
  plan: string | null
  followUpDate: string | null
  patient: PatientLite & { gender: Gender; dateOfBirth: string; allergies: string | null; bloodGroup: string | null; chronicConditions: string | null; currentMedications: string | null; pastSurgeries: string | null; familyHistory: string | null }
  prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string; instructions: string | null }[]
}

export interface ServiceItem {
  id: string
  name: string
  nameAm: string | null
  price: string
}

export interface InvoiceRow {
  id: string
  number: string
  status: string
  total: string
  paidAmount: string
  createdAt: string
  patient: { id: string; mrn: string; fullName: string; fullNameAm: string | null }
}

export interface InvoiceDetailData extends InvoiceRow {
  subtotal: string
  discount: string
  lines: { id: string; description: string; quantity: number; unitPrice: string; lineTotal: string }[]
  payments: { id: string; amount: string; method: string; reference: string | null; createdAt: string }[]
}

export interface Stats {
  patientsTotal: number
  appointmentsToday: number
  waitingNow: number
  unpaidInvoices: number
  collectedToday: string | null
}