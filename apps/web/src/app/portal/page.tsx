"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { APPT_STATUS, INVOICE_STATUS, PAY_METHOD, pick } from "@/lib/labels"
import { displayName, fmtDate, fmtDateTime, fmtMoney, fmtTime, shiftDate, todayAddis } from "@/lib/format"
import { apptTone, Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, invoiceTone } from "@/components/ui"
import type { PatientLite } from "@/lib/types"

type PortalData = {
  patient: {
    id: string; mrn: string; fullName: string; fullNameAm: string | null; gender: string; dateOfBirth: string;
    phone: string | null; bloodGroup: string | null; allergies: string | null; insuranceProvider: string | null;
    branch: { name: string; nameAm: string | null; phone: string | null };
  }
  appointments: { id: string; scheduledAt: string; status: string; reason: string | null; queueNumber: number | null; doctor: { specialty: string; user: { fullName: string; fullNameAm: string | null } } }[]
  visits: {
    id: string; createdAt: string; status: string; chiefComplaint: string; diagnosis: string | null; plan: string | null; followUpDate: string | null;
    doctor: { specialty: string; user: { fullName: string; fullNameAm: string | null } };
    prescriptions: { id: string; drugName: string; dosage: string; frequency: string; duration: string; instructions: string | null }[];
    labOrders: { id: string; testName: string; result: string | null; resultAt: string | null }[];
  }[]
  radiology: { id: string; modality: string; bodyPart: string; status: string; report: string | null; createdAt: string }[]
  invoices: {
    id: string; number: string; status: string; total: string; paidAmount: string; createdAt: string;
    lines: { id: string; description: string; quantity: number; lineTotal: string }[];
    payments: { id: string; amount: string; method: string; createdAt: string }[];
  }[]
}

type PortalDoctor = { id: string; specialty: string; consultationFee: string; user: { fullName: string; fullNameAm: string | null } }

function AdminLinkView() {
  const { lang, t } = useLang()
  const [tick, setTick] = useState(0)
  const [userId, setUserId] = useState("")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const data = useApi<{
    portalUsers: { id: string; email: string; fullName: string; isActive: boolean }[]
    linkedPatients: { id: string; mrn: string; fullName: string; fullNameAm: string | null; userId: string }[]
  }>("/portal/links", tick)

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

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Patient portal access", "የታካሚ ፖርታል መዳረሻ")}</h1>
      <p className="text-sm text-ink/60">
        {t("Create a PATIENT login on the Admin page, then link it to the patient's MRN here so they can view their own appointments, results, prescriptions, and bills.", "በአስተዳደር ገጽ ላይ የታካሚ መለያ ይፍጠሩና እዚህ ከMRN ጋር ያገናኙ።")}
      </p>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      <section className="card space-y-3 p-5">
        <h2 className="text-lg font-bold">{t("Link login to patient record", "መለያ ከታካሚ መዝገብ ጋር አገናኝ")}</h2>
        <Field label={t("Patient login account", "የታካሚ መለያ")}>
          <select className={inputClass} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">{t("Choose account...", "መለያ ይምረጡ...")}</option>
            {data.data?.portalUsers.map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.email})</option>)}
          </select>
        </Field>
        {patient ? (
          <button type="button" className={btnGhost} onClick={() => setPatient(null)}>
            {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
          </button>
        ) : (
          <PatientPicker onPick={setPatient} />
        )}
        <button
          type="button"
          className={btnPrimary}
          disabled={!userId || !patient}
          onClick={() => void send("/portal/link", "POST", { userId, patientId: patient!.id }, () => { setUserId(""); setPatient(null) })}
        >
          {t("Link account", "መለያ አገናኝ")}
        </button>
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="text-lg font-bold">{t("Linked accounts", "የተገናኙ መለያዎች")}</h2>
        {data.data?.linkedPatients.length === 0 && <p className="text-sm text-ink/60">{t("No portal accounts linked yet.", "እስካሁን የተገናኘ መለያ የለም")}</p>}
        {data.data?.linkedPatients.map((lp) => {
          const u = data.data?.portalUsers.find((x) => x.id === lp.userId)
          return (
            <div key={lp.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm first:border-t-0">
              <span><strong>{displayName(lang, lp.fullName, lp.fullNameAm)}</strong> ({lp.mrn}) ↔ {u ? `${u.fullName} (${u.email})` : lp.userId}</span>
              <button type="button" className={btnDanger} onClick={() => void send(`/portal/link/${lp.id}`, "DELETE")}>
                {t("Unlink", "አቋርጥ")}
              </button>
            </div>
          )
        })}
      </section>
    </div>
  )
}

