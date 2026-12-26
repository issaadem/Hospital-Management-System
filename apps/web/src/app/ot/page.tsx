"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"
import type { PatientLite, ServiceItem } from "@/lib/types"

type Status = "SCHEDULED" | "PRE_OP" | "IN_SURGERY" | "COMPLETED" | "CANCELLED"

type SurgeryRow = {
  id: string
  theatreRoom: string
  procedureName: string
  surgeonName: string
  anesthetistName: string | null
  teamNotes: string | null
  scheduledAt: string
  status: Status
  preOpChecklist: string[]
  anesthesiaType: string | null
  anesthesiaNotes: string | null
  operativeNotes: string | null
  consumables: string | null
  completedAt: string | null
  patient: { id: string; mrn: string; fullName: string; fullNameAm?: string | null; bloodGroup?: string | null; allergies?: string | null }
  invoice: { id: string; number: string; status: string; total: string } | null
}

const CHECKLIST_ITEMS = ["Consent signed", "Fasting (NPO) verified", "Blood cross-matched", "Allergies checked", "Antibiotic prophylaxis given", "Site marked"]

function OperatingTheatre() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const canSchedule = admin || role === "DOCTOR"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const billing = admin || role === "ACCOUNTANT"

  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<"active" | "history">("active")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [form, setForm] = useState({ theatreRoom: "OR-1", procedureName: "", surgeonName: "", anesthetistName: "", teamNotes: "", scheduledAt: "" })
  const [drafts, setDrafts] = useState<Record<string, { anesthesiaType?: string; anesthesiaNotes?: string; operativeNotes?: string; consumables?: string }>>({})
  const [billPick, setBillPick] = useState<Record<string, { serviceItemId?: string; amount?: string }>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const data = useApi<{ active: SurgeryRow[]; history: SurgeryRow[] }>("/ot", tick)
  const services = useApi<ServiceItem[]>(billing ? "/services" : null)

  async function send(path: string, method: "POST" | "PATCH", body: object, after?: () => void, okMsg?: string) {
    setError("")
    setMessage("")
    try {
      const res = await api<{ number?: string }>(path, { method, body: JSON.stringify(body) })
      setMessage(okMsg ?? (res?.number ? `${t("Invoice created", "ደረሰኝ ተፈጥሯል")}: ${res.number}` : t("Saved.", "ተቀምጧል")))
      after?.()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const tone = (s: Status): "ok" | "warn" | "bad" | "info" =>
    s === "COMPLETED" ? "ok" : s === "IN_SURGERY" ? "warn" : s === "CANCELLED" ? "bad" : "info"

  const rows = tab === "active" ? (data.data?.active ?? []) : (data.data?.history ?? [])

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Operating Theatre (OT)", "የቀዶ ጥገና ክፍል")}</h1>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {canSchedule && (
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-bold">{t("Schedule surgery", "ቀዶ ጥገና መድብ")}</h2>
          {patient ? (
            <button type="button" className={btnGhost} onClick={() => setPatient(null)}>
              {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
            </button>
          ) : (
            <PatientPicker onPick={setPatient} />
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label={t("Procedure", "የቀዶ ጥገና ዓይነት")}>
              <input className={inputClass} value={form.procedureName} onChange={(e) => setForm({ ...form, procedureName: e.target.value })} placeholder="e.g. Appendectomy" />
            </Field>
            <Field label={t("Theatre room", "ክፍል")}>
              <input className={inputClass} value={form.theatreRoom} onChange={(e) => setForm({ ...form, theatreRoom: e.target.value })} />
            </Field>
            <Field label={t("Date & time", "ቀንና ሰዓት")}>
              <input type="datetime-local" className={inputClass} value={form.scheduledAt} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} />
            </Field>
            <Field label={t("Surgeon", "ቀዶ ሐኪም")}>
              <input className={inputClass} value={form.surgeonName} onChange={(e) => setForm({ ...form, surgeonName: e.target.value })} />
            </Field>
            <Field label={t("Anesthetist (optional)", "ማደንዘዣ ባለሙያ")}>
              <input className={inputClass} value={form.anesthetistName} onChange={(e) => setForm({ ...form, anesthetistName: e.target.value })} />
            </Field>
            <Field label={t("Team notes (optional)", "የቡድን ማስታወሻ")}>
              <input className={inputClass} value={form.teamNotes} onChange={(e) => setForm({ ...form, teamNotes: e.target.value })} />
            </Field>
          </div>
          <button
            type="button"
            className={btnPrimary}
            disabled={!patient || form.procedureName.trim().length < 2 || form.surgeonName.trim().length < 2 || !form.scheduledAt}
            onClick={() =>
              void send(
                "/ot",
                "POST",
                {
                  patientId: patient!.id,
                  theatreRoom: form.theatreRoom,
                  procedureName: form.procedureName,
                  surgeonName: form.surgeonName,
                  anesthetistName: form.anesthetistName || undefined,
                  teamNotes: form.teamNotes || undefined,
                  scheduledAt: new Date(form.scheduledAt).toISOString(),
                },
                () => { setPatient(null); setForm({ ...form, procedureName: "", surgeonName: "", anesthetistName: "", teamNotes: "", scheduledAt: "" }) },
                t("Surgery scheduled.", "ቀዶ ጥገና ተመድቧል"),
              )
            }
          >
            {t("Schedule", "መድብ")}
          </button>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={tab === "active" ? btnPrimary : btnGhost} onClick={() => setTab("active")}>
          {t("Scheduled & active", "የተመደቡና በሂደት ላይ")} ({data.data?.active.length ?? 0})
        </button>
        <button type="button" className={tab === "history" ? btnPrimary : btnGhost} onClick={() => setTab("history")}>
          {t("Completed / cancelled", "የተጠናቀቁ")} ({data.data?.history.length ?? 0})
        </button>
      </div>

      {rows.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No surgeries found.", "የቀዶ ጥገና መዝገብ የለም")}</div>}
      <div className="space-y-3">
        {rows.map((s) => {
          const d = drafts[s.id] ?? {}
          const pick = billPick[s.id] ?? {}
          const editable = clinical && s.status !== "CANCELLED"
          return (
            <section key={s.id} className="card space-y-3 p-5 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={tone(s.status)}>{s.status.replace("_", " ")}</Badge>
                    <Badge tone="neutral">{s.theatreRoom}</Badge>
                    <span className="text-xs text-ink/60">{fmtDateTime(s.scheduledAt)}</span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold">
                    {s.procedureName} — {displayName(lang, s.patient.fullName, s.patient.fullNameAm)} ({s.patient.mrn})
                  </h3>
                  <p className="text-xs text-ink/60">
                    {t("Surgeon", "ቀዶ ሐኪም")}: {s.surgeonName}
                    {s.anesthetistName ? ` · ${t("Anesthetist", "ማደንዘዣ")}: ${s.anesthetistName}` : ""}
                    {s.patient.bloodGroup ? ` · ${s.patient.bloodGroup}` : ""}
                  </p>
                </div>

                {s.invoice && s.invoice.status !== "VOID" ? (
                  <Badge tone={s.invoice.status === "PAID" ? "ok" : "warn"}>
                    {s.invoice.number} · {fmtMoney(s.invoice.total)} ({s.invoice.status})
                  </Badge>
                ) : (
                  billing && s.status !== "CANCELLED" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select className={`${inputClass} max-w-44`} value={pick.serviceItemId ?? ""} onChange={(e) => setBillPick({ ...billPick, [s.id]: { ...pick, serviceItemId: e.target.value } })}>
                        <option value="">{t("Service...", "አገልግሎት...")}</option>
                        {services.data?.map((sv) => <option key={sv.id} value={sv.id}>{sv.name} ({fmtMoney(sv.price)})</option>)}
                      </select>
                      {!pick.serviceItemId && (
                        <input type="number" className={`${inputClass} max-w-32`} placeholder={t("Fee (ETB)", "ዋጋ")} value={pick.amount ?? ""} onChange={(e) => setBillPick({ ...billPick, [s.id]: { ...pick, amount: e.target.value } })} />
                      )}
                      <button type="button" className={btnGhost} onClick={() => void send(`/ot/${s.id}/bill`, "POST", { serviceItemId: pick.serviceItemId || undefined, amount: !pick.serviceItemId && pick.amount ? Number(pick.amount) : undefined })}>
                        {t("Bill", "ሂሳብ ቁረጥ")}
                      </button>
                    </div>
                  )
                )}
              </div>

              {s.patient.allergies && (
                <p className="rounded-xl bg-danger-soft px-3 py-2 font-semibold text-danger">
                  {t("Allergies", "አለርጂ")}: {s.patient.allergies}
                </p>
              )}

              <div>
                <p className="mb-1.5 text-xs font-semibold text-ink/60">{t("Pre-op checklist", "ከቀዶ ጥገና በፊት ማረጋገጫ")}</p>
                <div className="flex flex-wrap gap-3">
                  {CHECKLIST_ITEMS.map((item) => {
                    const checked = s.preOpChecklist.includes(item)
                    return (
                      <label key={item} className="flex items-center gap-1.5 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!editable}
                          onChange={() => {
                            const next = checked ? s.preOpChecklist.filter((x) => x !== item) : [...s.preOpChecklist, item]
                            void send(`/ot/${s.id}`, "PATCH", { preOpChecklist: next })
                          }}
                        />
                        {item}
                      </label>
                    )
                  })}
                </div>
              </div>

              {editable ? (
                <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-2">
                  <input className={inputClass} placeholder={t("Anesthesia type (e.g. General, Spinal)", "የማደንዘዣ ዓይነት")} value={d.anesthesiaType ?? s.anesthesiaType ?? ""} onChange={(e) => setDrafts({ ...drafts, [s.id]: { ...d, anesthesiaType: e.target.value } })} />
                  <input className={inputClass} placeholder={t("Consumables used", "ጥቅም ላይ የዋሉ ቁሳቁሶች")} value={d.consumables ?? s.consumables ?? ""} onChange={(e) => setDrafts({ ...drafts, [s.id]: { ...d, consumables: e.target.value } })} />
                  <textarea rows={2} className={inputClass} placeholder={t("Anesthesia notes", "የማደንዘዣ ማስታወሻ")} value={d.anesthesiaNotes ?? s.anesthesiaNotes ?? ""} onChange={(e) => setDrafts({ ...drafts, [s.id]: { ...d, anesthesiaNotes: e.target.value } })} />
                  <textarea rows={2} className={inputClass} placeholder={t("Operative notes", "የቀዶ ጥገና ማስታወሻ")} value={d.operativeNotes ?? s.operativeNotes ?? ""} onChange={(e) => setDrafts({ ...drafts, [s.id]: { ...d, operativeNotes: e.target.value } })} />
                  <div className="flex flex-wrap gap-2 sm:col-span-2">
                    <button
                      type="button"
                      className={btnPrimary}
                      onClick={() => void send(`/ot/${s.id}`, "PATCH", d)}
                    >
                      {t("Save notes", "ማስታወሻ አስቀምጥ")}
                    </button>
                    {s.status === "SCHEDULED" && (
                      <button type="button" className={btnGhost} onClick={() => void send(`/ot/${s.id}`, "PATCH", { status: "PRE_OP" })}>{t("Move to Pre-op", "ቅድመ ቀዶ ጥገና")}</button>
                    )}
                    {(s.status === "SCHEDULED" || s.status === "PRE_OP") && (
                      <button type="button" className={btnGhost} onClick={() => void send(`/ot/${s.id}`, "PATCH", { status: "IN_SURGERY" })}>{t("Start surgery", "ቀዶ ጥገና ጀምር")}</button>
                    )}
                    {canSchedule && s.status !== "COMPLETED" && (
                      <>
                        <button type="button" className={btnPrimary} onClick={() => void send(`/ot/${s.id}`, "PATCH", { ...d, status: "COMPLETED" })}>{t("Complete", "አጠናቅ")}</button>
                        <button type="button" className={btnDanger} onClick={() => void send(`/ot/${s.id}`, "PATCH", { status: "CANCELLED" })}>{t("Cancel", "ሰርዝ")}</button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                (s.anesthesiaNotes || s.operativeNotes || s.consumables) && (
                  <div className="space-y-1 rounded-xl bg-tile p-3">
                    {s.anesthesiaType && <p><strong>{t("Anesthesia", "ማደንዘዣ")}:</strong> {s.anesthesiaType}</p>}
                    {s.anesthesiaNotes && <p>{s.anesthesiaNotes}</p>}
                    {s.operativeNotes && <p><strong>{t("Operative notes", "ማስታወሻ")}:</strong> {s.operativeNotes}</p>}
                    {s.consumables && <p><strong>{t("Consumables", "ቁሳቁሶች")}:</strong> {s.consumables}</p>}
                  </div>
                )
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function OtPage() {
  return (
    <AppShell>
      <OperatingTheatre />
    </AppShell>
  )
}
