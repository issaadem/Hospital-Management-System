"use client"
import { useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientPicker from "@/components/PatientPicker"
import { minutesBetween, PageHeader, Tile, useDuration, useNow, useViewMode } from "@/components/view"
import { api } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import { Badge, btnDanger, btnGhost, btnPrimary, ErrorNote, Field, inputClass, SearchBar } from "@/components/ui"
import type { PatientLite, ServiceItem } from "@/lib/types"

type Triage = "RED" | "YELLOW" | "GREEN"
type Arrival = "WALK_IN" | "AMBULANCE" | "REFERRED"
type ErStatus = "WAITING" | "IN_TREATMENT" | "STABILIZED" | "ADMITTED" | "TRANSFERRED" | "DISCHARGED"

type ErCase = {
  id: string
  triageLevel: Triage
  arrivalMode: Arrival
  chiefComplaint: string
  vitals: string | null
  status: ErStatus
  notes: string[]
  disposition: string | null
  arrivedAt: string
  seenAt: string | null
  closedAt: string | null
  patient: { id: string; mrn: string; fullName: string; fullNameAm?: string | null; phone?: string | null; bloodGroup?: string | null; allergies?: string | null }
  invoice: { id: string; number: string; status: string; total: string } | null
}

type ErResponse = {
  active: ErCase[]
  history: ErCase[]
  counts: { RED: number; YELLOW: number; GREEN: number; waiting: number; inTreatment: number }
}

function renderNote(raw: string) {
  const parts = raw.split("|")
  if (parts.length >= 3) return { time: parts[0], author: parts[1], text: parts.slice(2).join("|") }
  return { time: parts[0], author: null, text: parts.slice(1).join("|") }
}

const TRIAGE_STYLE: Record<Triage, string> = {
  RED: "border-l-4 border-l-danger",
  YELLOW: "border-l-4 border-l-accent",
  GREEN: "border-l-4 border-l-success",
}

const TRIAGE_BADGE: Record<Triage, "bad" | "warn" | "ok"> = {
  RED: "bad",
  YELLOW: "warn",
  GREEN: "ok",
}

function Emergency() {
  const { lang, t } = useLang()
  const user = useUser()
  const role = String(user.role)
  const admin = role === "SUPER_ADMIN" || role === "BRANCH_ADMIN"
  const canIntake = admin || role === "DOCTOR" || role === "NURSE" || role === "RECEPTIONIST"
  const clinical = admin || role === "DOCTOR" || role === "NURSE"
  const canClose = admin || role === "DOCTOR"
  const billing = admin || role === "RECEPTIONIST" || role === "ACCOUNTANT"
  const canCustomPrice = admin || role === "ACCOUNTANT"

  const { detailed } = useViewMode()
  const duration = useDuration()
  const now = useNow()
  const [intakeOpen, setIntakeOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [vital, setVital] = useState({ bp: "", hr: "", spo2: "", temp: "" })
  const [last, setLast] = useState<ErResponse | null>(null)
  const [tick, setTick] = useState(0)
  const [tab, setTab] = useState<"active" | "history">("active")
  const [search, setSearch] = useState("")
  const [triageFilter, setTriageFilter] = useState<"" | Triage>("")
  const [mode, setMode] = useState<"existing" | "quick">("quick")
  const [patient, setPatient] = useState<PatientLite | null>(null)
  const [form, setForm] = useState({
    branchId: "",
    fullName: "",
    gender: "MALE",
    dateOfBirth: "1995-01-01",
    phone: "",
    triageLevel: "YELLOW" as Triage,
    arrivalMode: "WALK_IN" as Arrival,
    chiefComplaint: "",
    vitals: "",
  })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [dispositions, setDispositions] = useState<Record<string, string>>({})
  const [billPick, setBillPick] = useState<Record<string, { serviceItemId?: string; amount?: string }>>({})
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  const data = useApi<ErResponse>("/emergency", tick)
  const branches = useApi<{ id: string; name: string }[]>(role === "SUPER_ADMIN" ? "/branches" : null)
  const services = useApi<ServiceItem[]>(billing ? "/services" : null)
  // Keep the board on screen while it reloads, so typing in a case is not interrupted.
  if (data.data && data.data !== last) setLast(data.data)
  const board = data.data ?? last

  async function send(path: string, method: "POST" | "PATCH", body: object, after?: () => void, okMsg?: string) {
    setError("")
    setMessage("")
    try {
      const res = await api<{ number?: string }>(path, { method, body: JSON.stringify(body) })
      setMessage(okMsg ?? (res?.number ? `${t("Invoice created", "ደረሰኝ ተፈጥሯል")}: ${res.number}` : t("Saved.", "ተቀምጧል")))
      after?.()
      setTick((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error")
    }
  }

  const vitalsText = [
    vital.bp && `BP ${vital.bp}`,
    vital.hr && `HR ${vital.hr}`,
    vital.spo2 && `SpO2 ${vital.spo2}%`,
    vital.temp && `T ${vital.temp}C`,
    form.vitals.trim(),
  ]
    .filter(Boolean)
    .join(", ")
    .slice(0, 300)

  async function intake() {
    const payload =
      mode === "existing"
        ? { patientId: patient?.id, triageLevel: form.triageLevel, arrivalMode: form.arrivalMode, chiefComplaint: form.chiefComplaint, vitals: vitalsText || undefined }
        : {
            branchId: form.branchId || undefined,
            quickPatient: {
              fullName: form.fullName,
              gender: form.gender,
              dateOfBirth: form.dateOfBirth,
              phone: form.phone || undefined,
            },
            triageLevel: form.triageLevel,
            arrivalMode: form.arrivalMode,
            chiefComplaint: form.chiefComplaint,
            vitals: vitalsText || undefined,
          }
    await send(
      "/emergency",
      "POST",
      payload,
      () => {
        setPatient(null)
        setForm({ ...form, fullName: "", phone: "", chiefComplaint: "", vitals: "" })
        setVital({ bp: "", hr: "", spo2: "", temp: "" })
        setIntakeOpen(false)
      },
      t("Emergency case registered.", "የድንገተኛ ጉዳይ ተመዝግቧል"),
    )
  }

  const ready =
    form.chiefComplaint.trim().length >= 2 &&
    (mode === "existing" ? !!patient : form.fullName.trim().length >= 2 && !!form.dateOfBirth)

  const triageLabel = (lv: Triage) =>
    lv === "RED" ? t("Critical (Red)", "አስቸኳይ (ቀይ)") : lv === "YELLOW" ? t("Urgent (Yellow)", "አጣዳፊ (ቢጫ)") : t("Standard (Green)", "መደበኛ (አረንጓዴ)")

  const arrivalLabel = (m: Arrival) =>
    m === "AMBULANCE" ? t("Ambulance", "አምቡላንስ") : m === "REFERRED" ? t("Referred", "ሪፈር") : t("Walk-in", "በእግር የመጣ")

  const statusLabel = (s: ErStatus) => {
    const map: Record<ErStatus, [string, string]> = {
      WAITING: ["Waiting", "በመጠበቅ ላይ"],
      IN_TREATMENT: ["In treatment", "በህክምና ላይ"],
      STABILIZED: ["Stabilized", "ተረጋግቷል"],
      ADMITTED: ["Admitted", "ተኝቷል"],
      TRANSFERRED: ["Transferred", "ተዛውሯል"],
      DISCHARGED: ["Discharged", "ተሰናብቷል"],
    }
    return lang === "am" ? map[s][1] : map[s][0]
  }

  const c = board?.counts
  const q = search.trim().toLowerCase()
  const matchCase = (item: ErCase) =>
    (!triageFilter || item.triageLevel === triageFilter) &&
    (!q ||
      item.patient.fullName.toLowerCase().includes(q) ||
      (item.patient.fullNameAm?.toLowerCase().includes(q) ?? false) ||
      item.patient.mrn.toLowerCase().includes(q) ||
      item.chiefComplaint.toLowerCase().includes(q))
  const filteredActive = (board?.active ?? []).filter(matchCase)
  const filteredHistory = (board?.history ?? []).filter(matchCase)

  const renderBillBox = (item: ErCase) => {
    if (item.invoice && item.invoice.status !== "VOID") {
      return (
        <Badge tone={item.invoice.status === "PAID" ? "ok" : "warn"}>
          {item.invoice.number} · {fmtMoney(item.invoice.total)} ({item.invoice.status})
        </Badge>
      )
    }
    if (!billing) return null
    const pick = billPick[item.id] ?? {}
    return (
      <div className="flex flex-wrap items-center gap-2">
        <select
          className={`${inputClass} max-w-52`}
          value={pick.serviceItemId ?? ""}
          onChange={(e) => setBillPick({ ...billPick, [item.id]: { ...pick, serviceItemId: e.target.value } })}
        >
          <option value="">{t("Service item...", "አገልግሎት...")}</option>
          {services.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({fmtMoney(s.price)})
            </option>
          ))}
        </select>
        {canCustomPrice && !pick.serviceItemId && (
          <input
            type="number"
            min="0.01"
            step="0.01"
            className={`${inputClass} max-w-36`}
            placeholder={t("Amount (ETB)", "መጠን (ብር)")}
            value={pick.amount ?? ""}
            onChange={(e) => setBillPick({ ...billPick, [item.id]: { ...pick, amount: e.target.value } })}
          />
        )}
        <button
          className={btnGhost}
          onClick={() =>
            void send(`/emergency/${item.id}/bill`, "POST", {
              serviceItemId: pick.serviceItemId || undefined,
              amount: !pick.serviceItemId && pick.amount ? Number(pick.amount) : undefined,
            })
          }
        >
          {t("Bill case", "ሂሳብ ቁረጥ")}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("Emergency / Casualty", "ድንገተኛ ህክምና")} hint={t("Treat first, pay later", "መጀመሪያ ህክምና፣ በኋላ ክፍያ")} />

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(
          [
            ["RED", "text-danger"],
            ["YELLOW", "text-accent-dark"],
            ["GREEN", "text-success"],
          ] as const
        ).map(([level, tone]) => (
          <Tile key={level} label={triageLabel(level)} value={c?.[level] ?? 0} tone={tone} active={triageFilter === level} onClick={() => setTriageFilter(triageFilter === level ? "" : level)} />
        ))}
        <Tile label={t("Waiting", "በመጠበቅ ላይ")} value={c?.waiting ?? 0} />
        <Tile label={t("In treatment", "በህክምና ላይ")} value={c?.inTreatment ?? 0} tone="text-primary" />
      </section>

      {error && <ErrorNote message={error} />}
      {message && <p className="rounded-xl bg-success-soft px-4 py-3 text-sm text-success">{message}</p>}

      {canIntake && !intakeOpen && (
        <button type="button" className={btnPrimary} onClick={() => setIntakeOpen(true)}>
          {t("+ New emergency case", "+ አዲስ ድንገተኛ ጉዳይ")}
        </button>
      )}
      {canIntake && intakeOpen && (
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t("Rapid triage intake", "ፈጣን የድንገተኛ ምዝገባ")}</h2>
            <div className="flex gap-2">
              <button type="button" className={mode === "quick" ? btnPrimary : btnGhost} onClick={() => setMode("quick")}>
                {t("New walk-in", "አዲስ ታካሚ")}
              </button>
              <button type="button" className={mode === "existing" ? btnPrimary : btnGhost} onClick={() => setMode("existing")}>
                {t("Existing patient", "ነባር ታካሚ")}
              </button>
              <button type="button" className={btnGhost} onClick={() => setIntakeOpen(false)}>
                {t("Close", "ዝጋ")}
              </button>
            </div>
          </div>

          {mode === "existing" ? (
            patient ? (
              <button type="button" className={btnGhost} onClick={() => setPatient(null)}>
                {displayName(lang, patient.fullName, patient.fullNameAm)} - {patient.mrn} ✕
              </button>
            ) : (
              <PatientPicker onPick={setPatient} />
            )
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {role === "SUPER_ADMIN" && (
                <Field label={t("Branch", "ቅርንጫፍ")}>
                  <select className={inputClass} value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
                    <option value="">{t("Branch...", "ቅርንጫፍ...")}</option>
                    {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
              )}
              <Field label={t("Full name", "ሙሉ ስም")}>
                <input className={inputClass} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </Field>
              <Field label={t("Gender", "ጾታ")}>
                <select className={inputClass} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="MALE">{t("Male", "ወንድ")}</option>
                  <option value="FEMALE">{t("Female", "ሴት")}</option>
                </select>
              </Field>
              <Field label={t("Date of birth", "የትውልድ ቀን")}>
                <input type="date" className={inputClass} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
              </Field>
              <Field label={t("Phone (optional)", "ስልክ (አማራጭ)")}>
                <input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="09..." />
              </Field>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("Triage priority", "የቅድሚያ ደረጃ")}>
              <select className={inputClass} value={form.triageLevel} onChange={(e) => setForm({ ...form, triageLevel: e.target.value as Triage })}>
                <option value="RED">{triageLabel("RED")}</option>
                <option value="YELLOW">{triageLabel("YELLOW")}</option>
                <option value="GREEN">{triageLabel("GREEN")}</option>
              </select>
            </Field>
            <Field label={t("Arrival mode", "የመጡበት መንገድ")}>
              <select className={inputClass} value={form.arrivalMode} onChange={(e) => setForm({ ...form, arrivalMode: e.target.value as Arrival })}>
                <option value="WALK_IN">{arrivalLabel("WALK_IN")}</option>
                <option value="AMBULANCE">{arrivalLabel("AMBULANCE")}</option>
                <option value="REFERRED">{arrivalLabel("REFERRED")}</option>
              </select>
            </Field>
            {(
              [
                ["bp", t("Blood pressure", "የደም ግፊት"), "120/80"],
                ["hr", t("Pulse", "የልብ ምት"), "80"],
                ["spo2", t("Oxygen %", "ኦክስጅን %"), "98"],
                ["temp", t("Temperature", "ሙቀት"), "36.8"],
              ] as const
            ).map(([key, label, example]) => (
              <Field key={key} label={label}>
                <input className={inputClass} inputMode="decimal" placeholder={example} value={vital[key]} onChange={(e) => setVital({ ...vital, [key]: e.target.value })} maxLength={10} />
              </Field>
            ))}
            <Field label={t("Other observations (optional)", "ሌላ ምልከታ (አማራጭ)")} className="sm:col-span-2 lg:col-span-4">
              <input className={inputClass} value={form.vitals} onChange={(e) => setForm({ ...form, vitals: e.target.value })} maxLength={200} />
            </Field>
            <Field label={t("Chief complaint", "ዋና ቅሬታ")} className="sm:col-span-2 lg:col-span-3">
              <input className={inputClass} value={form.chiefComplaint} onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })} />
            </Field>
            <div className="flex items-end">
              <button type="button" className={`${btnPrimary} w-full`} disabled={!ready} onClick={() => void intake()}>
                {t("Register case", "ጉዳይ መዝግብ")}
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" className={tab === "active" ? btnPrimary : btnGhost} onClick={() => setTab("active")}>
          {t("Active ER board", "ንቁ ድንገተኛ ክፍል")} ({board?.active.length ?? 0})
        </button>
        <button type="button" className={tab === "history" ? btnPrimary : btnGhost} onClick={() => setTab("history")}>
          {t("Closed cases", "የተዘጉ ጉዳዮች")} ({board?.history.length ?? 0})
        </button>
      </div>

      <SearchBar value={search} onChange={setSearch} placeholder={t("Search patient, MRN or complaint...", "በስም፣ MRN ወይም ቅሬታ ፈልግ...")} countLabel={`${tab === "active" ? filteredActive.length : filteredHistory.length}`}>
        <select className={`${inputClass} w-auto!`} value={triageFilter} onChange={(e) => setTriageFilter(e.target.value as "" | Triage)}>
          <option value="">{t("All triage levels", "ሁሉም ደረጃዎች")}</option>
          <option value="RED">{triageLabel("RED")}</option>
          <option value="YELLOW">{triageLabel("YELLOW")}</option>
          <option value="GREEN">{triageLabel("GREEN")}</option>
        </select>
      </SearchBar>

      {tab === "active" && (
        <div className="space-y-3">
          {filteredActive.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No active emergency cases match.", "የሚዛመድ ድንገተኛ ጉዳይ የለም")}</div>}
          {filteredActive.map((item) => {
            const full = detailed || !!expanded[item.id]
            const waited = minutesBetween(item.arrivedAt, item.seenAt ?? now)
            return (
            <section key={item.id} className={`card space-y-3 p-5 ${TRIAGE_STYLE[item.triageLevel]}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={TRIAGE_BADGE[item.triageLevel]}>{triageLabel(item.triageLevel)}</Badge>
                    <Badge tone="info">{statusLabel(item.status)}</Badge>
                    <Badge tone="neutral">{arrivalLabel(item.arrivalMode)}</Badge>
                  </div>
                  <h2 className="mt-2 text-lg font-bold">
                    {displayName(lang, item.patient.fullName, item.patient.fullNameAm)} ({item.patient.mrn})
                    {item.patient.bloodGroup ? ` · ${item.patient.bloodGroup}` : ""}
                  </h2>
                  <p className="text-xs text-ink/60">
                    {t("Arrived", "የደረሱበት")}: {fmtDateTime(item.arrivedAt)}
                    {" · "}
                    <span className={!item.seenAt && item.status === "WAITING" ? "font-bold text-danger" : "font-semibold"}>
                      {!item.seenAt && item.status === "WAITING" ? t("Waiting", "እየጠበቀ") : item.seenAt ? t("Seen after", "የታየው ከ") : t("In ER", "በድንገተኛ ክፍል")} {duration(waited)}
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {clinical && !full && item.status === "WAITING" && (
                    <button type="button" className={btnPrimary} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "IN_TREATMENT" })}>
                      {t("Start treatment", "ህክምና ጀምር")}
                    </button>
                  )}
                  {!detailed && (
                    <button type="button" className={btnGhost} aria-expanded={full} onClick={() => setExpanded({ ...expanded, [item.id]: !expanded[item.id] })}>
                      {full ? t("Less", "አሳንስ") : t("Open case", "ጉዳዩን ክፈት")}
                    </button>
                  )}
                </div>
              </div>
              {full && (detailed || billing || item.invoice) && <div>{renderBillBox(item)}</div>}
              {full && item.patient.phone && (
                <p className="text-xs text-ink/60">
                  {t("Phone", "ስልክ")}: {item.patient.phone}
                </p>
              )}

              {item.patient.allergies && (
                <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
                  {t("Allergies", "አለርጂ")}: {item.patient.allergies}
                </p>
              )}

              <p className="text-sm"><strong>{t("Complaint", "ቅሬታ")}:</strong> {item.chiefComplaint}</p>
              {item.vitals && <p className="rounded-xl bg-tile px-3 py-2 text-sm"><strong>{t("Vitals", "ምልክቶች")}:</strong> {item.vitals}</p>}

              {full && item.notes.length > 0 && (
                <div className="space-y-1">
                  {item.notes.map((raw, idx) => {
                    const n = renderNote(raw)
                    return (
                      <p key={`${item.id}-n-${idx}`} className="rounded-lg bg-tile/60 px-3 py-1.5 text-sm">
                        <span className="text-ink/60">{fmtDateTime(n.time)}{n.author ? ` · ${n.author}` : ""}:</span> {n.text}
                      </p>
                    )
                  })}
                </div>
              )}

              {full && clinical && (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="flex flex-wrap gap-2">
                    <input
                      className={`${inputClass} min-w-52 flex-1`}
                      placeholder={t("Stabilization / clinical note", "የህክምና ማስታወሻ")}
                      value={notes[item.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })}
                    />
                    <button
                      type="button"
                      className={btnPrimary}
                      disabled={(notes[item.id]?.trim().length ?? 0) < 2}
                      onClick={() => void send(`/emergency/${item.id}/note`, "POST", { text: notes[item.id] }, () => setNotes({ ...notes, [item.id]: "" }))}
                    >
                      {t("Add note", "ማስታወሻ ጨምር")}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === "WAITING" && (
                      <button type="button" className={btnPrimary} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "IN_TREATMENT" })}>
                        {t("Start treatment", "ህክምና ጀምር")}
                      </button>
                    )}
                    {item.status !== "STABILIZED" && (
                      <button type="button" className={btnGhost} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "STABILIZED" })}>
                        {t("Mark stabilized", "ተረጋግቷል")}
                      </button>
                    )}
                    <select
                      className={`${inputClass} max-w-44`}
                      value={item.triageLevel}
                      onChange={(e) => void send(`/emergency/${item.id}/status`, "PATCH", { triageLevel: e.target.value })}
                    >
                      <option value="RED">{triageLabel("RED")}</option>
                      <option value="YELLOW">{triageLabel("YELLOW")}</option>
                      <option value="GREEN">{triageLabel("GREEN")}</option>
                    </select>
                  </div>

                  {canClose && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        className={`${inputClass} min-w-52 flex-1`}
                        placeholder={t("Disposition summary (optional)", "የመውጫ / ማዛወሪያ ማጠቃለያ")}
                        value={dispositions[item.id] ?? ""}
                        onChange={(e) => setDispositions({ ...dispositions, [item.id]: e.target.value })}
                      />
                      <button type="button" className={btnGhost} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "ADMITTED", disposition: dispositions[item.id] || undefined })}>
                        {t("Admit", "አስተኛ")}
                      </button>
                      <button type="button" className={btnGhost} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "TRANSFERRED", disposition: dispositions[item.id] || undefined })}>
                        {t("Transfer", "አዛውር")}
                      </button>
                      <button type="button" className={btnDanger} onClick={() => void send(`/emergency/${item.id}/status`, "PATCH", { status: "DISCHARGED", disposition: dispositions[item.id] || undefined })}>
                        {t("Discharge", "አሰናብት")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
            )
          })}
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-3">
          {filteredHistory.length === 0 && <div className="card p-6 text-sm text-ink/60">{t("No closed emergency cases match.", "የሚዛመድ የተዘጋ ጉዳይ የለም")}</div>}
          {filteredHistory.map((item) => (
            <section key={item.id} className={`card space-y-2 p-5 ${TRIAGE_STYLE[item.triageLevel]}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold">
                    {displayName(lang, item.patient.fullName, item.patient.fullNameAm)} ({item.patient.mrn})
                  </h2>
                  <p className="text-xs text-ink/60">
                    {fmtDateTime(item.arrivedAt)} → {item.closedAt ? fmtDateTime(item.closedAt) : "-"} · {arrivalLabel(item.arrivalMode)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TRIAGE_BADGE[item.triageLevel]}>{triageLabel(item.triageLevel)}</Badge>
                  <Badge tone="neutral">{statusLabel(item.status)}</Badge>
                  {renderBillBox(item)}
                </div>
              </div>
              <p className="text-sm">{item.chiefComplaint}</p>
              {item.disposition && <p className="text-sm text-ink/70"><strong>{t("Disposition", "ማጠቃለያ")}:</strong> {item.disposition}</p>}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

export default function EmergencyPage() {
  return (
    <AppShell>
      <Emergency />
    </AppShell>
  )
}
