"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { btnGhost, btnPrimary, ErrorNote } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type Head = { id: string; createdAt: string; patient: { fullName: string; mrn: string }; branch: { name: string } }
type Visit = Head & {
  chiefComplaint: string; diagnosis: string | null; plan: string | null
  prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string }[]
  labOrders: { id: string; testName: string; result: string | null }[]
}
type Receipt = Head & { number: string; status: string; total: string; paidAmount: string; lines: { id: string; description: string; quantity: number; lineTotal: string }[] }

function Records() {
  const { t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const billing = admin || role === "RECEPTIONIST" || role === "ACCOUNTANT"
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [printing, setPrinting] = useState("")
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const visits = useApi<Visit[]>(patient && clinical ? `/records/history/${patient.id}` : null)
  const receipts = useApi<Receipt[]>(patient && billing ? `/records/receipts/${patient.id}` : null, tick)

  function print(id: string) {
    setPrinting(id)
    setTimeout(() => {
      window.print()
      setPrinting("")
    }, 100)
  }

  async function billLab() {
    setError("")
    try {
      await api(`/records/bill-lab/${patient!.id}`, { method: "POST" })
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const card = (item: Head, title: string, body: React.ReactNode) => (
    <section key={item.id} className={`card space-y-2 p-5 ${printing && printing !== item.id ? "print:hidden" : ""}`}>
      <h3 className="text-lg font-bold">{item.branch.name} - {title}</h3>
      <p>{item.patient.fullName} ({item.patient.mrn}) · {new Date(item.createdAt).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa" })}</p>
      {body}
      <button className={`${btnGhost} print:hidden`} onClick={() => print(item.id)}>{t("Print", "አትም")}</button>
    </section>
  )

  return (
    <div className="space-y-4">
      <div className="space-y-3 print:hidden">
        <h1 className="text-2xl font-bold">{t("History & print", "ታሪክና ህትመት")}</h1>
        <PatientPicker onPick={setPatient} />
        {patient && <p className="font-semibold">{patient.fullName} - {patient.mrn}</p>}
        {patient && billing && <button className={btnPrimary} onClick={() => void billLab()}>{t("Bill lab tests", "የላብ ምርመራ ሂሳብ")}</button>}
        {error && <ErrorNote message={error} />}
      </div>
      {visits.data?.map((v) => card(v, t("Visit and prescription", "ምርመራና ማዘዣ"), (
        <>
          <p>{t("Complaint", "ቅሬታ")}: {v.chiefComplaint}</p>
          <p>{t("Diagnosis", "የምርመራ ውጤት")}: {v.diagnosis ?? "-"}</p>
          <p>{t("Plan", "እቅድ")}: {v.plan ?? "-"}</p>
          {v.prescriptions.map((p) => <p key={p.id}>℞ {p.drugName}, {p.dosage}, {p.frequency}, {p.duration}</p>)}
          {v.labOrders.map((o) => <p key={o.id}>{t("Lab", "ላብ")}: {o.testName} - {o.result ?? "..."}</p>)}
        </>
      )))}
      {receipts.data?.map((r) => card(r, `${t("Receipt", "ደረሰኝ")} ${r.number}`, (
        <>
          {r.lines.map((l) => <p key={l.id}>{l.quantity} × {l.description}: {l.lineTotal} ETB</p>)}
          <p className="font-bold">{t("Total", "ድምር")}: {r.total} ETB · {t("Paid", "የተከፈለ")}: {r.paidAmount} ETB · {r.status}</p>
        </>
      )))}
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
