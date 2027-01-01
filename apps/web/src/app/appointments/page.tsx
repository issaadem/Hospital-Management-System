"use client"
import { useState } from "react"
import Link from "next/link"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import VisitPanel from "@/components/VisitPanel"
import { PageHeader, Tile, useViewMode } from "@/components/view"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { APPT_STATUS, GENDER, pick } from "@/lib/labels"
import { ageOf, displayName, fmtDate, fmtTime, shiftDate, todayAddis } from "@/lib/format"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import type { AppointmentRow, DoctorListItem, PatientLite } from "@/lib/types"
import { apptTone, Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"

const isMorning = (iso: string) => fmtTime(iso) < "12:00"

function BookingCard({ doctors, onBooked }: { doctors: DoctorListItem[]; onBooked: (date: string) => void }) {
  const { lang, t } = useLang()
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [doctorId, setDoctorId] = useState("")
  const [date, setDate] = useState(() => shiftDate(todayAddis(), 1))
  const [slot, setSlot] = useState("")
  const [reason, setReason] = useState("")
  const [priority, setPriority] = useState(false)
  const [tick, setTick] = useState(0)
  const [error, setError] = useState("")
  const [done, setDone] = useState("")
  const [busy, setBusy] = useState(false)
  const slots = useApi<{ slots: string[] }>(doctorId ? `/doctors/${doctorId}/slots?date=${date}` : null, tick)
  const doctor = doctors.find((d) => d.id === doctorId)
  const today = todayAddis()
  const quickDays = [0, 1, 2, 3].map((n) => shiftDate(today, n))
  const free = slots.data?.slots ?? []

  function chooseDate(next: string) {
    setDate(next)
    setSlot("")
  }

  async function book() {
    if (!patient || !doctorId || !slot) return
    setBusy(true)
    setError("")
    setDone("")
    try {
      await api("/appointments", { method: "POST", body: JSON.stringify({ patientId: patient.id, doctorId, scheduledAt: slot, reason: reason.trim() || undefined, priority }) })
      setDone(t("Appointment booked.", "ቀጠሮው ተይዟል"))
      setPatient(null)
      setSlot("")
      setReason("")
      setPriority(false)
      setTick((n) => n + 1)
      onBooked(date)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not book.", "ቀጠሮ መያዝ አልተቻለም"))
      setTick((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }

  const slotGroup = (title: string, list: string[]) =>
    list.length > 0 && (
      <div>
        <p className="mb-1.5 text-xs text-ink/50">{title}</p>
        <div className="grid grid-cols-4 gap-2">
          {list.map((s) => (
            <button key={s} type="button" onClick={() => setSlot(s)} aria-pressed={slot === s} className={`rounded-xl border py-2 text-sm font-semibold transition-colors ${slot === s ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:border-primary"}`}>
              {fmtTime(s)}
            </button>
          ))}
        </div>
      </div>
    )

  const step = (n: number, title: string) => (
    <p className="flex items-center gap-2 text-sm font-bold">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-tile text-xs text-primary">{n}</span>
      {title}
    </p>
  )

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{t("Book an appointment", "ቀጠሮ ይያዙ")}</h2>
      {step(1, t("Patient", "ታካሚ"))}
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
      {step(2, t("Doctor and day", "ሐኪምና ቀን"))}
      <select
        value={doctorId}
        aria-label={t("Doctor", "ሐኪም")}
        onChange={(e) => {
          setDoctorId(e.target.value)
          setSlot("")
        }}
        className={inputClass}
      >
        <option value="">{t("Choose a doctor...", "ሐኪም ይምረጡ...")}</option>
        {doctors.map((d) => (
          <option key={d.id} value={d.id}>
            {displayName(lang, d.user.fullName, d.user.fullNameAm)} - {d.specialty}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        {quickDays.map((d, i) => (
          <button key={d} type="button" onClick={() => chooseDate(d)} aria-pressed={date === d} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${date === d ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:border-primary"}`}>
            {i === 0 ? t("Today", "ዛሬ") : i === 1 ? t("Tomorrow", "ነገ") : fmtDate(d).slice(0, 6)}
          </button>
        ))}
      </div>
      <input type="date" aria-label={t("Date", "ቀን")} value={date} min={today} onChange={(e) => chooseDate(e.target.value)} className={inputClass} />
      {step(3, t("Time", "ሰዓት"))}
      {!doctorId && <p className="text-sm text-ink/50">{t("Choose a doctor to see free times.", "ነጻ ሰዓቶችን ለማየት ሐኪም ይምረጡ")}</p>}
      {slots.loading && <p className="text-sm text-ink/60">{t("Checking...", "በመፈተሽ ላይ...")}</p>}
      {slots.data && free.length === 0 && <p className="text-sm text-ink/60">{t("No free times on this day.", "በዚህ ቀን ነጻ ሰዓት የለም")}</p>}
      {slotGroup(t("Morning", "ጠዋት"), free.filter(isMorning))}
      {slotGroup(t("Afternoon", "ከሰዓት"), free.filter((s) => !isMorning(s)))}
      <Field label={t("Reason (optional)", "ምክንያት (አማራጭ)")}>
        <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} maxLength={300} />
      </Field>
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" checked={priority} onChange={(e) => setPriority(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
        {t("Priority patient (elderly, pregnant, very ill)", "ቅድሚያ የሚሰጠው (አዛውንት፣ ነፍሰ ጡር፣ በጣም የታመመ)")}
      </label>
      {patient && doctor && slot && (
        <p className="rounded-xl bg-peach px-3 py-2 text-sm">
          {displayName(lang, patient.fullName, patient.fullNameAm)} · {displayName(lang, doctor.user.fullName, doctor.user.fullNameAm)} · {fmtDate(slot)} {fmtTime(slot)}
        </p>
      )}
      <ErrorNote message={error} />
      {done && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{done}</p>}
      <button type="button" disabled={busy || !patient || !doctorId || !slot} onClick={() => void book()} className={`${btnPrimary} w-full`}>
        {t("Book appointment", "ቀጠሮ ያዝ")}
      </button>
    </section>
  )
}

type Action = "check-in" | "cancel" | "no-show" | "priority" | "normal"

function AppointmentCard({ a, onAct, onStart, onOpen }: { a: AppointmentRow; onAct: (a: AppointmentRow, action: Action) => void; onStart: (id: string) => void; onOpen: (visitId: string) => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const { detailed } = useViewMode()
  const [opened, setOpened] = useState(false)
  const full = detailed || opened
  const isDoctor = user.role === "DOCTOR"
  const frontDesk = FRONT_DESK.includes(user.role)
  const canConsult = CLINICAL.includes(user.role)
  const p = a.patient
  const name = displayName(lang, p.fullName, p.fullNameAm) || t("Unnamed patient", "ስም ያልተመዘገበ ታካሚ")
  const doctorName = displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)
  const waiting = a.status === "SCHEDULED" || a.status === "CHECKED_IN"

  const fact = (label: string, value: string) => (
    <div>
      <dt className="text-xs text-ink/50">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )

  return (
    <div className={`space-y-2.5 rounded-2xl border p-3.5 ${a.priority && waiting ? "border-accent bg-peach/40" : "border-border bg-tile/40"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="rounded-xl bg-primary px-3 py-1.5 text-sm font-bold text-on-primary">{fmtTime(a.scheduledAt)}</span>
        <div className="min-w-40 flex-1">
          <p className="truncate font-bold">{name}</p>
          <p className="truncate text-xs text-ink/60">
            {p.mrn}
            {!isDoctor && doctorName ? ` · ${doctorName}` : ""}
          </p>
        </div>
        {a.priority && waiting && <Badge tone="warn">{t("Priority", "ቅድሚያ")}</Badge>}
        {a.queueNumber !== null && (
          <span className="rounded-full bg-peach px-3 py-1 text-xs font-bold text-accent-dark">
            {t("Queue", "ተራ")} #{a.queueNumber}
          </span>
        )}
        <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>
      </div>

      {full && (
        <>
          {p.allergies && (
            <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
              {t("Allergies", "አለርጂ")}: {p.allergies}
            </p>
          )}
          <dl className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 text-sm sm:grid-cols-4">
            {fact(t("Gender / age", "ጾታ / ዕድሜ"), `${p.gender ? pick(GENDER, p.gender, lang) : "-"} · ${p.dateOfBirth ? ageOf(p.dateOfBirth) : "-"}`)}
            {fact(t("Phone", "ስልክ"), p.phone ?? "-")}
            {fact(t("Blood group", "የደም ዓይነት"), p.bloodGroup ?? "-")}
            {fact(t("Length", "ርዝመት"), `${a.durationMin} ${t("min", "ደቂቃ")}`)}
            {fact(t("Specialty", "ሙያ"), a.doctor.specialty)}
            {fact(t("Booked on", "የተያዘበት"), fmtDate(a.createdAt))}
            {fact(t("Checked in", "የመጣበት ሰዓት"), a.checkedInAt ? fmtTime(a.checkedInAt) : "-")}
            {fact(t("Seen", "የታየበት"), a.visit ? fmtTime(a.visit.createdAt) : "-")}
          </dl>
        </>
      )}
      {a.reason && (
        <p className="text-sm text-ink/80">
          <span className="mr-1 text-xs font-semibold text-ink/50">{t("Reason", "ምክንያት")}:</span>
          {a.reason}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {frontDesk && a.status === "SCHEDULED" && (
          <button type="button" onClick={() => onAct(a, "check-in")} className={btnPrimary}>
            {t("Check in", "መምጣቱን መዝግብ")}
          </button>
        )}
        {canConsult && a.status === "CHECKED_IN" && (
          <button type="button" onClick={() => onStart(a.id)} className={btnPrimary}>
            {t("Start consultation", "ምርመራ ጀምር")}
          </button>
        )}
        {canConsult && a.visit && (
          <button type="button" onClick={() => onOpen(a.visit?.id ?? "")} className={btnGhost}>
            {t("Open consultation", "ምርመራውን ክፈት")}
          </button>
        )}
        {full && frontDesk && waiting && (
          <button type="button" onClick={() => onAct(a, a.priority ? "normal" : "priority")} className={btnGhost}>
            {a.priority ? t("Remove priority", "ቅድሚያውን አንሳ") : t("Make priority", "ቅድሚያ ስጥ")}
          </button>
        )}
        {full && frontDesk && a.status === "SCHEDULED" && (
          <button type="button" onClick={() => onAct(a, "no-show")} className={btnGhost}>
            {t("No show", "አልመጣም")}
          </button>
        )}
        {full && frontDesk && waiting && (
          <button type="button" onClick={() => onAct(a, "cancel")} className={btnDanger}>
            {t("Cancel", "ሰርዝ")}
          </button>
        )}
        {full && user.role !== "ACCOUNTANT" && (
          <Link href="/patients" className="text-xs font-semibold text-primary hover:underline">
            {t("Patient records", "የታካሚ መዝገብ")}
          </Link>
        )}
        {!detailed && (
          <button type="button" onClick={() => setOpened((v) => !v)} aria-expanded={opened} className="ml-auto text-xs font-semibold text-primary hover:underline">
            {opened ? t("Less", "አሳንስ") : t("More", "ተጨማሪ")}
          </button>
        )}
      </div>
    </div>
  )
}

type Filter = "" | "SCHEDULED" | "CHECKED_IN" | "IN_PROGRESS" | "COMPLETED" | "MISSED"

function AppointmentsView() {
  const { lang, t } = useLang()
  const user = useUser()
  const { detailed } = useViewMode()
  const [date, setDate] = useState(todayAddis)
  const [doctorFilter, setDoctorFilter] = useState("")
  const [statusFilter, setStatusFilter] = useState<Filter>("")
  const [search, setSearch] = useState("")
  const [tick, setTick] = useState(0)
  const [visitId, setVisitId] = useState<string | null>(null)
  const [error, setError] = useState("")

  const isDoctor = user.role === "DOCTOR"
  const frontDesk = FRONT_DESK.includes(user.role)
  const doctors = useApi<DoctorListItem[]>("/doctors")
  const appts = useApi<AppointmentRow[]>(`/appointments?date=${date}`, tick)

  const all = appts.data ?? []
  const q = search.trim().toLowerCase()
  const missed = (s: string) => s === "CANCELLED" || s === "NO_SHOW"
  const ofDoctor = all.filter((a) => !doctorFilter || a.doctor.id === doctorFilter)
  const count = (f: Filter) => ofDoctor.filter((a) => (f === "MISSED" ? missed(a.status) : a.status === f)).length
  const shown = ofDoctor.filter((a) => {
    const matchStatus = !statusFilter || (statusFilter === "MISSED" ? missed(a.status) : a.status === statusFilter)
    const text = [a.patient.fullName, a.patient.fullNameAm, a.patient.mrn, a.patient.phone, a.reason].join(" ").toLowerCase()
    return matchStatus && (!q || text.includes(q))
  })

  async function act(a: AppointmentRow, action: Action) {
    if (action === "cancel" && !window.confirm(t("Cancel this appointment?", "ይህ ቀጠሮ ይሰረዝ?"))) return
    setError("")
    try {
      await api(`/appointments/${a.id}/${action}`, { method: "POST" })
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

  const tile = (f: Filter, label: string, value: number, tone?: string) => (
    <Tile label={label} value={value} tone={tone} active={statusFilter === f} onClick={() => setStatusFilter(statusFilter === f ? "" : f)} />
  )

  const group = (title: string, list: AppointmentRow[]) =>
    list.length > 0 && (
      <div className="space-y-2.5">
        <h2 className="text-sm font-bold text-ink/60">
          {title} ({list.length})
        </h2>
        {list.map((a) => (
          <AppointmentCard key={a.id} a={a} onAct={(x, action) => void act(x, action)} onStart={(id) => void startVisit(id)} onOpen={setVisitId} />
        ))}
      </div>
    )

  return (
    <>
      <PageHeader title={t("Appointments", "ቀጠሮዎች")} hint={fmtDate(date)} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label={t("All", "ሁሉም")} value={ofDoctor.length} active={statusFilter === ""} onClick={() => setStatusFilter("")} />
        {tile("SCHEDULED", t("Expected", "የሚጠበቁ"), count("SCHEDULED"))}
        {tile("CHECKED_IN", t("Waiting", "በመጠበቅ ላይ"), count("CHECKED_IN"), "text-accent-dark")}
        {tile("IN_PROGRESS", t("With doctor", "ሐኪም ጋር"), count("IN_PROGRESS"), "text-primary")}
        {tile("COMPLETED", t("Done", "የተጠናቀቁ"), count("COMPLETED"), "text-success")}
        {tile("MISSED", t("Cancelled / missed", "የተሰረዙ / ያልመጡ"), count("MISSED"), "text-danger")}
      </div>
      <div className={`grid gap-4 ${frontDesk ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : ""} lg:items-start`}>
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" aria-label={t("Previous day", "ያለፈው ቀን")} onClick={() => setDate(shiftDate(date, -1))} className={btnGhost}>
              ←
            </button>
            <input type="date" aria-label={t("Day", "ቀን")} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${inputClass} w-auto!`} />
            <button type="button" aria-label={t("Next day", "ቀጣዩ ቀን")} onClick={() => setDate(shiftDate(date, 1))} className={btnGhost}>
              →
            </button>
            <button type="button" onClick={() => setDate(todayAddis())} className={btnGhost}>
              {t("Today", "ዛሬ")}
            </button>
            {!isDoctor && (
              <select aria-label={t("Doctor", "ሐኪም")} value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className={`${inputClass} w-auto!`}>
                <option value="">{t("All doctors", "ሁሉም ሐኪሞች")}</option>
                {doctors.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {displayName(lang, d.user.fullName, d.user.fullNameAm)}
                  </option>
                ))}
              </select>
            )}
          </div>
          {detailed && !isDoctor && (doctors.data?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-2">
              {doctors.data?.map((d) => (
                <Badge key={d.id} tone="neutral">
                  {displayName(lang, d.user.fullName, d.user.fullNameAm)}: {all.filter((a) => a.doctor.id === d.id && !missed(a.status)).length}
                </Badge>
              ))}
            </div>
          )}
          <SearchBar value={search} onChange={setSearch} placeholder={t("Search patient name, MRN, phone or reason...", "በታካሚ ስም፣ MRN፣ ስልክ ወይም ምክንያት ፈልግ...")} countLabel={`${shown.length}`} />
          <ErrorNote message={error} />
          {appts.error && <ErrorNote message={appts.error} />}
          {appts.loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
          {appts.data && shown.length === 0 && <p className="text-sm text-ink/60">{t("No appointments match.", "ተዛማጅ ቀጠሮ የለም")}</p>}
          {group(t("Morning", "ጠዋት"), shown.filter((a) => isMorning(a.scheduledAt)))}
          {group(t("Afternoon", "ከሰዓት"), shown.filter((a) => !isMorning(a.scheduledAt)))}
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
