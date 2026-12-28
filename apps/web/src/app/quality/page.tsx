"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtDateTime } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"

type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
type Status = "OPEN" | "UNDER_REVIEW" | "RESOLVED"

type Incident = {
  id: string; category: string; title: string; description: string; severity: Severity;
  status: Status; location: string | null; reportedBy: string; actionTaken: string | null;
  occurredAt: string; resolvedAt: string | null;
}

type Resp = {
  incidents: Incident[]
  counts: { total: number; open: number; underReview: number; resolved: number; criticalOpen: number }
}

const CATEGORIES = ["Medication safety", "Patient fall", "Infection control", "Lab / Diagnostic", "Equipment failure", "Documentation", "Security", "Other"]

function Quality() {
  const { t } = useLang()
  const role = String(useUser().role)
  const canReview = ["SUPER_ADMIN", "BRANCH_ADMIN", "DOCTOR", "HR_OFFICER"].includes(role)

  const [tick, setTick] = useState(0)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [severityFilter, setSeverityFilter] = useState("")
  const [form, setForm] = useState({ branchId: "", category: CATEGORIES[0], title: "", description: "", severity: "MEDIUM" as Severity, location: "" })
  const [actions, setActions] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const params = new URLSearchParams()
  if (statusFilter) params.set("status", statusFilter)
  if (severityFilter) params.set("severity", severityFilter)
  if (search.trim()) params.set("q", search.trim())
  const data = useApi<Resp>(`/quality${params.toString() ? `?${params.toString()}` : ""}`, tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)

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

  const sevTone = (s: Severity): "bad" | "warn" | "info" | "neutral" =>
    s === "CRITICAL" ? "bad" : s === "HIGH" ? "warn" : s === "MEDIUM" ? "info" : "neutral"
  const stTone = (s: Status): "ok" | "info" | "warn" =>
    s === "RESOLVED" ? "ok" : s === "UNDER_REVIEW" ? "info" : "warn"

  const c = data.data?.counts

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Quality & incident reports", "ጥራትና የደህንነት ሪፖርቶች")}</h1>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Open incidents", "ክፍት ሪፖርቶች")}</p><p className="mt-1 text-2xl font-bold text-accent-dark">{c?.open ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Under review", "በምርመራ ላይ")}</p><p className="mt-1 text-2xl font-bold text-primary">{c?.underReview ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Resolved", "የተፈቱ")}</p><p className="mt-1 text-2xl font-bold text-success">{c?.resolved ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Critical open", "አስጊ ክፍት")}</p><p className="mt-1 text-2xl font-bold text-danger">{c?.criticalOpen ?? 0}</p></div>
      </section>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("Report a safety / quality incident", "የደህንነት / ጥራት ሪፖርት አቅርብ")}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {role === "SUPER_ADMIN" && (
            <Field label={t("Branch", "ቅርንጫፍ")}>
              <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={t("Category", "ምድብ")}>
            <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </Field>
          <Field label={t("Severity", "ክብደት")}>
            <select className={inputClass} value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })}>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </Field>
          <Field label={t("Location / ward (optional)", "ቦታ / ክፍል")}>
            <input className={inputClass} placeholder="e.g. ICU, Pharmacy" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </Field>
          <Field label={t("Title", "ርዕስ")} className="sm:col-span-2 lg:col-span-4">
            <input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label={t("Description", "ዝርዝር መግለጫ")} className="sm:col-span-2 lg:col-span-4">
            <textarea rows={2} className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
        </div>
        <button
          type="button"
          className={btnPrimary}
          disabled={form.title.trim().length < 3 || form.description.trim().length < 5}
          onClick={() =>
            void send(
              "/quality",
              "POST",
              { ...form, branchId: form.branchId || undefined, location: form.location || undefined },
              () => setForm({ ...form, title: "", description: "", location: "" }),
            )
          }
        >
          {t("Submit report", "ሪፖርት አስገባ")}
        </button>
      </section>

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search title, category, location...", "በርዕስ፣ ምድብ ወይም ቦታ ፈልግ...")} countLabel={`${data.data?.incidents.length ?? 0} ${t("reports", "ሪፖርት")}`}>
        <select className={`${inputClass} w-auto`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">{t("All statuses", "ሁሉም ሁኔታ")}</option>
          <option value="OPEN">Open</option>
          <option value="UNDER_REVIEW">Under review</option>
          <option value="RESOLVED">Resolved</option>
        </select>
        <select className={`${inputClass} w-auto`} value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
          <option value="">{t("All severities", "ሁሉም ክብደት")}</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
      </SearchBar>

      {data.data?.incidents.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No incidents match.", "ምንም ሪፖርት አልተገኘም")}</div>}
      <div className="space-y-3">
        {data.data?.incidents.map((inc) => (
          <section key={inc.id} className="card space-y-2 p-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={sevTone(inc.severity)}>{inc.severity}</Badge>
                  <Badge tone={stTone(inc.status)}>{inc.status.replaceAll("_", " ")}</Badge>
                  <Badge tone="neutral">{inc.category}</Badge>
                </div>
                <h3 className="mt-1.5 text-lg font-bold">{inc.title}</h3>
                <p className="text-xs text-ink/60">
                  {fmtDateTime(inc.occurredAt)} · {t("Reported by", "ሪፖርት አድራጊ")}: {inc.reportedBy}
                  {inc.location ? ` · ${inc.location}` : ""}
                </p>
              </div>
            </div>
            <p>{inc.description}</p>
            {inc.actionTaken && (
              <p className="rounded-xl bg-success-soft/60 px-3 py-2">
                <strong>{t("Corrective action", "የተወሰደ እርምጃ")}:</strong> {inc.actionTaken}
              </p>
            )}
            {canReview && inc.status !== "RESOLVED" && (
              <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                <input
                  className={`${inputClass} min-w-52 flex-1`}
                  placeholder={t("Corrective / preventive action taken...", "የተወሰደ እርምጃ...")}
                  value={actions[inc.id] ?? inc.actionTaken ?? ""}
                  onChange={(e) => setActions({ ...actions, [inc.id]: e.target.value })}
                />
                {inc.status === "OPEN" && (
                  <button type="button" className={btnGhost} onClick={() => void send(`/quality/${inc.id}`, "PATCH", { status: "UNDER_REVIEW", actionTaken: actions[inc.id] || undefined })}>
                    {t("Start review", "ምርመራ ጀምር")}
                  </button>
                )}
                <button type="button" className={btnPrimary} onClick={() => void send(`/quality/${inc.id}`, "PATCH", { status: "RESOLVED", actionTaken: actions[inc.id] || undefined })}>
                  {t("Resolve", "ፍታ")}
                </button>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

export default function QualityPage() {
  return (
    <AppShell>
      <Quality />
    </AppShell>
  )
}
