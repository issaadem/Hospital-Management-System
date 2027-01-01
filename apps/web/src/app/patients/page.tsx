"use client"
import { useEffect, useState } from "react"
import AppShell, { useUser } from "@/components/AppShell"
import PatientDetail from "@/components/patients/PatientDetail"
import PatientForm from "@/components/patients/PatientForm"
import { useApi } from "@/lib/useApi"
import { useLang } from "@/lib/lang"
import { ageOf, displayName, fmtDate, fmtDateTime } from "@/lib/format"
import { GENDER, pick } from "@/lib/labels"
import { CLINICAL, FRONT_DESK } from "@/lib/roles"
import type { PatientLite } from "@/lib/types"
import { Badge, btnPrimary, SearchBar } from "@/components/ui"

type Mode = "list" | "new" | "view"

function PatientsView() {
  const { lang, t } = useLang()
  const user = useUser()
  const [q, setQ] = useState("")
  const [query, setQuery] = useState("")
  const [mode, setMode] = useState<Mode>("list")
  const [selected, setSelected] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const clinical = CLINICAL.includes(user.role)

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 300)
    return () => window.clearTimeout(id)
  }, [q])

  const { data: rows, loading } = useApi<PatientLite[]>(`/patients?limit=100${query ? `&q=${encodeURIComponent(query)}` : ""}`, tick)

  function open(id: string) {
    setSelected(id)
    setMode("view")
    window.scrollTo({ top: 0 })
  }

  function backToList() {
    setMode("list")
    setTick((n) => n + 1)
  }

  if (mode === "new") {
    return (
      <div className="card mx-auto max-w-4xl p-5 sm:p-6">
        <PatientForm onCancel={() => setMode("list")} onSaved={(p) => open(p.id)} />
      </div>
    )
  }

  if (mode === "view" && selected) return <PatientDetail key={selected} id={selected} onBack={backToList} />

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

      <SearchBar value={q} onChange={setQ} placeholder={t("Search by name, MRN or phone", "በስም በመዝገብ ቁጥር ወይም በስልክ ይፈልጉ")} countLabel={rows ? `${rows.length}` : undefined} />

      <section className="card overflow-hidden">
        {loading && <p className="p-5 text-sm text-ink/60">{t("Loading...", "በመጫን ላይ...")}</p>}
        {rows && rows.length === 0 && <p className="p-5 text-sm text-ink/60">{t("No patients found.", "ታካሚ አልተገኘም")}</p>}
        {rows && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[64rem] text-left text-sm">
              <thead className="bg-tile text-xs text-ink/65">
                <tr>
                  <th className="px-4 py-3 font-semibold">{t("MRN", "የመዝገብ ቁጥር")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Patient", "ታካሚ")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Gender / age", "ፆታ / ዕድሜ")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Phone", "ስልክ")}</th>
                  <th className="px-4 py-3 font-semibold">{t("City", "ከተማ")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Blood", "ደም")}</th>
                  <th className="px-4 py-3 font-semibold">{t("Allergies", "አለርጂ")}</th>
                  {clinical && <th className="px-4 py-3 font-semibold">{t("Last visit", "የመጨረሻ ጉብኝት")}</th>}
                  <th className="px-4 py-3 font-semibold">{t("Next appointment", "ቀጣይ ቀጠሮ")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} onClick={() => open(p.id)} className="cursor-pointer border-t border-border transition-colors hover:bg-tile/60">
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">{p.mrn}</td>
                    <td className="px-4 py-3">
                      <button type="button" className="text-left font-semibold text-primary hover:underline">
                        {displayName(lang, p.fullName, p.fullNameAm)}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {p.gender ? pick(GENDER, p.gender, lang) : "-"}
                      {p.dateOfBirth ? ` · ${ageOf(p.dateOfBirth)}` : ""}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">{p.phone ?? "-"}</td>
                    <td className="px-4 py-3">{p.city ?? "-"}</td>
                    <td className="px-4 py-3">{p.bloodGroup ?? "-"}</td>
                    <td className="max-w-40 px-4 py-3" title={p.allergies ?? undefined}>
                      {p.allergies ? <span className="block truncate font-semibold text-danger">{p.allergies}</span> : "-"}
                    </td>
                    {clinical && <td className="whitespace-nowrap px-4 py-3">{p.visits?.[0] ? fmtDate(p.visits[0].createdAt) : "-"}</td>}
                    <td className="whitespace-nowrap px-4 py-3">
                      {p.appointments?.[0] ? <Badge tone="info">{fmtDateTime(p.appointments[0].scheduledAt)}</Badge> : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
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