function PatientView() {
  const { lang, t } = useLang()
  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<"appointments" | "records" | "billing">("appointments")
  const [doctorId, setDoctorId] = useState("")
  const [date, setDate] = useState(() => shiftDate(todayAddis(), 1))
  const [slot, setSlot] = useState("")
  const [reason, setReason] = useState("")
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const me = useApi<PortalData>("/portal/me", tick)
  const doctors = useApi<PortalDoctor[]>("/portal/doctors", tick)
  const slots = useApi<{ slots: string[] }>(doctorId ? `/portal/doctors/${doctorId}/slots?date=${date}` : null, tick)

  async function book() {
    setError("")
    setMessage("")
    try {
      await api("/portal/appointments", { method: "POST", body: JSON.stringify({ doctorId, scheduledAt: slot, reason: reason || undefined }) })
      setMessage(t("Appointment booked.", "ቀጠሮዎ ተይዟል"))
      setSlot("")
      setReason("")
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  async function cancel(id: string) {
    setError("")
    setMessage("")
    try {
      await api(`/portal/appointments/${id}/cancel`, { method: "POST" })
      setMessage(t("Appointment cancelled.", "ቀጠሮው ተሰርዟል"))
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  if (me.loading) return <div className="card p-6 text-sm text-ink/60">{t("Loading your records...", "መረጃዎ በመጫን ላይ...")}</div>
  if (me.error || !me.data) return <ErrorNote message={me.error || t("Account not linked to a patient record.", "መለያዎ ከታካሚ መዝገብ ጋር አልተገናኘም")} />

  const p = me.data.patient
  return (
    <div className="space-y-4">
      <section className="card space-y-2 p-5">
        <p className="text-xs font-semibold text-primary">{displayName(lang, p.branch.name, p.branch.nameAm)}</p>
        <h1 className="text-2xl font-bold">{displayName(lang, p.fullName, p.fullNameAm)}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="info">MRN: {p.mrn}</Badge>
          {p.bloodGroup && <Badge tone="bad">{p.bloodGroup}</Badge>}
          {p.insuranceProvider && <Badge tone="ok">{p.insuranceProvider}</Badge>}
        </div>
        {p.allergies && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">{t("Allergies", "አለርጂ")}: {p.allergies}</p>}
      </section>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={tab === "appointments" ? btnPrimary : btnGhost} onClick={() => setTab("appointments")}>
          {t("Appointments", "ቀጠሮዎች")} ({me.data.appointments.length})
        </button>
        <button type="button" className={tab === "records" ? btnPrimary : btnGhost} onClick={() => setTab("records")}>
          {t("Visits & results", "ምርመራና ውጤቶች")} ({me.data.visits.length + me.data.radiology.length})
        </button>
        <button type="button" className={tab === "billing" ? btnPrimary : btnGhost} onClick={() => setTab("billing")}>
          {t("Invoices", "ደረሰኞች")} ({me.data.invoices.length})
        </button>
      </div>

      {tab === "appointments" && (
        <div className="space-y-4">
          <section className="card space-y-3 p-5">
            <h2 className="text-lg font-bold">{t("Book an appointment", "ቀጠሮ ይያዙ")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Doctor", "ሐኪም")}>
                <select className={inputClass} value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setSlot("") }}>
                  <option value="">{t("Choose...", "ይምረጡ...")}</option>
                  {doctors.data?.map((d) => <option key={d.id} value={d.id}>{displayName(lang, d.user.fullName, d.user.fullNameAm)} - {d.specialty} ({fmtMoney(d.consultationFee)})</option>)}
                </select>
              </Field>
              <Field label={t("Date", "ቀን")}>
                <input type="date" min={todayAddis()} className={inputClass} value={date} onChange={(e) => { setDate(e.target.value); setSlot("") }} />
              </Field>
            </div>
            {doctorId && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.data?.slots.map((s) => (
                  <button key={s} type="button" onClick={() => setSlot(s)} className={`rounded-xl border py-2 text-sm font-semibold ${slot === s ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:border-primary"}`}>
                    {fmtTime(s)}
                  </button>
                ))}
                {slots.data && slots.data.slots.length === 0 && <p className="col-span-full text-sm text-ink/60">{t("No free times on this day.", "በዚህ ቀን ነጻ ሰዓት የለም")}</p>}
              </div>
            )}
            <input className={inputClass} placeholder={t("Reason (optional)", "ምክንያት (አማራጭ)")} value={reason} onChange={(e) => setReason(e.target.value)} />
            <button type="button" className={btnPrimary} disabled={!doctorId || !slot} onClick={() => void book()}>
              {t("Book appointment", "ቀጠሮ ያዝ")}
            </button>
          </section>

          <div className="space-y-2">
            {me.data.appointments.map((a) => (
              <section key={a.id} className="card flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <div>
                  <p className="font-bold">{fmtDateTime(a.scheduledAt)} — {displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)}</p>
                  <p className="text-ink/60">{a.doctor.specialty}{a.reason ? ` · ${a.reason}` : ""}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>
                  {a.status === "SCHEDULED" && (
                    <button type="button" className={btnDanger} onClick={() => void cancel(a.id)}>{t("Cancel", "ሰርዝ")}</button>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}

      {tab === "records" && (
        <div className="space-y-3">
          {me.data.visits.map((v) => (
            <section key={v.id} className="card space-y-2 p-5 text-sm">
              <p className="font-bold">{fmtDate(v.createdAt)} — {displayName(lang, v.doctor.user.fullName, v.doctor.user.fullNameAm)} ({v.doctor.specialty})</p>
              <p><strong>{t("Diagnosis", "የምርመራ ውጤት")}:</strong> {v.diagnosis ?? "-"}</p>
              {v.plan && <p><strong>{t("Plan", "እቅድ")}:</strong> {v.plan}</p>}
              {v.prescriptions.map((rx) => <p key={rx.id}>℞ {rx.drugName}, {rx.dosage}, {rx.frequency}, {rx.duration}</p>)}
              {v.labOrders.map((lo) => <p key={lo.id} className="rounded-lg bg-tile px-3 py-1.5"><strong>{lo.testName}:</strong> {lo.result ?? t("Pending", "በመጠበቅ ላይ")}</p>)}
            </section>
          ))}
          {me.data.radiology.map((r) => (
            <section key={r.id} className="card space-y-2 p-5 text-sm">
              <p className="font-bold">{r.modality} — {r.bodyPart} ({fmtDate(r.createdAt)})</p>
              {r.report ? <p className="rounded-lg bg-tile px-3 py-2">{r.report}</p> : <p className="text-ink/60">{r.status}</p>}
            </section>
          ))}
        </div>
      )}

      {tab === "billing" && (
        <div className="space-y-3">
          {me.data.invoices.map((inv) => {
            const balance = Math.max(0, Number(inv.total) - Number(inv.paidAmount))
            return (
              <section key={inv.id} className="card space-y-2 p-5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{inv.number} · {fmtDate(inv.createdAt)}</p>
                  <Badge tone={invoiceTone(inv.status)}>{pick(INVOICE_STATUS, inv.status, lang)}</Badge>
                </div>
                {inv.lines.map((l) => <p key={l.id}>{l.quantity} × {l.description}: {fmtMoney(l.lineTotal)}</p>)}
                <p className="font-bold">{t("Total", "ድምር")}: {fmtMoney(inv.total)} · {t("Paid", "የተከፈለ")}: {fmtMoney(inv.paidAmount)} · {t("Balance", "ቀሪ")}: {fmtMoney(balance)}</p>
                {inv.payments.map((pay) => <p key={pay.id} className="text-xs text-ink/60">{fmtDate(pay.createdAt)} · {fmtMoney(pay.amount)} · {pick(PAY_METHOD, pay.method, lang)}</p>)}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function PortalContent() {
  const role = String(useUser().role)
  if (role === "PATIENT") return <PatientView />
  return <AdminLinkView />
}

export default function PortalPage() {
  return (
    <AppShell>
      <PortalContent />
    </AppShell>
  )
}
