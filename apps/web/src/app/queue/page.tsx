"use client"
import { useEffect, useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtTime, todayAddis } from "@/lib/format"
import { btnPrimary, ErrorNote, inputClass } from "@/components/ui"
import type { AppointmentRow, DoctorListItem } from "@/lib/types"

type Item = { id: string; status?: string; queueNumber: number; visit: { status: string } | null; patient: { fullName: string; fullNameAm?: string | null; mrn: string }; doctor: { user: { fullName: string; fullNameAm?: string | null } } }

function Queue() {
  const { lang, t } = useLang()
  const desk = String(useUser().role) !== "DOCTOR"
  const [tick, setTick] = useState(0)
  const [date, setDate] = useState(todayAddis)
  const [apptId, setApptId] = useState("")
  const [slot, setSlot] = useState("")
  const [doctorId, setDoctorId] = useState("")
  const [leaveDate, setLeaveDate] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const queue = useApi<Item[]>("/front-desk/queue", tick)
  const appts = useApi<AppointmentRow[]>(desk ? `/appointments?date=${date}&status=SCHEDULED` : null, tick)
  const doctors = useApi<DoctorListItem[]>(desk ? "/doctors" : null)
  const chosen = appts.data?.find((a) => a.id === apptId)
  const [newDate, setNewDate] = useState(todayAddis)
  const slots = useApi<{ slots: string[] }>(chosen ? `/doctors/${chosen.doctor.id}/slots?date=${newDate}` : null, tick)

  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 10000)
    return () => clearInterval(timer)
  }, [])

  async function send(path: string, body: object) {
    setError("")
    setMessage("")
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) })
      setMessage(t("Saved.", "ተቀምጧል"))
      setApptId("")
      setSlot("")
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const column = (title: string, items: Item[]) => (
    <section className="card space-y-2 p-5">
      <h2 className="text-lg font-bold">{title} ({items.length})</h2>
      {items.length === 0 && <p className="text-sm text-ink/60">{t("No patients here right now.", "አሁን እዚህ ታካሚ የለም")}</p>}
      {items.map((i) => (
        <div key={i.id} className="flex items-center gap-3 rounded-xl bg-tile p-3">
          <b className="min-w-8 text-center text-2xl text-primary">{i.queueNumber}</b>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold text-ink">
              {displayName(lang, i.patient.fullName, i.patient.fullNameAm)}{" "}
              <span className="text-xs font-medium text-ink/60">({i.patient.mrn})</span>
            </p>
            {desk && (
              <p className="truncate text-xs text-ink/60">
                {t("Doctor", "ሐኪም")}: {displayName(lang, i.doctor.user.fullName, i.doctor.user.fullNameAm)}
              </p>
            )}
          </div>
        </div>
      ))}
    </section>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Live queue", "የቀጥታ ወረፋ")}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        {column(t("Waiting", "በመጠበቅ ላይ"), queue.data?.filter((i) => !i.visit) ?? [])}
        {column(t("With doctor", "ሐኪም ጋር"), queue.data?.filter((i) => i.visit?.status === "OPEN") ?? [])}
      </div>
      {error && <ErrorNote message={error} />}
      {message && <p>{message}</p>}
      {desk && (
        <>
          <section className="card grid gap-3 p-5 sm:grid-cols-2">
            <h2 className="text-lg font-bold sm:col-span-2">{t("Reschedule", "ቀጠሮ ቀይር")}</h2>
            <input type="date" className={inputClass} value={date} onChange={(e) => { setDate(e.target.value); setApptId("") }} />
            <select className={inputClass} value={apptId} onChange={(e) => { setApptId(e.target.value); setSlot("") }}>
              <option value="">{t("Appointment...", "ቀጠሮ...")}</option>
              {appts.data?.map((a) => <option key={a.id} value={a.id}>{fmtTime(a.scheduledAt)} - {a.patient.fullName}</option>)}
            </select>
            <input type="date" className={inputClass} value={newDate} onChange={(e) => { setNewDate(e.target.value); setSlot("") }} />
            <select className={inputClass} value={slot} onChange={(e) => setSlot(e.target.value)}>
              <option value="">{t("New time...", "አዲስ ሰዓት...")}</option>
              {slots.data?.slots.map((s) => <option key={s} value={s}>{fmtTime(s)}</option>)}
            </select>
            <button className={btnPrimary} disabled={!chosen || !slot} onClick={() => send(`/front-desk/reschedule/${apptId}`, { scheduledAt: slot })}>{t("Move", "ቀይር")}</button>
          </section>
          <section className="card grid gap-3 p-5 sm:grid-cols-3">
            <h2 className="text-lg font-bold sm:col-span-3">{t("Doctor leave day", "የሐኪም ፈቃድ ቀን")}</h2>
            <select className={inputClass} value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">{t("Doctor...", "ሐኪም...")}</option>
              {doctors.data?.map((d) => <option key={d.id} value={d.id}>{d.user.fullName}</option>)}
            </select>
            <input type="date" className={inputClass} value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} />
            <button className={btnPrimary} disabled={!doctorId || !leaveDate} onClick={() => send("/front-desk/leave", { doctorId, date: leaveDate })}>{t("Add leave", "ፈቃድ መዝግብ")}</button>
          </section>
        </>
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
