"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { todayAddis } from "@/lib/format"
import { btnPrimary, ErrorNote, inputClass } from "@/components/ui"
import type { AppointmentRow } from "@/lib/types"

type Order = { id: string; testName: string; result: string | null; visit: { patient: { mrn: string; fullName: string } } }

function Lab() {
  const user = useUser()
  const { t } = useLang()
  const role = String(user.role)
  const canOrder = ["SUPER_ADMIN", "BRANCH_ADMIN", "DOCTOR"].includes(role)
  const canResult = ["SUPER_ADMIN", "BRANCH_ADMIN", "LAB_TECHNICIAN"].includes(role)
  const [tick, setTick] = useState(0)
  const [visitId, setVisitId] = useState("")
  const [testName, setTestName] = useState("")
  const [results, setResults] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const orders = useApi<Order[]>("/lab", tick)
  const today = useApi<AppointmentRow[]>(canOrder ? `/appointments?date=${todayAddis()}` : null, tick)

  const tests = useApi<{ id: string; name: string }[]>("/records/tests")

  async function send(path: string, body: object, after: () => void) {
    setError("")
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) })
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
      {canOrder && (
        <section className="card grid gap-3 p-5 sm:grid-cols-3">
          <select className={inputClass} value={visitId} onChange={(e) => setVisitId(e.target.value)}>
            <option value="">{t("Today's visit...", "የዛሬ ምርመራ...")}</option>
            {today.data?.filter((a) => a.visit).map((a) => (
              <option key={a.id} value={a.visit!.id}>{a.patient.fullName} - {a.patient.mrn}</option>
            ))}
          </select>
          <datalist id="tests">{tests.data?.map((s) => <option key={s.id} value={s.name} />)}</datalist>
          <input list="tests" className={inputClass} placeholder={t("Test name", "የምርመራ ስም")} value={testName} onChange={(e) => setTestName(e.target.value)} />
          <button className={btnPrimary} disabled={!visitId || testName.trim().length < 2} onClick={() => send("/lab", { visitId, testName }, () => setTestName(""))}>
            {t("Order test", "ምርመራ እዘዝ")}
          </button>
        </section>
      )}
      {orders.data?.map((o) => (
        <section key={o.id} className="card space-y-2 p-4">
          <p className="font-semibold">{o.testName} - {o.visit.patient.fullName} ({o.visit.patient.mrn})</p>
          {o.result ? <p>{o.result}</p> : canResult ? (
            <div className="flex gap-2">
              <input className={inputClass} placeholder={t("Result", "ውጤት")} value={results[o.id] ?? ""} onChange={(e) => setResults({ ...results, [o.id]: e.target.value })} />
              <button className={btnPrimary} disabled={!results[o.id]?.trim()} onClick={() => send(`/lab/${o.id}/result`, { result: results[o.id] }, () => {})}>{t("Save", "አስቀምጥ")}</button>
            </div>
          ) : <p className="text-sm">{t("Waiting for result", "ውጤት በመጠበቅ ላይ")}</p>}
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
