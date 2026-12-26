"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, shiftDate, todayAddis } from "@/lib/format"
import { BLOOD_GROUPS } from "@/lib/labels"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type Component = "WHOLE_BLOOD" | "RBC" | "PLATELETS" | "PLASMA"
type UnitStatus = "AVAILABLE" | "RESERVED" | "ISSUED" | "DISCARDED"

type InventoryRow = { bloodGroup: string; available: number; screened: number; reserved: number; expired: number }
type Donor = { id: string; fullName: string; fullNameAm: string | null; bloodGroup: string; gender: string; phone: string | null; lastDonatedAt: string | null }
type Unit = {
  id: string
  unitCode: string
  bloodGroup: string
  component: Component
  volumeMl: number
  collectedAt: string
  expiresAt: string
  screened: boolean
  status: UnitStatus
  crossMatchNote: string | null
  transfusionNote: string | null
  donor: { id: string; fullName: string } | null
  patient: { id: string; mrn: string; fullName: string; fullNameAm?: string | null; bloodGroup?: string | null } | null
}

function BloodBank() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const canScreen = admin || role === "LAB_TECHNICIAN"
  const canIssue = admin || role === "DOCTOR" || role === "LAB_TECHNICIAN"
  const canCollect = admin || role === "LAB_TECHNICIAN" || role === "NURSE"

  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<"units" | "donors">("units")
  const [groupFilter, setGroupFilter] = useState("")
  const [donorForm, setDonorForm] = useState({ branchId: "", fullName: "", bloodGroup: "O+", gender: "MALE", dateOfBirth: "1995-01-01", phone: "" })
  const [unitForm, setUnitForm] = useState({
    branchId: "",
    donorId: "",
    unitCode: "",
    bloodGroup: "O+",
    component: "WHOLE_BLOOD" as Component,
    volumeMl: "450",
    collectedAt: todayAddis(),
    expiresAt: shiftDate(todayAddis(), 35),
    screened: false,
  })
  const [issuingId, setIssuingId] = useState<string | null>(null)
  const [issuePatient, setIssuePatient] = useState<PatientLite | null>(null)
  const [crossMatch, setCrossMatch] = useState("")
  const [transfusionNote, setTransfusionNote] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const data = useApi<{ inventory: InventoryRow[]; donors: Donor[]; units: Unit[] }>("/blood-bank", tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)
  const today = todayAddis()

  async function send(path: string, method: "POST" | "PATCH", body: object, after?: () => void, okMsg?: string) {
    setError("")
    setMessage("")
    try {
      await api(path, { method, body: JSON.stringify(body) })
      setMessage(okMsg ?? t("Saved.", "ተቀምጧል"))
      after?.()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const units = (data.data?.units ?? []).filter((u) => !groupFilter || u.bloodGroup === groupFilter)

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Blood bank", "የደም ባንክ")}</h1>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {data.data?.inventory.map((row) => (
          <button
            key={row.bloodGroup}
            type="button"
            onClick={() => setGroupFilter(groupFilter === row.bloodGroup ? "" : row.bloodGroup)}
            className={`card p-3 text-left transition-colors ${groupFilter === row.bloodGroup ? "border-2 border-primary" : ""}`}
          >
            <p className="text-lg font-bold text-danger">{row.bloodGroup}</p>
            <p className="text-xl font-bold">{row.available}</p>
            <p className="text-[11px] text-ink/60">{t("Ready", "ዝግጁ")}: {row.screened}</p>
            {row.expired > 0 && <p className="text-[11px] font-semibold text-danger">{t("Exp", "ጊዜ ያለፈ")}: {row.expired}</p>}
          </button>
        ))}
      </section>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={tab === "units" ? btnPrimary : btnGhost} onClick={() => setTab("units")}>
          {t("Blood units", "የደም ከረጢቶች")} ({data.data?.units.length ?? 0})
        </button>
        <button type="button" className={tab === "donors" ? btnPrimary : btnGhost} onClick={() => setTab("donors")}>
          {t("Donors", "ለጋሾች")} ({data.data?.donors.length ?? 0})
        </button>
      </div>

      {tab === "units" && (
        <div className="space-y-4">
          {canCollect && (
            <section className="card grid gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
              <h2 className="text-lg font-bold sm:col-span-3 lg:col-span-4">{t("Register collected unit", "የተሰበሰበ ደም መዝግብ")}</h2>
              {role === "SUPER_ADMIN" && (
                <Field label={t("Branch", "ቅርንጫፍ")}>
                  <select className={inputClass} value={unitForm.branchId} onChange={(e) => setUnitForm({ ...unitForm, branchId: e.target.value })}>
                    <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                    {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
              )}
              <Field label={t("Donor (optional)", "ለጋሽ (አማራጭ)")}>
                <select
                  className={inputClass}
                  value={unitForm.donorId}
                  onChange={(e) => {
                    const d = data.data?.donors.find((x) => x.id === e.target.value)
                    setUnitForm({ ...unitForm, donorId: e.target.value, bloodGroup: d?.bloodGroup ?? unitForm.bloodGroup })
                  }}
                >
                  <option value="">-</option>
                  {data.data?.donors.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.bloodGroup})</option>)}
                </select>
              </Field>
              <Field label={t("Unit code", "የከረጢት ኮድ")}>
                <input className={inputClass} placeholder="e.g. BB-2026-001" value={unitForm.unitCode} onChange={(e) => setUnitForm({ ...unitForm, unitCode: e.target.value })} />
              </Field>
              <Field label={t("Blood group", "የደም ዓይነት")}>
                <select className={inputClass} value={unitForm.bloodGroup} onChange={(e) => setUnitForm({ ...unitForm, bloodGroup: e.target.value })}>
                  {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </Field>
              <Field label={t("Component", "ክፍል")}>
                <select className={inputClass} value={unitForm.component} onChange={(e) => setUnitForm({ ...unitForm, component: e.target.value as Component })}>
                  <option value="WHOLE_BLOOD">Whole blood</option>
                  <option value="RBC">Packed RBC</option>
                  <option value="PLATELETS">Platelets</option>
                  <option value="PLASMA">Plasma</option>
                </select>
              </Field>
              <Field label={t("Collected", "የተሰበሰበበት")}>
                <input type="date" className={inputClass} value={unitForm.collectedAt} onChange={(e) => setUnitForm({ ...unitForm, collectedAt: e.target.value })} />
              </Field>
              <Field label={t("Expires", "የማብቂያ ቀን")}>
                <input type="date" className={inputClass} value={unitForm.expiresAt} onChange={(e) => setUnitForm({ ...unitForm, expiresAt: e.target.value })} />
              </Field>
              <Field label={t("Volume (ml)", "መጠን (ml)")}>
                <input type="number" className={inputClass} value={unitForm.volumeMl} onChange={(e) => setUnitForm({ ...unitForm, volumeMl: e.target.value })} />
              </Field>
              <div className="flex items-end gap-3">
                <label className="flex items-center gap-2 pb-2.5 text-sm">
                  <input type="checkbox" checked={unitForm.screened} onChange={(e) => setUnitForm({ ...unitForm, screened: e.target.checked })} />
                  {t("Screened", "ተመርምሯል")}
                </label>
                <button
                  type="button"
                  className={`${btnPrimary} flex-1`}
                  disabled={unitForm.unitCode.trim().length < 2}
                  onClick={() =>
                    void send(
                      "/blood-bank/units",
                      "POST",
                      {
                        branchId: unitForm.branchId || undefined,
                        donorId: unitForm.donorId || undefined,
                        unitCode: unitForm.unitCode,
                        bloodGroup: unitForm.bloodGroup,
                        component: unitForm.component,
                        volumeMl: Number(unitForm.volumeMl || 450),
                        collectedAt: unitForm.collectedAt,
                        expiresAt: unitForm.expiresAt,
                        screened: unitForm.screened,
                      },
                      () => setUnitForm({ ...unitForm, unitCode: "", donorId: "", screened: false }),
                      t("Blood unit saved.", "የደም ከረጢቱ ተመዝግቧል"),
                    )
                  }
                >
                  {t("Add unit", "ጨምር")}
                </button>
              </div>
            </section>
          )}

          <div className="space-y-2">
            {units.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No blood units found.", "የደም ከረጢት የለም")}</div>}
            {units.map((u) => {
              const expired = u.expiresAt <= today
              const isIssuing = issuingId === u.id
              return (
                <section key={u.id} className="card space-y-2 p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-danger-soft px-2.5 py-1 font-bold text-danger">{u.bloodGroup}</span>
                      <strong>{u.unitCode}</strong>
                      <span className="text-ink/70">{u.component.replace("_", " ")} · {u.volumeMl}ml</span>
                      <Badge tone={u.status === "AVAILABLE" ? (expired ? "bad" : u.screened ? "ok" : "warn") : u.status === "RESERVED" ? "info" : "neutral"}>
                        {expired && u.status === "AVAILABLE" ? t("Expired", "ጊዜው አልፏል") : u.status}
                      </Badge>
                      {!u.screened && u.status !== "DISCARDED" && <Badge tone="warn">{t("Pending screen", "ምርመራ አልተደረገም")}</Badge>}
                    </div>
                    <span className={expired ? "font-semibold text-danger" : "text-ink/60"}>
                      {t("Exp", "ማብቂያ")}: {u.expiresAt}
                    </span>
                  </div>

                  {u.patient && (
                    <p className="text-ink/80">
                      <strong>{t("Patient", "ታካሚ")}:</strong> {displayName(lang, u.patient.fullName, u.patient.fullNameAm)} ({u.patient.mrn})
                      {u.crossMatchNote ? ` · ${t("Cross-match", "ማዛመድ")}: ${u.crossMatchNote}` : ""}
                      {u.transfusionNote ? ` · ${u.transfusionNote}` : ""}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {canScreen && !u.screened && u.status === "AVAILABLE" && (
                      <button type="button" className={btnGhost} onClick={() => void send(`/blood-bank/units/${u.id}/screen`, "PATCH", { screened: true })}>
                        {t("Mark screened (safe)", "ደህንነቱን አረጋግጥ")}
                      </button>
                    )}
                    {canIssue && (u.status === "AVAILABLE" || u.status === "RESERVED") && !expired && u.screened && (
                      <button type="button" className={btnPrimary} onClick={() => { setIssuingId(isIssuing ? null : u.id); setIssuePatient(null); setCrossMatch(""); setTransfusionNote("") }}>
                        {t("Reserve / Issue", "ያዝ / ስጥ")}
                      </button>
                    )}
                    {canScreen && (u.status === "AVAILABLE" || u.status === "RESERVED") && (
                      <button type="button" className={btnDanger} onClick={() => void send(`/blood-bank/units/${u.id}/discard`, "POST", {})}>
                        {t("Discard", "አስወግድ")}
                      </button>
                    )}
                  </div>

                  {isIssuing && (
                    <div className="space-y-2 rounded-xl border border-border bg-tile/40 p-3">
                      {issuePatient ? (
                        <button type="button" className={btnGhost} onClick={() => setIssuePatient(null)}>
                          {displayName(lang, issuePatient.fullName, issuePatient.fullNameAm)} - {issuePatient.mrn} ✕
                        </button>
                      ) : (
                        <PatientPicker onPick={setIssuePatient} />
                      )}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input className={inputClass} placeholder={t("Cross-match note", "የማዛመድ ማስታወሻ")} value={crossMatch} onChange={(e) => setCrossMatch(e.target.value)} />
                        <input className={inputClass} placeholder={t("Transfusion note (optional)", "የደም መስጠት ማስታወሻ")} value={transfusionNote} onChange={(e) => setTransfusionNote(e.target.value)} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={btnGhost}
                          disabled={!issuePatient}
                          onClick={() =>
                            void send(`/blood-bank/units/${u.id}/issue`, "POST", { patientId: issuePatient!.id, status: "RESERVED", crossMatchNote: crossMatch || undefined }, () => setIssuingId(null))
                          }
                        >
                          {t("Reserve", "ያዝ")}
                        </button>
                        <button
                          type="button"
                          className={btnPrimary}
                          disabled={!issuePatient}
                          onClick={() =>
                            void send(`/blood-bank/units/${u.id}/issue`, "POST", { patientId: issuePatient!.id, status: "ISSUED", crossMatchNote: crossMatch || undefined, transfusionNote: transfusionNote || undefined }, () => setIssuingId(null))
                          }
                        >
                          {t("Issue for transfusion", "ለህክምና ስጥ")}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )
            })}
          </div>
        </div>
      )}

      {tab === "donors" && (
        <div className="space-y-4">
          <section className="card grid gap-3 p-5 sm:grid-cols-3">
            <h2 className="text-lg font-bold sm:col-span-3">{t("Register blood donor", "የደም ለጋሽ መዝግብ")}</h2>
            {role === "SUPER_ADMIN" && (
              <Field label={t("Branch", "ቅርንጫፍ")}>
                <select className={inputClass} value={donorForm.branchId} onChange={(e) => setDonorForm({ ...donorForm, branchId: e.target.value })}>
                  <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                  {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </Field>
            )}
            <Field label={t("Full name", "ሙሉ ስም")}>
              <input className={inputClass} value={donorForm.fullName} onChange={(e) => setDonorForm({ ...donorForm, fullName: e.target.value })} />
            </Field>
            <Field label={t("Blood group", "የደም ዓይነት")}>
              <select className={inputClass} value={donorForm.bloodGroup} onChange={(e) => setDonorForm({ ...donorForm, bloodGroup: e.target.value })}>
                {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </Field>
            <Field label={t("Gender", "ጾታ")}>
              <select className={inputClass} value={donorForm.gender} onChange={(e) => setDonorForm({ ...donorForm, gender: e.target.value })}>
                <option value="MALE">{t("Male", "ወንድ")}</option>
                <option value="FEMALE">{t("Female", "ሴት")}</option>
              </select>
            </Field>
            <Field label={t("Date of birth", "የትውልድ ቀን")}>
              <input type="date" className={inputClass} value={donorForm.dateOfBirth} onChange={(e) => setDonorForm({ ...donorForm, dateOfBirth: e.target.value })} />
            </Field>
            <Field label={t("Phone (optional)", "ስልክ")}>
              <input className={inputClass} value={donorForm.phone} onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })} />
            </Field>
            <div className="flex items-end">
              <button
                type="button"
                className={`${btnPrimary} w-full`}
                disabled={donorForm.fullName.trim().length < 2}
                onClick={() =>
                  void send(
                    "/blood-bank/donors",
                    "POST",
                    { ...donorForm, branchId: donorForm.branchId || undefined, phone: donorForm.phone || undefined },
                    () => setDonorForm({ ...donorForm, fullName: "", phone: "" }),
                    t("Donor registered.", "ለጋሹ ተመዝግቧል"),
                  )
                }
              >
                {t("Register donor", "መዝግብ")}
              </button>
            </div>
          </section>

          <section className="card space-y-2 p-5">
            {data.data?.donors.length === 0 && <p className="text-sm text-ink/60">{t("No donors yet.", "እስካሁን ለጋሽ የለም")}</p>}
            {data.data?.donors.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm first:border-t-0">
                <span>
                  <span className="mr-2 rounded-lg bg-danger-soft px-2 py-0.5 font-bold text-danger">{d.bloodGroup}</span>
                  <strong>{displayName(lang, d.fullName, d.fullNameAm)}</strong>
                  {d.phone ? ` · ${d.phone}` : ""}
                </span>
                <span className="text-xs text-ink/60">
                  {d.lastDonatedAt ? `${t("Last donated", "የመጨረሻ ልገሳ")}: ${d.lastDonatedAt}` : t("No donations yet", "ገና አልለገሱም")}
                </span>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  )
}

export default function BloodBankPage() {
  return (
    <AppShell>
      <BloodBank />
    </AppShell>
  )
}
