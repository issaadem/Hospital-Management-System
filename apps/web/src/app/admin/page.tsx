"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { btnDanger, btnPrimary, ErrorNote, inputClass } from "@/components/ui"
import type { DoctorListItem } from "@/lib/types"

type Branch = { id: string; code: string; name: string }
type Staff = { id: string; fullName: string; email: string; role: string }
type Leave = { id: string; date: string; doctor?: string }

const ROLES = ["DOCTOR", "NURSE", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN", "ACCOUNTANT", "HR_OFFICER", "BRANCH_ADMIN"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function Admin() {
  const { t } = useLang()
  const superAdmin = String(useUser().role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [f, setF] = useState<Record<string, string>>({ role: "DOCTOR", start: "08:30", end: "17:00", slotMinutes: "30" })
  const [days, setDays] = useState([1, 2, 3, 4, 5])
  const branches = useApi<Branch[]>("/branches", tick)
  const staff = useApi<Staff[]>("/users", tick)
  const doctors = useApi<DoctorListItem[]>("/doctors", tick)
  const leaves = useApi<Leave[]>("/front-desk/leaves", tick)

  async function send(path: string, method: string, body?: object) {
    setError("")
    setMessage("")
    try {
      await api(path, { method, body: body && JSON.stringify(body) })
      setMessage(t("Saved.", "ተቀምጧል"))
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const input = (key: string, label: string, type = "text") => (
    <input type={type} className={inputClass} placeholder={label} aria-label={label} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  )
  const select = (key: string, label: string, options: [string, string][]) => (
    <select className={inputClass} aria-label={label} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  )
  const section = (title: string, body: React.ReactNode) => (
    <section className="card grid gap-3 p-5 sm:grid-cols-3">
      <h2 className="text-lg font-bold sm:col-span-3">{title}</h2>
      {body}
    </section>
  )

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Administration", "አስተዳደር")}</h1>
      {error && <ErrorNote message={error} />}
      {message && <p>{message}</p>}
      {superAdmin && section(t("New branch", "አዲስ ቅርንጫፍ"), (
        <>
          {input("code", "Code (BOLE)")}
          {input("name", t("Branch name", "የቅርንጫፍ ስም"))}
          <button className={btnPrimary} onClick={() => send("/branches", "POST", { code: (f.code ?? "").toUpperCase(), name: f.name })}>{t("Create branch", "ቅርንጫፍ ፍጠር")}</button>
          <p className="sm:col-span-3">{branches.data?.map((b) => `${b.code} ${b.name}`).join(" · ")}</p>
        </>
      ))}
      {section(t("New staff login", "አዲስ የሰራተኛ መለያ"), (
        <>
          {input("fullName", t("Full name", "ሙሉ ስም"))}
          {input("email", t("Email", "ኢሜይል"), "email")}
          {input("password", t("Password (10+ characters)", "የይለፍ ቃል (10+)"), "password")}
          {select("role", t("Role", "ሚና"), ROLES.filter((r) => superAdmin || r !== "BRANCH_ADMIN").map((r) => [r, r.replace("_", " ")]))}
          {superAdmin && select("branchId", t("Branch", "ቅርንጫፍ"), (branches.data ?? []).map((b) => [b.id, b.name]))}
          <button className={btnPrimary} onClick={() => send("/users", "POST", { fullName: f.fullName, email: f.email, password: f.password, role: f.role, branchId: f.branchId || undefined })}>{t("Create login", "መለያ ፍጠር")}</button>
          <div className="text-sm sm:col-span-3">{staff.data?.map((s) => <p key={s.id}>{s.fullName} · {s.email} · {s.role}</p>)}</div>
        </>
      ))}
      {section(t("Set up a doctor", "ሐኪም አዘጋጅ"), (
        <>
          {select("userId", t("Doctor login", "የሐኪም መለያ"), (staff.data ?? []).filter((s) => s.role === "DOCTOR").map((s) => [s.id, s.fullName]))}
          {input("specialty", t("Specialty", "ስፔሻሊቲ"))}
          {input("fee", t("Consultation fee (ETB)", "የምክክር ክፍያ"), "number")}
          {input("slotMinutes", t("Minutes per patient", "ደቂቃ በታካሚ"), "number")}
          <button className={btnPrimary} onClick={() => send("/doctors", "POST", { userId: f.userId, specialty: f.specialty, consultationFee: Number(f.fee || 0), slotMinutes: Number(f.slotMinutes) })}>{t("Add doctor", "ሐኪም ጨምር")}</button>
        </>
      ))}
      {section(t("Weekly schedule (replaces the old one)", "ሳምንታዊ መርሃ ግብር (የድሮውን ይተካል)"), (
        <>
          {select("doctorId", t("Doctor", "ሐኪም"), (doctors.data ?? []).map((d) => [d.id, d.user.fullName]))}
          {input("start", "Start", "time")}
          {input("end", "End", "time")}
          <div className="flex flex-wrap gap-3 sm:col-span-3">
            {DAYS.map((day, i) => (
              <label key={day}><input type="checkbox" checked={days.includes(i)} onChange={() => setDays(days.includes(i) ? days.filter((d) => d !== i) : [...days, i])} /> {day}</label>
            ))}
          </div>
          <button className={btnPrimary} disabled={!f.doctorId} onClick={() => send(`/doctors/${f.doctorId}/schedule`, "PUT", { slots: days.map((weekday) => ({ weekday, startTime: f.start, endTime: f.end })) })}>{t("Save schedule", "መርሃ ግብር አስቀምጥ")}</button>
        </>
      ))}
      {section(t("Upcoming leave days", "የሚመጡ የፈቃድ ቀናት"), (
        <>
          {leaves.data?.map((l) => (
            <p key={l.id} className="flex items-center gap-3 sm:col-span-3">
              {l.date} · {l.doctor}
              <button className={btnDanger} onClick={() => send(`/front-desk/leave/${l.id}`, "DELETE")}>{t("Remove", "አስወግድ")}</button>
            </p>
          ))}
        </>
      ))}
    </div>
  )
}

export default function AdminPage() {
  return (
    <AppShell>
      <Admin />
    </AppShell>
  )
}
