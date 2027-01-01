"use client"
import { useState } from "react"
import { useUser } from "@/components/AppShell"
import { api, ApiError } from "@/lib/api"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { BLOOD_GROUPS, GENDER, LANGUAGE, MARITAL, pick } from "@/lib/labels"
import { displayName, fmtDate } from "@/lib/format"
import { CLINICAL } from "@/lib/roles"
import type { PatientLite, PatientRecord } from "@/lib/types"
import { btnGhost, btnPrimary, ErrorNote, Field, inputClass } from "@/components/ui"

const KEYS = ["fullName", "fullNameAm", "gender", "dateOfBirth", "phone", "nationalId", "address", "emergencyContactName", "emergencyContactPhone", "bloodGroup", "allergies", "insuranceProvider", "insuranceNumber", "email", "maritalStatus", "occupation", "preferredLanguage", "city", "subCity", "woreda", "houseNumber", "emergencyContactRelation", "chronicConditions", "currentMedications", "pastSurgeries", "familyHistory", "branchId"] as const
type K = (typeof KEYS)[number]
type FormState = Record<K, string>
const OPTIONAL: K[] = ["fullNameAm", "phone", "nationalId", "address", "emergencyContactName", "emergencyContactPhone", "allergies", "insuranceProvider", "insuranceNumber", "email", "occupation", "city", "subCity", "woreda", "houseNumber", "emergencyContactRelation"]
const HISTORY: K[] = ["chronicConditions", "currentMedications", "pastSurgeries", "familyHistory"]
const CHOICES: K[] = ["maritalStatus", "preferredLanguage"]

function fromPatient(p?: PatientRecord): FormState {
  const rec = (p ?? {}) as unknown as Record<string, unknown>
  const out = {} as FormState
  for (const k of KEYS) out[k] = typeof rec[k] === "string" ? (rec[k] as string) : ""
  out.dateOfBirth = out.dateOfBirth.slice(0, 10)
  out.phone = out.phone.replace("+251", "")
  out.emergencyContactPhone = out.emergencyContactPhone.replace("+251", "")
  out.branchId = ""
  return out
}

