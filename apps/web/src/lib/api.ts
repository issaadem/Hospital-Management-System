const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api"

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init.headers as Record<string, string> | undefined) },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const raw = data?.message
    const message = typeof raw === "string" ? raw : Array.isArray(raw) ? String(raw[0]) : "Request failed"
    throw new ApiError(res.status, message)
  }
  return data as T
}