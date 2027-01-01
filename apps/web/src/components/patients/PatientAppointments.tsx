"use client"
import { APPT_STATUS, pick } from "@/lib/labels"
import { displayName, fmtDate, fmtTime, todayAddis } from "@/lib/format"
import { useLang } from "@/lib/lang"
import type { PatientAppointment } from "@/lib/types"
import { apptTone, Badge, btnGhost } from "@/components/ui"

export default function PatientAppointments({ items, onOpenVisit }: { items: PatientAppointment[]; onOpenVisit: (id: string) => void }) {
  const { lang, t } = useLang()
  const startOfToday = new Date(`${todayAddis()}T00:00:00+03:00`).getTime()
  const isUpcoming = (a: PatientAppointment) => (a.status === "SCHEDULED" || a.status === "CHECKED_IN") && new Date(a.scheduledAt).getTime() >= startOfToday
  const upcoming = items.filter(isUpcoming).reverse()
  const past = items.filter((a) => !isUpcoming(a))

  const group = (title: string, list: PatientAppointment[], empty: string) => (
    <section className="card space-y-3 p-5 sm:p-6">
      <h3 className="font-bold">{title}</h3>
      {list.length === 0 && <p className="text-sm text-ink/60">{empty}</p>}
      {list.map((a) => (
        <article key={a.id} className="flex flex-wrap items-start gap-4 rounded-2xl border border-border bg-tile/40 p-4">
          <div className="w-28 shrink-0 rounded-xl bg-surface px-3 py-2 text-center">
            <p className="text-lg font-bold text-primary">{fmtTime(a.scheduledAt)}</p>
            <p className="text-xs text-ink/60">{fmtDate(a.scheduledAt)}</p>
          </div>
          <div className="min-w-48 flex-1 space-y-1 text-sm">
            <p className="font-bold">
              {displayName(lang, a.doctor.user.fullName, a.doctor.user.fullNameAm)}
              <span className="ml-2 text-xs font-medium text-ink/60">{a.doctor.specialty}</span>
            </p>
            <p>
              <span className="text-ink/60">{t("Reason", "ምክንያት")}: </span>
              {a.reason || "-"}
            </p>
            {a.visit?.diagnosis && (
              <p>
                <span className="text-ink/60">{t("Diagnosis", "ምርመራ ውጤት")}: </span>
                {a.visit.diagnosis}
              </p>
            )}
            <p className="text-xs text-ink/60">
              {a.durationMin} {t("min", "ደቂቃ")}
              {a.queueNumber !== null ? ` · ${t("Queue", "ተራ")} #${a.queueNumber}` : ""}
              {a.checkedInAt ? ` · ${t("Checked in at", "የገባበት ሰዓት")} ${fmtTime(a.checkedInAt)}` : ""}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Badge tone={apptTone(a.status)}>{pick(APPT_STATUS, a.status, lang)}</Badge>
            {a.visit && (
              <button type="button" onClick={() => onOpenVisit(a.visit!.id)} className={btnGhost}>
                {t("Open visit", "ጉብኝቱን ክፈት")}
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  )

  return (
    <div className="space-y-4">
      {group(t("Upcoming", "የሚመጡ"), upcoming, t("No upcoming appointments.", "የሚመጣ ቀጠሮ የለም"))}
      {group(t("Past", "ያለፉ"), past, t("No past appointments.", "ያለፈ ቀጠሮ የለም"))}
    </div>
  )
}
