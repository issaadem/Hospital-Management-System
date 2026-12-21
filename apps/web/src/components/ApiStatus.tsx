"use client"
import { useEffect, useState } from "react"
import { useLang } from "@/lib/lang"

type State = { kind: "loading" } | { kind: "ok"; database: string } | { kind: "offline" }

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"

export default function ApiStatus() {
  const { t } = useLang()
  const [state, setState] = useState<State>({ kind: "loading" })

  useEffect(() => {
    let alive = true
    fetch(`${API_URL}/health`)
      .then((r) => r.json())
      .then((d) => {
        if (alive) setState({ kind: "ok", database: String(d.database) })
      })
      .catch(() => {
        if (alive) setState({ kind: "offline" })
      })
    return () => {
      alive = false
    }
  }, [])

  const ok = state.kind === "ok" && state.database === "up"
  const dot = state.kind === "loading" ? "bg-accent" : ok ? "bg-success" : "bg-danger"

  let text = t("Checking the API...", "ኤፒአይ እየተመረመረ ነው...")
  if (state.kind === "offline") text = t("API is not reachable", "ኤፒአይ አልተገናኘም")
  if (state.kind === "ok") {
    text = ok
      ? t("API and database are running", "ኤፒአይና ዳታቤዝ ሥራ ላይ ናቸው")
      : t("API is running, database is down", "ኤፒአይ ሥራ ላይ ነው ዳታቤዝ ግን አልተገናኘም")
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-full bg-tile px-4 py-2 text-sm font-semibold">
      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
      {text}
    </div>
  )
}