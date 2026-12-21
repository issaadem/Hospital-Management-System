"use client"
import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import LanguageSwitch from "@/components/LanguageSwitch"
import { api, ApiError } from "@/lib/api"
import { useLang } from "@/lib/lang"

const inputClass =
  "w-full rounded-xl border border-border bg-surface px-4 py-3 text-base text-ink transition-colors focus:border-primary focus:outline-none"

export default function LoginPage() {
  const { t } = useLang()
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError("")
    setBusy(true)
    try {
      await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) })
      router.push("/dashboard")
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError(t("Wrong email or password.", "ኢሜይሉ ወይም የይለፍ ቃሉ ትክክል አይደለም\u1362"))
      } else if (err instanceof ApiError && err.status === 429) {
        setError(t("Too many attempts. Wait a minute and try again.", "ብዙ ጊዜ ሞክረዋል\u1362 ትንሽ ቆይተው እንደገና ይሞክሩ\u1362"))
      } else {
        setError(t("Could not reach the server.", "ከአገልጋዩ ጋር መገናኘት አልተቻለም\u1362"))
      }
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="card space-y-6 p-6 sm:p-8">
        <div className="flex justify-end">
          <LanguageSwitch />
        </div>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">{t("Sign in", "ይግቡ")}</h1>
          <p className="text-sm text-ink/60">
            {t("Hospital Management System", "የሆስፒታል አስተዳደር ስርዓት")}
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
              {t("Email", "ኢሜይል")}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
              {t("Password", "የይለፍ ቃል")}
            </label>
            <div className="relative">
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-24`}
                required
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute inset-y-0 right-0 px-4 text-sm font-medium text-primary hover:underline"
              >
                {show ? t("Hide", "ደብቅ") : t("Show", "አሳይ")}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-primary p-3.5 font-semibold text-on-primary transition-colors hover:bg-primary-dark disabled:opacity-60"
          >
            {busy ? t("Signing in...", "በመግባት ላይ...") : t("Sign in", "ይግቡ")}
          </button>
        </form>

        <p className="text-center text-sm">
          <Link href="/" className="text-primary hover:underline">
            {t("Back to home", "ወደ መነሻ ተመለስ")}
          </Link>
        </p>
      </div>
    </main>
  )
}