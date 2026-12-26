"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtTime } from "@/lib/format"
import { btnDanger, btnGhost, btnPrimary, ErrorNote, inputClass } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type Bed = { id: string; branchId: string; ward: string; code: string }
type Admission = { id: string; bedId: string; reason: string; notes: string[]; admittedAt: string; patient?: { fullName: string; mrn: string } }

function Inpatient() {
  const { t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [form, setForm] = useState({ branchId: "", ward: "", code: "", bedId: "", reason: "" })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const data = useApi<{ beds: Bed[]; admissions: Admission[] }>("/inpatient", tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)
  const beds = data.data?.beds ?? []
  const admissions = data.data?.admissions ?? []
  const free = beds.filter((b) => !admissions.some((a) => a.bedId === b.id))
  const freeOptions = free.map((b) => <option key={b.id} value={b.id}>{b.ward} - {b.code}</option>)

  async function send(path: string, body: object, after?: () => void) {
    setError("")
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) })
      after?.()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const input = (key: keyof typeof form, label: string) => (
    <input className={inputClass} placeholder={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Inpatient and beds", "ተኝቶ ህክምናና አልጋዎች")}</h1>
      <p>{t("Free beds", "ክፍት አልጋዎች")}: {free.length} / {beds.length}</p>
      {error && <ErrorNote message={error} />}
      {admin && (
        <section className="card grid gap-3 p-5 sm:grid-cols-4">
          {role === "SUPER_ADMIN" && (
            <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
              {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
          {input("ward", t("Ward", "ክፍል"))}
          {input("code", t("Bed number", "የአልጋ ቁጥር"))}
          <button className={btnPrimary} onClick={() => send("/inpatient/beds", { branchId: form.branchId || undefined, ward: form.ward, code: form.code }, () => setForm({ ...form, code: "" }))}>{t("Add bed", "አልጋ ጨምር")}</button>
        </section>
      )}
      <section className="card grid gap-3 p-5 sm:grid-cols-3">
        <div className="sm:col-span-3">
          {patient ? <button className={btnGhost} onClick={() => setPatient(null)}>{patient.fullName} - {patient.mrn} ✕</button> : <PatientPicker onPick={setPatient} />}
        </div>
        <select className={inputClass} value={form.bedId} onChange={(e) => setForm({ ...form, bedId: e.target.value })}>
          <option value="">{t("Bed...", "አልጋ...")}</option>
          {freeOptions}
        </select>
        {input("reason", t("Reason", "ምክንያት"))}
        <button className={btnPrimary} disabled={!patient || !form.bedId || form.reason.trim().length < 3} onClick={() => send("/inpatient/admit", { patientId: patient!.id, bedId: form.bedId, reason: form.reason }, () => { setPatient(null); setForm({ ...form, bedId: "", reason: "" }) })}>{t("Admit", "አስተኛ")}</button>
      </section>
      {admissions.map((a) => {
        const bed = beds.find((b) => b.id === a.bedId)
        return (
          <section key={a.id} className="card space-y-2 p-5">
            <h2 className="font-bold">{bed?.ward} - {bed?.code}: {a.patient?.fullName} ({a.patient?.mrn})</h2>
            <p>{a.reason}</p>
            {a.notes.map((n) => <p key={n} className="text-sm">{new Date(n.split("|")[0]).toLocaleDateString("en-GB")} {fmtTime(n.split("|")[0])}: {n.slice(n.indexOf("|") + 1)}</p>)}
            <div className="flex flex-wrap gap-2">
              <input className={inputClass} placeholder={t("Nursing note", "የነርስ ማስታወሻ")} value={notes[a.id] ?? ""} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
              <button className={btnPrimary} disabled={(notes[a.id]?.trim().length ?? 0) < 2} onClick={() => send(`/inpatient/${a.id}/note`, { text: notes[a.id] }, () => setNotes({ ...notes, [a.id]: "" }))}>{t("Add note", "ማስታወሻ ጨምር")}</button>
              <select className={inputClass} value="" onChange={(e) => send(`/inpatient/${a.id}/transfer`, { bedId: e.target.value })}>
                <option value="">{t("Transfer to...", "አዛውር...")}</option>
                {freeOptions}
              </select>
              {(admin || role === "DOCTOR") && <button className={btnDanger} onClick={() => send(`/inpatient/${a.id}/discharge`, {})}>{t("Discharge", "አሰናብት")}</button>}
            </div>
          </section>
        )
      })}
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
