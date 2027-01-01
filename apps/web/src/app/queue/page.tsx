"use client"
import { useEffect, useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import VisitPanel from "@/components/VisitPanel"
import { minutesBetween, PageHeader, Tile, useDuration, useNow, useViewMode } from "@/components/view"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { GENDER, pick } from "@/lib/labels"
import { ageOf, displayName, fmtTime, todayAddis } from "@/lib/format"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import { Badge, btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"
import type { AppointmentRow, DoctorListItem } from "@/lib/types"

type Item = {
  id: string
  status: string
  queueNumber: number
  priority: boolean
  scheduledAt: string
  checkedInAt: string | null
  reason: string | null
  visit: { id: string; status: string; createdAt: string; closedAt: string | null } | null
  patient: { fullName: string; fullNameAm: string | null; mrn: string; gender: "MALE" | "FEMALE"; dateOfBirth: string; allergies: string | null; phone: string | null }
  doctor: { id: string; specialty: string; user: { fullName: string; fullNameAm: string | null } }
}

const LONG_WAIT_MIN = 30

function Queue() {
  const { lang, t } = useLang()
  const user = useUser()
  const { detailed } = useViewMode()
  const desk = FRONT_DESK.includes(user.role)
  const canConsult = CLINICAL.includes(user.role)
  const duration = useDuration()
  const now = useNow()
  const [tick, setTick] = useState(0)
  const [doctorFilter, setDoctorFilter] = useState("")
  const [visitId, setVisitId] = useState<string | null>(null)
  const [date, setDate] = useState(todayAddis)
  const [apptId, setApptId] = useState("")
  const [slot, setSlot] = useState("")
  const [doctorId, setDoctorId] = useState("")
  const [leaveDate, setLeaveDate] = useState("")
  const [tools, setTools] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const queue = useApi<Item[]>("/front-desk/queue", tick)
  const appts = useApi<AppointmentRow[]>(desk && tools ? `/appointments?date=${date}&status=SCHEDULED` : null, tick)
  const doctors = useApi<DoctorListItem[]>(desk ? "/doctors" : null)
  const chosen = appts.data?.find((a) => a.id === apptId)
  const [newDate, setNewDate] = useState(todayAddis)
  const slots = useApi<{ slots: string[] }>(chosen ? `/doctors/${chosen.doctor.id}/slots?date=${newDate}` : null, tick)

  // Keep the last list on screen while the next one loads, so the board does not flicker.
  const [last, setLast] = useState<Item[]>([])
  if (queue.data && queue.data !== last) setLast(queue.data)

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 10000)
    return () => clearInterval(timer)
  }, [])

  async function run(action: () => Promise<unknown>, success?: string) {
    setError("")
    setMessage("")
    try {
      await action()
      if (success) setMessage(success)
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const send = (path: string, body: object) =>
    run(async () => {
      await api(path, { method: "POST", body: JSON.stringify(body) })
      setApptId("")
      setSlot("")
    }, t("Saved.", "ተቀምጧል"))

  const start = (appointmentId: string) =>
    run(async () => {
      const v = await api<{ id: string }>("/visits", { method: "POST", body: JSON.stringify({ appointmentId }) })
      setVisitId(v.id)
    })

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

  const items = (queue.data ?? last).filter((i) => !doctorFilter || i.doctor.id === doctorFilter)
  const waiting = items.filter((i) => i.status === "CHECKED_IN")
  const withDoctor = items.filter((i) => i.status === "IN_PROGRESS")
  const done = items.filter((i) => i.status === "COMPLETED")
  const waitOf = (i: Item) => (i.checkedInAt ? minutesBetween(i.checkedInAt, i.visit?.createdAt ?? now) : 0)
  const longest = waiting.reduce((max, i) => Math.max(max, waitOf(i)), 0)

  const card = (i: Item, next: boolean) => {
    const wait = waitOf(i)
    return (
      <div key={i.id} className={`space-y-2 rounded-2xl border p-3 ${i.priority && i.status === "CHECKED_IN" ? "border-accent bg-peach/40" : next ? "border-primary bg-tile" : "border-transparent bg-tile/60"}`}>
        <div className="flex items-center gap-3">
          <b className="min-w-9 text-center text-2xl text-primary">{i.queueNumber}</b>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{displayName(lang, i.patient.fullName, i.patient.fullNameAm)}</p>
            <p className="truncate text-xs text-ink/60">
              {i.patient.mrn}
              {user.role !== "DOCTOR" ? ` · ${displayName(lang, i.doctor.user.fullName, i.doctor.user.fullNameAm)}` : ""}
            </p>
          </div>
          {i.status === "CHECKED_IN" && (
            <div className="shrink-0 space-y-1 text-right">
              {i.priority && <Badge tone="warn">{t("Priority", "ቅድሚያ")}</Badge>}
              <p className={`text-xs font-semibold ${wait >= LONG_WAIT_MIN ? "text-danger" : "text-ink/60"}`}>{duration(wait)}</p>
            </div>
          )}
        </div>
        {i.patient.allergies && i.status !== "COMPLETED" && (
          <p className="text-xs font-semibold text-danger">
            {t("Allergies", "አለርጂ")}: {i.patient.allergies}
          </p>
        )}
        {detailed && (
          <p className="text-xs leading-relaxed text-ink/70">
            {pick(GENDER, i.patient.gender, lang)} · {t("Age", "ዕድሜ")} {ageOf(i.patient.dateOfBirth)} · {i.patient.phone ?? t("No phone", "ስልክ የለም")}
            <br />
            {t("Booked", "ቀጠሮ")} {fmtTime(i.scheduledAt)}
            {i.checkedInAt ? ` · ${t("Arrived", "የደረሰ")} ${fmtTime(i.checkedInAt)}` : ""}
            {i.visit ? ` · ${t("Seen", "የታየ")} ${fmtTime(i.visit.createdAt)} (${t("waited", "ጠበቀ")} ${duration(waitOf(i))})` : ""}
            {i.reason ? (
              <>
                <br />
                {t("Reason", "ምክንያት")}: {i.reason}
              </>
            ) : null}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {canConsult && i.status === "CHECKED_IN" && (next || detailed) && (
            <button type="button" className={next ? btnPrimary : btnGhost} onClick={() => void start(i.id)}>
              {t("Start consultation", "ምርመራ ጀምር")}
            </button>
          )}
          {canConsult && i.visit && (
            <button type="button" className={btnGhost} onClick={() => setVisitId(i.visit?.id ?? null)}>
              {t("Open consultation", "ምርመራውን ክፈት")}
            </button>
          )}
          {desk && detailed && i.status === "CHECKED_IN" && (
            <button type="button" className={btnGhost} onClick={() => void run(() => api(`/appointments/${i.id}/${i.priority ? "normal" : "priority"}`, { method: "POST" }))}>
              {i.priority ? t("Remove priority", "ቅድሚያውን አንሳ") : t("Make priority", "ቅድሚያ ስጥ")}
            </button>
          )}
        </div>
      </div>
    )
  }

  const column = (title: string, list: Item[], markNext = false) => (
    <section className="card space-y-2.5 p-4">
      <h2 className="text-lg font-bold">
        {title} ({list.length})
      </h2>
      {list.length === 0 && <p className="text-sm text-ink/60">{t("No patients here right now.", "አሁን እዚህ ታካሚ የለም")}</p>}
      {list.map((i, index) => card(i, markNext && index === 0))}
    </section>
  )

  return (
    <div className="space-y-4">
      <PageHeader title={t("Live queue", "የቀጥታ ወረፋ")} hint={t("Updates every 10 seconds", "በየ10 ሰከንዱ ይታደሳል")} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label={t("Waiting", "በመጠበቅ ላይ")} value={waiting.length} tone="text-accent-dark" />
        <Tile label={t("With doctor", "ሐኪም ጋር")} value={withDoctor.length} tone="text-primary" />
        <Tile label={t("Done today", "ዛሬ የተጠናቀቁ")} value={done.length} tone="text-success" />
        <Tile label={t("Longest wait", "ረጅሙ ጥበቃ")} value={duration(longest)} tone={longest >= LONG_WAIT_MIN ? "text-danger" : "text-ink"} />
      </div>
      {desk && (doctors.data?.length ?? 0) > 1 && (
        <select aria-label={t("Doctor", "ሐኪም")} className={`${inputClass} w-auto!`} value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)}>
          <option value="">{t("All doctors", "ሁሉም ሐኪሞች")}</option>
          {doctors.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {displayName(lang, d.user.fullName, d.user.fullNameAm)}
            </option>
          ))}
        </select>
      )}
      <ErrorNote message={error || queue.error || ""} />
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}
      <div className={`grid gap-4 md:items-start ${detailed ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {column(t("Waiting", "በመጠበቅ ላይ"), waiting, true)}
        {column(t("With doctor", "ሐኪም ጋር"), withDoctor)}
        {detailed && column(t("Done today", "ዛሬ የተጠናቀቁ"), done)}
      </div>

      {desk && (
        <button type="button" className={btnGhost} aria-expanded={tools} onClick={() => setTools((v) => !v)}>
          {tools ? t("Hide scheduling tools", "የቀጠሮ መሣሪያዎችን ደብቅ") : t("Reschedule or add doctor leave", "ቀጠሮ ቀይር ወይም የሐኪም ፈቃድ")}
        </button>
      )}
      {desk && tools && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <section className="card grid gap-3 p-5 sm:grid-cols-2">
            <h2 className="text-lg font-bold sm:col-span-2">{t("Reschedule", "ቀጠሮ ቀይር")}</h2>
            <Field label={t("Current day", "አሁን ያለበት ቀን")}>
              <input type="date" className={inputClass} value={date} onChange={(e) => { setDate(e.target.value); setApptId("") }} />
            </Field>
            <Field label={t("Appointment", "ቀጠሮ")}>
              <select className={inputClass} value={apptId} onChange={(e) => { setApptId(e.target.value); setSlot("") }}>
                <option value="">{t("Appointment...", "ቀጠሮ...")}</option>
                {appts.data?.map((a) => <option key={a.id} value={a.id}>{fmtTime(a.scheduledAt)} - {displayName(lang, a.patient.fullName, a.patient.fullNameAm)}</option>)}
              </select>
            </Field>
            <Field label={t("New day", "አዲስ ቀን")}>
              <input type="date" className={inputClass} value={newDate} min={todayAddis()} onChange={(e) => { setNewDate(e.target.value); setSlot("") }} />
            </Field>
            <Field label={t("New time", "አዲስ ሰዓት")}>
              <select className={inputClass} value={slot} onChange={(e) => setSlot(e.target.value)}>
                <option value="">{t("New time...", "አዲስ ሰዓት...")}</option>
                {slots.data?.slots.map((s) => <option key={s} value={s}>{fmtTime(s)}</option>)}
              </select>
            </Field>
            <button type="button" className={btnPrimary} disabled={!chosen || !slot} onClick={() => void send(`/front-desk/reschedule/${apptId}`, { scheduledAt: slot })}>{t("Move", "ቀይር")}</button>
          </section>
          <section className="card grid gap-3 p-5 sm:grid-cols-2">
            <h2 className="text-lg font-bold sm:col-span-2">{t("Doctor leave day", "የሐኪም ፈቃድ ቀን")}</h2>
            <Field label={t("Doctor", "ሐኪም")}>
              <select className={inputClass} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">{t("Doctor...", "ሐኪም...")}</option>
                {doctors.data?.map((d) => <option key={d.id} value={d.id}>{displayName(lang, d.user.fullName, d.user.fullNameAm)}</option>)}
              </select>
            </Field>
            <Field label={t("Day off", "የፈቃድ ቀን")}>
              <input type="date" className={inputClass} value={leaveDate} min={todayAddis()} onChange={(e) => setLeaveDate(e.target.value)} />
            </Field>
            <button type="button" className={btnPrimary} disabled={!doctorId || !leaveDate} onClick={() => void send("/front-desk/leave", { doctorId, date: leaveDate })}>{t("Add leave", "ፈቃድ መዝግብ")}</button>
          </section>
        </div>
      )}
    </div>
  )
}

export default function QueuePage() {
  return (
    <AppShell>
      <Queue />
    </AppShell>
  )
}
