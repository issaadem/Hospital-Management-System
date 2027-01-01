"use client"
import Link from "next/link"
import AnalyticsPanel from "@/components/AnalyticsPanel"
import AppShell, { useUser } from "@/components/AppShell"
import NavIcon from "@/components/NavIcon"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { ANALYTICS, MODULES, ROLE_LABELS } from "@/lib/roles"
import { displayName, fmtDateTime, fmtMoney } from "@/lib/format"
import type { Stats } from "@/lib/types"

interface AuditRow {
  id: string
  action: string
  createdAt: string
  user: { fullName: string } | null
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-ink/60">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  )
}

function ActivityPanel() {
  const { t } = useLang()
  const { data: rows, loading } = useApi<AuditRow[]>("/audit-logs?limit=8")
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold">{t("Recent activity", "የቅርብ ጊዜ እንቅስቃሴ")}</h2>
      {loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-ink/60">{t("No activity yet.", "እስካሁን እንቅስቃሴ የለም")}</p>}
      <div className="space-y-1">
        {rows?.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 text-sm">
            <span className="font-mono text-xs">{r.action}</span>
            <span className="text-ink/60">
              {r.user?.fullName ?? "-"} - {fmtDateTime(r.createdAt)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

function DashboardView() {
  const user = useUser()
  const { lang, t } = useLang()
  const isAdmin = user.role === "SUPER_ADMIN" || user.role === "BRANCH_ADMIN"
  const { data: stats } = useApi<Stats>(user.role !== "PATIENT" ? "/stats" : null)
  const branch = user.branch ? (lang === "am" ? (user.branch.nameAm ?? user.branch.name) : user.branch.name) : t("All branches", "ሁሉም ቅርንጫፎች")
  const role = ROLE_LABELS[user.role]
  const modules = MODULES.filter((m) => m.roles.includes(user.role))
  const showAnalytics = ANALYTICS.includes(user.role)

  return (
    <>
      {showAnalytics && <AnalyticsPanel />}

      <div className={showAnalytics ? "space-y-5 print:hidden" : "space-y-5"}>
        <section className="card p-5 sm:p-6">
          <p className="text-sm text-ink/60">{t("Welcome", "እንኳን ደህና መጡ")}</p>
          <h1 className="text-2xl font-bold sm:text-3xl">{displayName(lang, user.fullName, user.fullNameAm)}</h1>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-tile px-3 py-1.5 font-medium">{lang === "am" ? role.am : role.en}</span>
            <span className="rounded-full bg-peach px-3 py-1.5 font-medium">{branch}</span>
          </div>
        </section>

        {stats && (
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label={t("Patients", "ታካሚዎች")} value={stats.patientsTotal} />
            <Stat label={t("Appointments today", "የዛሬ ቀጠሮዎች")} value={stats.appointmentsToday} />
            <Stat label={t("Waiting now", "አሁን የሚጠብቁ")} value={stats.waitingNow} />
            <Stat label={t("Unpaid invoices", "ያልተከፈሉ ደረሰኞች")} value={stats.unpaidInvoices} />
            {stats.collectedToday !== null && <Stat label={t("Collected today", "የዛሬ ገቢ")} value={fmtMoney(stats.collectedToday)} />}
          </section>
        )}

        <section className="card p-5 sm:p-6">
          <h2 className="mb-4 text-lg font-bold">{t("Your modules", "የእርስዎ ክፍሎች")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((m) =>
              m.href ? (
                <Link key={m.id} href={m.href} className="group flex items-center justify-between rounded-2xl border border-border bg-tile/70 px-4 py-3 transition-all hover:-translate-y-0.5 hover:border-primary hover:bg-surface hover:shadow-sm">
                  <span className="flex items-center gap-3 font-semibold">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface text-primary shadow-sm transition-colors group-hover:bg-primary group-hover:text-white">
                      <NavIcon name={m.icon} />
                    </span>
                    <span>{lang === "am" ? m.am : m.en}</span>
                  </span>
                  <span className="text-xs font-semibold text-primary">{t("Open", "ክፈት")}</span>
                </Link>
              ) : (
                <div key={m.id} className="flex items-center justify-between rounded-2xl border border-border bg-tile/50 px-4 py-3">
                  <span className="font-semibold text-ink/70">{lang === "am" ? m.am : m.en}</span>
                  <span className="text-xs text-ink/50">{t("Coming soon", "በቅርብ ቀን")}</span>
                </div>
              ),
            )}
          </div>
        </section>
        {isAdmin && <ActivityPanel />}
      </div>
    </>
  )
}

export default function DashboardPage() {
  return (
    <AppShell>
      <DashboardView />
    </AppShell>
  )
}