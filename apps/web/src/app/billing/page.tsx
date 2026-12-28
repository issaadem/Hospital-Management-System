"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { INVOICE_STATUS, PAY_METHOD, pick } from "@/lib/labels"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import type { InvoiceDetailData, InvoiceRow, PatientLite, ServiceItem } from "@/lib/types"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, invoiceTone, SearchBar } from "@/components/ui"

interface DraftLine {
  serviceItemId: string
  quantity: number
}

function NewInvoice({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [lines, setLines] = useState<DraftLine[]>([])
  const [choice, setChoice] = useState("")
  const [discount, setDiscount] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const services = useApi<ServiceItem[]>("/services")
  const privileged = user.role !== "RECEPTIONIST"
  const byId = new Map((services.data ?? []).map((s) => [s.id, s]))
  const svcName = (s?: ServiceItem) => (s ? (lang === "am" ? (s.nameAm ?? s.name) : s.name) : "")
  const subtotal = lines.reduce((sum, l) => sum + Number(byId.get(l.serviceItemId)?.price ?? 0) * l.quantity, 0)

  function addLine() {
    if (!choice) return
    setLines((prev) => (prev.some((l) => l.serviceItemId === choice) ? prev.map((l) => (l.serviceItemId === choice ? { ...l, quantity: l.quantity + 1 } : l)) : [...prev, { serviceItemId: choice, quantity: 1 }]))
    setChoice("")
  }

  async function create() {
    if (!patient || lines.length === 0) return
    setBusy(true)
    setError("")
    try {
      const b: Record<string, unknown> = { patientId: patient.id, lines }
      if (privileged && Number(discount) > 0) b.discount = Number(discount)
      const inv = await api<{ id: string }>("/invoices", { method: "POST", body: JSON.stringify(b) })
      onCreated(inv.id)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not create the invoice.", "ደረሰኙን መፍጠር አልተቻለም"))
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{t("New invoice", "አዲስ ደረሰኝ")}</h2>
      <Field label={t("Patient", "ታካሚ")}>
        {patient ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2.5">
            <span className="text-sm font-semibold">
              {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn}
            </span>
            <button type="button" onClick={() => setPatient(null)} className="text-xs font-semibold text-primary hover:underline">
              {t("Change", "ቀይር")}
            </button>
          </div>
        ) : (
          <PatientPicker onPick={setPatient} />
        )}
      </Field>
      <div className="flex gap-2">
        <select value={choice} onChange={(e) => setChoice(e.target.value)} className={inputClass}>
          <option value="">{t("Add a service...", "አገልግሎት ጨምር...")}</option>
          {services.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {svcName(s)} - {fmtMoney(s.price)}
            </option>
          ))}
        </select>
        <button type="button" onClick={addLine} disabled={!choice} className={btnGhost}>
          {t("Add", "ጨምር")}
        </button>
      </div>
      {lines.length > 0 && (
        <div className="space-y-2">
          {lines.map((l) => (
            <div key={l.serviceItemId} className="flex items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2 text-sm">
              <span className="min-w-0 truncate">{svcName(byId.get(l.serviceItemId))}</span>
              <span className="flex shrink-0 items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={l.quantity}
                  onChange={(e) => setLines((prev) => prev.map((x) => (x.serviceItemId === l.serviceItemId ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)))}
                  className="w-16 rounded-lg border border-border bg-surface px-2 py-1"
                />
                <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.serviceItemId !== l.serviceItemId))} className="text-xs font-semibold text-danger hover:underline">
                  {t("Remove", "አስወግድ")}
                </button>
              </span>
            </div>
          ))}
          <p className="text-right text-sm font-semibold">
            {t("Subtotal", "ድምር")}: {fmtMoney(subtotal)}
          </p>
        </div>
      )}
      {privileged && (
        <Field label={t("Discount (ETB)", "ቅናሽ (ብር)")}>
          <input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputClass} />
        </Field>
      )}
      <ErrorNote message={error} />
      <div className="flex gap-2">
        <button type="button" disabled={busy || !patient || lines.length === 0} onClick={() => void create()} className={btnPrimary}>
          {t("Create invoice", "ደረሰኝ ፍጠር")}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          {t("Cancel", "ሰርዝ")}
        </button>
      </div>
    </section>
  )
}

function InvoiceDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const [tick, setTick] = useState(0)
  const { data: inv, error: loadError, loading } = useApi<InvoiceDetailData>(`/invoices/${id}`, tick)
  const [amount, setAmount] = useState("")
  const [method, setMethod] = useState("CASH")
  const [reference, setReference] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  if (loading) return <div className="card p-6 text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</div>
  if (loadError || !inv) return <div className="card p-6 text-sm text-danger">{loadError || t("Not found.", "አልተገኘም")}</div>

  const balance = Number(inv.total) - Number(inv.paidAmount)
  const payable = inv.status === "ISSUED" || inv.status === "PARTIALLY_PAID"
  const canVoid = (user.role === "ACCOUNTANT" || user.role === "SUPER_ADMIN" || user.role === "BRANCH_ADMIN") && Number(inv.paidAmount) === 0 && inv.status !== "VOID"

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError("")
    try {
      await action()
      setAmount("")
      setReference("")
      setTick((n) => n + 1)
      onChanged()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong.", "ችግር ተፈጥሯል"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{inv.number}</h2>
          <p className="text-sm text-ink/60">
            {displayName(lang, inv.patient.fullName, inv.patient.fullNameAm)} ({inv.patient.mrn}) - {fmtDateTime(inv.createdAt)}
          </p>
        </div>
        <Badge tone={invoiceTone(inv.status)}>{pick(INVOICE_STATUS, inv.status, lang)}</Badge>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[22rem] text-left text-sm">
          <thead>
            <tr className="text-xs text-ink/60">
              <th className="pb-2 font-medium">{t("Service", "አገልግሎት")}</th>
              <th className="pb-2 text-right font-medium">{t("Qty", "ብዛት")}</th>
              <th className="pb-2 text-right font-medium">{t("Price", "ዋጋ")}</th>
              <th className="pb-2 text-right font-medium">{t("Total", "ጠቅላላ")}</th>
            </tr>
          </thead>
          <tbody>
            {inv.lines.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <td className="py-2">{l.description}</td>
                <td className="py-2 text-right">{l.quantity}</td>
                <td className="py-2 text-right">{fmtMoney(l.unitPrice)}</td>
                <td className="py-2 text-right">{fmtMoney(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="ml-auto max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><dt>{t("Subtotal", "ድምር")}</dt><dd>{fmtMoney(inv.subtotal)}</dd></div>
        {Number(inv.discount) > 0 && <div className="flex justify-between"><dt>{t("Discount", "ቅናሽ")}</dt><dd>-{fmtMoney(inv.discount)}</dd></div>}
        <div className="flex justify-between font-bold"><dt>{t("Total", "ጠቅላላ")}</dt><dd>{fmtMoney(inv.total)}</dd></div>
        <div className="flex justify-between"><dt>{t("Paid", "የተከፈለ")}</dt><dd>{fmtMoney(inv.paidAmount)}</dd></div>
        <div className="flex justify-between font-bold text-accent-dark"><dt>{t("Balance", "ቀሪ")}</dt><dd>{fmtMoney(balance)}</dd></div>
      </dl>
      {inv.payments.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-sm font-bold">{t("Payments", "ክፍያዎች")}</h3>
          {inv.payments.map((p) => (
            <p key={p.id} className="rounded-lg bg-tile px-3 py-1.5 text-sm">
              {fmtDateTime(p.createdAt)} - {fmtMoney(p.amount)} - {pick(PAY_METHOD, p.method, lang)}
              {p.reference ? ` - ${p.reference}` : ""}
            </p>
          ))}
        </div>
      )}
      {payable && (
        <div className="space-y-3 rounded-2xl border border-border p-4">
          <h3 className="text-sm font-bold">{t("Take a payment", "ክፍያ ተቀበል")}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("Amount (ETB)", "መጠን (ብር)")}>
              <input type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={String(balance)} className={inputClass} />
            </Field>
            <Field label={t("Method", "የክፍያ ዘዴ")}>
              <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
                {Object.keys(PAY_METHOD).map((m) => (
                  <option key={m} value={m}>
                    {pick(PAY_METHOD, m, lang)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Reference (optional)", "ማጣቀሻ (አማራጭ)")}>
              <input value={reference} onChange={(e) => setReference(e.target.value)} className={inputClass} maxLength={100} />
            </Field>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => api(`/invoices/${id}/payments`, { method: "POST", body: JSON.stringify({ amount: Number(amount || balance), method, reference: reference.trim() || undefined }) }))}
            className={btnPrimary}
          >
            {t("Receive payment", "ክፍያ ተቀበል")}
          </button>
        </div>
      )}
      <ErrorNote message={error} />
      {canVoid && (
        <button type="button" disabled={busy} onClick={() => void run(() => api(`/invoices/${id}/void`, { method: "POST" }))} className={btnDanger}>
          {t("Void invoice", "ደረሰኙን ሰርዝ")}
        </button>
      )}
    </section>
  )
}

function BillingView() {
  const { lang, t } = useLang()
  const [status, setStatus] = useState("")
  const [query, setQuery] = useState("")
  const [tick, setTick] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const list = useApi<InvoiceRow[]>(`/invoices?limit=150${status ? `&status=${status}` : ""}`, tick)
  const showRight = creating || selected !== null
  const q = query.trim().toLowerCase()
  const rows = (list.data ?? []).filter((i) =>
    !q ||
    i.number.toLowerCase().includes(q) ||
    i.patient.fullName.toLowerCase().includes(q) ||
    (i.patient.fullNameAm?.toLowerCase().includes(q) ?? false) ||
    i.patient.mrn.toLowerCase().includes(q),
  )

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("Billing", "ክፍያና ሂሳብ")}</h1>
        <button
          type="button"
          onClick={() => {
            setCreating(true)
            setSelected(null)
          }}
          className={btnPrimary}
        >
          {t("New invoice", "አዲስ ደረሰኝ")}
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
        <section className={`card space-y-3 p-4 ${showRight ? "hidden lg:block" : ""}`}>
          <SearchBar value={query} onChange={setQuery} placeholder={t("Search invoice #, patient or MRN...", "በደረሰኝ ቁጥር፣ ስም ወይም MRN ፈልግ...")} countLabel={`${rows.length}`}>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto`}>
              <option value="">{t("All invoices", "ሁሉም ደረሰኞች")}</option>
              {Object.keys(INVOICE_STATUS).map((s) => (
                <option key={s} value={s}>
                  {pick(INVOICE_STATUS, s, lang)}
                </option>
              ))}
            </select>
          </SearchBar>
          {list.loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
          {list.data && rows.length === 0 && <p className="text-sm text-ink/60">{t("No invoices match.", "የሚዛመድ ደረሰኝ የለም")}</p>}
          <div className="max-h-[65vh] space-y-1 overflow-y-auto">
            {rows.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => {
                  setSelected(i.id)
                  setCreating(false)
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${selected === i.id ? "bg-tile" : "hover:bg-tile"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{i.number}</span>
                  <span className="block truncate text-xs text-ink/60">{displayName(lang, i.patient.fullName, i.patient.fullNameAm)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold">{fmtMoney(i.total)}</span>
                  <Badge tone={invoiceTone(i.status)}>{pick(INVOICE_STATUS, i.status, lang)}</Badge>
                </span>
              </button>
            ))}
          </div>
        </section>
        <div className={showRight ? "" : "hidden lg:block"}>
          {showRight && (
            <button
              type="button"
              onClick={() => {
                setCreating(false)
                setSelected(null)
              }}
              className="mb-2 text-sm font-semibold text-primary hover:underline lg:hidden"
            >
              {t("Back to list", "ወደ ዝርዝር ተመለስ")}
            </button>
          )}
          {!showRight && <div className="card p-8 text-center text-sm text-ink/60">{t("Choose an invoice or create a new one.", "ደረሰኝ ይምረጡ ወይም አዲስ ይፍጠሩ")}</div>}
          {creating && (
            <NewInvoice
              onCancel={() => setCreating(false)}
              onCreated={(id) => {
                setCreating(false)
                setSelected(id)
                setTick((n) => n + 1)
              }}
            />
          )}
          {!creating && selected && <InvoiceDetail key={selected} id={selected} onChanged={() => setTick((n) => n + 1)} />}
        </div>
      </div>
    </>
  )
}

export default function BillingPage() {
  return (
    <AppShell>
      <BillingView />
    </AppShell>
  )
}