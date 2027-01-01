"use client"
import { useState, type ReactNode } from "react"
import { useUser } from "@/components/AppShell"
import PatientAppointments from "@/components/patients/PatientAppointments"
import PatientForm from "@/components/patients/PatientForm"
import PatientVisits from "@/components/patients/PatientVisits"
import VisitPanel from "@/components/VisitPanel"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { GENDER, LANGUAGE, MARITAL, pick } from "@/lib/labels"
import { ageOf, displayName, fmtDate } from "@/lib/format"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import type { PatientDetailData } from "@/lib/types"
import { Badge, btnGhost, btnPrimary } from "@/components/ui"

type Tab = "overview" | "appointments" | "visits"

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
  const [tab, setTab] = useState<Tab>("overview")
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
  const tabs: { id: Tab; label: string }[] = [
    { id: "overview", label: t("Overview", "አጠቃላይ") },
    { id: "appointments", label: `${t("Appointments", "ቀጠሮዎች")} (${p.appointments.length})` },
    ...(p.visits ? [{ id: "visits" as const, label: `${t("Visits", "ጉብኝቶች")} (${p.visits.length})` }] : []),
  ]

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
    <div className="space-y-4">
      <button type="button" onClick={onBack} className={btnPrimary}>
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

      <div className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button key={item.id} type="button" onClick={() => setTab(item.id)} className={tab === item.id ? btnPrimary : btnGhost}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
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
        </>
      )}
      {tab === "appointments" && <PatientAppointments items={p.appointments} onOpenVisit={setVisitId} />}
      {tab === "visits" && p.visits && <PatientVisits items={p.visits} onOpenVisit={setVisitId} />}
    </div>
  )
}