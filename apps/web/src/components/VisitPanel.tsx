"use client"
import { useState } from "react"
import { useUser } from "@/components/AppShell"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { GENDER, pick } from "@/lib/labels"
import { ageOf, displayName, fmtDate } from "@/lib/format"
import type { VisitData } from "@/lib/types"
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
] as const
const NOTES = [
  ["history", "History of the illness", "የህመም ታሪክ"],
  ["examination", "Examination findings", "የአካል ምርመራ ውጤት"],
  ["plan", "Treatment plan", "የህክምና እቅድ"],
] as const
const TEXT_KEYS = ["history", "examination", "diagnosis", "icdCode", "plan"]
const ALL_KEYS = ["chiefComplaint", ...VITALS.map((v) => v[0]), ...TEXT_KEYS]
type F = Record<string, string>

function initial(v: VisitData): F {
  const rec = v as unknown as Record<string, unknown>
  const out: F = {}
  for (const k of ALL_KEYS) out[k] = rec[k] === null || rec[k] === undefined ? "" : String(rec[k])
  out.followUpDate = v.followUpDate ? v.followUpDate.slice(0, 10) : ""
  return out
}

function VisitForm({ visit, reload, onChanged }: { visit: VisitData; reload: () => void; onChanged?: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const [f, setF] = useState<F>(() => initial(visit))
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
      onChanged?.()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong.", "ችግር ተፈጥሯል"))
    } finally {
      setBusy(false)
    }
  }

  function body() {
    const b: Record<string, unknown> = { chiefComplaint: f.chiefComplaint.trim() || undefined }
    for (const [k] of VITALS) b[k] = f[k].trim() === "" ? undefined : Number(f[k])
    if (canNotes) {
      for (const k of TEXT_KEYS) b[k] = f[k]
      b.followUpDate = f.followUpDate || undefined
    }
    return b
  }

  const save = () => run(() => api(`/visits/${visit.id}`, { method: "PATCH", body: JSON.stringify(body()) }), t("Saved.", "ተቀምጧል"))

  function closeVisit() {
    if (!window.confirm(t("Close this visit? It cannot be edited afterwards.", "ይህ ጉብኝት ይዘጋ? ከዚያ በኋላ ማስተካከል አይቻልም"))) return
    void run(async () => {
      await api(`/visits/${visit.id}`, { method: "PATCH", body: JSON.stringify(body()) })
      await api(`/visits/${visit.id}/close`, { method: "POST" })
    })
  }

  const p = visit.patient
  const rxReady = rx.drugName.trim() && rx.dosage.trim() && rx.frequency.trim() && rx.duration.trim()

  return (
    <div className="space-y-4">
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
        {NOTES.slice(0, 2).map(([key, en, am]) => (
          <Field key={key} label={lang === "am" ? am : en}>
            <textarea value={f[key]} onChange={(e) => set(key, e.target.value)} disabled={!canNotes} rows={3} className={inputClass} maxLength={2000} />
          </Field>
        ))}
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <Field label={t("Diagnosis", "ምርመራ ውጤት")}>
            <input value={f.diagnosis} onChange={(e) => set("diagnosis", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={1000} />
          </Field>
          <Field label={t("ICD code", "የበሽታ ኮድ")}>
            <input value={f.icdCode} onChange={(e) => set("icdCode", e.target.value)} disabled={!canNotes} className={inputClass} maxLength={20} />
          </Field>
        </div>
        <Field label={lang === "am" ? NOTES[2][2] : NOTES[2][1]}>
          <textarea value={f.plan} onChange={(e) => set("plan", e.target.value)} disabled={!canNotes} rows={3} className={inputClass} maxLength={2000} />
        </Field>
        <Field label={t("Follow-up date", "ተከታታይ ቀጠሮ")}>
          <input type="date" value={f.followUpDate} onChange={(e) => set("followUpDate", e.target.value)} disabled={!canNotes} className={inputClass} />
        </Field>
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

      <ErrorNote message={error} />
      {note && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{note}</p>}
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
  )
}

export default function VisitPanel({ visitId, onClose, onChanged }: { visitId: string; onClose: () => void; onChanged?: () => void }) {
  const { t } = useLang()
  const [tick, setTick] = useState(0)
  const { data: visit, error, loading } = useApi<VisitData>(`/visits/${visitId}`, tick)

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-5 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{t("OPD consultation", "የተመላላሽ ህክምና ምርመራ")}</h1>
          <button type="button" onClick={onClose} className={btnGhost}>
            {t("Close window", "መስኮቱን ዝጋ")}
          </button>
        </div>
        {loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
        {error && <ErrorNote message={error} />}
        {visit && <VisitForm key={`${visit.id}-${tick}`} visit={visit} reload={() => setTick((n) => n + 1)} onChanged={onChanged} />}
      </div>
    </div>
  )
}