"use client"
import { useState, type ReactNode } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { PageHeader, Tile, useViewMode } from "@/components/view"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { APPT_STATUS, GENDER, INVOICE_STATUS, pick, VISIT_TYPE } from "@/lib/labels"
import { ageOf, displayName, fmtDate, fmtDateTime, fmtMoney, todayAddis } from "@/lib/format"
import { BILLING, CLINICAL, FRONT_DESK } from "@/lib/roles"
import { apptTone, Badge, btnGhost, btnPrimary, ErrorNote, invoiceTone } from "@/components/ui"
import type { AppointmentRow, PatientDetailData, PatientLite, PatientVisit } from "@/lib/types"

type Visit = Omit<PatientVisit, "prescriptions" | "labOrders"> & {
  history: string | null
  examination: string | null
  branch: { name: string; nameAm: string | null }
  prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string; dispensed?: { quantity: number; invoiceId: string | null } | null }[]
  labOrders: { id: string; testName: string; result: string | null }[]
}
type Receipt = {
  id: string
  createdAt: string
  number: string
  status: string
  total: string
  paidAmount: string
  branch: { name: string; nameAm: string | null }
  lines: { id: string; description: string; quantity: number; lineTotal: string }[]
  payments: { id: string; amount: string; method: string; createdAt: string }[]
}
type ErEntry = { id: string; arrivedAt: string; closedAt: string | null; triageLevel: "RED" | "YELLOW" | "GREEN"; status: string; chiefComplaint: string; vitals: string | null; disposition: string | null }

type Kind = "visit" | "appointment" | "emergency" | "receipt"
interface Entry {
  key: string
  kind: Kind
  at: string
  title: string
  summary: string
  badge?: ReactNode
  body: ReactNode
}

