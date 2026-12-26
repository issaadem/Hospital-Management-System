"use client"
import { useState } from "react"
import AppShell from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { todayAddis } from "@/lib/format"
import { btnGhost, btnPrimary, ErrorNote, inputClass } from "@/components/ui"

type Data = {
  staff: { id: string; fullName: string; role: string }[]
  salaries: { userId: string; basic: string; allowance: string }[]
  payslips: { id: string; userId: string; gross: string; tax: string; pension: string; net: string }[]
  entries: { id: string; userId: string; kind: string; date: string; detail: string; status: string }[]
}

function Hr() {
  const { t } = useLang()
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [f, setF] = useState<Record<string, string>>(() => ({ month: todayAddis().slice(0, 7), date: todayAddis(), kind: "SHIFT", allowance: "0" }))
  const data = useApi<Data>(`/hr?month=${f.month}`, tick)
  const d = data.data
  const name = (id: string) => d?.staff.find((s) => s.id === id)?.fullName ?? ""

  async function send(path: string, body: object = {}) {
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
  const person = (
    <select className={inputClass} value={f.userId ?? ""} onChange={(e) => setF({ ...f, userId: e.target.value })}>
      <option value="">{t("Staff member...", "ሰራተኛ...")}</option>
      {d?.staff.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.role})</option>)}
    </select>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold print:hidden">{t("HR and payroll", "ሰራተኛና ደመወዝ")}</h1>
      {error && <ErrorNote message={error} />}
      <section className="card grid gap-3 p-5 sm:grid-cols-4 print:hidden">
        <h2 className="text-lg font-bold sm:col-span-4">{t("Salary (ETB per month)", "ደመወዝ (በወር ብር)")}</h2>
        {person}
        {input("basic", t("Basic salary", "መሰረታዊ ደመወዝ"), "number")}
        {input("allowance", t("Taxable allowance", "ግብር የሚከፈልበት አበል"), "number")}
        <button className={btnPrimary} onClick={() => send("/hr/salary", { userId: f.userId, basic: Number(f.basic), allowance: Number(f.allowance) })}>{t("Save", "አስቀምጥ")}</button>
        <p className="text-sm sm:col-span-4">{d?.salaries.map((s) => `${name(s.userId)}: ${s.basic} + ${s.allowance}`).join(" · ")}</p>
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
        <button className={btnPrimary} onClick={() => send("/hr/entries", { userId: f.userId, kind: f.kind, date: f.date, detail: f.detail })}>{t("Add", "ጨምር")}</button>
        {d?.entries.map((e) => (
          <div key={e.id} className="flex flex-wrap items-center gap-2 sm:col-span-4">
            <span>{e.date} · {name(e.userId)} · {e.kind} · {e.detail} · {e.status}</span>
            {e.status === "PENDING" && ["APPROVED", "REJECTED"].map((s) => <button key={s} className={btnGhost} onClick={() => send(`/hr/entries/${e.id}/${s}`)}>{s}</button>)}
          </div>
        ))}
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("Payroll", "የደመወዝ ክፍያ")} {f.month}</h2>
        <div className="flex gap-3 print:hidden">
          {input("month", t("Month", "ወር"), "month")}
          <button className={btnPrimary} onClick={() => send("/hr/payroll", { month: f.month })}>{t("Run payroll", "ደመወዝ አስላ")}</button>
          <button className={btnGhost} onClick={() => window.print()}>{t("Print", "አትም")}</button>
        </div>
        {d?.payslips.map((p) => (
          <p key={p.id}>{name(p.userId)}: {t("Gross", "ጠቅላላ")} {p.gross} · {t("Tax", "ግብር")} {p.tax} · {t("Pension", "ጡረታ")} {p.pension} · <b>{t("Net", "የተጣራ")} {p.net}</b></p>
        ))}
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
