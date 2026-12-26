"use client"
import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { useLang } from "@/lib/lang"
import { displayName } from "@/lib/format"
import type { PatientLite } from "@/lib/types"
import { inputClass } from "@/components/ui"

export default function PatientPicker({ onPick }: { onPick: (p: PatientLite) => void }) {
  const { lang, t } = useLang()
  const [q, setQ] = useState("")
  const [res, setRes] = useState<{ q: string; rows: PatientLite[] } | null>(null)
  const term = q.trim()

  useEffect(() => {
    if (term.length < 2) return
    let alive = true
    const id = window.setTimeout(() => {
      api<PatientLite[]>(`/patients?q=${encodeURIComponent(term)}&limit=8`)
        .then((rows) => {
          if (alive) setRes({ q: term, rows })
        })
        .catch(() => {
          if (alive) setRes({ q: term, rows: [] })
        })
    }, 250)
    return () => {
      alive = false
      window.clearTimeout(id)
    }
  }, [term])

  const searched = term.length >= 2 && res?.q === term
  const rows = searched ? (res?.rows ?? []) : []

  return (
    <div className="space-y-2">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search by name, MRN or phone", "በስም በመዝገብ ቁጥር ወይም በስልክ ይፈልጉ")} className={inputClass} />
      {rows.length > 0 && (
        <div className="max-h-56 overflow-y-auto rounded-xl border border-border bg-surface">
          {rows.map((p) => (
            <button key={p.id} type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-3 border-b border-border px-3 py-2.5 text-left last:border-b-0 hover:bg-tile">
              <span className="min-w-0 truncate text-sm font-semibold">{displayName(lang, p.fullName, p.fullNameAm)}</span>
              <span className="shrink-0 text-xs text-ink/60">{p.mrn}</span>
            </button>
          ))}
        </div>
      )}
      {searched && rows.length === 0 && <p className="text-sm text-ink/60">{t("No patient found.", "ታካሚ አልተገኘም")}</p>}
    </div>
  )
}