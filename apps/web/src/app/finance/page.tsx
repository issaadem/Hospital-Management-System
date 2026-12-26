"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { todayAddis } from "@/lib/format"
import { btnGhost, btnPrimary, ErrorNote, inputClass } from "@/components/ui"

type Summary = {
  income: number; spent: number; net: number; byMethod: Record<string, number>
  expenses: { id: string; date: string; category: string; amount: string }[]
  claims: { id: string; number?: string; insurer: string; amount: string; status: string }[]
}
type Invoice = { id: string; number: string; total: string; paidAmount: string; status: string }

function Finance() {
  const { t } = useLang()
  const superAdmin = String(useUser().role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [f, setF] = useState<Record<string, string>>(() => ({ from: todayAddis(), to: todayAddis(), date: todayAddis() }))
  const data = useApi<Summary>(`/finance?from=${f.from}&to=${f.to}`, tick)
  const invoices = useApi<Invoice[]>("/invoices?limit=100", tick)
  const branches = useApi<{ id: string; name: string }[]>(superAdmin ? "/branches" : null)

  async function send(path: string, body: object) {
    setError("")
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) })
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const input = (key: string, label: string, type = "text") => (
    <input type={type} className={inputClass} placeholder={label} aria-label={label} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  )
  const s = data.data

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Finance", "ፋይናንስ")}</h1>
      <div className="grid gap-3 sm:grid-cols-2 print:hidden">{input("from", t("From", "ከ"), "date")}{input("to", t("To", "እስከ"), "date")}</div>
      {error && <ErrorNote message={error} />}
      <section className="card space-y-2 p-5">
        <p className="text-lg font-bold">{t("Income", "ገቢ")}: {s?.income.toFixed(2)} · {t("Expenses", "ወጪ")}: {s?.spent.toFixed(2)} · {t("Net", "የተጣራ")}: {s?.net.toFixed(2)} ETB</p>
        {Object.entries(s?.byMethod ?? {}).map(([method, amount]) => <p key={method}>{method.replace("_", " ")}: {amount.toFixed(2)}</p>)}
        {s?.expenses.map((e) => <p key={e.id} className="text-sm">{e.date} · {e.category} · {e.amount}</p>)}
        <button className={`${btnGhost} print:hidden`} onClick={() => window.print()}>{t("Print report", "ሪፖርት አትም")}</button>
      </section>
      <section className="card grid gap-3 p-5 sm:grid-cols-3 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-3">{t("Add expense", "ወጪ መዝግብ")}</h2>
        {superAdmin && (
          <select className={inputClass} value={f.branchId ?? ""} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
            <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
            {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        {input("date", t("Date", "ቀን"), "date")}
        {input("category", t("Category", "ዓይነት"))}
        {input("expense", t("Amount", "መጠን"), "number")}
        <button className={btnPrimary} onClick={() => send("/finance/expenses", { branchId: f.branchId || undefined, date: f.date, category: f.category, amount: Number(f.expense) })}>{t("Save", "አስቀምጥ")}</button>
      </section>
      <section className="card grid gap-3 p-5 sm:grid-cols-3 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-3">{t("Insurance claims", "የኢንሹራንስ ጥያቄዎች")}</h2>
        <select className={inputClass} value={f.invoiceId ?? ""} onChange={(e) => setF({ ...f, invoiceId: e.target.value })}>
          <option value="">{t("Invoice...", "ደረሰኝ...")}</option>
          {invoices.data?.filter((i) => i.status !== "VOID" && Number(i.total) > Number(i.paidAmount)).map((i) => (
            <option key={i.id} value={i.id}>{i.number} ({(Number(i.total) - Number(i.paidAmount)).toFixed(2)})</option>
          ))}
        </select>
        {input("insurer", t("Insurer", "ኢንሹራንስ"))}
        {input("claim", t("Claim amount", "የጥያቄ መጠን"), "number")}
        <button className={btnPrimary} onClick={() => send("/finance/claims", { invoiceId: f.invoiceId, insurer: f.insurer, amount: Number(f.claim) })}>{t("Submit claim", "ጥያቄ አስገባ")}</button>
        {s?.claims.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <span>{c.number} · {c.insurer} · {c.amount} · {c.status}</span>
            {(c.status === "SUBMITTED" ? ["APPROVED", "REJECTED"] : c.status === "APPROVED" ? ["PAID"] : []).map((status) => (
              <button key={status} className={btnGhost} onClick={() => send(`/finance/claims/${c.id}`, { status })}>{status}</button>
            ))}
          </div>
        ))}
      </section>
    </div>
  )
}

export default function FinancePage() {
  return (
    <AppShell>
      <Finance />
    </AppShell>
  )
}
