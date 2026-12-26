"use client"
import { useState } from "react"
import AppShell from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtMoney, todayAddis } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, inputClass } from "@/components/ui"

type Person = { id: string; fullName: string; role: string; isActive?: boolean }
type Data = {
  staff: Person[]
  allStaff?: Person[]
  salaries: { userId: string; basic: string; allowance: string }[]
  payslips: { id: string; userId: string; gross: string; tax: string; pension: string; employerPension: string; net: string }[]
  entries: { id: string; userId: string; kind: string; date: string; detail: string; status: string }[]
}

function Hr() {
  const { t } = useLang()
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [f, setF] = useState<Record<string, string>>(() => ({ month: todayAddis().slice(0, 7), date: todayAddis(), kind: "SHIFT", allowance: "0" }))
  const data = useApi<Data>(`/hr?month=${f.month}`, tick)
  const d = data.data
  const lookup = d?.allStaff ?? d?.staff ?? []
  const name = (id: string) => lookup.find((s) => s.id === id)?.fullName ?? ""

  async function send(path: string, method: "POST" | "DELETE" = "POST", body?: object, after?: () => void) {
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
  const person = (
    <select className={inputClass} value={f.userId ?? ""} onChange={(e) => setF({ ...f, userId: e.target.value })}>
      <option value="">{t("Staff member...", "ሰራተኛ...")}</option>
      {d?.staff.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.role.replace("_", " ")})</option>)}
    </select>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold print:hidden">{t("HR and payroll", "ሰራተኛና ደመወዝ")}</h1>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success print:hidden">{message}</p>}

      <section className="card grid gap-3 p-5 sm:grid-cols-4 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-4">{t("Salary (ETB per month)", "ደመወዝ (በወር ብር)")}</h2>
        {person}
        {input("basic", t("Basic salary", "መሰረታዊ ደመወዝ"), "number")}
        {input("allowance", t("Taxable allowance", "ግብር የሚከፈልበት አበል"), "number")}
        <button
          className={btnPrimary}
          disabled={!f.userId || Number(f.basic) <= 0}
          onClick={() => void send("/hr/salary", "POST", { userId: f.userId, basic: Number(f.basic), allowance: Number(f.allowance || 0) }, () => setF({ ...f, basic: "", allowance: "0" }))}
        >
          {t("Save", "አስቀምጥ")}
        </button>
        <div className="flex flex-wrap gap-2 text-sm sm:col-span-4">
          {d?.salaries.map((s) => (
            <span key={s.userId} className="rounded-full bg-tile px-3 py-1">
              {name(s.userId)}: {fmtMoney(s.basic)} + {fmtMoney(s.allowance)}
            </span>
          ))}
        </div>
      </section>

      <section className="card grid gap-3 p-5 sm:grid-cols-4 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-4">{t("Shifts and leave", "ፈረቃና ፈቃድ")}</h2>
        {person}
        <select className={inputClass} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
          <option value="SHIFT">{t("Shift", "ፈረቃ")}</option>
          <option value="LEAVE">{t("Leave request", "የፈቃድ ጥያቄ")}</option>
        </select>
        {input("date", t("Date", "ቀን"), "date")}
        {input("detail", t("Shift hours or leave reason", "ሰዓት ወይም ምክንያት"))}
        <button
          className={`${btnPrimary} sm:col-span-4`}
          disabled={!f.userId || !f.detail?.trim()}
          onClick={() => void send("/hr/entries", "POST", { userId: f.userId, kind: f.kind, date: f.date, detail: f.detail }, () => setF({ ...f, detail: "" }))}
        >
          {t("Add", "ጨምር")}
        </button>
        <div className="space-y-2 sm:col-span-4">
          {d?.entries.map((e) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tile/40 px-3 py-2 text-sm">
              <span>{e.date} · <strong>{name(e.userId)}</strong> · {e.kind} · {e.detail}</span>
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={e.status === "APPROVED" ? "ok" : e.status === "REJECTED" ? "bad" : "info"}>{e.status}</Badge>
                {e.status === "PENDING" && ["APPROVED", "REJECTED"].map((s) => (
                  <button key={s} className={btnGhost} onClick={() => void send(`/hr/entries/${e.id}/${s}`, "POST", {})}>{s}</button>
                ))}
                {e.status !== "APPROVED" && (
                  <button className={btnDanger} onClick={() => void send(`/hr/entries/${e.id}`, "DELETE")}>{t("Remove", "አስወግድ")}</button>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("Payroll", "የደመወዝ ክፍያ")} {f.month}</h2>
        <p className="text-xs text-ink/60">
          {t("Proclamation 1395/2025 brackets · Employee pension 7% (after tax) · Employer pension 11%", "አዋጅ 1395/2025 · የሰራተኛ ጡረታ 7% · የአሰሪ ጡረታ 11%")}
        </p>
        <div className="flex flex-wrap gap-3 print:hidden">
          {input("month", t("Month", "ወር"), "month")}
          <button className={btnPrimary} onClick={() => void send("/hr/payroll", "POST", { month: f.month })}>{t("Run payroll", "ደመወዝ አስላ")}</button>
          <button className={btnGhost} onClick={() => window.print()}>{t("Print", "አትም")}</button>
        </div>
        {d?.payslips.length === 0 && <p className="text-sm text-ink/60">{t("No payslips for this month yet.", "ለዚህ ወር ደመወዝ አልተሰላም")}</p>}
        <div className="space-y-1 text-sm">
          {d?.payslips.map((p) => (
            <p key={p.id} className="rounded-xl bg-tile/40 px-3 py-2">
              <strong>{name(p.userId)}</strong>: {t("Gross", "ጠቅላላ")} {fmtMoney(p.gross)} · {t("Tax", "ግብር")} {fmtMoney(p.tax)} · {t("Pension (7%)", "ጡረታ (7%)")} {fmtMoney(p.pension)} · <b>{t("Net", "የተጣራ")} {fmtMoney(p.net)}</b>
            </p>
          ))}
        </div>
      </section>
    </div>
  )
}

export default function HrPage() {
  return (
    <AppShell>
      <Hr />
    </AppShell>
  )
}
