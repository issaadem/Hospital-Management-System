"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtMoney } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type Head = { id: string; createdAt: string; patient: { fullName: string; fullNameAm?: string | null; mrn: string }; branch: { name: string; nameAm?: string | null } }
type Visit = Head & {
  chiefComplaint: string
  diagnosis: string | null
  plan: string | null
  doctor?: { specialty: string; user: { fullName: string; fullNameAm?: string | null } }
  prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string; dispensed?: { quantity: number; invoiceId: string | null } | null }[]
  labOrders: { id: string; testName: string; result: string | null }[]
}
type Receipt = Head & {
  number: string
  status: string
  total: string
  paidAmount: string
  lines: { id: string; description: string; quantity: number; lineTotal: string }[]
}

function Records() {
  const { lang, t } = useLang()
  const role = String(useUser().role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const billing = admin || role === "RECEPTIONIST" || role === "ACCOUNTANT"
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [printing, setPrinting] = useState("")
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const visits = useApi<Visit[]>(patient && clinical ? `/records/history/${patient.id}` : null, tick)
  const receipts = useApi<Receipt[]>(patient && billing ? `/records/receipts/${patient.id}` : null, tick)

  function print(id: string) {
    setPrinting(id)
    setTimeout(() => {
      window.print()
      setPrinting("")
    }, 100)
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

  const card = (item: Head, title: string, body: React.ReactNode) => (
    <section key={item.id} className={`card space-y-2 p-5 ${printing && printing !== item.id ? "print:hidden" : ""}`}>
      <h3 className="text-lg font-bold">
        {displayName(lang, item.branch.name, item.branch.nameAm)} - {title}
      </h3>
      <p className="text-sm text-ink/60">
        {displayName(lang, item.patient.fullName, item.patient.fullNameAm)} ({item.patient.mrn}) ·{" "}
        {new Date(item.createdAt).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa" })}
      </p>
      {body}
      <button className={`${btnGhost} print:hidden`} onClick={() => print(item.id)}>{t("Print", "አትም")}</button>
    </section>
  )

  return (
    <div className="space-y-4">
      <div className="space-y-3 print:hidden">
        <h1 className="text-2xl font-bold">{t("History & print", "ታሪክና ህትመት")}</h1>
        <PatientPicker onPick={(p) => { setPatient(p); setMessage(""); setError("") }} />
        {patient && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-semibold">{displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn}</p>
            {billing && (
              <>
                <button className={btnPrimary} onClick={() => void bill(`/records/bill-lab/${patient.id}`, t("Billed lab tests", "የተቆረጡ የላብ ምርመራዎች"))}>
                  {t("Bill lab tests", "የላብ ምርመራ ሂሳብ")}
                </button>
                <button className={btnPrimary} onClick={() => void bill(`/records/bill-meds/${patient.id}`, t("Billed medicines", "የተቆረጡ መድኃኒቶች"))}>
                  {t("Bill medicines", "የመድኃኒት ሂሳብ")}
                </button>
              </>
            )}
          </div>
        )}
        {error && <ErrorNote message={error} />}
        {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}
      </div>

      {visits.data?.map((v) =>
        card(v, t("Visit and prescription", "ምርመራና ማዘዣ"), (
          <div className="space-y-1 text-sm">
            {v.doctor && <p className="text-ink/60">{t("Doctor", "ሐኪም")}: {displayName(lang, v.doctor.user.fullName, v.doctor.user.fullNameAm)} ({v.doctor.specialty})</p>}
            <p><strong>{t("Complaint", "ቅሬታ")}:</strong> {v.chiefComplaint}</p>
            <p><strong>{t("Diagnosis", "የምርመራ ውጤት")}:</strong> {v.diagnosis ?? "-"}</p>
            <p><strong>{t("Plan", "እቅድ")}:</strong> {v.plan ?? "-"}</p>
            {v.prescriptions.map((p) => (
              <p key={p.id} className="flex flex-wrap items-center gap-2">
                <span>℞ {p.drugName}, {p.dosage}, {p.frequency}, {p.duration}</span>
                {p.dispensed && <Badge tone={p.dispensed.invoiceId ? "ok" : "info"}>{t("Dispensed", "ተሰጥቷል")} ×{p.dispensed.quantity}</Badge>}
              </p>
            ))}
            {v.labOrders.map((o) => <p key={o.id}>{t("Lab", "ላብ")}: {o.testName} - {o.result ?? "..."}</p>)}
          </div>
        )),
      )}

      {receipts.data?.map((r) =>
        card(r, `${t("Receipt", "ደረሰኝ")} ${r.number}`, (
          <div className="space-y-1 text-sm">
            {r.lines.map((l) => <p key={l.id}>{l.quantity} × {l.description}: {fmtMoney(l.lineTotal)}</p>)}
            <p className="font-bold">
              {t("Total", "ድምር")}: {fmtMoney(r.total)} · {t("Paid", "የተከፈለ")}: {fmtMoney(r.paidAmount)} · {r.status}
            </p>
          </div>
        )),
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