function Line({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null
  return (
    <p>
      <strong>{label}:</strong> {value}
    </p>
  )
}

function Records() {
  const { lang, t } = useLang()
  const user = useUser()
  const { detailed } = useViewMode()
  const clinical = CLINICAL.includes(user.role)
  const billing = BILLING.includes(user.role)
  const canSchedule = FRONT_DESK.includes(user.role) || user.role === "DOCTOR"
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [kind, setKind] = useState<Kind | "">("")
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [printing, setPrinting] = useState("")
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const info = useApi<PatientDetailData>(patient ? `/patients/${patient.id}` : null)
  const visits = useApi<Visit[]>(patient && clinical ? `/records/history/${patient.id}` : null, tick)
  const receipts = useApi<Receipt[]>(patient && billing ? `/records/receipts/${patient.id}` : null, tick)
  const appts = useApi<AppointmentRow[]>(patient && canSchedule ? `/appointments?patientId=${patient.id}` : null)
  const emergencies = useApi<ErEntry[]>(patient && clinical ? `/records/emergency/${patient.id}` : null)

  function print(key: string) {
    setPrinting(key)
    setTimeout(() => {
      window.print()
      setPrinting("")
    }, 150)
  }

  async function bill(path: string, label: string) {
    setError("")
    setMessage("")
    try {
      const res = await api<{ count: number; invoiceNumbers?: string[] }>(path, { method: "POST" })
      setMessage(`${label}: ${res.count}${res.invoiceNumbers?.length ? ` (${res.invoiceNumbers.join(", ")})` : ""}`)
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const KIND_LABEL: Record<Kind, string> = {
    visit: t("Visits", "ምርመራዎች"),
    appointment: t("Appointments", "ቀጠሮዎች"),
    emergency: t("Emergency", "ድንገተኛ"),
    receipt: t("Receipts", "ደረሰኞች"),
  }

  const vitals = (v: Visit) =>
    [
      v.temperatureC != null && `${t("Temp", "ሙቀት")} ${v.temperatureC}C`,
      v.pulse != null && `${t("Pulse", "የልብ ምት")} ${v.pulse}`,
      v.systolic != null && `${t("BP", "ግፊት")} ${v.systolic}/${v.diastolic ?? "-"}`,
      v.spo2 != null && `SpO2 ${v.spo2}%`,
      v.respiratoryRate != null && `${t("Breathing", "መተንፈስ")} ${v.respiratoryRate}`,
      v.weightKg != null && `${t("Weight", "ክብደት")} ${v.weightKg} kg`,
      v.heightCm != null && `${t("Height", "ቁመት")} ${v.heightCm} cm`,
      v.bloodSugar != null && `${t("Blood sugar", "የደም ስኳር")} ${v.bloodSugar}`,
      v.painScore != null && `${t("Pain", "ህመም")} ${v.painScore}/10`,
    ]
      .filter(Boolean)
      .join(" · ")

  const entries: Entry[] = [
    ...(visits.data ?? []).map((v): Entry => ({
      key: `v-${v.id}`,
      kind: "visit",
      at: v.createdAt,
      title: v.visitType ? `${t("Visit", "ምርመራ")} - ${pick(VISIT_TYPE, v.visitType, lang)}` : t("Visit", "ምርመራ"),
      summary: v.diagnosis || v.chiefComplaint,
      badge: <Badge tone={v.status === "CLOSED" ? "ok" : "info"}>{v.status === "CLOSED" ? t("Closed", "ተዘግቷል") : t("Open", "ክፍት")}</Badge>,
      body: (
        <>
          <p className="text-ink/60">
            {t("Doctor", "ሐኪም")}: {displayName(lang, v.doctor.user.fullName, v.doctor.user.fullNameAm)} ({v.doctor.specialty}) · {displayName(lang, v.branch.name, v.branch.nameAm)}
          </p>
          <Line label={t("Complaint", "ቅሬታ")} value={v.chiefComplaint} />
          <Line label={t("Duration of symptoms", "የምልክቶች ቆይታ")} value={v.symptomDuration} />
          <Line label={t("Vitals", "ምልክቶች")} value={vitals(v)} />
          <Line label={t("History", "የህመም ታሪክ")} value={v.history} />
          <Line label={t("Other symptoms", "ሌሎች ምልክቶች")} value={v.reviewOfSystems} />
          <Line label={t("Examination", "የአካል ምርመራ")} value={v.examination} />
          <Line label={t("Diagnosis", "የምርመራ ውጤት")} value={v.diagnosis ? `${v.diagnosis}${v.icdCode ? ` (${v.icdCode})` : ""}` : null} />
          <Line label={t("Other diagnoses", "ሌሎች ምርመራዎች")} value={v.secondaryDiagnosis} />
          <Line label={t("Procedures", "የተደረጉ ህክምናዎች")} value={v.proceduresDone} />
          <Line label={t("Plan", "እቅድ")} value={v.plan} />
          <Line label={t("Advice", "ምክር")} value={v.patientAdvice} />
          <Line label={t("Referred to", "የተላከበት")} value={v.referredTo ? [v.referredTo, v.referralReason].filter(Boolean).join(" - ") : null} />
          <Line label={t("Follow-up", "ተከታታይ ቀጠሮ")} value={v.followUpDate ? fmtDate(v.followUpDate) : null} />
          {v.prescriptions.length > 0 && (
            <div>
              <strong>{t("Medicines", "መድሃኒቶች")}:</strong>
              {v.prescriptions.map((p) => (
                <p key={p.id} className="flex flex-wrap items-center gap-2 pl-3">
                  <span>
                    ℞ {p.drugName}, {p.dosage}, {p.frequency}, {p.duration}
                  </span>
                  {p.dispensed && (
                    <Badge tone={p.dispensed.invoiceId ? "ok" : "info"}>
                      {t("Dispensed", "ተሰጥቷል")} ×{p.dispensed.quantity}
                    </Badge>
                  )}
                </p>
              ))}
            </div>
          )}
          {v.labOrders.length > 0 && (
            <div>
              <strong>{t("Lab tests", "የላብ ምርመራዎች")}:</strong>
              {v.labOrders.map((o) => (
                <p key={o.id} className="pl-3">
                  {o.testName}: {o.result ?? t("Waiting for result", "ውጤት እየተጠበቀ")}
                </p>
              ))}
            </div>
          )}
        </>
      ),
    })),
    ...(appts.data ?? []).map((a): Entry => ({
      key: `a-${a.id}`,
      kind: "appointment",
      at: a.scheduledAt,
      title: t("Appointment", "ቀጠሮ"),
      summary: `${displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)}${a.reason ? ` - ${a.reason}` : ""}`,
      badge: <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>,
      body: (
        <>
          <Line label={t("Doctor", "ሐኪም")} value={`${displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)} (${a.doctor.specialty})`} />
          <Line label={t("Reason", "ምክንያት")} value={a.reason} />
          <Line label={t("Checked in", "የመጣበት ሰዓት")} value={a.checkedInAt ? fmtDateTime(a.checkedInAt) : null} />
          <Line label={t("Queue number", "ተራ ቁጥር")} value={a.queueNumber === null ? null : String(a.queueNumber)} />
        </>
      ),
    })),
    ...(emergencies.data ?? []).map((c): Entry => ({
      key: `e-${c.id}`,
      kind: "emergency",
      at: c.arrivedAt,
      title: t("Emergency", "ድንገተኛ"),
      summary: c.chiefComplaint,
      badge: <Badge tone={c.triageLevel === "RED" ? "bad" : c.triageLevel === "YELLOW" ? "warn" : "ok"}>{c.triageLevel === "RED" ? t("Critical", "አስቸኳይ") : c.triageLevel === "YELLOW" ? t("Urgent", "አጣዳፊ") : t("Standard", "መደበኛ")}</Badge>,
      body: (
        <>
          <Line label={t("Complaint", "ቅሬታ")} value={c.chiefComplaint} />
          <Line label={t("Vitals", "ምልክቶች")} value={c.vitals} />
          <Line label={t("Outcome", "ማጠቃለያ")} value={c.disposition} />
          <Line label={t("Left emergency", "የወጣበት")} value={c.closedAt ? fmtDateTime(c.closedAt) : null} />
        </>
      ),
    })),
    ...(receipts.data ?? []).map((r): Entry => ({
      key: `r-${r.id}`,
      kind: "receipt",
      at: r.createdAt,
      title: `${t("Receipt", "ደረሰኝ")} ${r.number}`,
      summary: fmtMoney(r.total),
      badge: <Badge tone={invoiceTone(r.status)}>{pick(INVOICE_STATUS, r.status, lang)}</Badge>,
      body: (
        <>
          <p className="text-ink/60">{displayName(lang, r.branch.name, r.branch.nameAm)}</p>
          <table className="w-full max-w-lg">
            <tbody>
              {r.lines.map((l) => (
                <tr key={l.id} className="border-b border-border">
                  <td className="py-1">
                    {l.quantity} × {l.description}
                  </td>
                  <td className="py-1 text-right">{fmtMoney(l.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="font-bold">
            {t("Total", "ድምር")}: {fmtMoney(r.total)} · {t("Paid", "የተከፈለ")}: {fmtMoney(r.paidAmount)} · {t("Balance", "ቀሪ")}: {fmtMoney(r.status === "VOID" ? 0 : Number(r.total) - Number(r.paidAmount))}
          </p>
        </>
      ),
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  const shown = entries.filter((e) => !kind || e.kind === kind)
  const kinds = (["visit", "appointment", "emergency", "receipt"] as const).filter((k) => (k === "receipt" ? billing : k === "appointment" ? canSchedule : clinical))
  const loading = visits.loading || receipts.loading || appts.loading || emergencies.loading
  const failed = info.error || visits.error || receipts.error || appts.error || emergencies.error || ""
  const p = info.data

  return (
    <div className="space-y-4">
      <div className="space-y-4 print:hidden">
        <PageHeader title={t("History & print", "ታሪክና ህትመት")} hint={t("Everything about one patient, newest first", "የአንድ ታካሚ ሙሉ ታሪክ፣ አዲሱ መጀመሪያ")} />
        <div className="card space-y-3 p-4">
          <PatientPicker
            key={patient?.id ?? "none"}
            onPick={(next) => {
              setPatient(next)
              setKind("")
              setOpened({})
              setMessage("")
              setError("")
            }}
          />
          {!patient && <p className="text-sm text-ink/60">{t("Search for a patient to see their history.", "ታሪካቸውን ለማየት ታካሚ ይፈልጉ")}</p>}
        </div>
      </div>

      {patient && (
        <section className="card space-y-2 p-5">
          {/* Only on paper: who issued this and when. */}
          <div className="hidden border-b border-border pb-2 print:block">
            <p className="text-lg font-bold">{p ? p.branch.name : t("Hospital", "ሆስፒታል")}</p>
            <p className="text-xs">
              {t("Patient record", "የታካሚ መዝገብ")} · {t("Printed", "የታተመበት")} {fmtDate(todayAddis())} · {displayName(lang, user.fullName, user.fullNameAm)}
            </p>
          </div>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold">{displayName(lang, patient.fullName, patient.fullNameAm)}</h2>
              <p className="text-sm text-ink/60">
                {patient.mrn}
                {p ? ` · ${pick(GENDER, p.gender, lang)} · ${t("Age", "ዕድሜ")} ${ageOf(p.dateOfBirth)}` : ""}
                {p?.phone ? ` · ${p.phone}` : ""}
                {p?.bloodGroup ? ` · ${p.bloodGroup}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" className={btnPrimary} disabled={loading || shown.length === 0} onClick={() => print("all")}>
                {kind ? t("Print this list", "ይህን ዝርዝር አትም") : t("Print full history", "ሙሉ ታሪክ አትም")}
              </button>
              {billing && (
                <>
                  <button type="button" className={btnGhost} onClick={() => void bill(`/records/bill-lab/${patient.id}`, t("Billed lab tests", "የተቆረጡ የላብ ምርመራዎች"))}>
                    {t("Bill lab tests", "የላብ ምርመራ ሂሳብ")}
                  </button>
                  <button type="button" className={btnGhost} onClick={() => void bill(`/records/bill-meds/${patient.id}`, t("Billed medicines", "የተቆረጡ መድኃኒቶች"))}>
                    {t("Bill medicines", "የመድኃኒት ሂሳብ")}
                  </button>
                </>
              )}
            </div>
          </div>
          {p?.allergies && (
            <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
              {t("Allergies", "አለርጂ")}: {p.allergies}
            </p>
          )}
        </section>
      )}

      <ErrorNote message={error || failed} />
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success print:hidden">{message}</p>}

      {patient && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden">
            {kinds.map((k) => (
              <Tile key={k} label={KIND_LABEL[k]} value={entries.filter((e) => e.kind === k).length} active={kind === k} onClick={() => setKind(kind === k ? "" : k)} />
            ))}
          </div>
          {loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
          {!loading && shown.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("Nothing recorded yet.", "እስካሁን ምንም አልተመዘገበም")}</div>}
          <div className="space-y-3">
            {shown.map((e) => {
              const full = detailed || !!opened[e.key]
              const skip = printing !== "" && printing !== "all" && printing !== e.key
              return (
                <section key={e.key} className={`card space-y-2 p-4 print:break-inside-avoid print:shadow-none ${skip ? "print:hidden" : ""}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="w-24 shrink-0 text-xs font-semibold text-ink/55">{fmtDate(e.at)}</span>
                    <div className="min-w-40 flex-1">
                      <p className="font-bold">{e.title}</p>
                      {!full && <p className="truncate text-sm text-ink/70 print:hidden">{e.summary}</p>}
                    </div>
                    {e.badge}
                    <span className="flex gap-2 print:hidden">
                      {!detailed && (
                        <button type="button" aria-expanded={full} className={btnGhost} onClick={() => setOpened({ ...opened, [e.key]: !opened[e.key] })}>
                          {full ? t("Less", "አሳንስ") : t("Details", "ዝርዝር")}
                        </button>
                      )}
                      <button type="button" className={btnGhost} onClick={() => print(e.key)}>
                        {t("Print", "አትም")}
                      </button>
                    </span>
                  </div>
                  <div className={`space-y-1 border-t border-border pt-2 text-sm ${full ? "" : "hidden print:block"}`}>{e.body}</div>
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export default function RecordsPage() {
  return (
    <AppShell>
      <Records />
    </AppShell>
  )
}