export default function PatientForm({ patient, onSaved, onCancel }: { patient?: PatientRecord; onSaved: (p: PatientRecord) => void; onCancel: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const creating = !patient
  const clinical = CLINICAL.includes(user.role)
  const [f, setF] = useState<FormState>(() => fromPatient(patient))
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [dups, setDups] = useState<PatientLite[]>([])
  const branches = useApi<{ id: string; code: string; name: string }[]>(creating && user.role === "SUPER_ADMIN" ? "/branches" : null)

  const set = (key: K, value: string) => setF((prev) => ({ ...prev, [key]: value }))

  function body() {
    const b: Record<string, unknown> = { fullName: f.fullName.trim(), gender: f.gender, dateOfBirth: f.dateOfBirth }
    for (const k of CHOICES) if (f[k] || !creating) b[k] = f[k] || null
    for (const k of clinical ? [...OPTIONAL, ...HISTORY] : OPTIONAL) {
      const v = f[k].trim()
      if (v || !creating) b[k] = v
    }
    if (f.bloodGroup) b.bloodGroup = f.bloodGroup
    if (creating && f.branchId) b.branchId = f.branchId
    return b
  }

  async function save() {
    setBusy(true)
    setError("")
    try {
      const saved = creating
        ? await api<PatientRecord>("/patients", { method: "POST", body: JSON.stringify(body()) })
        : await api<PatientRecord>(`/patients/${patient.id}`, { method: "PATCH", body: JSON.stringify(body()) })
      onSaved(saved)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("Could not save.", "ማስቀመጥ አልተቻለም"))
      setBusy(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError("")
    if (!f.gender) return setError(t("Please choose the gender.", "እባክዎ ፆታ ይምረጡ"))
    if (creating && user.role === "SUPER_ADMIN" && !f.branchId) return setError(t("Please choose a branch.", "እባክዎ ቅርንጫፍ ይምረጡ"))
    if (creating) {
      setBusy(true)
      try {
        const q = new URLSearchParams({ fullName: f.fullName.trim(), dateOfBirth: f.dateOfBirth, phone: f.phone.trim() })
        const found = await api<PatientLite[]>(`/patients/duplicates?${q.toString()}`)
        if (found.length > 0) {
          setDups(found)
          setBusy(false)
          return
        }
      } catch {
        // if the check fails, continue and let the server decide
      }
    }
    await save()
  }

  const txt = (key: K, label: string, className = "", type = "text") => (
    <Field label={label} className={className}>
      <input type={type} value={f[key]} onChange={(e) => set(key, e.target.value)} className={inputClass} maxLength={200} />
    </Field>
  )
  const phone = (key: K, label: string) => (
    <Field label={label}>
      <div className="flex rounded-xl border border-border bg-surface focus-within:border-primary">
        <span className="flex items-center rounded-l-xl bg-tile px-3 text-sm font-medium text-ink/70">+251</span>
        <input value={f[key]} onChange={(e) => set(key, e.target.value.replace(/[^\d\s]/g, ""))} inputMode="numeric" placeholder="9XX XXX XXX" className="min-w-0 flex-1 rounded-r-xl bg-transparent px-3 py-2.5 text-base focus:outline-none" />
      </div>
    </Field>
  )

  const choice = (key: K, label: string, map: typeof MARITAL) => (
    <Field label={label}>
      <select value={f[key]} onChange={(e) => set(key, e.target.value)} className={inputClass}>
        <option value="">{t("Not recorded", "አልተመዘገበም")}</option>
        {Object.keys(map).map((v) => (
          <option key={v} value={v}>
            {pick(map, v, lang)}
          </option>
        ))}
      </select>
    </Field>
  )
  const area = (key: K, label: string) => (
    <Field label={label}>
      <textarea value={f[key]} onChange={(e) => set(key, e.target.value)} className={inputClass} rows={3} maxLength={1000} />
    </Field>
  )
  const heading = (label: string) => <h3 className="border-b border-border pb-1 font-bold sm:col-span-2">{label}</h3>

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-bold">{creating ? t("Register a patient", "አዲስ ታካሚ ይመዝግቡ") : t("Edit patient", "የታካሚ መረጃ ያስተካክሉ")}</h2>

      {creating && user.role === "SUPER_ADMIN" && (
        <Field label={t("Branch", "ቅርንጫፍ")}>
          <select value={f.branchId} onChange={(e) => set("branchId", e.target.value)} className={inputClass} required>
            <option value="">{t("Choose...", "ይምረጡ...")}</option>
            {branches.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} - {b.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {heading(t("Personal details", "የግል መረጃ"))}
        {txt("fullName", t("Full name", "ሙሉ ስም"))}
        {txt("fullNameAm", t("Name in Amharic (optional)", "ስም በአማርኛ (አማራጭ)"))}
        <Field label={t("Gender", "ፆታ")}>
          <div className="flex gap-2">
            {(["MALE", "FEMALE"] as const).map((g) => (
              <button key={g} type="button" onClick={() => set("gender", g)} aria-pressed={f.gender === g} className={`flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${f.gender === g ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:border-primary"}`}>
                {pick(GENDER, g, lang)}
              </button>
            ))}
          </div>
        </Field>
        {txt("dateOfBirth", t("Date of birth", "የትውልድ ቀን"), "", "date")}
        {choice("maritalStatus", t("Marital status", "የጋብቻ ሁኔታ"), MARITAL)}
        {txt("occupation", t("Occupation", "ስራ"))}
        {choice("preferredLanguage", t("Preferred language", "ተመራጭ ቋንቋ"), LANGUAGE)}
        {txt("nationalId", t("National ID (optional)", "የመታወቂያ ቁጥር (አማራጭ)"))}

        {heading(t("Contact and address", "አድራሻ"))}
        {phone("phone", t("Phone", "ስልክ"))}
        {txt("email", t("Email", "ኢሜይል"), "", "email")}
        {txt("city", t("City", "ከተማ"))}
        {txt("subCity", t("Sub-city", "ክፍለ ከተማ"))}
        {txt("woreda", t("Woreda", "ወረዳ"))}
        {txt("houseNumber", t("House number", "የቤት ቁጥር"))}
        {txt("address", t("Address notes", "ተጨማሪ አድራሻ"), "sm:col-span-2")}

        {heading(t("Emergency contact", "የድንገተኛ ጊዜ ተጠሪ"))}
        {txt("emergencyContactName", t("Name", "ስም"))}
        {txt("emergencyContactRelation", t("Relationship", "ዝምድና"))}
        {phone("emergencyContactPhone", t("Phone", "ስልክ"))}

        {heading(t("Medical and insurance", "ህክምና እና ኢንሹራንስ"))}
        <Field label={t("Blood group", "የደም ዓይነት")}>
          <select value={f.bloodGroup} onChange={(e) => set("bloodGroup", e.target.value)} className={inputClass}>
            <option value="">{t("Unknown", "አይታወቅም")}</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
        {txt("allergies", t("Allergies", "አለርጂ"))}
        {txt("insuranceProvider", t("Insurance provider", "የኢንሹራንስ ድርጅት"))}
        {txt("insuranceNumber", t("Insurance number", "የኢንሹራንስ ቁጥር"))}
        {clinical && (
          <>
            {area("chronicConditions", t("Chronic conditions", "ስር የሰደዱ በሽታዎች"))}
            {area("currentMedications", t("Current medications", "አሁን የሚወስዳቸው መድሃኒቶች"))}
            {area("pastSurgeries", t("Past surgeries", "የቀድሞ ቀዶ ጥገናዎች"))}
            {area("familyHistory", t("Family history", "የቤተሰብ የጤና ታሪክ"))}
          </>
        )}
      </div>

      {dups.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-accent bg-peach p-4">
          <p className="text-sm font-semibold">{t("A similar patient is already registered:", "ተመሳሳይ ታካሚ አስቀድሞ ተመዝግቧል:")}</p>
          {dups.map((d) => (
            <p key={d.id} className="text-sm">
              {displayName(lang, d.fullName, d.fullNameAm)} - {d.mrn}
              {d.dateOfBirth ? ` - ${fmtDate(d.dateOfBirth)}` : ""}
            </p>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => void save()} disabled={busy} className={btnPrimary}>
              {t("Register anyway", "ለማንኛውም ይመዝገብ")}
            </button>
            <button type="button" onClick={() => setDups([])} className={btnGhost}>
              {t("Review the form", "ቅጹን ተመልከት")}
            </button>
          </div>
        </div>
      )}

      <ErrorNote message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>
          {creating ? t("Register patient", "ታካሚ መዝግብ") : t("Save changes", "ለውጦችን አስቀምጥ")}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          {t("Cancel", "ሰርዝ")}
        </button>
      </div>
    </form>
  )
}