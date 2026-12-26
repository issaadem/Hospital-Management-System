"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { shiftDate, todayAddis } from "@/lib/format"
import { btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"

type Batch = { id: string; branchId: string; drugName: string; batchNo: string; expiry: string; quantity: number; reorderLevel: number }
type Rx = { id: string; drugName: string; dosage: string; frequency: string; duration: string; visit: { branchId: string; patient: { fullName: string; mrn: string } } }

function Pharmacy() {
  const { t } = useLang()
  const superAdmin = String(useUser().role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [form, setForm] = useState({ branchId: "", drugName: "", batchNo: "", expiry: "", quantity: "", reorderLevel: "10" })
  const [picks, setPicks] = useState<Record<string, { drugName?: string; quantity?: string }>>({})
  const data = useApi<{ batches: Batch[]; pending: Rx[] }>("/pharmacy", tick)
  const branches = useApi<{ id: string; name: string }[]>(superAdmin ? "/branches" : null)
  const batches = data.data?.batches ?? []
  const today = todayAddis()
  const low = [...new Set(batches.map((b) => `${b.branchId}|${b.drugName}`))]
    .map((key) => batches.filter((b) => `${b.branchId}|${b.drugName}` === key))
    .filter((g) => g.filter((b) => b.expiry > today).reduce((n, b) => n + b.quantity, 0) <= Math.max(...g.map((b) => b.reorderLevel)))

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

  const input = (key: keyof typeof form, label: string, type = "text") => (
    <Field label={label}>
      <input type={type} className={inputClass} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </Field>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Pharmacy and stock", "ፋርማሲና ክምችት")}</h1>
      {error && <ErrorNote message={error} />}
      <section className="card grid gap-3 p-5 sm:grid-cols-3">
        {superAdmin && (
          <Field label={t("Branch", "ቅርንጫፍ")}>
            <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              <option value="">-</option>
              {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        {input("drugName", t("Medicine", "መድኃኒት"))}
        {input("batchNo", t("Batch no.", "ባች ቁጥር"))}
        {input("expiry", t("Expiry date", "የአገልግሎት ማብቂያ"), "date")}
        {input("quantity", t("Quantity", "ብዛት"), "number")}
        {input("reorderLevel", t("Low-stock level", "ዝቅተኛ ክምችት"), "number")}
        <button className={btnPrimary} onClick={() => send("/pharmacy/receive", { ...form, branchId: form.branchId || undefined, quantity: Number(form.quantity), reorderLevel: Number(form.reorderLevel) }, () => setForm({ ...form, drugName: "", batchNo: "", expiry: "", quantity: "" }))}>
          {t("Receive stock", "ክምችት ተቀበል")}
        </button>
      </section>
      {low.map((g) => <p key={g[0].id} className="font-semibold text-danger">{t("Low stock", "ዝቅተኛ ክምችት")}: {g[0].drugName}</p>)}
      <section className="card space-y-2 p-5">
        <h2 className="text-lg font-bold">{t("Stock", "ክምችት")}</h2>
        {batches.map((b) => (
          <p key={b.id} className={b.expiry <= shiftDate(today, 90) ? "text-danger" : ""}>
            {b.drugName} · {b.batchNo} · {b.quantity} · {b.expiry} {b.expiry <= today ? t("(expired)", "(ጊዜው አልፏል)") : ""}
          </p>
        ))}
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("To dispense", "የሚሰጡ ማዘዣዎች")}</h2>
        {data.data?.pending.map((p) => {
          const pickRx = picks[p.id] ?? {}
          const names = [...new Set(batches.filter((b) => b.branchId === p.visit.branchId && b.expiry > today).map((b) => b.drugName))]
          return (
            <div key={p.id} className="grid gap-2 border-b border-border pb-3 sm:grid-cols-4">
              <p>{p.visit.patient.fullName} ({p.visit.patient.mrn}): {p.drugName}, {p.dosage}, {p.frequency}, {p.duration}</p>
              <select className={inputClass} value={pickRx.drugName ?? ""} onChange={(e) => setPicks({ ...picks, [p.id]: { ...pickRx, drugName: e.target.value } })}>
                <option value="">{t("From stock...", "ከክምችት...")}</option>
                {names.map((n) => <option key={n}>{n}</option>)}
              </select>
              <input type="number" min="1" className={inputClass} placeholder={t("Quantity", "ብዛት")} value={pickRx.quantity ?? ""} onChange={(e) => setPicks({ ...picks, [p.id]: { ...pickRx, quantity: e.target.value } })} />
              <button className={btnPrimary} disabled={!pickRx.drugName || !pickRx.quantity} onClick={() => send("/pharmacy/dispense", { prescriptionItemId: p.id, drugName: pickRx.drugName, quantity: Number(pickRx.quantity) })}>{t("Dispense", "ስጥ")}</button>
            </div>
          )
        })}
      </section>
    </div>
  )
}

export default function PharmacyPage() {
  return (
    <AppShell>
      <Pharmacy />
    </AppShell>
  )
}
