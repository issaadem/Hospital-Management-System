"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtDate, fmtMoney, todayAddis } from "@/lib/format"
import { Badge, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"

type EqStatus = "OPERATIONAL" | "MAINTENANCE" | "OUT_OF_SERVICE" | "RETIRED"
type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED"

type Ticket = {
  id: string; title: string; description: string | null; priority: string; status: TicketStatus;
  assignedTo: string | null; cost: string; reportedAt: string; resolvedAt: string | null;
}

type EquipmentRow = {
  id: string; assetTag: string; name: string; category: string; department: string; serialNumber: string | null;
  warrantyUntil: string | null; lastServiceAt: string | null; nextServiceAt: string | null; status: EqStatus;
  notes: string | null; tickets: Ticket[];
}

type Resp = {
  items: EquipmentRow[]
  counts: { total: number; operational: number; maintenance: number; serviceDue: number; overdue: number; openTickets: number }
}

function Equipment() {
  const { t } = useLang()
  const role = String(useUser().role)
  const canManage = ["SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT", "LAB_TECHNICIAN", "PHARMACIST"].includes(role)

  const [tick, setTick] = useState(0)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [form, setForm] = useState({ branchId: "", assetTag: "", name: "", category: "Diagnostic", department: "Laboratory", serialNumber: "", warrantyUntil: "", nextServiceAt: "" })
  const [ticketDraft, setTicketDraft] = useState<Record<string, { title?: string; priority?: string; assignedTo?: string }>>({})
  const [ticketOpen, setTicketOpen] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const params = new URLSearchParams()
  if (statusFilter) params.set("status", statusFilter)
  if (search.trim()) params.set("q", search.trim())
  const data = useApi<Resp>(`/equipment${params.toString() ? `?${params.toString()}` : ""}`, tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)
  const today = todayAddis()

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

  const eqTone = (s: EqStatus): "ok" | "warn" | "bad" | "neutral" =>
    s === "OPERATIONAL" ? "ok" : s === "MAINTENANCE" ? "warn" : s === "OUT_OF_SERVICE" ? "bad" : "neutral"

  const c = data.data?.counts

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Biomedical equipment & maintenance", "የህክምና መሳሪያዎችና ጥገና")}</h1>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Total assets", "ጠቅላላ መሳሪያ")}</p><p className="mt-1 text-2xl font-bold">{c?.total ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Operational", "በስራ ላይ")}</p><p className="mt-1 text-2xl font-bold text-success">{c?.operational ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Maintenance / Down", "በጥገና ላይ")}</p><p className="mt-1 text-2xl font-bold text-accent-dark">{c?.maintenance ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Service due (30d)", "ጥገና የደረሰ")}</p><p className={`mt-1 text-2xl font-bold ${(c?.overdue ?? 0) > 0 ? "text-danger" : ""}`}>{c?.serviceDue ?? 0}</p></div>
        <div className="card p-4"><p className="text-xs text-ink/60">{t("Open tickets", "ክፍት ጥያቄዎች")}</p><p className="mt-1 text-2xl font-bold text-primary">{c?.openTickets ?? 0}</p></div>
      </section>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {canManage && (
        <section className="card grid gap-3 p-5 sm:grid-cols-3 lg:grid-cols-4">
          <h2 className="text-lg font-bold sm:col-span-3 lg:col-span-4">{t("Register equipment asset", "አዲስ መሳሪያ መዝግብ")}</h2>
          {role === "SUPER_ADMIN" && (
            <Field label={t("Branch", "ቅርንጫፍ")}>
              <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={t("Asset tag", "መለያ ኮድ")}>
            <input className={inputClass} placeholder="e.g. BIO-101" value={form.assetTag} onChange={(e) => setForm({ ...form, assetTag: e.target.value })} />
          </Field>
          <Field label={t("Equipment name", "የመሳሪያ ስም")}>
            <input className={inputClass} placeholder="e.g. Hematology Analyzer" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("Category", "ምድብ")}>
            <input className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </Field>
          <Field label={t("Department", "ክፍል")}>
            <input className={inputClass} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          </Field>
          <Field label={t("Serial no. (optional)", "ሴሪያል ቁጥር")}>
            <input className={inputClass} value={form.serialNumber} onChange={(e) => setForm({ ...form, serialNumber: e.target.value })} />
          </Field>
          <Field label={t("Warranty until", "ዋስትና እስከ")}>
            <input type="date" className={inputClass} value={form.warrantyUntil} onChange={(e) => setForm({ ...form, warrantyUntil: e.target.value })} />
          </Field>
          <Field label={t("Next service due", "ቀጣይ ጥገና ቀን")}>
            <input type="date" className={inputClass} value={form.nextServiceAt} onChange={(e) => setForm({ ...form, nextServiceAt: e.target.value })} />
          </Field>
          <div className="flex items-end">
            <button
              type="button"
              className={`${btnPrimary} w-full`}
              disabled={!form.assetTag.trim() || !form.name.trim()}
              onClick={() =>
                void send(
                  "/equipment",
                  "POST",
                  {
                    branchId: form.branchId || undefined,
                    assetTag: form.assetTag,
                    name: form.name,
                    category: form.category,
                    department: form.department,
                    serialNumber: form.serialNumber || undefined,
                    warrantyUntil: form.warrantyUntil || undefined,
                    nextServiceAt: form.nextServiceAt || undefined,
                  },
                  () => setForm({ ...form, assetTag: "", name: "", serialNumber: "" }),
                )
              }
            >
              {t("Add asset", "መዝግብ")}
            </button>
          </div>
        </section>
      )}

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search by name, tag, department, category...", "በስም፣ ኮድ ወይም ክፍል ፈልግ...")} countLabel={`${data.data?.items.length ?? 0} ${t("items", "መሳሪያ")}`}>
        <select className={`${inputClass} w-auto`} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">{t("All statuses", "ሁሉም ሁኔታዎች")}</option>
          <option value="OPERATIONAL">Operational</option>
          <option value="MAINTENANCE">Maintenance</option>
          <option value="OUT_OF_SERVICE">Out of service</option>
          <option value="RETIRED">Retired</option>
        </select>
      </SearchBar>

      {data.data?.items.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No equipment assets match.", "ምንም መሳሪያ አልተገኘም")}</div>}
      <div className="space-y-3">
        {data.data?.items.map((eq) => {
          const overdue = eq.nextServiceAt && eq.nextServiceAt < today && eq.status !== "RETIRED"
          const td = ticketDraft[eq.id] ?? {}
          return (
            <section key={eq.id} className="card space-y-3 p-5 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="info">{eq.assetTag}</Badge>
                    <Badge tone={eqTone(eq.status)}>{eq.status.replaceAll("_", " ")}</Badge>
                    {overdue && <Badge tone="bad">{t("Service overdue", "ጥገና አልፏል")}</Badge>}
                  </div>
                  <h3 className="mt-1.5 text-lg font-bold">{eq.name}</h3>
                  <p className="text-xs text-ink/60">
                    {eq.department} · {eq.category}
                    {eq.serialNumber ? ` · SN: ${eq.serialNumber}` : ""}
                    {eq.nextServiceAt ? ` · ${t("Next service", "ቀጣይ ጥገና")}: ${eq.nextServiceAt}` : ""}
                    {eq.warrantyUntil ? ` · ${t("Warranty", "ዋስትና")}: ${eq.warrantyUntil}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canManage && (
                    <select className={`${inputClass} w-auto`} value={eq.status} onChange={(e) => void send(`/equipment/${eq.id}`, "PATCH", { status: e.target.value })}>
                      <option value="OPERATIONAL">Operational</option>
                      <option value="MAINTENANCE">Maintenance</option>
                      <option value="OUT_OF_SERVICE">Out of service</option>
                      <option value="RETIRED">Retired</option>
                    </select>
                  )}
                  <button type="button" className={btnGhost} onClick={() => setTicketOpen(ticketOpen === eq.id ? null : eq.id)}>
                    {t("Report issue", "ብልሽት ሪፖርት")}
                  </button>
                </div>
              </div>

              {ticketOpen === eq.id && (
                <div className="grid gap-2 rounded-xl border border-border bg-tile/40 p-3 sm:grid-cols-4">
                  <input className={`${inputClass} sm:col-span-2`} placeholder={t("Issue title (e.g. Calibration drift)", "የብልሽት ርዕስ")} value={td.title ?? ""} onChange={(e) => setTicketDraft({ ...ticketDraft, [eq.id]: { ...td, title: e.target.value } })} />
                  <select className={inputClass} value={td.priority ?? "MEDIUM"} onChange={(e) => setTicketDraft({ ...ticketDraft, [eq.id]: { ...td, priority: e.target.value } })}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={(td.title?.trim().length ?? 0) < 3}
                    onClick={() => void send(`/equipment/${eq.id}/tickets`, "POST", { title: td.title, priority: td.priority ?? "MEDIUM", assignedTo: td.assignedTo || undefined }, () => { setTicketOpen(null); setTicketDraft({ ...ticketDraft, [eq.id]: {} }) })}
                  >
                    {t("Open ticket", "ክፈት")}
                  </button>
                </div>
              )}

              {eq.tickets.length > 0 && (
                <div className="space-y-1.5 border-t border-border pt-2">
                  {eq.tickets.map((tk) => (
                    <div key={tk.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tile/50 px-3 py-2 text-xs">
                      <span>
                        <strong>{tk.title}</strong> · {tk.priority} · {fmtDate(tk.reportedAt)}
                        {Number(tk.cost) > 0 ? ` · ${fmtMoney(tk.cost)}` : ""}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge tone={tk.status === "RESOLVED" ? "ok" : tk.status === "IN_PROGRESS" ? "info" : "warn"}>{tk.status}</Badge>
                        {canManage && tk.status !== "RESOLVED" && (
                          <>
                            {tk.status === "OPEN" && (
                              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => void send(`/equipment/tickets/${tk.id}`, "PATCH", { status: "IN_PROGRESS" })}>
                                {t("Start", "ጀምር")}
                              </button>
                            )}
                            <button type="button" className="font-semibold text-success hover:underline" onClick={() => void send(`/equipment/tickets/${tk.id}`, "PATCH", { status: "RESOLVED" })}>
                              {t("Resolve", "ፍታ")}
                            </button>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default function EquipmentPage() {
  return (
    <AppShell>
      <Equipment />
    </AppShell>
  )
}
