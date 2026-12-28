import type { ReactNode } from "react"
import NavIcon from "@/components/NavIcon"

export const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink transition-colors placeholder:text-ink/40 focus:border-primary focus:outline-none disabled:bg-tile disabled:text-ink/60"
export const btnPrimary = "rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-dark disabled:opacity-50"
export const btnGhost = "rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold transition-colors hover:border-primary hover:bg-tile/50 disabled:opacity-50"
export const btnDanger = "rounded-full border border-danger/35 bg-surface px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-ink/65">{label}</span>
      {children}
    </label>
  )
}

export function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  children,
  countLabel,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  children?: ReactNode
  countLabel?: string
}) {
  return (
    <div className="card flex flex-wrap items-center gap-2.5 p-3 print:hidden">
      <div className="relative min-w-52 flex-1">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink/40">
          <NavIcon name="search" className="h-4 w-4" />
        </span>
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-border bg-bg/60 py-2 pl-9 pr-8 text-sm text-ink placeholder:text-ink/45 focus:border-primary focus:bg-surface focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear search"
            className="absolute inset-y-0 right-2 flex items-center text-ink/45 hover:text-ink"
          >
            <NavIcon name="close" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {children}
      {countLabel && <span className="ml-auto shrink-0 rounded-full bg-tile px-3 py-1 text-xs font-semibold text-ink/70">{countLabel}</span>}
    </div>
  )
}

const TONES = {
  ok: "bg-success-soft text-success",
  warn: "bg-peach text-accent-dark",
  bad: "bg-danger-soft text-danger",
  info: "bg-tile text-primary",
  neutral: "bg-tile text-ink/70",
}

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      {message}
    </p>
  )
}

export function apptTone(status: string): keyof typeof TONES {
  if (status === "COMPLETED") return "ok"
  if (status === "CHECKED_IN" || status === "IN_PROGRESS") return "info"
  if (status === "CANCELLED" || status === "NO_SHOW") return "bad"
  return "neutral"
}

export function invoiceTone(status: string): keyof typeof TONES {
  if (status === "PAID") return "ok"
  if (status === "PARTIALLY_PAID") return "warn"
  if (status === "VOID") return "bad"
  return "info"
}
