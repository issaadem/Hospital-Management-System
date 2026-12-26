"use client"
import { createContext, useContext, useEffect, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import LanguageSwitch from "@/components/LanguageSwitch"
import { api } from "@/lib/api"
import { useLang } from "@/lib/lang"
import { NAV, ROLE_LABELS } from "@/lib/roles"
import { useSession, type SessionUser } from "@/lib/session"
import { displayName } from "@/lib/format"

const UserContext = createContext<SessionUser | null>(null)

export function useUser(): SessionUser {
  const user = useContext(UserContext)
  if (!user) throw new Error("useUser must be used inside AppShell")
  return user
}

export default function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const path = usePathname() ?? ""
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
  const items = NAV.filter((n) => n.roles.includes(user.role))
  const role = ROLE_LABELS[user.role]
  const isActive = (href: string) => path === href || path.startsWith(`${href}/`)

  return (
    <UserContext.Provider value={user}>
      <div className="flex min-h-dvh w-full">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-sidebar p-4 text-white md:flex print:hidden">
          <Link href="/dashboard" className="mb-3 shrink-0 px-2 py-1 text-lg font-bold tracking-tight text-white">
            {t("Hospital Management", "የሆስፒታል አስተዳደር")}
          </Link>

          <nav aria-label={t("Main navigation", "ዋና ማውጫ")} className="sidebar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {items.map((n, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : n.group
              const showDivider = idx > 0 && prevGroup !== n.group
              return (
                <div key={n.href}>
                  {showDivider && <div className="my-2 border-t border-white/15" />}
                  <Link
                    href={n.href}
                    aria-current={isActive(n.href) ? "page" : undefined}
                    className={`block rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${isActive(n.href) ? "bg-white text-sidebar shadow-sm" : "text-white/90 hover:bg-white/15"}`}
                  >
                    {lang === "am" ? n.am : n.en}
                  </Link>
                </div>
              )
            })}
          </nav>

          <div className="mt-3 shrink-0 space-y-2.5 border-t border-white/15 pt-3">
            <div className="rounded-xl bg-white/15 px-3.5 py-2.5 text-sm">
              <p className="truncate font-semibold">{displayName(lang, user.fullName, user.fullNameAm)}</p>
              <p className="truncate text-xs text-white/80">{lang === "am" ? role.am : role.en}</p>
            </div>
            <LanguageSwitch onDark />
            <button
              type="button"
              onClick={signOut}
              className="w-full rounded-xl border border-white/30 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/15"
            >
              {t("Sign out", "ውጣ")}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="bg-sidebar px-4 pb-3 pt-3 text-white md:hidden print:hidden">
            <div className="flex items-center justify-between gap-3">
              <Link href="/dashboard" className="font-bold">
                {t("Hospital Management", "የሆስፒታል አስተዳደር")}
              </Link>
              <button type="button" onClick={signOut} className="rounded-full border border-white/30 px-4 py-1.5 text-sm font-semibold hover:bg-white/15">
                {t("Sign out", "ውጣ")}
              </button>
            </div>
            <nav className="sidebar-scroll mt-3 flex gap-2 overflow-x-auto pb-1">
              {items.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={isActive(n.href) ? "page" : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${isActive(n.href) ? "bg-white text-sidebar" : "bg-white/15 text-white"}`}
                >
                  {lang === "am" ? n.am : n.en}
                </Link>
              ))}
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 md:py-8">
            <div className="md:hidden print:hidden">
              <LanguageSwitch />
            </div>
            {children}
          </main>
        </div>
      </div>
    </UserContext.Provider>
  )
}
