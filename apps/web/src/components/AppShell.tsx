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

  return (
    <UserContext.Provider value={user}>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 bg-sidebar p-5 text-white md:flex">
          <p className="mb-5 text-lg font-bold">{t("Hospital Management", "የሆስፒታል አስተዳደር")}</p>
          {items.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${path.startsWith(n.href) ? "bg-white text-sidebar" : "text-white/85 hover:bg-white/15"}`}
            >
              {lang === "am" ? n.am : n.en}
            </Link>
          ))}
          <div className="mt-auto space-y-3 pt-6">
            <div className="rounded-xl bg-white/15 px-4 py-3 text-sm">
              <p className="truncate font-semibold">{displayName(lang, user.fullName, user.fullNameAm)}</p>
              <p className="truncate text-white/80">{lang === "am" ? role.am : role.en}</p>
            </div>
            <LanguageSwitch onDark />
            <button type="button" onClick={signOut} className="w-full rounded-xl border border-white/30 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15">
              {t("Sign out", "ውጣ")}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="bg-sidebar px-4 pb-3 pt-3 text-white md:hidden">
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold">{t("Hospital Management", "የሆስፒታል አስተዳደር")}</span>
              <button type="button" onClick={signOut} className="rounded-full border border-white/30 px-4 py-1.5 text-sm">
                {t("Sign out", "ውጣ")}
              </button>
            </div>
            <nav className="mt-3 flex gap-2 overflow-x-auto">
              {items.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${path.startsWith(n.href) ? "bg-white text-sidebar" : "bg-white/15 text-white"}`}
                >
                  {lang === "am" ? n.am : n.en}
                </Link>
              ))}
            </nav>
          </header>
          <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 md:py-8">
            <div className="md:hidden">
              <LanguageSwitch />
            </div>
            {children}
          </main>
        </div>
      </div>
    </UserContext.Provider>
  )
}