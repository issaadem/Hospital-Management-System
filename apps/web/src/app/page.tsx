"use client"
import { useEffect } from "react"
import ApiStatus from "@/components/ApiStatus"
import { setLang, useLang } from "@/lib/lang"

const MODULES: { en: string; am: string }[] = [
  { en: "Patient registry", am: "ታካሚ ምዝገባ" },
  { en: "Appointments", am: "ቀጠሮ" },
  { en: "Outpatient (OPD)", am: "የተመላላሽ ህክምና" },
  { en: "Inpatient and beds", am: "የአልጋ ታካሚ" },
  { en: "Laboratory", am: "ላቦራቶሪ" },
  { en: "Pharmacy", am: "ፋርማሲ" },
  { en: "Billing and finance", am: "ክፍያና ሂሳብ" },
  { en: "HR and payroll", am: "የሰው ሃይል" },
]

export default function Home() {
  const { lang, t } = useLang()

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center px-4 py-10">
      <div className="card space-y-6 p-6 sm:p-10">
        <div className="flex justify-end gap-2">
          {(
            [
              ["am", "አማርኛ"],
              ["en", "English"],
            ] as const
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              aria-pressed={lang === code}
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                lang === code
                  ? "border-primary bg-primary text-on-primary"
                  : "border-border bg-surface hover:border-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-bold sm:text-4xl">
            {t("Hospital Management System", "የሆስፒታል አስተዳደር ስርዓት")}
          </h1>
          <p className="text-ink/70">
            {t(
              "One system for hospitals and clinics with many branches.",
              "ብዙ ቅርንጫፍ ላላቸው ሆስፒታሎችና ክሊኒኮች አንድ ስርዓት"
            )}
          </p>
        </div>

        <ApiStatus />

        <div>
          <h2 className="mb-3 text-sm font-semibold text-ink/60">{t("Planned modules", "የሚገነቡ ክፍሎች")}</h2>
          <div className="flex flex-wrap gap-2">
            {MODULES.map((m) => (
              <span key={m.en} className="rounded-full bg-peach px-3 py-1.5 text-sm font-medium">
                {lang === "am" ? m.am : m.en}
              </span>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}