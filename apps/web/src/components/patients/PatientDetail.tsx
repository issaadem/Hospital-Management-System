"use client"
import { useState, type ReactNode } from "react"
import { useUser } from "@/components/AppShell"
import PatientForm from "@/components/patients/PatientForm"
import VisitPanel from "@/components/VisitPanel"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { APPT_STATUS, GENDER, LANGUAGE, MARITAL, pick } from "@/lib/labels"
import { ageOf, displayName, fmtDate, fmtDateTime } from "@/lib/format"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import type { PatientDetailData } from "@/lib/types"
import { apptTone, Badge, btnGhost } from "@/components/ui"

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-ink/60">{label}</dt>
      <dd className="text-sm font-medium">{value || "-"}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h3 className="mb-4 font-bold">{title}</h3>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">{children}</dl>
    </section>
  )
}

export default function PatientDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { lang, t } = useLang()
  const user = useUser()
  const [tick, setTick] = useState(0)
  const [editing, setEditing] = useState(false)
  const [visitId, setVisitId] = useState<string | null>(null)
  const { data: p, error, loading } = useApi<PatientDetailData>(`/patients/${id}`, tick)

  if (loading) return <div className="card p-6 text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</div>
  if (error || !p) return <div className="card p-6 text-sm text-danger">{error || t("Not found.", "አልተገኘም")}</div>

  if (editing) {
    return (
      <div className="card p-5 sm:p-6">
        <PatientForm
          patient={p}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            setTick((n) => n + 1)
          }}
        />
      </div>
    )
  }

  const name = displayName(lang, p.fullName, p.fullNameAm)

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-primary hover:underline">
        ← {t("Back to patients", "ወደ ታካሚዎች ተመለስ")}
      </button>

      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-xl font-bold text-on-primary">{name.charAt(0).toUpperCase()}</span>
            <div>
              <h1 className="text-2xl font-bold">{name}</h1>
              <div className="mt-1 flex flex-wrap gap-2">
                <Badge tone="info">{p.mrn}</Badge>
                <Badge>{pick(GENDER, p.gender, lang)}</Badge>
                <Badge>{ageOf(p.dateOfBirth)} {t("years", "ዓመት")}</Badge>
                {p.bloodGroup && <Badge tone="warn">{p.bloodGroup}</Badge>}
                <Badge>{p.branch.name}</Badge>
              </div>
            </div>
          </div>
          {FRONT_DESK.includes(user.role) && (
            <button type="button" onClick={() => setEditing(true)} className={btnGhost}>
              {t("Edit", "አስተካክል")}
            </button>
          )}
        </div>
        {p.allergies && (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
            {t("Allergies", "አለርጂ")}: {p.allergies}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Section title={t("Personal details", "የግል መረጃ")}>
          <Row label={t("Date of birth", "የትውልድ ቀን")} value={fmtDate(p.dateOfBirth)} />
          <Row label={t("Marital status", "የጋብቻ ሁኔታ")} value={p.maritalStatus ? pick(MARITAL, p.maritalStatus, lang) : null} />
          <Row label={t("Occupation", "ስራ")} value={p.occupation} />
          <Row label={t("Preferred language", "ተመራጭ ቋንቋ")} value={p.preferredLanguage ? pick(LANGUAGE, p.preferredLanguage, lang) : null} />
          <Row label={t("National ID", "የመታወቂያ ቁጥር")} value={p.nationalId} />
          <Row label={t("Registered", "የተመዘገበበት")} value={fmtDate(p.createdAt)} />
        </Section>
        <Section title={t("Contact and address", "አድራሻ")}>
          <Row label={t("Phone", "ስልክ")} value={p.phone} />
          <Row label={t("Email", "ኢሜይል")} value={p.email} />
          <Row label={t("City", "ከተማ")} value={p.city} />
          <Row label={t("Sub-city", "ክፍለ ከተማ")} value={p.subCity} />
          <Row label={t("Woreda", "ወረዳ")} value={p.woreda} />
          <Row label={t("House number", "የቤት ቁጥር")} value={p.houseNumber} />
          <Row label={t("Address notes", "ተጨማሪ አድራሻ")} value={p.address} />
        </Section>
        <Section title={t("Emergency contact", "የድንገተኛ ጊዜ ተጠሪ")}>
          <Row label={t("Name", "ስም")} value={p.emergencyContactName} />
          <Row label={t("Relationship", "ዝምድና")} value={p.emergencyContactRelation} />
          <Row label={t("Phone", "ስልክ")} value={p.emergencyContactPhone} />
        </Section>
        <Section title={t("Insurance", "ኢንሹራንስ")}>
          <Row label={t("Provider", "ድርጅት")} value={p.insuranceProvider} />
          <Row label={t("Number", "ቁጥር")} value={p.insuranceNumber} />
        </Section>
      </div>

      {CLINICAL.includes(user.role) && (
        <Section title={t("Medical history", "የህክምና ታሪክ")}>
          <Row label={t("Chronic conditions", "ስር የሰደዱ በሽታዎች")} value={p.chronicConditions} />
          <Row label={t("Current medications", "አሁን የሚወስዳቸው መድሃኒቶች")} value={p.currentMedications} />
          <Row label={t("Past surgeries", "የቀድሞ ቀዶ ጥገናዎች")} value={p.pastSurgeries} />
          <Row label={t("Family history", "የቤተሰብ የጤና ታሪክ")} value={p.familyHistory} />
        </Section>
      )}

      <div className="card p-5 sm:p-6">
        <h3 className="mb-3 font-bold">{t("Appointments", "ቀጠሮዎች")}</h3>
        {p.appointments.length === 0 && <p className="text-sm text-ink/60">{t("None yet.", "እስካሁን የለም")}</p>}
        <div className="space-y-2">
          {p.appointments.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2 text-sm">
              <span>
                {fmtDateTime(a.scheduledAt)} - {displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)}
              </span>
              <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>
            </div>
          ))}
        </div>
      </div>

      {p.visits && (
        <div className="card p-5 sm:p-6">
          <h3 className="mb-3 font-bold">{t("Visits", "ጉብኝቶች")}</h3>
          {p.visits.length === 0 && <p className="text-sm text-ink/60">{t("None yet.", "እስካሁን የለም")}</p>}
          <div className="space-y-2">
            {p.visits.map((v) => (
              <button key={v.id} type="button" onClick={() => setVisitId(v.id)} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl bg-tile px-3 py-2 text-left text-sm transition-colors hover:bg-border">
                <span>
                  {fmtDate(v.createdAt)} - {v.diagnosis || v.chiefComplaint}
                </span>
                <Badge tone={v.status === "OPEN" ? "info" : "ok"}>{v.status === "OPEN" ? t("Open", "ክፍት") : t("Closed", "ተዘግቷል")}</Badge>
              </button>
            ))}
          </div>
        </div>
      )}
      {visitId && <VisitPanel visitId={visitId} onClose={() => setVisitId(null)} onChanged={() => setTick((n) => n + 1)} />}
    </div>
  )
}