"use client"
import { useState } from "react"
import { useUser } from "@/components/AppShell"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { GENDER, pick, VISIT_TYPE } from "@/lib/labels"
import { ageOf, displayName, fmtDate, fmtDateTime } from "@/lib/format"
import type { PatientDetailData, VisitData } from "@/lib/types"
import { btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"

const VITALS = [
  ["temperatureC", "Temperature", "ሙቀት", "C"],
  ["pulse", "Pulse", "የልብ ምት", "/min"],
  ["systolic", "BP high", "የደም ግፊት ከፍተኛ", "mmHg"],
  ["diastolic", "BP low", "የደም ግፊት ዝቅተኛ", "mmHg"],
  ["respiratoryRate", "Breathing", "መተንፈስ", "/min"],
  ["spo2", "Oxygen", "ኦክስጅን", "%"],
  ["weightKg", "Weight", "ክብደት", "kg"],
  ["heightCm", "Height", "ቁመት", "cm"],
  ["painScore", "Pain", "ህመም መጠን", "0-10"],
  ["bloodSugar", "Blood sugar", "የደም ስኳር", "mg/dL"],
] as const
const TEXT_KEYS = ["history", "reviewOfSystems", "examination", "diagnosis", "secondaryDiagnosis", "icdCode", "proceduresDone", "plan", "patientAdvice", "referredTo", "referralReason"]
const ALL_KEYS = ["chiefComplaint", "visitType", "symptomDuration", ...VITALS.map((v) => v[0]), ...TEXT_KEYS]
type F = Record<string, string>

function initial(v: VisitData): F {
  const rec = v as unknown as Record<string, unknown>
  const out: F = {}
  for (const k of ALL_KEYS) out[k] = rec[k] === null || rec[k] === undefined ? "" : String(rec[k])
  out.followUpDate = v.followUpDate ? v.followUpDate.slice(0, 10) : ""
  return out
}

function VisitForm({ visit, reload, onBack }: { visit: VisitData; reload: () => void; onBack: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const [f, setF] = useState<F>(() => initial(visit))
  const [saved, setSaved] = useState(() => JSON.stringify(initial(visit)))
  const record = useApi<PatientDetailData>(`/patients/${visit.patient.id}`)
  const previous = (record.data?.visits ?? []).filter((item) => item.id !== visit.id)
  const [rx, setRx] = useState({ drugName: "", dosage: "", frequency: "", duration: "", instructions: "" })
  const [error, setError] = useState("")
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  const open = visit.status === "OPEN"
  const isDoctor = user.role === "DOCTOR"
  const canVitals = open && (isDoctor || user.role === "NURSE")
  const canNotes = open && isDoctor
  const set = (key: string, value: string) => setF((prev) => ({ ...prev, [key]: value }))

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true)
    setError("")
    setNote("")
    try {
      await action()
      if (success) setNote(success)
      reload()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong.", "ችግር ተፈጥሯል"))
    } finally {
      setBusy(false)
    }
  }

  function body() {
    const b: Record<string, unknown> = { chiefComplaint: f.chiefComplaint.trim() || undefined }
    b.symptomDuration = f.symptomDuration
    b.visitType = f.visitType || undefined
    for (const [k] of VITALS) b[k] = f[k].trim() === "" ? undefined : Number(f[k])
    if (canNotes) {
      for (const k of TEXT_KEYS) b[k] = f[k]
      b.followUpDate = f.followUpDate || undefined
    }
    return b
  }

  const save = () =>
    run(async () => {
      await api(`/visits/${visit.id}`, { method: "PATCH", body: JSON.stringify(body()) })
      setSaved(JSON.stringify(f))
    }, t("Saved.", "ተቀምጧል"))

  function back() {
    if (JSON.stringify(f) !== saved && !window.confirm(t("Leave without saving your changes?", "ለውጦቹን ሳያስቀምጡ ይውጡ?"))) return
    onBack()
  }

  function closeVisit() {
    if (!window.confirm(t("Close this visit? It cannot be edited afterwards.", "ይህ ጉብኝት ይዘጋ? ከዚያ በኋላ ማስተካከል አይቻልም"))) return
    void run(async () => {
      await api(`/visits/${visit.id}`, { method: "PATCH", body: JSON.stringify(body()) })
      await api(`/visits/${visit.id}/close`, { method: "POST" })
      setSaved(JSON.stringify(f))
    })
  }

  const p = visit.patient
  const rxReady = rx.drugName.trim() && rx.dosage.trim() && rx.frequency.trim() && rx.duration.trim()

  const text = (key: string, label: string, rows = 3, max = 2000) => (
    <Field label={label}>
      <textarea value={f[key]} onChange={(e) => set(key, e.target.value)} disabled={!canNotes} rows={rows} className={inputClass} maxLength={max} />
    </Field>
  )

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={back} className={btnPrimary}>
            ← {t("Back", "ተመለስ")}
          </button>
          <h1 className="text-lg font-bold">{t("OPD consultation", "የተመላላሽ ህክምና ምርመራ")}</h1>
        </div>
        {(canVitals || canNotes) && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void save()} className={btnPrimary}>
              {t("Save", "አስቀምጥ")}
            </button>
            {canNotes && (
              <button type="button" disabled={busy} onClick={closeVisit} className={btnDanger}>
                {t("Close visit", "ጉብኝቱን ዝጋ")}
              </button>
            )}
          </div>
        )}
      </div>

      <ErrorNote message={error} />
      {note && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{note}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <div className="min-w-0 space-y-4">
      <div className="card space-y-2 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">{displayName(lang, p.fullName, p.fullNameAm)}</h2>
            <p className="text-sm text-ink/60">
              {p.mrn} - {pick(GENDER, p.gender, lang)} - {t("Age", "ዕድሜ")} {ageOf(p.dateOfBirth)} - {fmtDate(p.dateOfBirth)}
              {p.bloodGroup ? ` - ${p.bloodGroup}` : ""}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${open ? "bg-tile text-primary" : "bg-success-soft text-success"}`}>{open ? t("Open", "ክፍት") : t("Closed", "ተዘግቷል")}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-ink/60">{t("Doctor", "ሐኪም")}</dt>
            <dd className="font-medium">
              {displayName(lang, visit.doctor.user.fullName, visit.doctor.user.fullNameAm)}
              <span className="block text-xs text-ink/60">{visit.doctor.specialty}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink/60">{t("Started", "የተጀመረ")}</dt>
            <dd className="font-medium">{fmtDateTime(visit.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink/60">{t("Closed", "የተዘጋ")}</dt>
            <dd className="font-medium">{visit.closedAt ? fmtDateTime(visit.closedAt) : "-"}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink/60">{t("BMI", "ቢኤምአይ")}</dt>
            <dd className="font-medium">{visit.weightKg && visit.heightCm ? (visit.weightKg / (visit.heightCm / 100) ** 2).toFixed(1) : "-"}</dd>
          </div>
        </dl>
        {p.allergies && (
          <p className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger">
            {t("Allergies", "አለርጂ")}: {p.allergies}
          </p>
        )}
      </div>

      <div className="card space-y-3 p-5">
        <h3 className="font-bold">{t("Complaint and vitals", "ቅሬታና የሰውነት ምልክቶች")}</h3>
        <Field label={t("Reason for the visit", "የመጡበት ምክንያት")}>
          <input value={f.chiefComplaint} onChange={(e) => set("chiefComplaint", e.target.value)} disabled={!canVitals} className={inputClass} maxLength={500} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Visit type", "የጉብኝት ዓይነት")}>
            <select value={f.visitType} onChange={(e) => set("visitType", e.target.value)} disabled={!canVitals} className={inputClass}>
              <option value="">{t("Not recorded", "አልተመዘገበም")}</option>
              {Object.keys(VISIT_TYPE).map((key) => (
                <option key={key} value={key}>
                  {pick(VISIT_TYPE, key, lang)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("How long has it been going on?", "ከጀመረ ምን ያህል ጊዜ ሆነ?")}>
            <input value={f.symptomDuration} onChange={(e) => set("symptomDuration", e.target.value)} disabled={!canVitals} className={inputClass} maxLength={120} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {VITALS.map(([key, en, am, unit]) => (
            <Field key={key} label={`${lang === "am" ? am : en} (${unit})`}>
              <input type="number" step="any" value={f[key]} onChange={(e) => set(key, e.target.value)} disabled={!canVitals} className={inputClass} />
            </Field>
          ))}
        </div>
      </div>

      <div className="card space-y-3 p-5">
        <h3 className="font-bold">{t("Consultation", "ምርመራ")}</h3>
        {text("history", t("History of the illness", "የህመም ታሪክ"))}
        {text("reviewOfSystems", t("Review of other symptoms", "ሌሎች ምልክቶች"), 2)}
        {text("examination", t("Examination findings", "የአካል ምርመራ ውጤት"))}
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <Field label={t("Diagnosis", "ምርመራ ውጤት")}>
            <input value={f.diagnosis} onChange={(e) => set("diagnosis", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={1000} />
          </Field>
          <Field label={t("ICD code", "የበሽታ ኮድ")}>
            <input value={f.icdCode} onChange={(e) => set("icdCode", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={20} />
          </Field>
        </div>
        {text("secondaryDiagnosis", t("Other diagnoses", "ተጨማሪ ምርመራ ውጤት"), 2, 1000)}
        {text("proceduresDone", t("Procedures done", "የተሰሩ ህክምናዎች"), 2, 1000)}
        {text("plan", t("Treatment plan", "የህክምና እቅድ"))}
        {text("patientAdvice", t("Advice to patient", "ለታካሚው ምክር"), 2)}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("Referred to", "የተላከበት")}>
            <input value={f.referredTo} onChange={(e) => set("referredTo", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={200} />
          </Field>
          <Field label={t("Referral reason", "የመላኪያ ምክንያት")}>
            <input value={f.referralReason} onChange={(e) => set("referralReason", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={1000} />
          </Field>
        </div>
        <Field label={t("Follow-up date", "ተከታታይ ቀጠሮ")}>
          <input type="date" value={f.followUpDate} onChange={(e) => set("followUpDate", e.target.value)} disabled={!canNotes} className={inputClass} />
        </Field>
      </div>

      <div className="card space-y-3 p-5">
        <h3 className="font-bold">{t("Lab tests", "የላቦራቶሪ ምርመራዎች")}</h3>
        {visit.labOrders.length === 0 && <p className="text-sm text-ink/60">{t("No lab tests ordered.", "የታዘዘ ምርመራ የለም")}</p>}
        {visit.labOrders.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2 text-sm">
            <strong>{o.testName}</strong>
            <span>{o.result ?? t("Waiting for result", "ውጤት በመጠበቅ ላይ")}</span>
          </div>
        ))}
      </div>

      <div className="card space-y-3 p-5">
        <h3 className="font-bold">{t("Prescription", "የመድሃኒት ትዕዛዝ")}</h3>
        {visit.prescriptions.length === 0 && <p className="text-sm text-ink/60">{t("No medicines yet.", "እስካሁን መድሃኒት የለም")}</p>}
        {visit.prescriptions.map((r) => (
          <div key={r.id} className="flex items-start justify-between gap-3 rounded-xl bg-tile px-3 py-2 text-sm">
            <span>
              <strong>{r.drugName}</strong> - {r.dosage}, {r.frequency}, {r.duration}
              {r.instructions ? ` (${r.instructions})` : ""}
            </span>
            {canNotes && (
              <button type="button" onClick={() => void run(() => api(`/visits/${visit.id}/prescriptions/${r.id}`, { method: "DELETE" }))} className="shrink-0 text-xs font-semibold text-danger hover:underline">
                {t("Remove", "አስወግድ")}
              </button>
            )}
          </div>
        ))}
        {canNotes && (
          <div className="grid gap-2 sm:grid-cols-2">
            <input value={rx.drugName} onChange={(e) => setRx({ ...rx, drugName: e.target.value })} placeholder={t("Medicine", "መድሃኒት")} className={inputClass} />
            <input value={rx.dosage} onChange={(e) => setRx({ ...rx, dosage: e.target.value })} placeholder={t("Dose, e.g. 1 tablet", "መጠን ለምሳሌ 1 ኪኒን")} className={inputClass} />
            <input value={rx.frequency} onChange={(e) => setRx({ ...rx, frequency: e.target.value })} placeholder={t("How often", "በቀን ስንት ጊዜ")} className={inputClass} />
            <input value={rx.duration} onChange={(e) => setRx({ ...rx, duration: e.target.value })} placeholder={t("For how long", "ለምን ያህል ቀን")} className={inputClass} />
            <input value={rx.instructions} onChange={(e) => setRx({ ...rx, instructions: e.target.value })} placeholder={t("Instructions (optional)", "መመሪያ (አማራጭ)")} className={`${inputClass} sm:col-span-2`} />
            <button
              type="button"
              disabled={busy || !rxReady}
              onClick={() =>
                void run(async () => {
                  await api(`/visits/${visit.id}/prescriptions`, { method: "POST", body: JSON.stringify(rx) })
                  setRx({ drugName: "", dosage: "", frequency: "", duration: "", instructions: "" })
                })
              }
              className={`${btnGhost} sm:col-span-2`}
            >
              {t("Add medicine", "መድሃኒት ጨምር")}
            </button>
          </div>
        )}
      </div>

        </div>

        <aside className="space-y-4">
          <section className="card space-y-3 p-5">
            <h3 className="font-bold">{t("Patient background", "የታካሚ የጤና ዳራ")}</h3>
            {(
              [
                [t("Chronic conditions", "ስር የሰደዱ በሽታዎች"), p.chronicConditions],
                [t("Current medications", "አሁን የሚወስዳቸው መድሃኒቶች"), p.currentMedications],
                [t("Past surgeries", "የቀድሞ ቀዶ ጥገናዎች"), p.pastSurgeries],
                [t("Family history", "የቤተሰብ የጤና ታሪክ"), p.familyHistory],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="text-sm">
                <p className="text-xs text-ink/60">{label}</p>
                <p className="font-medium">{value || "-"}</p>
              </div>
            ))}
          </section>
          <section className="card space-y-3 p-5">
            <h3 className="font-bold">{t("Previous visits", "ቀደምት ጉብኝቶች")}</h3>
            {record.loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
            {record.data && previous.length === 0 && <p className="text-sm text-ink/60">{t("No other visits.", "ሌላ ጉብኝት የለም")}</p>}
            {previous.slice(0, 5).map((item) => (
              <div key={item.id} className="rounded-xl bg-tile px-3 py-2 text-sm">
                <p className="text-xs text-ink/60">{fmtDate(item.createdAt)}</p>
                <p className="font-semibold">{item.diagnosis || item.chiefComplaint}</p>
                {item.systolic !== null && item.diastolic !== null && <p className="text-xs">BP {item.systolic}/{item.diastolic}</p>}
                {item.prescriptions.length > 0 && <p className="text-xs">{item.prescriptions.map((r) => r.drugName).join(", ")}</p>}
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  )
}

export default function VisitPanel({ visitId, onClose }: { visitId: string; onClose: () => void }) {
  const { t } = useLang()
  const [tick, setTick] = useState(0)
  const [visit, setVisit] = useState<VisitData | null>(null)
  const { data, error } = useApi<VisitData>(`/visits/${visitId}`, tick)

  if (data && data !== visit) setVisit(data)

  if (visit) return <VisitForm key={visit.id} visit={visit} reload={() => setTick((n) => n + 1)} onBack={onClose} />

  return (
    <div className="space-y-4">
      <button type="button" onClick={onClose} className={btnPrimary}>
        ← {t("Back", "ተመለስ")}
      </button>
      {error ? <ErrorNote message={error} /> : <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
    </div>
  )
}
