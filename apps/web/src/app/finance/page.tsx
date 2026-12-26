"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtMoney, todayAddis } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, inputClass } from "@/components/ui"

type Summary = {
  income: number; spent: number; net: number; byMethod: Record<string, number>
  expenses: { id: string; date: string; category: string; description: string | null; amount: string }[]
  claims: { id: string; number?: string; insurer: string; amount: string; status: string; patient?: { fullName: string; mrn: string } | null }[]
}
type Invoice = { id: string; number: string; total: string; paidAmount: string; status: string }

function Finance() {
  const { t } = useLang()
  const superAdmin = String(useUser().role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [f, setF] = useState<Record<string, string>>(() => ({ from: todayAddis(), to: todayAddis(), date: todayAddis() }))
  const data = useApi<Summary>(`/finance?from=${f.from}&to=${f.to}`, tick)
  const invoices = useApi<Invoice[]>("/invoices?limit=100", tick)
  const branches = useApi<{ id: string; name: string }[]>(superAdmin ? "/branches" : null)

  async function send(path: string, method: "POST" | "DELETE", body?: object, after?: () => void) {
    setError("")
    setMessage("")
    try {
      await api(path, { method, body: body && JSON.stringify(body) })
      setMessage(t("Saved.", "ተቀምጧል"))
      after?.()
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
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success print:hidden">{message}</p>}

      <section className="card space-y-3 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-tile p-3">
            <p className="text-xs text-ink/60">{t("Income", "ገቢ")}</p>
            <p className="text-xl font-bold">{fmtMoney(s?.income ?? 0)}</p>
          </div>
          <div className="rounded-xl bg-tile p-3">
            <p className="text-xs text-ink/60">{t("Expenses", "ወጪ")}</p>
            <p className="text-xl font-bold">{fmtMoney(s?.spent ?? 0)}</p>
          </div>
          <div className="rounded-xl bg-tile p-3">
            <p className="text-xs text-ink/60">{t("Net", "የተጣራ")}</p>
            <p className={`text-xl font-bold ${(s?.net ?? 0) < 0 ? "text-danger" : "text-success"}`}>{fmtMoney(s?.net ?? 0)}</p>
          </div>
        </div>
        {Object.entries(s?.byMethod ?? {}).length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            {Object.entries(s?.byMethod ?? {}).map(([method, amount]) => (
              <span key={method} className="rounded-full bg-tile px-3 py-1">{method.replace("_", " ")}: {fmtMoney(amount)}</span>
            ))}
          </div>
        )}
        <div className="space-y-1">
          {s?.expenses.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm">
              <span>{e.date} · <strong>{e.category}</strong>{e.description ? ` — ${e.description}` : ""}</span>
              <span className="flex items-center gap-3">
                <strong>{fmtMoney(e.amount)}</strong>
                {e.category !== "Payroll" && (
                  <button className={`${btnDanger} print:hidden`} onClick={() => void send(`/finance/expenses/${e.id}`, "DELETE")}>
                    {t("Delete", "ሰርዝ")}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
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
        {input("description", t("Description (optional)", "መግለጫ (አማራጭ)"))}
        {input("expense", t("Amount (ETB)", "መጠን (ብር)"), "number")}
        <button
          className={btnPrimary}
          disabled={!f.category?.trim() || Number(f.expense) <= 0}
          onClick={() =>
            void send(
              "/finance/expenses",
              "POST",
              { branchId: f.branchId || undefined, date: f.date, category: f.category, description: f.description || undefined, amount: Number(f.expense) },
              () => setF({ ...f, category: "", description: "", expense: "" }),
            )
          }
        >
          {t("Save", "አስቀምጥ")}
        </button>
      </section>

      <section className="card grid gap-3 p-5 sm:grid-cols-3 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-3">{t("Insurance claims", "የኢንሹራንስ ጥያቄዎች")}</h2>
        <select className={inputClass} value={f.invoiceId ?? ""} onChange={(e) => setF({ ...f, invoiceId: e.target.value })}>
          <option value="">{t("Invoice...", "ደረሰኝ...")}</option>
          {invoices.data?.filter((i) => i.status !== "VOID" && Number(i.total) > Number(i.paidAmount)).map((i) => (
            <option key={i.id} value={i.id}>{i.number} ({fmtMoney(Number(i.total) - Number(i.paidAmount))})</option>
          ))}
        </select>
        {input("insurer", t("Insurer", "ኢንሹራንስ"))}
        {input("claim", t("Claim amount (ETB)", "የጥያቄ መጠን"), "number")}
        <button
          className={btnPrimary}
          disabled={!f.invoiceId || !f.insurer?.trim() || Number(f.claim) <= 0}
          onClick={() =>
            void send(
              "/finance/claims",
              "POST",
              { invoiceId: f.invoiceId, insurer: f.insurer, amount: Number(f.claim) },
              () => setF({ ...f, invoiceId: "", insurer: "", claim: "" }),
            )
          }
        >
          {t("Submit claim", "ጥያቄ አስገባ")}
        </button>
        <div className="space-y-2 sm:col-span-3">
          {s?.claims.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tile/40 px-3 py-2 text-sm">
              <span>
                <strong>{c.number}</strong>{c.patient ? ` · ${c.patient.fullName} (${c.patient.mrn})` : ""} · {c.insurer} · {fmtMoney(c.amount)}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={c.status === "PAID" ? "ok" : c.status === "REJECTED" ? "bad" : c.status === "APPROVED" ? "info" : "warn"}>{c.status}</Badge>
                {(c.status === "SUBMITTED" ? ["APPROVED", "REJECTED"] : c.status === "APPROVED" ? ["PAID"] : []).map((status) => (
                  <button key={status} className={btnGhost} onClick={() => void send(`/finance/claims/${c.id}`, "POST", { status })}>{status}</button>
                ))}
              </span>
            </div>
          ))}
        </div>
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
