"use client"
import { useEffect, useState, useSyncExternalStore } from "react"
import { useLang } from "@/lib/lang"

export type ViewMode = "simple" | "detailed"

const KEY = "view-mode"
const listeners = new Set<() => void>()
let memory: ViewMode = "simple"

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function read(): ViewMode {
  try {
    return localStorage.getItem(KEY) === "detailed" ? "detailed" : "simple"
  } catch {
    return memory
  }
}

function write(next: ViewMode) {
  memory = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // storage unavailable: the choice lasts until the page closes
  }
  listeners.forEach((callback) => callback())
}

// One choice for the whole app, remembered on this computer.
export function useViewMode() {
  const mode = useSyncExternalStore(subscribe, read, () => "simple" as ViewMode)
  return { mode, detailed: mode === "detailed" }
}

export function ViewSwitch() {
  const { t } = useLang()
  const { mode } = useViewMode()
  return (
    <div className="inline-flex rounded-full border border-border bg-surface p-1 print:hidden" role="group" aria-label={t("View", "እይታ")}>
      {(
        [
          ["simple", t("Simple", "ቀላል")],
          ["detailed", t("Detailed", "ዝርዝር")],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => write(value)}
          className={`rounded-full px-3.5 py-1 text-sm font-semibold transition-colors ${mode === value ? "bg-primary text-on-primary" : "text-ink/65 hover:text-ink"}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function PageHeader({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {hint && <p className="text-sm text-ink/60">{hint}</p>}
      </div>
      <ViewSwitch />
    </div>
  )
}

// A number tile. With onClick it works as a filter.
export function Tile({ label, value, tone = "text-ink", active, onClick }: { label: string; value: number | string; tone?: string; active?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <span className="block text-xs font-medium text-ink/60">{label}</span>
      <span className={`mt-1 block text-2xl font-bold ${tone}`}>{value}</span>
    </>
  )
  if (!onClick) return <div className="card p-4">{body}</div>
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`card p-4 text-left transition-colors hover:border-primary ${active ? "border-primary bg-tile" : ""}`}>
      {body}
    </button>
  )
}

export function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs])
  return now
}

export const minutesBetween = (from: string, to: number | string) =>
  Math.max(0, Math.floor(((typeof to === "number" ? to : Date.parse(to)) - Date.parse(from)) / 60000))

export function useDuration() {
  const { t } = useLang()
  return (minutes: number) =>
    minutes < 60
      ? `${minutes} ${t("min", "ደቂቃ")}`
      : `${Math.floor(minutes / 60)} ${t("h", "ሰዓት")} ${minutes % 60} ${t("min", "ደቂቃ")}`
}
