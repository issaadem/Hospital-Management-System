"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"
import type { PatientLite, ServiceItem } from "@/lib/types"

type Modality = "XRAY" | "CT" | "MRI" | "ULTRASOUND" | "MAMMOGRAPHY" | "FLUOROSCOPY"
type Status = "ORDERED" | "IN_PROGRESS" | "REPORTED" | "CANCELLED"

type OrderRow = {
  id: string
  modality: Modality
  bodyPart: string
  clinicalNotes: string | null
  status: Status
  report: string | null
  reportedBy: string | null
  reportedAt: string | null
  createdAt: string
  patient: { id: string; mrn: string; fullName: string; fullNameAm?: string | null }
  invoice: { id: string; number: string; status: string; total: string } | null
}

type RadiologyResp = {
  orders: OrderRow[]
  counts: { ORDERED: number; IN_PROGRESS: number; REPORTED: number }
}

const MODALITIES: Modality[] = ["XRAY", "ULTRASOUND", "CT", "MRI", "MAMMOGRAPHY", "FLUOROSCOPY"]

function Radiology() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const canOrder = admin || role === "DOCTOR"
  const canWork = admin || role === "DOCTOR" || role === "LAB_TECHNICIAN"
  const billing = admin || role === "RECEPTIONIST" || role === "ACCOUNTANT"
  const canCustomPrice = admin || role === "ACCOUNTANT"

  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<"" | Status>("")
  const [modalityFilter, setModalityFilter] = useState<"" | Modality>("")
  const [search, setSearch] = useState("")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [modality, setModality] = useState<Modality>("XRAY")
  const [bodyPart, setBodyPart] = useState("")
  const [clinicalNotes, setClinicalNotes] = useState("")
  const [reports, setReports] = useState<Record<string, string>>({})
  const [billPick, setBillPick] = useState<Record<string, { serviceItemId?: string; amount?: string }>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const data = useApi<RadiologyResp>(`/radiology${filter || modalityFilter ? `?${new URLSearchParams({ ...(filter ? { status: filter } : {}), ...(modalityFilter ? { modality: modalityFilter } : {}) }).toString()}` : ""}`, tick)
  const services = useApi<ServiceItem[]>(billing ? "/services" : null)
  const q = search.trim().toLowerCase()
  const filteredOrders = (data.data?.orders ?? []).filter((o) =>
    !q ||
    o.bodyPart.toLowerCase().includes(q) ||
    o.patient.fullName.toLowerCase().includes(q) ||
    (o.patient.fullNameAm?.toLowerCase().includes(q) ?? false) ||
    o.patient.mrn.toLowerCase().includes(q),
  )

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

  const statusTone = (s: Status): "ok" | "warn" | "bad" | "info" =>
    s === "REPORTED" ? "ok" : s === "IN_PROGRESS" ? "info" : s === "CANCELLED" ? "bad" : "warn"

  const statusLabel = (s: Status) =>
    s === "ORDERED"
      ? t("Ordered", "ታዟል")
      : s === "IN_PROGRESS"
        ? t("In progress", "በሂደት ላይ")
        : s === "REPORTED"
          ? t("Reported", "ውጤት ወጥቷል")
          : t("Cancelled", "ተሰርዟል")

  const c = data.data?.counts

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("Radiology / Imaging", "ራዲዮሎጂ / ምስል ምርመራ")}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="warn">{t("Ordered", "ታዟል")}: {c?.ORDERED ?? 0}</Badge>
          <Badge tone="info">{t("In progress", "በሂደት ላይ")}: {c?.IN_PROGRESS ?? 0}</Badge>
          <Badge tone="ok">{t("Reported", "ውጤት ወጥቷል")}: {c?.REPORTED ?? 0}</Badge>
        </div>
      </div>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {canOrder && (
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-bold">{t("Order imaging study", "የምስል ምርመራ እዘዝ")}</h2>
          {patient ? (
            <button type="button" className={btnGhost} onClick={() => setPatient(null)}>
              {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
            </button>
          ) : (
            <PatientPicker onPick={setPatient} />
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("Modality", "ዓይነት")}>
              <select className={inputClass} value={modality} onChange={(e) => setModality(e.target.value as Modality)}>
                {MODALITIES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label={t("Body part / view", "የሰውነት ክፍል")}>
              <input className={inputClass} placeholder="e.g. Chest PA, Abdomen" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} />
            </Field>
            <Field label={t("Clinical indication (optional)", "የክሊኒክ ማስታወሻ (አማራጭ)")}>
              <input className={inputClass} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} />
            </Field>
            <div className="flex items-end">
              <button
                type="button"
                className={`${btnPrimary} w-full`}
                disabled={!patient || bodyPart.trim().length < 2}
                onClick={() =>
                  void send(
                    "/radiology",
                    "POST",
                    { patientId: patient!.id, modality, bodyPart, clinicalNotes: clinicalNotes || undefined },
                    () => { setPatient(null); setBodyPart(""); setClinicalNotes("") },
                    t("Imaging order created.", "የምስል ምርመራ ታዟል"),
                  )
                }
              >
                {t("Create order", "እዘዝ")}
              </button>
            </div>
          </div>
        </section>
      )}

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search patient, MRN or body part...", "በስም፣ MRN ወይም የሰውነት ክፍል ፈልግ...")} countLabel={`${filteredOrders.length}`}>
        <select className={`${inputClass} w-auto`} value={modalityFilter} onChange={(e) => setModalityFilter(e.target.value as "" | Modality)}>
          <option value="">{t("All modalities", "ሁሉም ዓይነቶች")}</option>
          {MODALITIES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select className={`${inputClass} w-auto`} value={filter} onChange={(e) => setFilter(e.target.value as "" | Status)}>
          <option value="">{t("All statuses", "ሁሉም ሁኔታዎች")}</option>
          <option value="ORDERED">{t("Ordered", "ታዟል")}</option>
          <option value="IN_PROGRESS">{t("In progress", "በሂደት ላይ")}</option>
          <option value="REPORTED">{t("Reported", "ውጤት ወጥቷል")}</option>
          <option value="CANCELLED">{t("Cancelled", "ተሰርዟል")}</option>
        </select>
      </SearchBar>

      {filteredOrders.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No radiology orders match.", "የራዲዮሎጂ ትዕዛዝ የለም")}</div>}
      <div className="space-y-3">
        {filteredOrders.map((o) => {
          const pick = billPick[o.id] ?? {}
          return (
            <section key={o.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{o.modality}</Badge>
                    <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                  </div>
                  <h3 className="mt-1.5 font-bold">
                    {o.bodyPart} — {displayName(lang, o.patient.fullName, o.patient.fullNameAm)} ({o.patient.mrn})
                  </h3>
                  <p className="text-xs text-ink/60">
                    {t("Ordered", "የታዘዘበት")}: {fmtDateTime(o.createdAt)}
                    {o.reportedAt ? ` · ${t("Reported", "ውጤት")}: ${fmtDateTime(o.reportedAt)} (${o.reportedBy ?? "-"})` : ""}
                  </p>
                </div>

                {o.invoice && o.invoice.status !== "VOID" ? (
                  <Badge tone={o.invoice.status === "PAID" ? "ok" : "warn"}>
                    {o.invoice.number} · {fmtMoney(o.invoice.total)} ({o.invoice.status})
                  </Badge>
                ) : (
                  billing && o.status !== "CANCELLED" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className={`${inputClass} max-w-48`}
                        value={pick.serviceItemId ?? ""}
                        onChange={(e) => setBillPick({ ...billPick, [o.id]: { ...pick, serviceItemId: e.target.value } })}
                      >
                        <option value="">{t("Service item...", "አገልግሎት...")}</option>
                        {services.data?.map((s) => (
                          <option key={s.id} value={s.id}>{s.name} ({fmtMoney(s.price)})</option>
                        ))}
                      </select>
                      {canCustomPrice && !pick.serviceItemId && (
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          className={`${inputClass} max-w-32`}
                          placeholder={t("Fee (ETB)", "ዋጋ")}
                          value={pick.amount ?? ""}
                          onChange={(e) => setBillPick({ ...billPick, [o.id]: { ...pick, amount: e.target.value } })}
                        />
                      )}
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() =>
                          void send(`/radiology/${o.id}/bill`, "POST", {
                            serviceItemId: pick.serviceItemId || undefined,
                            amount: !pick.serviceItemId && pick.amount ? Number(pick.amount) : undefined,
                          })
                        }
                      >
                        {t("Bill", "ሂሳብ ቁረጥ")}
                      </button>
                    </div>
                  )
                )}
              </div>

              {o.clinicalNotes && <p className="text-sm text-ink/70"><strong>{t("Indication", "ምክንያት")}:</strong> {o.clinicalNotes}</p>}
              {o.report && <p className="rounded-xl bg-tile px-4 py-3 text-sm whitespace-pre-wrap">{o.report}</p>}

              {canWork && (o.status === "ORDERED" || o.status === "IN_PROGRESS") && (
                <div className="space-y-2 border-t border-border pt-3">
                  <textarea
                    rows={2}
                    className={inputClass}
                    placeholder={t("Radiologist findings & impression...", "የምርመራ ውጤት እና ማጠቃለያ...")}
                    value={reports[o.id] ?? ""}
                    onChange={(e) => setReports({ ...reports, [o.id]: e.target.value })}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={(reports[o.id]?.trim().length ?? 0) < 3}
                      onClick={() => void send(`/radiology/${o.id}/report`, "POST", { report: reports[o.id] }, () => setReports((p) => ({ ...p, [o.id]: "" })))}
                    >
                      {t("Submit report", "ውጤት አስገባ")}
                    </button>
                    {o.status === "ORDERED" && (
                      <button type="button" className={btnGhost} onClick={() => void send(`/radiology/${o.id}/status`, "PATCH", { status: "IN_PROGRESS" })}>
                        {t("Start scan", "ምርመራ ጀምር")}
                      </button>
                    )}
                    <button type="button" className={btnDanger} onClick={() => void send(`/radiology/${o.id}/status`, "PATCH", { status: "CANCELLED" })}>
                      {t("Cancel", "ሰርዝ")}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function RadiologyPage() {
  return (
    <AppShell>
      <Radiology />
    </AppShell>
  )
}
