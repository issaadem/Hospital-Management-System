"use client"
import { useEffect, useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientDetail from "@/components/patients/PatientDetail"
import PatientForm from "@/components/patients/PatientForm"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { displayName } from "@/lib/format"
import { FRONT_DESK } from "@/lib/roles"
import type { PatientLite } from "@/lib/types"
import { btnPrimary, inputClass } from "@/components/ui"

type Mode = "none" | "new" | "view"

function PatientsView() {
  const { lang, t } = useLang()
  const user = useUser()
  const [q, setQ] = useState("")
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState<Mode>("none")
  const [selected, setSelected] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300)
    return () => window.clearTimeout(id)
  }, [q])

  const { data: rows, loading } = useApi<PatientLite[]>(`/patients?limit=40${query ? `&q=${encodeURIComponent(query)}` : ""}`, tick)

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("Patients", "ታካሚዎች")}</h1>
        {FRONT_DESK.includes(user.role) && (
          <button type="button" onClick={() => setMode("new")} className={btnPrimary}>
            {t("Register patient", "ታካሚ መዝግብ")}
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
        <section className={`card space-y-3 p-4 ${mode !== "none" ? "hidden lg:block" : ""}`}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search by name, MRN or phone", "በስም በመዝገብ ቁጥር ወይም በስልክ ይፈልጉ")} className={inputClass} />
          {loading && <p className="text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
          {rows && rows.length === 0 && <p className="text-sm text-ink/60">{t("No patients found.", "ታካሚ አልተገኘም")}</p>}
          <div className="max-h-[65vh] space-y-1 overflow-y-auto">
            {rows?.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelected(p.id)
                  setMode("view")
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${selected === p.id && mode === "view" ? "bg-tile" : "hover:bg-tile"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{displayName(lang, p.fullName, p.fullNameAm)}</span>
                  <span className="block truncate text-xs text-ink/60">{p.phone ?? "-"}</span>
                </span>
                <span className="shrink-0 rounded-full bg-peach px-2.5 py-1 text-xs font-semibold">{p.mrn}</span>
              </button>
            ))}
          </div>
        </section>

        <section className={mode === "none" ? "hidden lg:block" : ""}>
          {mode === "none" && <div className="card p-8 text-center text-sm text-ink/60">{t("Choose a patient from the list, or register a new one.", "ከዝርዝሩ ታካሚ ይምረጡ ወይም አዲስ ይመዝግቡ")}</div>}
          {mode === "new" && (
            <div className="card p-5 sm:p-6">
              <PatientForm
                onCancel={() => setMode("none")}
                onSaved={(p) => {
                  setSelected(p.id)
                  setMode("view")
                  setTick((n) => n + 1)
                }}
              />
            </div>
          )}
          {mode === "view" && selected && <PatientDetail key={selected} id={selected} onBack={() => setMode("none")} />}
        </section>
      </div>
    </>
  )
}

export default function PatientsPage() {
  return (
    <AppShell>
      <PatientsView />
    </AppShell>
  )
}