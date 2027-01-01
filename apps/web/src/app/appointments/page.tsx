"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import VisitPanel from "@/components/VisitPanel"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { APPT_STATUS, pick } from "@/lib/labels"
import { displayName, fmtTime, shiftDate, todayAddis } from "@/lib/format"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import type { AppointmentRow, DoctorListItem, PatientLite } from "@/lib/types"
import { apptTone, Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"

function BookingCard({ doctors, onBooked }: { doctors: DoctorListItem[]; onBooked: (date: string) => void }) {
  const { lang, t } = useLang()
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [doctorId, setDoctorId] = useState("")
  const [date, setDate] = useState(() => shiftDate(todayAddis(), 1))
  const [slot, setSlot] = useState("")
  const [reason, setReason] = useState("")
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [done, setDone] = useState("")
  const [busy, setBusy] = useState(false)
  const slots = useApi<{ slots: string[] }>(doctorId ? `/doctors/${doctorId}/slots?date=${date}` : null, tick)

  async function book() {
    if (!patient || !doctorId || !slot) return
    setBusy(true)
    setError("")
    setDone("")
    try {
      await api("/appointments", { method: "POST", body: JSON.stringify({ patientId: patient.id, doctorId, scheduledAt: slot, reason: reason.trim() || undefined }) })
      setDone(t("Appointment booked.", "ቀጠሮው ተይዟል"))
      setSlot("")
      setReason("")
      setTick((n) => n + 1)
      onBooked(date)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not book.", "ቀጠሮ መያዝ አልተቻለም"))
      setTick((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{t("Book an appointment", "ቀጠሮ ይያዙ")}</h2>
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
      <Field label={t("Doctor", "ሐኪም")}>
        <select
          value={doctorId}
          onChange={(e) => {
            setDoctorId(e.target.value)
            setSlot("")
          }}
          className={inputClass}
        >
          <option value="">{t("Choose...", "ይምረጡ...")}</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {displayName(lang, d.user.fullName, d.user.fullNameAm)} - {d.specialty}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("Date", "ቀን")}>
        <input
          type="date"
          value={date}
          min={todayAddis()}
          onChange={(e) => {
            setDate(e.target.value)
            setSlot("")
          }}
          className={inputClass}
        />
      </Field>
      {doctorId && (
        <div>
          <p className="mb-2 text-xs font-medium text-ink/60">{t("Free times", "ነጻ ሰዓቶች")}</p>
          {slots.loading && <p className="text-sm text-ink/60">{t("Checking...", "በመፈተሽ ላይ...")}</p>}
          {slots.data && slots.data.slots.length === 0 && <p className="text-sm text-ink/60">{t("No free times on this day.", "በዚህ ቀን ነጻ ሰዓት የለም")}</p>}
          <div className="grid grid-cols-4 gap-2">
            {slots.data?.slots.map((s) => (
              <button key={s} type="button" onClick={() => setSlot(s)} aria-pressed={slot === s} className={`rounded-xl border py-2 text-sm font-semibold transition-colors ${slot === s ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:border-primary"}`}>
                {fmtTime(s)}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={t("Reason (optional)", "ምክንያት (አማራጭ)")}>
        <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} maxLength={300} />
      </Field>
      <ErrorNote message={error} />
      {done && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{done}</p>}
      <button type="button" disabled={busy || !patient || !doctorId || !slot} onClick={() => void book()} className={`${btnPrimary} w-full`}>
        {t("Book appointment", "ቀጠሮ ያዝ")}
      </button>
    </section>
  )
}

function AppointmentsView() {
  const { lang, t } = useLang()
  const user = useUser()
  const [date, setDate] = useState(todayAddis)
  const [doctorFilter, setDoctorFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")
  const [tick, setTick] = useState(0)
  const [visitId, setVisitId] = useState<string | null>(null)
  const [error, setError] = useState("")

  const isDoctor = user.role === "DOCTOR"
  const frontDesk = FRONT_DESK.includes(user.role)
  const canConsult = CLINICAL.includes(user.role)
  const doctors = useApi<DoctorListItem[]>("/doctors")
  const appts = useApi<AppointmentRow[]>(`/appointments?date=${date}${doctorFilter && !isDoctor ? `&doctorId=${doctorFilter}` : ""}`, tick)

  const allAppts = appts.data ?? []
  const q = search.trim().toLowerCase()
  const filteredAppts = allAppts.filter((a) => {
    const matchStatus = !statusFilter || a.status === statusFilter
    const pName = a.patient?.fullName?.toLowerCase() ?? ""
    const pNameAm = a.patient?.fullNameAm?.toLowerCase() ?? ""
    const mrn = a.patient?.mrn?.toLowerCase() ?? ""
    const phone = a.patient?.phone?.toLowerCase() ?? ""
    const reason = a.reason?.toLowerCase() ?? ""
    const matchQuery = !q || pName.includes(q) || pNameAm.includes(q) || mrn.includes(q) || phone.includes(q) || reason.includes(q)
    return matchStatus && matchQuery
  })
  const waitingCount = allAppts.filter((a) => a.status === "CHECKED_IN").length
  const inProgressCount = allAppts.filter((a) => a.status === "IN_PROGRESS").length
  const completedCount = allAppts.filter((a) => a.status === "COMPLETED").length

  async function act(id: string, action: "check-in" | "cancel" | "no-show") {
    setError("")
    try {
      await api(`/appointments/${id}/${action}`, { method: "POST" })
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong.", "ችግር ተፈጥሯል"))
    }
  }

  async function startVisit(appointmentId: string) {
    setError("")
    try {
      const v = await api<{ id: string }>("/visits", { method: "POST", body: JSON.stringify({ appointmentId }) })
      setVisitId(v.id)
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Something went wrong.", "ችግር ተፈጥሯል"))
    }
  }

  if (visitId) {
    return (
      <VisitPanel
        visitId={visitId}
        onClose={() => {
          setVisitId(null)
          setTick((n) => n + 1)
        }}
      />
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("Appointments", "ቀጠሮዎች")}</h1>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="neutral">{t("Total", "ጠቅላላ")}: {allAppts.length}</Badge>
          <Badge tone="info">{t("Checked in", "ተመዝግቧል")}: {waitingCount}</Badge>
          <Badge tone="warn">{t("In consultation", "በምርመራ ላይ")}: {inProgressCount}</Badge>
          <Badge tone="ok">{t("Completed", "ተጠናቋል")}: {completedCount}</Badge>
        </div>
      </div>
      <div className={`grid gap-4 ${frontDesk ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : ""} lg:items-start`}>
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t("Day", "ቀን")}>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            {!isDoctor && (
              <Field label={t("Doctor", "ሐኪም")}>
                <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className={inputClass}>
                  <option value="">{t("All doctors", "ሁሉም ሐኪሞች")}</option>
                  {doctors.data?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {displayName(lang, d.user.fullName, d.user.fullNameAm)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <button type="button" onClick={() => setDate(todayAddis())} className={btnGhost}>
              {t("Today", "ዛሬ")}
            </button>
            <button type="button" onClick={() => setDate(shiftDate(todayAddis(), 1))} className={btnGhost}>
              {t("Tomorrow", "ነገ")}
            </button>
          </div>
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder={t("Search patient name, MRN, phone or reason...", "በታካሚ ስም፣ MRN፣ ስልክ ወይም ምክንያት ፈልግ...")}
            countLabel={`${filteredAppts.length}`}
          >
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputClass} w-auto`}>
              <option value="">{t("All statuses", "ሁሉም ሁኔታዎች")}</option>
              {Object.keys(APPT_STATUS).map((s) => (
                <option key={s} value={s}>
                  {pick(APPT_STATUS, s, lang)}
                </option>
              ))}
            </select>
          </SearchBar>
          <ErrorNote message={error} />
          {appts.loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
          {appts.data && filteredAppts.length === 0 && <p className="text-sm text-ink/60">{t("No appointments match.", "በዚህ ቀን ቀጠሮ የለም")}</p>}
          <div className="space-y-3">
            {filteredAppts.map((a) => {
              const patientName = displayName(lang, a.patient?.fullName, a.patient?.fullNameAm) || t("Unnamed patient", "ስም ያልተመዘገበ ታካሚ")
              const doctorName = displayName(lang, a.doctor?.user?.fullName, a.doctor?.user?.fullNameAm)
              return (
              <div key={a.id} className="space-y-2.5 rounded-2xl border border-border bg-tile/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl bg-primary px-3 py-1.5 text-sm font-bold text-on-primary">{fmtTime(a.scheduledAt)}</span>
                    {a.queueNumber !== null && (
                      <span className="rounded-full bg-peach px-3 py-1 text-xs font-bold text-accent-dark">
                        {t("Queue", "ተራ")} #{a.queueNumber}
                      </span>
                    )}
                    <Badge tone="neutral">{a.patient.mrn}</Badge>
                  </div>
                  <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>
                </div>
                <div className="space-y-0.5">
                  <p className="text-base font-bold text-ink">
                    <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-ink/50">{t("Patient", "ታካሚ")}:</span>
                    {patientName}
                    {lang === "am" && a.patient.fullNameAm?.trim() && a.patient.fullName?.trim() && a.patient.fullNameAm.trim() !== a.patient.fullName.trim() && (
                      <span className="ml-2 text-xs font-normal text-ink/55">({a.patient.fullName})</span>
                    )}
                  </p>
                  <p className="text-xs text-ink/60">
                    {a.patient.phone ? `${a.patient.phone}` : t("No phone", "ስልክ የለም")}
                    {!isDoctor && doctorName ? ` · ${t("Doctor", "ሐኪም")}: ${doctorName}` : ""}
                  </p>
                </div>
                {a.reason && (
                  <p className="rounded-xl bg-surface px-3 py-2 text-sm text-ink/80">
                    <span className="mr-1 text-xs font-semibold text-ink/50">{t("Reason", "ምክንያት")}:</span>
                    {a.reason}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {frontDesk && a.status === "SCHEDULED" && (
                    <>
                      <button type="button" onClick={() => void act(a.id, "check-in")} className={btnPrimary}>
                        {t("Check in", "መምጣቱን መዝግብ")}
                      </button>
                      <button type="button" onClick={() => void act(a.id, "no-show")} className={btnGhost}>
                        {t("No show", "አልመጣም")}
                      </button>
                    </>
                  )}
                  {frontDesk && (a.status === "SCHEDULED" || a.status === "CHECKED_IN") && (
                    <button type="button" onClick={() => void act(a.id, "cancel")} className={btnDanger}>
                      {t("Cancel", "ሰርዝ")}
                    </button>
                  )}
                  {canConsult && a.status === "CHECKED_IN" && (
                    <button type="button" onClick={() => void startVisit(a.id)} className={btnPrimary}>
                      {t("Start consultation", "ምርመራ ጀምር")}
                    </button>
                  )}
                  {canConsult && a.visit && (
                    <button type="button" onClick={() => setVisitId(a.visit?.id ?? null)} className={btnGhost}>
                      {t("Open consultation", "ምርመራውን ክፈት")}
                    </button>
                  )}
                </div>
              </div>
              )
            })}
          </div>
        </section>
        {frontDesk && (
          <BookingCard
            doctors={doctors.data ?? []}
            onBooked={(d) => {
              setDate(d)
              setTick((n) => n + 1)
            }}
          />
        )}
      </div>
    </>
  )
}

export default function AppointmentsPage() {
  return (
    <AppShell>
      <AppointmentsView />
    </AppShell>
  )
}