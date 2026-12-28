"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, fmtMoney, shiftDate, todayAddis } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"

type Batch = { id: string; branchId: string; drugName: string; batchNo: string; expiry: string; quantity: number; reorderLevel: number; unitPrice: string }
type Rx = { id: string; drugName: string; dosage: string; frequency: string; duration: string; visit: { branchId: string; patient: { fullName: string; fullNameAm?: string | null; mrn: string } } }
type DispensedRow = { id: string; drugName: string; quantity: number; unitPrice: string; createdAt: string; patient: { fullName: string; fullNameAm?: string | null; mrn: string }; invoice: { id: string; number: string; status: string } | null }

function Pharmacy() {
  const { lang, t } = useLang()
  const superAdmin = String(useUser().role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [search, setSearch] = useState("")
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "expiring">("all")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [form, setForm] = useState({ branchId: "", drugName: "", batchNo: "", expiry: "", quantity: "", reorderLevel: "10", unitPrice: "" })
  const [picks, setPicks] = useState<Record<string, { drugName?: string; quantity?: string }>>({})
  const [editBatch, setEditBatch] = useState<{ id: string; reorderLevel: string; unitPrice: string } | null>(null)
  const data = useApi<{ batches: Batch[]; pending: Rx[]; dispensed: DispensedRow[] }>("/pharmacy", tick)
  const branches = useApi<{ id: string; name: string }[]>(superAdmin ? "/branches" : null)
  const batches = data.data?.batches ?? []
  const today = todayAddis()
  const low = [...new Set(batches.map((b) => `${b.branchId}|${b.drugName}`))]
    .map((key) => batches.filter((b) => `${b.branchId}|${b.drugName}` === key))
    .filter((g) => g.filter((b) => b.expiry > today).reduce((n, b) => n + b.quantity, 0) <= Math.max(...g.map((b) => b.reorderLevel)))

  async function send(path: string, method: "POST" | "PATCH", body: object, after?: () => void) {
    setError("")
    setMessage("")
    try {
      await api(path, { method, body: JSON.stringify(body) })
      setMessage(t("Saved.", "ተቀምጧል"))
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
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      <section className="card grid gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
        <h2 className="text-lg font-bold sm:col-span-3 lg:col-span-4">{t("Receive stock", "ክምችት ተቀበል")}</h2>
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
        {input("unitPrice", t("Unit price (ETB)", "የአንዱ ዋጋ (ብር)"), "number")}
        {input("reorderLevel", t("Low-stock level", "ዝቅተኛ ክምችት"), "number")}
        <div className="flex items-end">
          <button
            className={`${btnPrimary} w-full`}
            disabled={!form.drugName.trim() || !form.batchNo.trim() || !form.expiry || Number(form.quantity) < 1}
            onClick={() =>
              void send(
                "/pharmacy/receive",
                "POST",
                {
                  ...form,
                  branchId: form.branchId || undefined,
                  quantity: Number(form.quantity),
                  reorderLevel: Number(form.reorderLevel || 0),
                  unitPrice: Number(form.unitPrice || 0),
                },
                () => setForm({ ...form, drugName: "", batchNo: "", expiry: "", quantity: "", unitPrice: "" }),
              )
            }
          >
            {t("Receive stock", "ክምችት ተቀበል")}
          </button>
        </div>
      </section>

      {low.length > 0 && (
        <div className="space-y-1">
          {low.map((g) => (
            <p key={g[0].id} className="rounded-xl bg-danger-soft px-4 py-2 text-sm font-semibold text-danger">
              {t("Low stock", "ዝቅተኛ ክምችት")}: {g[0].drugName}
            </p>
          ))}
        </div>
      )}

      <section className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t("Stock", "ክምችት")}</h2>
          <div className="flex flex-wrap gap-2">
            {(["all", "low", "expiring"] as const).map((fKey) => (
              <button key={fKey} type="button" className={stockFilter === fKey ? btnPrimary : btnGhost} onClick={() => setStockFilter(fKey)}>
                {fKey === "all" ? t("All", "ሁሉም") : fKey === "low" ? t("Low stock", "ዝቅተኛ") : t("Expiring/Expired", "ማብቂያ የደረሰ")}
              </button>
            ))}
          </div>
        </div>
        <SearchBar value={search} onChange={setSearch} placeholder={t("Search medicine or batch...", "መድኃኒት ወይም ባች ፈልግ...")} />
        {batches.filter((b) => {
          const q = search.trim().toLowerCase()
          const matchQ = !q || b.drugName.toLowerCase().includes(q) || b.batchNo.toLowerCase().includes(q)
          const matchF = stockFilter === "all" || (stockFilter === "low" ? b.quantity <= b.reorderLevel : b.expiry <= shiftDate(today, 90))
          return matchQ && matchF
        }).length === 0 && <p className="text-sm text-ink/60">{t("No stock batches match.", "ምንም ክምችት አልተገኘም")}</p>}
        {batches.filter((b) => {
          const q = search.trim().toLowerCase()
          const matchQ = !q || b.drugName.toLowerCase().includes(q) || b.batchNo.toLowerCase().includes(q)
          const matchF = stockFilter === "all" || (stockFilter === "low" ? b.quantity <= b.reorderLevel : b.expiry <= shiftDate(today, 90))
          return matchQ && matchF
        }).map((b) => {
          const expiring = b.expiry <= shiftDate(today, 90)
          const expired = b.expiry <= today
          return (
            <div key={b.id} className="rounded-xl border border-border bg-tile/40 p-3 text-sm">
              {editBatch?.id === b.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="mr-2">{b.drugName} ({b.batchNo})</strong>
                  <input type="number" className={`${inputClass} max-w-36`} value={editBatch.unitPrice} onChange={(e) => setEditBatch({ ...editBatch, unitPrice: e.target.value })} placeholder={t("Unit price", "ዋጋ")} />
                  <input type="number" className={`${inputClass} max-w-36`} value={editBatch.reorderLevel} onChange={(e) => setEditBatch({ ...editBatch, reorderLevel: e.target.value })} placeholder={t("Reorder level", "ዝቅተኛ")} />
                  <button className={btnPrimary} onClick={() => void send(`/pharmacy/batches/${b.id}`, "PATCH", { unitPrice: Number(editBatch.unitPrice || 0), reorderLevel: Number(editBatch.reorderLevel || 0) }, () => setEditBatch(null))}>
                    {t("Save", "አስቀምጥ")}
                  </button>
                  <button className={btnGhost} onClick={() => setEditBatch(null)}>{t("Cancel", "ሰርዝ")}</button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={expiring ? "font-semibold text-danger" : ""}>
                    <strong>{b.drugName}</strong> · {b.batchNo} · {b.quantity} {t("units", "ፍሬ")} · {fmtMoney(b.unitPrice)} · {t("Exp", "ማብቂያ")}: {b.expiry}{" "}
                    {expired ? t("(expired)", "(ጊዜው አልፏል)") : expiring ? t("(expiring soon)", "(በቅርቡ ያበቃል)") : ""}
                  </span>
                  <button className={btnGhost} onClick={() => setEditBatch({ id: b.id, reorderLevel: String(b.reorderLevel), unitPrice: String(b.unitPrice) })}>
                    {t("Edit price", "ዋጋ አስተካክል")}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("To dispense", "የሚሰጡ ማዘዣዎች")}</h2>
        {data.data?.pending.length === 0 && <p className="text-sm text-ink/60">{t("No pending prescriptions.", "የሚጠበቅ ማዘዣ የለም")}</p>}
        {data.data?.pending.map((p) => {
          const names = [...new Set(batches.filter((b) => b.branchId === p.visit.branchId && b.expiry > today).map((b) => b.drugName))]
          const autoMatch = names.find((n) => n.toLowerCase() === p.drugName.trim().toLowerCase()) ?? ""
          const pickRx = picks[p.id] ?? {}
          const chosenDrug = pickRx.drugName ?? autoMatch
          return (
            <div key={p.id} className="grid gap-2 border-b border-border pb-3 sm:grid-cols-4">
              <p className="text-sm">
                <strong>{displayName(lang, p.visit.patient.fullName, p.visit.patient.fullNameAm)}</strong> ({p.visit.patient.mrn}): {p.drugName}, {p.dosage}, {p.frequency}, {p.duration}
              </p>
              <select className={inputClass} value={chosenDrug} onChange={(e) => setPicks({ ...picks, [p.id]: { ...pickRx, drugName: e.target.value } })}>
                <option value="">{t("From stock...", "ከክምችት...")}</option>
                {names.map((n) => <option key={n}>{n}</option>)}
              </select>
              <input type="number" min="1" className={inputClass} placeholder={t("Quantity", "ብዛት")} value={pickRx.quantity ?? ""} onChange={(e) => setPicks({ ...picks, [p.id]: { ...pickRx, quantity: e.target.value } })} />
              <button
                className={btnPrimary}
                disabled={!chosenDrug || !pickRx.quantity}
                onClick={() => void send("/pharmacy/dispense", "POST", { prescriptionItemId: p.id, drugName: chosenDrug, quantity: Number(pickRx.quantity) })}
              >
                {t("Dispense", "ስጥ")}
              </button>
            </div>
          )
        })}
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="text-lg font-bold">{t("Recently dispensed", "በቅርብ የተሰጡ")}</h2>
        {data.data?.dispensed.length === 0 && <p className="text-sm text-ink/60">{t("No dispensed medicines yet.", "እስካሁን የተሰጠ መድኃኒት የለም")}</p>}
        {data.data?.dispensed.map((d) => (
          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm">
            <span>
              <strong>{d.drugName}</strong> × {d.quantity} ({fmtMoney(d.unitPrice)}) · {displayName(lang, d.patient.fullName, d.patient.fullNameAm)} ({d.patient.mrn}) · {fmtDateTime(d.createdAt)}
            </span>
            {d.invoice && d.invoice.status !== "VOID" ? (
              <Badge tone={d.invoice.status === "PAID" ? "ok" : "warn"}>{d.invoice.number}</Badge>
            ) : (
              <Badge tone="info">{t("Unbilled", "ያልተከፈለ")}</Badge>
            )}
          </div>
        ))}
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
