"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import LanguageSwitch from "@/components/LanguageSwitch"
import { api } from "@/lib/api"
import { useLang } from "@/lib/lang"
import { MODULES, ROLE_LABELS } from "@/lib/roles"
import { useSession } from "@/lib/session"

interface AuditRow {
  id: string
  action: string
  createdAt: string
  user: { fullName: string; email: string } | null
}

function ActivityPanel() {
  const { t } = useLang()
  const [rows, setRows] = useState<AuditRow[] | null>(null)

  useEffect(() => {
    let alive = true
    api<AuditRow[]>("/audit-logs?limit=8")
      .then((data) => {
        if (alive) setRows(data)
      })
      .catch(() => {
        if (alive) setRows([])
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold">{t("Recent activity", "የቅርብ ጊዜ እንቅስቃሴ")}</h2>
      {rows === null && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
      {rows !== null && rows.length === 0 && <p className="text-sm text-ink/60">{t("No activity yet.", "እስካሁን እንቅስቃሴ የለም\u1362")}</p>}
      {rows !== null && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead>
              <tr className="text-xs text-ink/60">
                <th className="pb-2 pr-4 font-medium">{t("Time", "ሰዓት")}</th>
                <th className="pb-2 pr-4 font-medium">{t("Action", "ድርጊት")}</th>
                <th className="pb-2 font-medium">{t("User", "ተጠቃሚ")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {new Date(r.createdAt).toLocaleString("en-GB", {
                      timeZone: "Africa/Addis_Ababa",
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td className="py-2 pr-4 font-mono text-xs">{r.action}</td>
                  <td className="py-2">{r.user?.fullName ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const session = useSession()
  const { lang, t } = useLang()

  useEffect(() => {
    if (session.status === "anon") router.replace("/login")
  }, [session.status, router])

  async function signOut() {
    try {
      await api("/auth/logout", { method: "POST" })
    } finally {
      router.replace("/login")
    }
  }

  if (session.status !== "authed") {
    return <div className="grid min-h-dvh place-items-center text-ink/60">{t("Loading...", "በመጫን ላይ...")}</div>
  }

  const user = session.user
  const name = lang === "am" ? (user.fullNameAm ?? user.fullName) : user.fullName
  const branch = user.branch
    ? lang === "am"
      ? (user.branch.nameAm ?? user.branch.name)
      : user.branch.name
    : t("All branches", "ሁሉም ቅርንጫፎች")
  const role = ROLE_LABELS[user.role]
  const modules = MODULES.filter((m) => m.roles.includes(user.role))
  const isAdmin = user.role === "SUPER_ADMIN" || user.role === "BRANCH_ADMIN"

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-64 shrink-0 flex-col gap-2 bg-sidebar p-5 text-white md:flex">
        <p className="mb-4 text-lg font-bold">{t("Hospital Management", "የሆስፒታል አስተዳደር")}</p>
        <span className="rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold">{t("Dashboard", "ዳሽቦርድ")}</span>
        {modules.map((m) => (
          <span key={m.id} className="flex items-center justify-between rounded-xl px-4 py-2.5 text-sm text-white/70">
            {lang === "am" ? m.am : m.en}
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{t("soon", "በቅርብ")}</span>
          </span>
        ))}
        <div className="mt-auto space-y-3 pt-6">
          <LanguageSwitch onDark />
          <button
            type="button"
            onClick={signOut}
            className="w-full rounded-xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
          >
            {t("Sign out", "ውጣ")}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between gap-3 bg-sidebar px-4 py-3 text-white md:hidden">
          <span className="font-bold">{t("Hospital Management", "የሆስፒታል አስተዳደር")}</span>
          <button type="button" onClick={signOut} className="rounded-full border border-white/25 px-4 py-1.5 text-sm">
            {t("Sign out", "ውጣ")}
          </button>
        </header>

        <main className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6 md:py-10">
          <div className="md:hidden">
            <LanguageSwitch />
          </div>

          <section className="card p-5 sm:p-6">
            <p className="text-sm text-ink/60">{t("Welcome", "እንኳን ደህና መጡ")}</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{name}</h1>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-tile px-3 py-1.5 font-medium">{lang === "am" ? role.am : role.en}</span>
              <span className="rounded-full bg-peach px-3 py-1.5 font-medium">{branch}</span>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-bold">{t("Your modules", "የእርስዎ ክፍሎች")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {modules.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-2xl border border-border bg-tile px-4 py-3">
                  <span className="font-semibold">{lang === "am" ? m.am : m.en}</span>
                  <span className="text-xs text-ink/50">{t("Coming soon", "በቅርብ ቀን")}</span>
                </div>
              ))}
            </div>
          </section>

          {isAdmin && <ActivityPanel />}
        </main>
      </div>
    </div>
  )
}