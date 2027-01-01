"use client"
import { displayName, fmtDate, fmtTime } from "@/lib/format"
import { useLang } from "@/lib/lang"
import type { PatientVisit } from "@/lib/types"
import { Badge, btnGhost } from "@/components/ui"

function vitalsOf(v: PatientVisit, t: (en: string, am: string) => string) {
  const list: [string, string | null][] = [
    [t("Temperature", "ሙቀት"), v.temperatureC === null ? null : `${v.temperatureC} C`],
    [t("Blood pressure", "የደም ግፊት"), v.systolic === null || v.diastolic === null ? null : `${v.systolic}/${v.diastolic}`],
    [t("Pulse", "የልብ ምት"), v.pulse === null ? null : `${v.pulse}/min`],
    [t("Breathing", "መተንፈስ"), v.respiratoryRate === null ? null : `${v.respiratoryRate}/min`],
    [t("Oxygen", "ኦክስጅን"), v.spo2 === null ? null : `${v.spo2}%`],
    [t("Weight", "ክብደት"), v.weightKg === null ? null : `${v.weightKg} kg`],
    [t("Height", "ቁመት"), v.heightCm === null ? null : `${v.heightCm} cm`],
    [t("Pain", "ህመም መጠን"), v.painScore === null ? null : `${v.painScore}/10`],
    [t("Blood sugar", "የደም ስኳር"), v.bloodSugar === null ? null : `${v.bloodSugar} mg/dL`],
  ]
  return list.filter((item): item is [string, string] => item[1] !== null)
}

export default function PatientVisits({ items, onOpenVisit }: { items: PatientVisit[]; onOpenVisit: (id: string) => void }) {
  const { lang, t } = useLang()

  if (items.length === 0) return <div className="card p-6 text-sm text-ink/60">{t("No visits yet.", "እስካሁን ጉብኝት የለም")}</div>

  return (
    <div className="space-y-4">
      {items.map((v) => {
        const vitals = vitalsOf(v, t)
        return (
          <article key={v.id} className="card space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold">
                  {fmtDate(v.createdAt)} · {fmtTime(v.createdAt)}
                </h3>
                <p className="text-sm text-ink/60">
                  {displayName(lang, v.doctor.user.fullName, v.doctor.user.fullNameAm)} · {v.doctor.specialty}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={v.status === "OPEN" ? "info" : "ok"}>{v.status === "OPEN" ? t("Open", "ክፍት") : t("Closed", "ተዘግቷል")}</Badge>
                <button type="button" onClick={() => onOpenVisit(v.id)} className={btnGhost}>
                  {t("Open visit", "ጉብኝቱን ክፈት")}
                </button>
              </div>
            </div>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink/60">{t("Complaint", "ቅሬታ")}</dt>
                <dd className="font-medium">{v.chiefComplaint}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink/60">{t("Diagnosis", "ምርመራ ውጤት")}</dt>
                <dd className="font-medium">
                  {v.diagnosis || "-"}
                  {v.icdCode ? ` (${v.icdCode})` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink/60">{t("Treatment plan", "የህክምና እቅድ")}</dt>
                <dd className="font-medium">{v.plan || "-"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink/60">{t("Follow-up date", "ተከታታይ ቀጠሮ")}</dt>
                <dd className="font-medium">{v.followUpDate ? fmtDate(v.followUpDate) : "-"}</dd>
              </div>
              {v.secondaryDiagnosis && (
                <div>
                  <dt className="text-xs text-ink/60">{t("Other diagnoses", "ተጨማሪ ምርመራ ውጤት")}</dt>
                  <dd className="font-medium">{v.secondaryDiagnosis}</dd>
                </div>
              )}
              {v.proceduresDone && (
                <div>
                  <dt className="text-xs text-ink/60">{t("Procedures done", "የተሰሩ ህክምናዎች")}</dt>
                  <dd className="font-medium">{v.proceduresDone}</dd>
                </div>
              )}
              {v.patientAdvice && (
                <div>
                  <dt className="text-xs text-ink/60">{t("Advice to patient", "ለታካሚው ምክር")}</dt>
                  <dd className="font-medium">{v.patientAdvice}</dd>
                </div>
              )}
              {v.referredTo && (
                <div>
                  <dt className="text-xs text-ink/60">{t("Referred to", "የተላከበት")}</dt>
                  <dd className="font-medium">{v.referredTo}</dd>
                </div>
              )}
              {v.referralReason && (
                <div>
                  <dt className="text-xs text-ink/60">{t("Referral reason", "የመላኪያ ምክንያት")}</dt>
                  <dd className="font-medium">{v.referralReason}</dd>
                </div>
              )}
            </dl>

            {vitals.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {vitals.map(([label, value]) => (
                  <span key={label} className="rounded-xl bg-tile px-3 py-1.5 text-xs">
                    <span className="text-ink/60">{label}: </span>
                    <strong>{value}</strong>
                  </span>
                ))}
              </div>
            )}

            {(v.prescriptions.length > 0 || v.labOrders.length > 0) && (
              <div className="grid gap-3 border-t border-border pt-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-ink/60">{t("Medicines", "መድሃኒቶች")}</p>
                  {v.prescriptions.length === 0 && <p>-</p>}
                  {v.prescriptions.map((r) => (
                    <p key={r.id}>
                      <strong>{r.drugName}</strong> · {r.dosage}, {r.frequency}, {r.duration}
                    </p>
                  ))}
                </div>
                <div>
                  <p className="text-xs text-ink/60">{t("Lab tests", "የላቦራቶሪ ምርመራዎች")}</p>
                  {v.labOrders.length === 0 && <p>-</p>}
                  {v.labOrders.map((o) => (
                    <p key={o.id}>
                      <strong>{o.testName}</strong>: {o.result ?? t("waiting", "በመጠበቅ ላይ")}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}
