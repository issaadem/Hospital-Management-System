"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { fmtMoney } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, inputClass, SearchBar } from "@/components/ui"
import type { DoctorListItem } from "@/lib/types"

type Branch = { id: string; code: string; name: string; nameAm: string | null; city: string | null; phone: string | null; isActive: boolean }
type Staff = { id: string; fullName: string; fullNameAm: string | null; email: string; phone: string | null; role: string; branchId: string | null; isActive: boolean }
type AdminDoctor = DoctorListItem & {
  userId: string
  isActive: boolean
  licenseNumber?: string | null
  consultationFee: string
  slotMinutes: number
  schedules: { id: string; weekday: number; startTime: string; endTime: string }[]
}
type Leave = { id: string; date: string; doctor?: string }

const ROLES = ["DOCTOR", "NURSE", "RECEPTIONIST", "PHARMACIST", "LAB_TECHNICIAN", "ACCOUNTANT", "HR_OFFICER", "BRANCH_ADMIN", "PATIENT"]
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function Admin() {
  const { t } = useLang()
  const me = useUser()
  const superAdmin = String(me.role) === "SUPER_ADMIN"
  const [tick, setTick] = useState(0)
  const [staffSearch, setStaffSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [f, setF] = useState<Record<string, string>>({ role: "DOCTOR", start: "08:30", end: "17:00", slotMinutes: "30" })
  const [days, setDays] = useState([1, 2, 3, 4, 5])
  const [editBranch, setEditBranch] = useState<{ id: string; name: string; nameAm: string; city: string; phone: string } | null>(null)
  const [editStaff, setEditStaff] = useState<{ id: string; fullName: string; fullNameAm: string; phone: string; role: string; branchId: string; password: string } | null>(null)
  const [editDoc, setEditDoc] = useState<{ id: string; specialty: string; fee: string; slotMinutes: string } | null>(null)

  const branches = useApi<Branch[]>("/branches", tick)
  const staff = useApi<Staff[]>("/users", tick)
  const doctors = useApi<AdminDoctor[]>("/doctors?includeInactive=true", tick)
  const leaves = useApi<Leave[]>("/front-desk/leaves", tick)

  const branchName = (id: string | null) => branches.data?.find((b) => b.id === id)?.name ?? "-"

  async function send(path: string, method: string, body?: object, after?: () => void) {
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

  const input = (key: string, label: string, type = "text") => (
    <input type={type} className={inputClass} placeholder={label} aria-label={label} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  )
  const select = (key: string, label: string, options: [string, string][]) => (
    <select className={inputClass} aria-label={label} value={f[key] ?? ""} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  )

  const roleChoices = ROLES.filter((r) => superAdmin || r !== "BRANCH_ADMIN").map((r) => [r, r.replace("_", " ")] as [string, string])
  const unsetDoctorUsers = (staff.data ?? []).filter((s) => s.role === "DOCTOR" && s.isActive && !(doctors.data ?? []).some((d) => d.userId === s.id))

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("Administration", "አስተዳደር")}</h1>
      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {superAdmin && (
        <section className="card space-y-4 p-5">
          <h2 className="text-lg font-bold">{t("Branches", "ቅርንጫፎች")}</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            {input("code", "Code (BOLE)")}
            {input("name", t("Branch name", "የቅርንጫፍ ስም"))}
            {input("city", t("City", "ከተማ"))}
            <button
              className={btnPrimary}
              disabled={!f.code?.trim() || !f.name?.trim()}
              onClick={() => void send("/branches", "POST", { code: (f.code ?? "").toUpperCase().trim(), name: f.name?.trim(), city: f.city?.trim() || undefined }, () => setF({ ...f, code: "", name: "", city: "" }))}
            >
              {t("Create branch", "ቅርንጫፍ ፍጠር")}
            </button>
          </div>
          <div className="space-y-2">
            {branches.data?.map((b) => (
              <div key={b.id} className="rounded-xl border border-border bg-tile/40 p-3">
                {editBranch?.id === b.id ? (
                  <div className="grid gap-2 sm:grid-cols-5">
                    <input className={inputClass} value={editBranch.name} onChange={(e) => setEditBranch({ ...editBranch, name: e.target.value })} placeholder={t("Name", "ስም")} />
                    <input className={inputClass} value={editBranch.nameAm} onChange={(e) => setEditBranch({ ...editBranch, nameAm: e.target.value })} placeholder={t("Amharic name", "የአማርኛ ስም")} />
                    <input className={inputClass} value={editBranch.city} onChange={(e) => setEditBranch({ ...editBranch, city: e.target.value })} placeholder={t("City", "ከተማ")} />
                    <input className={inputClass} value={editBranch.phone} onChange={(e) => setEditBranch({ ...editBranch, phone: e.target.value })} placeholder={t("Phone", "ስልክ")} />
                    <div className="flex gap-2">
                      <button className={btnPrimary} onClick={() => void send(`/branches/${b.id}`, "PATCH", { name: editBranch.name, nameAm: editBranch.nameAm, city: editBranch.city, phone: editBranch.phone }, () => setEditBranch(null))}>
                        {t("Save", "አስቀምጥ")}
                      </button>
                      <button className={btnGhost} onClick={() => setEditBranch(null)}>{t("Cancel", "ሰርዝ")}</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      <strong>{b.code}</strong> · {b.name}{b.nameAm ? ` (${b.nameAm})` : ""}{b.city ? ` · ${b.city}` : ""}{b.phone ? ` · ${b.phone}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge tone={b.isActive ? "ok" : "bad"}>{b.isActive ? t("Active", "ንቁ") : t("Inactive", "የተዘጋ")}</Badge>
                      <button className={btnGhost} onClick={() => setEditBranch({ id: b.id, name: b.name, nameAm: b.nameAm ?? "", city: b.city ?? "", phone: b.phone ?? "" })}>
                        {t("Edit", "አስተካክል")}
                      </button>
                      <button className={b.isActive ? btnDanger : btnPrimary} onClick={() => void send(`/branches/${b.id}`, "PATCH", { isActive: !b.isActive })}>
                        {b.isActive ? t("Deactivate", "አቦዝን") : t("Activate", "አንቃ")}
                      </button>
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">{t("Staff logins", "የሰራተኛ መለያዎች")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {input("fullName", t("Full name", "ሙሉ ስም"))}
          {input("email", t("Email", "ኢሜይል"), "email")}
          {input("password", t("Password (10+ characters)", "የይለፍ ቃል (10+)"), "password")}
          {select("role", t("Role", "ሚና"), roleChoices)}
          {superAdmin && select("branchId", t("Branch", "ቅርንጫፍ"), (branches.data ?? []).filter((b) => b.isActive).map((b) => [b.id, b.name]))}
          <button
            className={btnPrimary}
            onClick={() =>
              void send(
                "/users",
                "POST",
                { fullName: f.fullName, email: f.email, password: f.password, role: f.role, branchId: f.branchId || undefined },
                () => setF({ ...f, fullName: "", email: "", password: "" }),
              )
            }
          >
            {t("Create login", "መለያ ፍጠር")}
          </button>
        </div>
        <SearchBar value={staffSearch} onChange={setStaffSearch} placeholder={t("Search staff by name or email...", "በስም ወይም ኢሜይል ፈልግ...")}>
          <select className={`${inputClass} w-auto`} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">{t("All roles", "ሁሉም ሚናዎች")}</option>
            {["SUPER_ADMIN", ...ROLES].map((r) => <option key={r} value={r}>{r.replaceAll("_", " ")}</option>)}
          </select>
        </SearchBar>
        <div className="space-y-2">
          {staff.data?.filter((s) => {
            const q = staffSearch.trim().toLowerCase()
            return (!roleFilter || s.role === roleFilter) && (!q || s.fullName.toLowerCase().includes(q) || s.email.toLowerCase().includes(q))
          }).map((s) => {
            const isSelf = s.id === me.id
            const canModify = superAdmin || (s.role !== "SUPER_ADMIN" && s.role !== "BRANCH_ADMIN")
            return (
              <div key={s.id} className="rounded-xl border border-border bg-tile/40 p-3">
                {editStaff?.id === s.id ? (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input className={inputClass} value={editStaff.fullName} onChange={(e) => setEditStaff({ ...editStaff, fullName: e.target.value })} placeholder={t("Full name", "ሙሉ ስም")} />
                    <input className={inputClass} value={editStaff.fullNameAm} onChange={(e) => setEditStaff({ ...editStaff, fullNameAm: e.target.value })} placeholder={t("Amharic name", "የአማርኛ ስም")} />
                    <input className={inputClass} value={editStaff.phone} onChange={(e) => setEditStaff({ ...editStaff, phone: e.target.value })} placeholder={t("Phone", "ስልክ")} />
                    <select className={inputClass} value={editStaff.role} onChange={(e) => setEditStaff({ ...editStaff, role: e.target.value })}>
                      {roleChoices.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                    </select>
                    {superAdmin && editStaff.role !== "SUPER_ADMIN" && (
                      <select className={inputClass} value={editStaff.branchId} onChange={(e) => setEditStaff({ ...editStaff, branchId: e.target.value })}>
                        <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                        {(branches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    )}
                    <input type="password" className={inputClass} value={editStaff.password} onChange={(e) => setEditStaff({ ...editStaff, password: e.target.value })} placeholder={t("New password (optional, 10+)", "አዲስ የይለፍ ቃል (አማራጭ)")} />
                    <div className="flex gap-2 sm:col-span-3">
                      <button
                        className={btnPrimary}
                        onClick={() =>
                          void send(
                            `/users/${s.id}`,
                            "PATCH",
                            {
                              fullName: editStaff.fullName,
                              fullNameAm: editStaff.fullNameAm,
                              phone: editStaff.phone,
                              role: editStaff.role,
                              ...(superAdmin && editStaff.role !== "SUPER_ADMIN" ? { branchId: editStaff.branchId || undefined } : {}),
                              ...(editStaff.password.trim() ? { password: editStaff.password } : {}),
                            },
                            () => setEditStaff(null),
                          )
                        }
                      >
                        {t("Save", "አስቀምጥ")}
                      </button>
                      <button className={btnGhost} onClick={() => setEditStaff(null)}>{t("Cancel", "ሰርዝ")}</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      <strong>{s.fullName}</strong> · {s.email} · {s.role.replace("_", " ")}
                      {superAdmin && s.branchId ? ` · ${branchName(s.branchId)}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge tone={s.isActive ? "ok" : "bad"}>{s.isActive ? t("Active", "ንቁ") : t("Inactive", "የተዘጋ")}</Badge>
                      {canModify && (
                        <>
                          <button
                            className={btnGhost}
                            onClick={() => setEditStaff({ id: s.id, fullName: s.fullName, fullNameAm: s.fullNameAm ?? "", phone: s.phone ?? "", role: s.role, branchId: s.branchId ?? "", password: "" })}
                          >
                            {t("Edit", "አስተካክል")}
                          </button>
                          {!isSelf && (
                            <button className={s.isActive ? btnDanger : btnPrimary} onClick={() => void send(`/users/${s.id}`, "PATCH", { isActive: !s.isActive })}>
                              {s.isActive ? t("Deactivate", "አቦዝን") : t("Activate", "አንቃ")}
                            </button>
                          )}
                        </>
                      )}
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section className="card space-y-4 p-5">
        <h2 className="text-lg font-bold">{t("Doctors", "ሐኪሞች")}</h2>
        <div className="grid gap-3 sm:grid-cols-5">
          {select("userId", t("Doctor login", "የሐኪም መለያ"), unsetDoctorUsers.map((s) => [s.id, s.fullName]))}
          {input("specialty", t("Specialty", "ስፔሻሊቲ"))}
          {input("fee", t("Fee (ETB)", "ክፍያ"), "number")}
          {input("slotMinutes", t("Minutes/patient", "ደቂቃ/ታካሚ"), "number")}
          <button
            className={btnPrimary}
            disabled={!f.userId || !f.specialty?.trim()}
            onClick={() => void send("/doctors", "POST", { userId: f.userId, specialty: f.specialty, consultationFee: Number(f.fee || 0), slotMinutes: Number(f.slotMinutes || 20) }, () => setF({ ...f, userId: "", specialty: "", fee: "" }))}
          >
            {t("Add doctor", "ሐኪም ጨምር")}
          </button>
        </div>
        <div className="space-y-2">
          {doctors.data?.map((d) => (
            <div key={d.id} className="rounded-xl border border-border bg-tile/40 p-3 text-sm">
              {editDoc?.id === d.id ? (
                <div className="grid gap-2 sm:grid-cols-4">
                  <input className={inputClass} value={editDoc.specialty} onChange={(e) => setEditDoc({ ...editDoc, specialty: e.target.value })} placeholder={t("Specialty", "ስፔሻሊቲ")} />
                  <input type="number" className={inputClass} value={editDoc.fee} onChange={(e) => setEditDoc({ ...editDoc, fee: e.target.value })} placeholder={t("Fee (ETB)", "ክፍያ")} />
                  <input type="number" className={inputClass} value={editDoc.slotMinutes} onChange={(e) => setEditDoc({ ...editDoc, slotMinutes: e.target.value })} placeholder={t("Minutes", "ደቂቃ")} />
                  <div className="flex gap-2">
                    <button className={btnPrimary} onClick={() => void send(`/doctors/${d.id}`, "PATCH", { specialty: editDoc.specialty, consultationFee: Number(editDoc.fee || 0), slotMinutes: Number(editDoc.slotMinutes || 20) }, () => setEditDoc(null))}>
                      {t("Save", "አስቀምጥ")}
                    </button>
                    <button className={btnGhost} onClick={() => setEditDoc(null)}>{t("Cancel", "ሰርዝ")}</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p>
                      <strong>{d.user.fullName}</strong> · {d.specialty} · {fmtMoney(d.consultationFee)} · {d.slotMinutes}m
                    </p>
                    <p className="text-xs text-ink/60">
                      {d.schedules.length
                        ? d.schedules.map((sc) => `${DAYS[sc.weekday]} ${sc.startTime}-${sc.endTime}`).join(" · ")
                        : t("No schedule set", "መርሃ ግብር አልተዘጋጀም")}
                    </p>
                  </div>
                  <span className="flex items-center gap-2">
                    <Badge tone={d.isActive ? "ok" : "bad"}>{d.isActive ? t("Active", "ንቁ") : t("Inactive", "የተዘጋ")}</Badge>
                    <button className={btnGhost} onClick={() => setEditDoc({ id: d.id, specialty: d.specialty, fee: String(d.consultationFee), slotMinutes: String(d.slotMinutes) })}>
                      {t("Edit", "አስተካክል")}
                    </button>
                    <button className={d.isActive ? btnDanger : btnPrimary} onClick={() => void send(`/doctors/${d.id}`, "PATCH", { isActive: !d.isActive })}>
                      {d.isActive ? t("Deactivate", "አቦዝን") : t("Activate", "አንቃ")}
                    </button>
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="card grid gap-3 p-5 sm:grid-cols-3">
        <h2 className="text-lg font-bold sm:col-span-3">{t("Weekly schedule (replaces the old one)", "ሳምንታዊ መርሃ ግብር (የድሮውን ይተካል)")}</h2>
        {select("doctorId", t("Doctor", "ሐኪም"), (doctors.data ?? []).filter((d) => d.isActive).map((d) => [d.id, d.user.fullName]))}
        {input("start", "Start", "time")}
        {input("end", "End", "time")}
        <div className="flex flex-wrap gap-3 sm:col-span-3">
          {DAYS.map((day, i) => (
            <label key={day} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={days.includes(i)} onChange={() => setDays(days.includes(i) ? days.filter((d) => d !== i) : [...days, i])} /> {day}
            </label>
          ))}
        </div>
        <button className={btnPrimary} disabled={!f.doctorId || days.length === 0} onClick={() => void send(`/doctors/${f.doctorId}/schedule`, "PUT", { slots: days.map((weekday) => ({ weekday, startTime: f.start, endTime: f.end })) })}>
          {t("Save schedule", "መርሃ ግብር አስቀምጥ")}
        </button>
      </section>

      <section className="card space-y-2 p-5">
        <h2 className="text-lg font-bold">{t("Upcoming leave days", "የሚመጡ የፈቃድ ቀናት")}</h2>
        {leaves.data?.length === 0 && <p className="text-sm text-ink/60">{t("No upcoming leave days.", "የሚመጣ የፈቃድ ቀን የለም")}</p>}
        {leaves.data?.map((l) => (
          <p key={l.id} className="flex items-center justify-between gap-3 rounded-xl bg-tile/40 px-3 py-2 text-sm">
            <span>{l.date} · {l.doctor}</span>
            <button className={btnDanger} onClick={() => void send(`/front-desk/leave/${l.id}`, "DELETE")}>{t("Remove", "አስወግድ")}</button>
          </p>
        ))}
      </section>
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
