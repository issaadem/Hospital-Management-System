"use client"
import { useEffect } from "react"
import { setLang, useLang } from "@/lib/lang"

export default function LanguageSwitch({ onDark = false }: { onDark?: boolean }) {
  const { lang } = useLang()

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const idle = onDark ? "border-white/25 text-white/80 hover:border-white" : "border-border bg-surface hover:border-primary"
  const active = onDark ? "border-white bg-white text-sidebar" : "border-primary bg-primary text-on-primary"

  return (
    <div className="flex gap-2">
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
          className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${onDark ? "flex-1 text-center" : ""} ${lang === code ? active : idle}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}