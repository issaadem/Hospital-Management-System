"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDate, fmtMoney, todayAddis } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"
import type { PatientLite, ServiceItem } from "@/lib/types"

type MaternityRow = {
  id: string
  gravida: number
  para: number
  edd: string | null
  status: "ANC" | "DELIVERED" | "POSTNATAL"
  ancVisits: string[]
  deliveryDate: string | null
  deliveryType: "SVD" | "CESAREAN" | "ASSISTED" | null
  outcome: string | null
  newbornName: string | null
  newbornGender: string | null
  birthWeightKg: number | null
  apgarScore: string | null
  immunizations: string[]
  notes: string | null
  patient: { id: string; mrn: string; fullName: string; fullNameAm?: string | null; bloodGroup?: string | null }
  invoice: { id: string; number: string; status: string; total: string } | null
}

function Maternity() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const billing = admin || role === "ACCOUNTANT"

  const [tick, setTick] = useState(0)
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [form, setForm] = useState({ gravida: "1", para: "0", edd: "", notes: "" })
  const [ancDraft, setAncDraft] = useState<Record<string, string>>({})
  const [immDraft, setImmDraft] = useState<Record<string, string>>({})
  const [delivOpen, setDelivOpen] = useState<string | null>(null)
  const [delivForm, setDelivForm] = useState({ deliveryType: "SVD", outcome: "Live birth, mother and baby stable", newbornName: "", newbornGender: "FEMALE", birthWeightKg: "3.1", apgarScore: "9/10" })
  const [billPick, setBillPick] = useState<Record<string, { serviceItemId?: string; amount?: string }>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const data = useApi<{ cases: MaternityRow[] }>("/maternity", tick)
  const services = useApi<ServiceItem[]>(billing ? "/services" : null)

  async function send(path: string, body: object, after?: () => void, okMsg?: string) {
    setError("")
    setMessage("")
    try {
      const res = await api<{ number?: string }>(path, { method: "POST", body: JSON.stringify(body) })
      setMessage(okMsg ?? (res?.number ? `${t("Invoice created", "ደረሰኝ ተፈጥሯል")}: ${res.number}` : t("Saved.", "ተቀምጧል")))
      after?.()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Maternity & newborn care", "የእናቶችና አራስ ህክምና")}</h1>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {clinical && (
        <section className="card space-y-3 p-5">
          <h2 className="text-lg font-bold">{t("Open antenatal record", "የቅድመ ወሊድ መዝገብ ክፈት")}</h2>
          {patient ? (
            <button type="button" className={btnGhost} onClick={() => setPatient(null)}>
              {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
            </button>
          ) : (
            <PatientPicker onPick={setPatient} />
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Gravida (G)">
              <input type="number" min="1" className={inputClass} value={form.gravida} onChange={(e) => setForm({ ...form, gravida: e.target.value })} />
            </Field>
            <Field label="Para (P)">
              <input type="number" min="0" className={inputClass} value={form.para} onChange={(e) => setForm({ ...form, para: e.target.value })} />
            </Field>
            <Field label={t("Expected due date (EDD)", "የወሊድ ግምት ቀን")}>
              <input type="date" className={inputClass} value={form.edd} onChange={(e) => setForm({ ...form, edd: e.target.value })} />
            </Field>
            <Field label={t("Notes (optional)", "ማስታወሻ")}>
              <input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
          </div>
          <button
            type="button"
            className={btnPrimary}
            disabled={!patient}
            onClick={() =>
              void send(
                "/maternity",
                { patientId: patient!.id, gravida: Number(form.gravida || 1), para: Number(form.para || 0), edd: form.edd || undefined, notes: form.notes || undefined },
                () => { setPatient(null); setForm({ gravida: "1", para: "0", edd: "", notes: "" }) },
                t("Maternity record opened.", "የእናቶች መዝገብ ተከፍቷል"),
              )
            }
          >
            {t("Register case", "መዝግብ")}
          </button>
        </section>
      )}

      {data.data?.cases.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No maternity cases yet.", "እስካሁን መዝገብ የለም")}</div>}
      <div className="space-y-3">
        {data.data?.cases.map((c) => {
          const pick = billPick[c.id] ?? {}
          return (
            <section key={c.id} className="card space-y-3 p-5 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={c.status === "ANC" ? "info" : "ok"}>{c.status}</Badge>
                    <Badge tone="neutral">G{c.gravida}P{c.para}</Badge>
                    {c.edd && <span className="text-xs text-ink/60">EDD: {c.edd}</span>}
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold">
                    {displayName(lang, c.patient.fullName, c.patient.fullNameAm)} ({c.patient.mrn})
                    {c.patient.bloodGroup ? ` · ${c.patient.bloodGroup}` : ""}
                  </h3>
                </div>

                {c.invoice && c.invoice.status !== "VOID" ? (
                  <Badge tone={c.invoice.status === "PAID" ? "ok" : "warn"}>
                    {c.invoice.number} · {fmtMoney(c.invoice.total)} ({c.invoice.status})
                  </Badge>
                ) : (
                  billing && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select className={`${inputClass} max-w-44`} value={pick.serviceItemId ?? ""} onChange={(e) => setBillPick({ ...billPick, [c.id]: { ...pick, serviceItemId: e.target.value } })}>
                        <option value="">{t("Service...", "አገልግሎት...")}</option>
                        {services.data?.map((sv) => <option key={sv.id} value={sv.id}>{sv.name} ({fmtMoney(sv.price)})</option>)}
                      </select>
                      {!pick.serviceItemId && (
                        <input type="number" className={`${inputClass} max-w-32`} placeholder={t("Fee (ETB)", "ዋጋ")} value={pick.amount ?? ""} onChange={(e) => setBillPick({ ...billPick, [c.id]: { ...pick, amount: e.target.value } })} />
                      )}
                      <button type="button" className={btnGhost} onClick={() => void send(`/maternity/${c.id}/bill`, { serviceItemId: pick.serviceItemId || undefined, amount: !pick.serviceItemId && pick.amount ? Number(pick.amount) : undefined })}>
                        {t("Bill", "ሂሳብ ቁረጥ")}
                      </button>
                    </div>
                  )
                )}
              </div>

              {c.notes && <p className="text-ink/70">{c.notes}</p>}

              {c.ancVisits.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-ink/60">{t("Antenatal (ANC) visits", "የቅድመ ወሊድ ክትትል")}</p>
                  {c.ancVisits.map((raw, i) => {
                    const [dt, author, ...rest] = raw.split("|")
                    return (
                      <p key={`${c.id}-anc-${i}`} className="rounded-lg bg-tile px-3 py-1.5">
                        <span className="text-ink/60">{dt}{author ? ` · ${author}` : ""}:</span> {rest.join("|")}
                      </p>
                    )
                  })}
                </div>
              )}

              {c.deliveryDate && (
                <div className="rounded-xl bg-success-soft/60 p-3 space-y-1">
                  <p className="font-bold">{t("Delivery & newborn record", "የወሊድና አራስ መዝገብ")} — {fmtDate(c.deliveryDate)} ({c.deliveryType})</p>
                  <p>{c.outcome}</p>
                  <p>
                    {c.newbornName && <><strong>{c.newbornName}</strong> · </>}
                    {c.newbornGender ?? ""} {c.birthWeightKg ? `· ${c.birthWeightKg} kg` : ""} {c.apgarScore ? `· APGAR ${c.apgarScore}` : ""}
                  </p>
                </div>
              )}

              {c.immunizations.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {c.immunizations.map((raw, i) => {
                    const [dt, vac] = raw.split("|")
                    return <Badge key={`${c.id}-imm-${i}`} tone="ok">{vac} ({dt})</Badge>
                  })}
                </div>
              )}

              {clinical && (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex flex-wrap gap-2">
                    <input className={`${inputClass} min-w-52 flex-1`} placeholder={t("ANC visit note (GA, BP, FHR...)", "የANC ክትትል ማስታወሻ")} value={ancDraft[c.id] ?? ""} onChange={(e) => setAncDraft({ ...ancDraft, [c.id]: e.target.value })} />
                    <button type="button" className={btnGhost} disabled={(ancDraft[c.id]?.trim().length ?? 0) < 2} onClick={() => void send(`/maternity/${c.id}/anc`, { date: todayAddis(), note: ancDraft[c.id] }, () => setAncDraft({ ...ancDraft, [c.id]: "" }))}>
                      {t("Add ANC", "ANC ጨምር")}
                    </button>
                    {c.status === "ANC" && (
                      <button type="button" className={btnPrimary} onClick={() => setDelivOpen(delivOpen === c.id ? null : c.id)}>
                        {t("Record delivery", "ወሊድ መዝግብ")}
                      </button>
                    )}
                  </div>

                  {delivOpen === c.id && (
                    <div className="grid gap-2 rounded-xl border border-border bg-tile/40 p-3 sm:grid-cols-3">
                      <select className={inputClass} value={delivForm.deliveryType} onChange={(e) => setDelivForm({ ...delivForm, deliveryType: e.target.value })}>
                        <option value="SVD">SVD (Normal)</option>
                        <option value="CESAREAN">Cesarean (C-section)</option>
                        <option value="ASSISTED">Assisted</option>
                      </select>
                      <input className={inputClass} placeholder={t("Newborn name", "የአራስ ስም")} value={delivForm.newbornName} onChange={(e) => setDelivForm({ ...delivForm, newbornName: e.target.value })} />
                      <select className={inputClass} value={delivForm.newbornGender} onChange={(e) => setDelivForm({ ...delivForm, newbornGender: e.target.value })}>
                        <option value="FEMALE">{t("Female", "ሴት")}</option>
                        <option value="MALE">{t("Male", "ወንድ")}</option>
                      </select>
                      <input type="number" step="0.1" className={inputClass} placeholder={t("Weight (kg)", "ክብደት (kg)")} value={delivForm.birthWeightKg} onChange={(e) => setDelivForm({ ...delivForm, birthWeightKg: e.target.value })} />
                      <input className={inputClass} placeholder="APGAR (e.g. 9/10)" value={delivForm.apgarScore} onChange={(e) => setDelivForm({ ...delivForm, apgarScore: e.target.value })} />
                      <input className={inputClass} placeholder={t("Outcome", "ውጤት")} value={delivForm.outcome} onChange={(e) => setDelivForm({ ...delivForm, outcome: e.target.value })} />
                      <button
                        type="button"
                        className={`${btnPrimary} sm:col-span-3`}
                        onClick={() =>
                          void send(
                            `/maternity/${c.id}/deliver`,
                            {
                              deliveryType: delivForm.deliveryType,
                              outcome: delivForm.outcome,
                              newbornName: delivForm.newbornName || undefined,
                              newbornGender: delivForm.newbornGender,
                              birthWeightKg: Number(delivForm.birthWeightKg || 3),
                              apgarScore: delivForm.apgarScore || undefined,
                            },
                            () => setDelivOpen(null),
                            t("Delivery recorded.", "ወሊድ ተመዝግቧል"),
                          )
                        }
                      >
                        {t("Save delivery", "ወሊድ አስቀምጥ")}
                      </button>
                    </div>
                  )}

                  {c.status !== "ANC" && (
                    <div className="flex flex-wrap gap-2">
                      <input className={`${inputClass} min-w-52 flex-1`} placeholder={t("Immunization (e.g. BCG, OPV0, HepB)", "ክትባት (ለምሳሌ BCG, OPV0)")} value={immDraft[c.id] ?? ""} onChange={(e) => setImmDraft({ ...immDraft, [c.id]: e.target.value })} />
                      <button type="button" className={btnGhost} disabled={(immDraft[c.id]?.trim().length ?? 0) < 2} onClick={() => void send(`/maternity/${c.id}/immunization`, { date: todayAddis(), vaccine: immDraft[c.id] }, () => setImmDraft({ ...immDraft, [c.id]: "" }))}>
                        {t("Add vaccine", "ክትባት ጨምር")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function MaternityPage() {
  return (
    <AppShell>
      <Maternity />
    </AppShell>
  )
}
