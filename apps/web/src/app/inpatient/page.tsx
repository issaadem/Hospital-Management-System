"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, inputClass, SearchBar } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type Bed = { id: string; branchId: string; ward: string; code: string; dailyRate: string }
type Admission = {
  id: string
  bedId: string
  reason: string
  notes: string[]
  admittedAt: string
  dischargedAt: string | null
  dischargeNote: string | null
  days: number
  estimatedCharge: number
  bed: { id: string; ward: string; code: string; dailyRate: string } | null
  patient: { fullName: string; fullNameAm?: string | null; mrn: string } | null
  invoice: { id: string; number: string; status: string; total: string } | null
}

function renderNote(raw: string) {
  const parts = raw.split("|")
  if (parts.length >= 3) return { time: parts[0], author: parts[1], text: parts.slice(2).join("|") }
  return { time: parts[0], author: null, text: parts.slice(1).join("|") }
}

function Inpatient() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const billing = admin || role === "RECEPTIONIST" || role === "ACCOUNTANT"
  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<"active" | "past" | "beds">("active")
  const [search, setSearch] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [form, setForm] = useState({ branchId: "", ward: "", code: "", dailyRate: "", bedId: "", reason: "" })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [dischargeNotes, setDischargeNotes] = useState<Record<string, string>>({})
  const [editBed, setEditBed] = useState<{ id: string; ward: string; code: string; dailyRate: string } | null>(null)

  const data = useApi<{ beds: Bed[]; admissions: Admission[]; pastAdmissions: Admission[] }>("/inpatient", tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)
  const beds = data.data?.beds ?? []
  const admissions = data.data?.admissions ?? []
  const past = data.data?.pastAdmissions ?? []
  const q = search.trim().toLowerCase()
  const matchAdm = (a: Admission) =>
    !q ||
    (a.patient?.fullName.toLowerCase().includes(q) ?? false) ||
    (a.patient?.fullNameAm?.toLowerCase().includes(q) ?? false) ||
    (a.patient?.mrn.toLowerCase().includes(q) ?? false) ||
    (a.bed?.ward.toLowerCase().includes(q) ?? false) ||
    (a.bed?.code.toLowerCase().includes(q) ?? false)
  const filteredActive = admissions.filter(matchAdm)
  const filteredPast = past.filter(matchAdm)
  const filteredBeds = beds.filter((b) => !q || b.ward.toLowerCase().includes(q) || b.code.toLowerCase().includes(q))
  const free = beds.filter((b) => !admissions.some((a) => a.bedId === b.id))
  const freeOptions = free.map((b) => (
    <option key={b.id} value={b.id}>
      {b.ward} - {b.code}{Number(b.dailyRate) > 0 ? ` (${fmtMoney(b.dailyRate)}/day)` : ""}
    </option>
  ))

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

  const input = (key: keyof typeof form, label: string, type = "text") => (
    <input type={type} className={inputClass} placeholder={label} aria-label={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("Inpatient and beds", "ተኝቶ ህክምናና አልጋዎች")}</h1>
        <Badge tone={free.length > 0 ? "ok" : "bad"}>
          {t("Free beds", "ክፍት አልጋዎች")}: {free.length} / {beds.length}
        </Badge>
      </div>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {clinical && (
        <section className="card grid gap-3 p-5 sm:grid-cols-3">
          <h2 className="text-lg font-bold sm:col-span-3">{t("Admit a patient", "ታካሚ አስተኛ")}</h2>
          <div className="sm:col-span-3">
            {patient ? (
              <button className={btnGhost} onClick={() => setPatient(null)}>
                {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
              </button>
            ) : (
              <PatientPicker onPick={setPatient} />
            )}
          </div>
          <select className={inputClass} value={form.bedId} onChange={(e) => setForm({ ...form, bedId: e.target.value })}>
            <option value="">{t("Bed...", "አልጋ...")}</option>
            {freeOptions}
          </select>
          {input("reason", t("Reason", "ምክንያት"))}
          <button
            className={btnPrimary}
            disabled={!patient || !form.bedId || form.reason.trim().length < 3}
            onClick={() => void send("/inpatient/admit", "POST", { patientId: patient!.id, bedId: form.bedId, reason: form.reason }, () => { setPatient(null); setForm({ ...form, bedId: "", reason: "" }) }, t("Patient admitted.", "ታካሚው ተኝቷል"))}
          >
            {t("Admit", "አስተኛ")}
          </button>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button className={tab === "active" ? btnPrimary : btnGhost} onClick={() => setTab("active")}>
          {t("Current admissions", "አሁን የተኙ")} ({admissions.length})
        </button>
        <button className={tab === "past" ? btnPrimary : btnGhost} onClick={() => setTab("past")}>
          {t("Past admissions", "የቀድሞ ተኝቶ ህክምናዎች")} ({past.length})
        </button>
        <button className={tab === "beds" ? btnPrimary : btnGhost} onClick={() => setTab("beds")}>
          {t("Wards & beds", "ክፍሎችና አልጋዎች")} ({beds.length})
        </button>
      </div>

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search patient, MRN, ward or bed...", "በስም፣ MRN፣ ክፍል ወይም አልጋ ፈልግ...")} />

      {tab === "active" && (
        <div className="space-y-3">
          {filteredActive.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No active admissions match.", "የሚዛመድ የተኛ ታካሚ የለም")}</div>}
          {filteredActive.map((a) => (
            <section key={a.id} className="card space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">
                    {a.bed?.ward} - {a.bed?.code}: {a.patient ? displayName(lang, a.patient.fullName, a.patient.fullNameAm) : "-"} ({a.patient?.mrn})
                  </h2>
                  <p className="text-sm text-ink/60">
                    {t("Admitted", "የገቡበት")}: {fmtDateTime(a.admittedAt)} · {a.days} {t("day(s)", "ቀን")}
                    {Number(a.bed?.dailyRate ?? 0) > 0 ? ` · ${t("Est.", "ግምት")} ${fmtMoney(a.estimatedCharge)}` : ""}
                  </p>
                </div>
                {a.invoice ? (
                  <Badge tone={a.invoice.status === "PAID" ? "ok" : "warn"}>{a.invoice.number} ({a.invoice.status})</Badge>
                ) : (
                  billing && Number(a.bed?.dailyRate ?? 0) > 0 && (
                    <button className={btnGhost} onClick={() => void send(`/inpatient/${a.id}/bill`, "POST", {})}>
                      {t("Bill bed stay", "የአልጋ ሂሳብ ቁረጥ")}
                    </button>
                  )
                )}
              </div>
              <p className="text-sm">{a.reason}</p>
              {a.notes.map((raw, i) => {
                const n = renderNote(raw)
                return (
                  <p key={`${a.id}-${i}`} className="rounded-lg bg-tile px-3 py-1.5 text-sm">
                    <span className="text-ink/60">{fmtDateTime(n.time)}{n.author ? ` · ${n.author}` : ""}:</span> {n.text}
                  </p>
                )
              })}
              {clinical && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex gap-2">
                    <input className={inputClass} placeholder={t("Nursing note", "የነርስ ማስታወሻ")} value={notes[a.id] ?? ""} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
                    <button className={btnPrimary} disabled={(notes[a.id]?.trim().length ?? 0) < 2} onClick={() => void send(`/inpatient/${a.id}/note`, "POST", { text: notes[a.id] }, () => setNotes({ ...notes, [a.id]: "" }))}>
                      {t("Add", "ጨምር")}
                    </button>
                  </div>
                  <select className={inputClass} value="" onChange={(e) => e.target.value && void send(`/inpatient/${a.id}/transfer`, "POST", { bedId: e.target.value }, undefined, t("Patient transferred.", "ታካሚው ተዛውሯል"))}>
                    <option value="">{t("Transfer to...", "አዛውር...")}</option>
                    {freeOptions}
                  </select>
                  {(admin || role === "DOCTOR") && (
                    <div className="flex gap-2 sm:col-span-2">
                      <input className={inputClass} placeholder={t("Discharge summary (optional)", "የመውጫ ማጠቃለያ (አማራጭ)")} value={dischargeNotes[a.id] ?? ""} onChange={(e) => setDischargeNotes({ ...dischargeNotes, [a.id]: e.target.value })} />
                      <button className={btnDanger} onClick={() => void send(`/inpatient/${a.id}/discharge`, "POST", { dischargeNote: dischargeNotes[a.id] || undefined }, undefined, t("Patient discharged.", "ታካሚው ተሰናብቷል"))}>
                        {t("Discharge", "አሰናብት")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {tab === "past" && (
        <div className="space-y-3">
          {filteredPast.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No past admissions match.", "የቀድሞ ተኝቶ ህክምና የለም")}</div>}
          {filteredPast.map((a) => (
            <section key={a.id} className="card space-y-2 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">
                    {a.patient ? displayName(lang, a.patient.fullName, a.patient.fullNameAm) : "-"} ({a.patient?.mrn})
                  </h2>
                  <p className="text-sm text-ink/60">
                    {a.bed ? `${a.bed.ward} - ${a.bed.code}` : "-"} · {fmtDateTime(a.admittedAt)} → {a.dischargedAt ? fmtDateTime(a.dischargedAt) : "-"} · {a.days} {t("day(s)", "ቀን")}
                  </p>
                </div>
                {a.invoice && a.invoice.status !== "VOID" ? (
                  <Badge tone={a.invoice.status === "PAID" ? "ok" : "warn"}>
                    {a.invoice.number} · {fmtMoney(a.invoice.total)} ({a.invoice.status})
                  </Badge>
                ) : (
                  billing && (
                    <button
                      className={btnPrimary}
                      disabled={Number(a.bed?.dailyRate ?? 0) <= 0}
                      onClick={() => void send(`/inpatient/${a.id}/bill`, "POST", {})}
                    >
                      {t("Bill bed stay", "የአልጋ ሂሳብ ቁረጥ")} ({fmtMoney(a.estimatedCharge)})
                    </button>
                  )
                )}
              </div>
              <p className="text-sm"><strong>{t("Reason", "ምክንያት")}:</strong> {a.reason}</p>
              {a.dischargeNote && <p className="text-sm"><strong>{t("Discharge note", "የመውጫ ማጠቃለያ")}:</strong> {a.dischargeNote}</p>}
              {a.notes.length > 0 && (
                <div className="space-y-1">
                  {a.notes.map((raw, i) => {
                    const n = renderNote(raw)
                    return (
                      <p key={`${a.id}-p-${i}`} className="rounded-lg bg-tile px-3 py-1 text-xs">
                        <span className="text-ink/60">{fmtDateTime(n.time)}{n.author ? ` · ${n.author}` : ""}:</span> {n.text}
                      </p>
                    )
                  })}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {tab === "beds" && (
        <div className="space-y-4">
          {admin && (
            <section className="card grid gap-3 p-5 sm:grid-cols-5">
              {role === "SUPER_ADMIN" && (
                <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                  <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                  {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              )}
              {input("ward", t("Ward", "ክፍል"))}
              {input("code", t("Bed number", "የአልጋ ቁጥር"))}
              {input("dailyRate", t("Daily rate (ETB)", "የቀን ዋጋ (ብር)"), "number")}
              <button
                className={btnPrimary}
                disabled={!form.ward.trim() || !form.code.trim()}
                onClick={() => void send("/inpatient/beds", "POST", { branchId: form.branchId || undefined, ward: form.ward, code: form.code, dailyRate: Number(form.dailyRate || 0) }, () => setForm({ ...form, code: "" }), t("Bed added.", "አልጋው ተጨምሯል"))}
              >
                {t("Add bed", "አልጋ ጨምር")}
              </button>
            </section>
          )}
          <section className="card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredBeds.length === 0 && <p className="text-sm text-ink/60">{t("No beds match.", "ምንም አልጋ አልተገኘም")}</p>}
            {filteredBeds.map((b) => {
              const occupied = admissions.some((a) => a.bedId === b.id)
              return (
                <div key={b.id} className="space-y-2 rounded-xl border border-border bg-tile/40 p-3 text-sm">
                  {editBed?.id === b.id ? (
                    <div className="space-y-2">
                      <input className={inputClass} value={editBed.ward} onChange={(e) => setEditBed({ ...editBed, ward: e.target.value })} placeholder={t("Ward", "ክፍል")} />
                      <input className={inputClass} value={editBed.code} onChange={(e) => setEditBed({ ...editBed, code: e.target.value })} placeholder={t("Bed number", "አልጋ")} />
                      <input type="number" className={inputClass} value={editBed.dailyRate} onChange={(e) => setEditBed({ ...editBed, dailyRate: e.target.value })} placeholder={t("Daily rate", "የቀን ዋጋ")} />
                      <div className="flex gap-2">
                        <button className={btnPrimary} onClick={() => void send(`/inpatient/beds/${b.id}`, "PATCH", { ward: editBed.ward, code: editBed.code, dailyRate: Number(editBed.dailyRate || 0) }, () => setEditBed(null))}>{t("Save", "አስቀምጥ")}</button>
                        <button className={btnGhost} onClick={() => setEditBed(null)}>{t("Cancel", "ሰርዝ")}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold">{b.ward} - {b.code}</p>
                        <p className="text-xs text-ink/60">{fmtMoney(b.dailyRate)} / {t("day", "ቀን")}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone={occupied ? "warn" : "ok"}>{occupied ? t("Occupied", "የተያዘ") : t("Free", "ክፍት")}</Badge>
                        {admin && (
                          <button className="text-xs font-semibold text-primary hover:underline" onClick={() => setEditBed({ id: b.id, ward: b.ward, code: b.code, dailyRate: String(b.dailyRate) })}>
                            {t("Edit", "አስተካክል")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </section>
        </div>
      )}
    </div>
  )
}

export default function InpatientPage() {
  return (
    <AppShell>
      <Inpatient />
    </AppShell>
  )
}
