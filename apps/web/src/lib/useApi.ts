import { useEffect, useState } from "react"
import { api, ApiError } from "@/lib/api"

interface State<T> {
  key: string
  data?: T
  error?: string
}

// Loads data from the API. Pass null to skip. Change `tick` to reload.
export function useApi<T>(path: string | null, tick = 0) {
  const key = path === null ? null : `${path}|${tick}`
  const [state, setState] = useState<State<T> | null>(null)

  useEffect(() => {
    if (key === null || path === null) return
    let alive = true
    api<T>(path)
      .then((data) => {
        if (alive) setState({ key, data })
      })
      .catch((e) => {
        if (alive) setState({ key, error: e instanceof ApiError ? e.message : "Request failed" })
      })
    return () => {
      alive = false
    }
  }, [key, path])

  const ready = key !== null && state !== null && state.key === key
  return { data: ready ? state?.data : undefined, error: ready ? state?.error : undefined, loading: key !== null && !ready }
}