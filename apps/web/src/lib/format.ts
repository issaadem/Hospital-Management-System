const TZ = "Africa/Addis_Ababa"

export function fmtDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" })
}

export function fmtTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })
}

export const fmtDateTime = (iso: string) => `${fmtDate(iso)} ${fmtTime(iso)}`

export function fmtMoney(value: string | number): string {
  const n = Number(value)
  return Number.isNaN(n) ? String(value) : `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ETB`
}

export const todayAddis = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10)

export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function ageOf(dob: string): number {
  const [y, m, d] = dob.slice(0, 10).split("-").map(Number)
  const [ty, tm, td] = todayAddis().split("-").map(Number)
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}

export const displayName = (lang: "am" | "en", fullName?: string | null, fullNameAm?: string | null) => {
  const en = fullName?.trim() || ""
  const am = fullNameAm?.trim() || ""
  return lang === "am" ? am || en : en || am
}