"use client"
import { useState } from "react"
import AppShell from "@/components/AppShell"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName, fmtMoney } from "@/lib/format"
import { APPT_STATUS, PAY_METHOD, pick } from "@/lib/labels"
import { btnGhost, btnPrimary, ErrorNote } from "@/components/ui"

type AnalyticsData = {
  range: { days: number; from: string; to: string }
  kpis: {
    totalRevenue: number
    totalExpenses: number
    netIncome: number
    totalVisits: number
    totalAppointments: number
    totalEmergency: number
    unpaidInvoices: number
    outstandingBalance: number
  }
  occupancy: {
    totalBeds: number
    occupiedBeds: number
    freeBeds: number
    occupancyRate: number
    byWard: { ward: string; total: number; occupied: number; free: number }[]
  }
  triage: { RED: number; YELLOW: number; GREEN: number; totalActive: number }
  daily: { date: string; appointments: number; visits: number; emergency: number; revenue: number; expenses: number }[]
  byMethod: { method: string; amount: number }[]
  appointmentStatus: { status: string; count: number }[]
  doctorWorkload: { id: string; name: string; nameAm: string | null; specialty: string; visits: number; completedAppointments: number }[]
}

function shortDate(iso: string) {
  return iso.slice(5)
}

function PairedBarChart({
  data,
  aKey,
  bKey,
  aLabel,
  bLabel,
  aColor,
  bColor,
  formatVal,
}: {
  data: { date: string; [k: string]: number | string }[]
  aKey: string
  bKey: string
  aLabel: string
  bLabel: string
  aColor: string
  bColor: string
  formatVal?: (n: number) => string
}) {
  const maxVal = Math.max(1, ...data.flatMap((d) => [Number(d[aKey]), Number(d[bKey])]))
  const W = 680
  const H = 220
  const padL = 48
  const padR = 12
  const padT = 16
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const step = plotW / Math.max(1, data.length)
  const barW = Math.max(3, Math.min(18, step * 0.36))
  const labelEvery = data.length > 35 ? 10 : data.length > 18 ? 4 : data.length > 10 ? 2 : 1

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-4 text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: aColor }} /> {aLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm" style={{ background: bColor }} /> {bLabel}
        </span>
      </div>
      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[28rem]" role="img">
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padT + plotH * (1 - ratio)
            const val = Math.round(maxVal * ratio)
            return (
              <g key={ratio}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--color-border)" strokeDasharray={ratio === 0 ? undefined : "3 3"} />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--color-ink)" opacity="0.55">
                  {val >= 1000 ? `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : val}
                </text>
              </g>
            )
          })}
          {data.map((d, i) => {
            const a = Number(d[aKey])
            const b = Number(d[bKey])
            const cx = padL + i * step + step / 2
            const hA = (a / maxVal) * plotH
            const hB = (b / maxVal) * plotH
            const fmt = formatVal ?? String
            return (
              <g key={d.date}>
                <rect x={cx - barW - 1} y={padT + plotH - hA} width={barW} height={Math.max(0, hA)} rx="3" fill={aColor}>
                  <title>{`${d.date} · ${aLabel}: ${fmt(a)}`}</title>
                </rect>
                <rect x={cx + 1} y={padT + plotH - hB} width={barW} height={Math.max(0, hB)} rx="3" fill={bColor}>
                  <title>{`${d.date} · ${bLabel}: ${fmt(b)}`}</title>
                </rect>
                {i % labelEvery === 0 && (
                  <text x={cx} y={H - 12} textAnchor="middle" fontSize="10" fill="var(--color-ink)" opacity="0.6">
                    {shortDate(d.date)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function OccupancyRing({ rate, occupied, total }: { rate: number; occupied: number; total: number }) {
  const r = 46
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - Math.min(100, Math.max(0, rate)) / 100)
  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--color-tile)" strokeWidth="12" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={rate >= 85 ? "var(--color-danger)" : rate >= 60 ? "var(--color-accent)" : "var(--color-primary)"}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-xl font-bold">{rate}%</p>
        <p className="text-xs text-ink/60">
          {occupied}/{total}
        </p>
      </div>
    </div>
  )
}

function Analytics() {
  const { lang, t } = useLang()
  const [days, setDays] = useState(14)
  const { data, loading, error } = useApi<AnalyticsData>(`/analytics?days=${days}`)
  const k = data?.kpis
  const maxMethod = Math.max(1, ...(data?.byMethod.map((m) => m.amount) ?? [1]))
  const maxStatus = Math.max(1, ...(data?.appointmentStatus.map((s) => s.count) ?? [1]))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("Analytics dashboard", "የትንታኔ ዳሽቦርድ")}</h1>
          {data && (
            <p className="text-sm text-ink/60">
              {data.range.from} → {data.range.to} ({data.range.days} {t("days", "ቀናት")})
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {[7, 14, 30, 90].map((d) => (
            <button key={d} type="button" className={days === d ? btnPrimary : btnGhost} onClick={() => setDays(d)}>
              {d}d
            </button>
          ))}
          <button type="button" className={btnGhost} onClick={() => window.print()}>
            {t("Print", "አትም")}
          </button>
        </div>
      </div>

      {error && <ErrorNote message={error} />}
      {loading && <div className="card p-6 text-sm text-ink/60">{t("Loading analytics...", "ትንታኔ በመጫን ላይ...")}</div>}

      {data && k && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("Revenue", "ገቢ")}</p>
              <p className="mt-1 text-lg font-bold text-success">{fmtMoney(k.totalRevenue)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("Expenses", "ወጪ")}</p>
              <p className="mt-1 text-lg font-bold">{fmtMoney(k.totalExpenses)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("Net income", "የተጣራ ገቢ")}</p>
              <p className={`mt-1 text-lg font-bold ${k.netIncome < 0 ? "text-danger" : "text-primary"}`}>{fmtMoney(k.netIncome)}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("OPD visits", "የተመላላሽ ምርመራ")}</p>
              <p className="mt-1 text-2xl font-bold">{k.totalVisits}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("ER arrivals", "ድንገተኛ ታካሚዎች")}</p>
              <p className="mt-1 text-2xl font-bold text-accent-dark">{k.totalEmergency}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-medium text-ink/60">{t("Outstanding", "ቀሪ ክፍያ")}</p>
              <p className="mt-1 text-lg font-bold text-danger">{fmtMoney(k.outstandingBalance)}</p>
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">{t("Revenue vs. expenses", "ገቢ እና ወጪ")}</h2>
              <PairedBarChart
                data={data.daily}
                aKey="revenue"
                bKey="expenses"
                aLabel={t("Revenue", "ገቢ")}
                bLabel={t("Expenses", "ወጪ")}
                aColor="var(--color-primary)"
                bColor="var(--color-accent)"
                formatVal={(n) => fmtMoney(n)}
              />
            </div>

            <div className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">{t("Patient flow", "የታካሚ ፍሰት")}</h2>
              <PairedBarChart
                data={data.daily}
                aKey="appointments"
                bKey="visits"
                aLabel={t("Appointments", "ቀጠሮዎች")}
                bLabel={t("OPD visits", "ምርመራዎች")}
                aColor="var(--color-primary)"
                bColor="var(--color-success)"
              />
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-3">
            <div className="card space-y-4 p-5">
              <h2 className="text-lg font-bold">{t("Bed occupancy", "የአልጋ መያዝ")}</h2>
              <div className="flex items-center gap-4">
                <OccupancyRing rate={data.occupancy.occupancyRate} occupied={data.occupancy.occupiedBeds} total={data.occupancy.totalBeds} />
                <div className="space-y-1 text-sm">
                  <p><strong>{t("Occupied", "የተያዘ")}:</strong> {data.occupancy.occupiedBeds}</p>
                  <p><strong>{t("Free", "ክፍት")}:</strong> {data.occupancy.freeBeds}</p>
                  <p><strong>{t("Total beds", "ጠቅላላ አልጋ")}:</strong> {data.occupancy.totalBeds}</p>
                </div>
              </div>
              {data.occupancy.byWard.length > 0 && (
                <div className="space-y-2 pt-1">
                  {data.occupancy.byWard.map((w) => {
                    const pct = w.total > 0 ? Math.round((w.occupied / w.total) * 100) : 0
                    return (
                      <div key={w.ward} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-semibold">{w.ward}</span>
                          <span className="text-ink/60">{w.occupied}/{w.total} ({pct}%)</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-tile">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">{t("Revenue by method", "ገቢ በክፍያ ዘዴ")}</h2>
              {data.byMethod.length === 0 && <p className="text-sm text-ink/60">{t("No payments in this period.", "በዚህ ጊዜ ክፍያ የለም")}</p>}
              {data.byMethod.map((m) => (
                <div key={m.method} className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>{pick(PAY_METHOD, m.method, lang)}</span>
                    <strong>{fmtMoney(m.amount)}</strong>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-tile">
                    <div className="h-full rounded-full bg-success" style={{ width: `${Math.round((m.amount / maxMethod) * 100)}%` }} />
                  </div>
                </div>
              ))}
              <div className="border-t border-border pt-3">
                <h3 className="mb-2 text-sm font-bold">{t("Active ER triage", "ንቁ ድንገተኛ ቅድሚያ")}</h3>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-danger-soft p-2 text-danger">
                    <p className="text-lg font-bold">{data.triage.RED}</p>
                    <p>{t("Red", "ቀይ")}</p>
                  </div>
                  <div className="rounded-xl bg-peach p-2 text-accent-dark">
                    <p className="text-lg font-bold">{data.triage.YELLOW}</p>
                    <p>{t("Yellow", "ቢጫ")}</p>
                  </div>
                  <div className="rounded-xl bg-success-soft p-2 text-success">
                    <p className="text-lg font-bold">{data.triage.GREEN}</p>
                    <p>{t("Green", "አረንጓዴ")}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="card space-y-3 p-5">
              <h2 className="text-lg font-bold">{t("Appointment outcomes", "የቀጠሮ ውጤቶች")}</h2>
              {data.appointmentStatus.length === 0 && <p className="text-sm text-ink/60">{t("No appointments in this period.", "በዚህ ጊዜ ቀጠሮ የለም")}</p>}
              {data.appointmentStatus.map((s) => (
                <div key={s.status} className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span>{pick(APPT_STATUS, s.status, lang)}</span>
                    <strong>{s.count}</strong>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-tile">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((s.count / maxStatus) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="text-lg font-bold">{t("Doctor workload", "የሐኪሞች የስራ መጠን")}</h2>
            {data.doctorWorkload.length === 0 ? (
              <p className="text-sm text-ink/60">{t("No doctors configured.", "ሐኪም አልተዘጋጀም")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[24rem] text-left text-sm">
                  <thead>
                    <tr className="text-xs text-ink/60">
                      <th className="pb-2 font-medium">{t("Doctor", "ሐኪም")}</th>
                      <th className="pb-2 font-medium">{t("Specialty", "ስፔሻሊቲ")}</th>
                      <th className="pb-2 text-right font-medium">{t("OPD visits", "ምርመራዎች")}</th>
                      <th className="pb-2 text-right font-medium">{t("Completed appts", "የተጠናቀቁ ቀጠሮዎች")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.doctorWorkload.map((doc) => (
                      <tr key={doc.id} className="border-t border-border">
                        <td className="py-2 font-semibold">{displayName(lang, doc.name, doc.nameAm)}</td>
                        <td className="py-2 text-ink/70">{doc.specialty}</td>
                        <td className="py-2 text-right">{doc.visits}</td>
                        <td className="py-2 text-right">{doc.completedAppointments}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default function AnalyticsPage() {
  return (
    <AppShell>
      <Analytics />
    </AppShell>
  )
}
