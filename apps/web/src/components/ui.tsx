import type { ReactNode } from "react"

export const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base text-ink transition-colors focus:border-primary focus:outline-none disabled:bg-tile disabled:text-ink/60"
export const btnPrimary = "rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-dark disabled:opacity-50"
export const btnGhost = "rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold transition-colors hover:border-primary disabled:opacity-50"
export const btnDanger = "rounded-full border border-danger/40 px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-ink/60">{label}</span>
      {children}
    </label>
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
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${TONES[tone]}`}>{children}</span>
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