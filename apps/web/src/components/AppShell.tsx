"use client"
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import LanguageSwitch from "@/components/LanguageSwitch"
import NavIcon from "@/components/NavIcon"
import { api } from "@/lib/api"
import { useLang } from "@/lib/lang"
import { NAV, ROLE_LABELS } from "@/lib/roles"
import { useSession, type SessionUser } from "@/lib/session"
import { displayName } from "@/lib/format"

const UserContext = createContext<SessionUser | null>(null)
const STORAGE_KEY = "hms_sidebar_collapsed"
const sidebarListeners = new Set<() => void>()

function subscribeSidebar(cb: () => void) {
  sidebarListeners.add(cb)
  return () => {
    sidebarListeners.delete(cb)
  }
}
function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1"
  } catch {
    return false
  }
}
function setSidebarCollapsed(next: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0")
  } catch {
    // ignore storage errors
  }
  sidebarListeners.forEach((cb) => cb())
}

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
  const collapsed = useSyncExternalStore(subscribeSidebar, getSidebarSnapshot, () => false)

  useEffect(() => {
    if (session.status === "anon") router.replace("/login")
  }, [session.status, router])

  function toggleCollapsed() {
    setSidebarCollapsed(!collapsed)
  }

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
  const fullName = displayName(lang, user.fullName, user.fullNameAm)
  const initial = (fullName.trim()[0] ?? "U").toUpperCase()

  return (
    <UserContext.Provider value={user}>
      <div className="flex min-h-dvh w-full">
        <aside
          className={`sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden bg-sidebar p-3 text-white transition-[width] duration-200 md:flex print:hidden ${collapsed ? "w-[74px]" : "w-64"}`}
        >
          <div className={`mb-3 flex shrink-0 items-center ${collapsed ? "flex-col gap-2" : "justify-between px-1.5"}`}>
            <Link
              href="/dashboard"
              title={t("Hospital Management", "የሆስፒታል አስተዳደር")}
              className="flex min-w-0 items-center gap-2.5 text-white"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20 text-sm font-extrabold">
                H+
              </span>
              {!collapsed && (
                <span className="truncate text-base font-bold tracking-tight">
                  {t("Hospital ERP", "የሆስፒታል ስርዓት")}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? t("Expand sidebar", "ማውጫ ዘርጋ") : t("Collapse sidebar", "ማውጫ አጥፋ")}
              aria-label={collapsed ? t("Expand sidebar", "ማውጫ ዘርጋ") : t("Collapse sidebar", "ማውጫ አጥፋ")}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
            >
              <NavIcon name={collapsed ? "expand" : "collapse"} className="h-4 w-4" />
            </button>
          </div>

          <nav aria-label={t("Main navigation", "ዋና ማውጫ")} className="sidebar-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
            {items.map((n, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : n.group
              const showDivider = idx > 0 && prevGroup !== n.group
              const label = lang === "am" ? n.am : n.en
              const active = isActive(n.href)
              return (
                <div key={n.href}>
                  {showDivider && <div className="my-2 border-t border-white/15" />}
                  <Link
                    href={n.href}
                    title={collapsed ? label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center rounded-xl text-sm font-semibold transition-colors ${collapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2"} ${active ? "bg-white text-sidebar shadow-sm" : "text-white/90 hover:bg-white/15"}`}
                  >
                    <NavIcon name={n.icon} />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </Link>
                </div>
              )
            })}
          </nav>

          <div className="mt-3 shrink-0 space-y-2 border-t border-white/15 pt-3">
            {collapsed ? (
              <div
                title={`${fullName} — ${lang === "am" ? role.am : role.en}`}
                className="mx-auto grid h-9 w-9 place-items-center rounded-xl bg-white/15 text-sm font-bold"
              >
                {initial}
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl bg-white/15 px-3 py-2 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/20 text-xs font-bold">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold leading-tight">{fullName}</p>
                  <p className="truncate text-xs text-white/80">{lang === "am" ? role.am : role.en}</p>
                </div>
              </div>
            )}
            <LanguageSwitch onDark compact={collapsed} />
            <button
              type="button"
              onClick={signOut}
              title={collapsed ? t("Sign out", "ውጣ") : undefined}
              aria-label={t("Sign out", "ውጣ")}
              className={`flex w-full items-center justify-center rounded-xl border border-white/30 text-sm font-semibold text-white transition-colors hover:bg-white/15 ${collapsed ? "h-9" : "gap-2 px-4 py-2"}`}
            >
              <NavIcon name="logout" className="h-4 w-4" />
              {!collapsed && <span>{t("Sign out", "ውጣ")}</span>}
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="bg-sidebar px-4 pb-3 pt-3 text-white md:hidden print:hidden">
            <div className="flex items-center justify-between gap-3">
              <Link href="/dashboard" className="flex items-center gap-2 font-bold">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/20 text-xs font-extrabold">H+</span>
                <span>{t("Hospital ERP", "የሆስፒታል ስርዓት")}</span>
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
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold ${isActive(n.href) ? "bg-white text-sidebar" : "bg-white/15 text-white"}`}
                >
                  <NavIcon name={n.icon} className="h-4 w-4" />
                  <span>{lang === "am" ? n.am : n.en}</span>
                </Link>
              ))}
            </nav>
          </header>
          <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 md:py-7">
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
