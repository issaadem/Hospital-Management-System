"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, todayAddis } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote, inputClass, SearchBar } from "@/components/ui"
import type { AppointmentRow } from "@/lib/types"

type Order = {
  id: string
  testName: string
  result: string | null
  createdAt: string
  resultAt: string | null
  visit: { patient: { mrn: string; fullName: string; fullNameAm?: string | null } }
}

function Lab() {
  const user = useUser()
  const { lang, t } = useLang()
  const role = String(user.role)
  const canOrder = ["SUPER_ADMIN", "BRANCH_ADMIN", "DOCTOR"].includes(role)
  const canResult = ["SUPER_ADMIN", "BRANCH_ADMIN", "LAB_TECHNICIAN"].includes(role)
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<"all" | "pending" | "done">("all")
  const [search, setSearch] = useState("")
  const [visitId, setVisitId] = useState("")
  const [testName, setTestName] = useState("")
  const [results, setResults] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const orders = useApi<Order[]>("/lab", tick)
  const today = useApi<AppointmentRow[]>(canOrder ? `/appointments?date=${todayAddis()}` : null, tick)
  const tests = useApi<{ id: string; name: string; category?: string }[]>("/records/tests")

  const q = search.trim().toLowerCase()
  const filtered = (orders.data ?? []).filter((o) => {
    const matchF = filter === "all" || (filter === "pending" ? !o.result : !!o.result)
    const matchQ = !q || o.testName.toLowerCase().includes(q) || o.visit.patient.fullName.toLowerCase().includes(q) || (o.visit.patient.fullNameAm?.toLowerCase().includes(q) ?? false) || o.visit.patient.mrn.toLowerCase().includes(q)
    return matchF && matchQ
  })
  const labTests = (tests.data ?? []).filter((s) => s.category?.toUpperCase().includes("LAB"))
  const suggestions = labTests.length > 0 ? labTests : (tests.data ?? [])

  async function send(path: string, body: object, after: () => void) {
    setError("")
    setMessage("")
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) })
      setMessage(t("Saved.", "ተቀምጧል"))
      after()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Laboratory", "ላብራቶሪ")}</h1>
      {(error || orders.error) && <ErrorNote message={error || String(orders.error)} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {canOrder && (
        <section className="card grid gap-3 p-5 sm:grid-cols-3">
          <select className={inputClass} value={visitId} onChange={(e) => setVisitId(e.target.value)}>
            <option value="">{t("Today's visit...", "የዛሬ ምርመራ...")}</option>
            {today.data?.filter((a) => a.visit).map((a) => (
              <option key={a.id} value={a.visit!.id}>{displayName(lang, a.patient.fullName, a.patient.fullNameAm)} - {a.patient.mrn}</option>
            ))}
          </select>
          <datalist id="tests">{suggestions.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          <input list="tests" className={inputClass} placeholder={t("Test name", "የምርመራ ስም")} value={testName} onChange={(e) => setTestName(e.target.value)} />
          <button className={btnPrimary} disabled={!visitId || testName.trim().length < 2} onClick={() => void send("/lab", { visitId, testName }, () => setTestName(""))}>
            {t("Order test", "ምርመራ እዘዝ")}
          </button>
        </section>
      )}

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search test, patient or MRN...", "በምርመራ፣ ስም ወይም MRN ፈልግ...")} countLabel={`${filtered.length}`}>
        <button className={filter === "all" ? btnPrimary : btnGhost} onClick={() => setFilter("all")}>{t("All", "ሁሉም")} ({orders.data?.length ?? 0})</button>
        <button className={filter === "pending" ? btnPrimary : btnGhost} onClick={() => setFilter("pending")}>{t("Pending", "በመጠበቅ ላይ")} ({orders.data?.filter((o) => !o.result).length ?? 0})</button>
        <button className={filter === "done" ? btnPrimary : btnGhost} onClick={() => setFilter("done")}>{t("Completed", "የተጠናቀቀ")} ({orders.data?.filter((o) => !!o.result).length ?? 0})</button>
      </SearchBar>

      {filtered.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No lab orders match.", "የላብ ምርመራ የለም")}</div>}
      {filtered.map((o) => (
        <section key={o.id} className="card space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {o.testName} - {displayName(lang, o.visit.patient.fullName, o.visit.patient.fullNameAm)} ({o.visit.patient.mrn})
            </p>
            <Badge tone={o.result ? "ok" : "warn"}>{o.result ? t("Completed", "ተጠናቋል") : t("Pending", "በመጠበቅ ላይ")}</Badge>
          </div>
          <p className="text-xs text-ink/60">
            {t("Ordered", "የታዘዘበት")}: {fmtDateTime(o.createdAt)}{o.resultAt ? ` · ${t("Result", "ውጤት")}: ${fmtDateTime(o.resultAt)}` : ""}
          </p>
          {o.result ? (
            <p className="rounded-lg bg-tile px-3 py-2 text-sm">{o.result}</p>
          ) : canResult ? (
            <div className="flex gap-2">
              <input className={inputClass} placeholder={t("Result", "ውጤት")} value={results[o.id] ?? ""} onChange={(e) => setResults({ ...results, [o.id]: e.target.value })} />
              <button className={btnPrimary} disabled={!results[o.id]?.trim()} onClick={() => void send(`/lab/${o.id}/result`, { result: results[o.id] }, () => setResults((prev) => ({ ...prev, [o.id]: "" })))}>
                {t("Save", "አስቀምጥ")}
              </button>
            </div>
          ) : (
            <p className="text-sm text-ink/60">{t("Waiting for result", "ውጤት በመጠበቅ ላይ")}</p>
          )}
        </section>
      ))}
    </div>
  )
}

export default function LabPage() {
  return (
    <AppShell>
      <Lab />
    </AppShell>
  )
}
