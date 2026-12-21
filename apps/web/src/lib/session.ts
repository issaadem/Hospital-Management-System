import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import type { RoleCode } from "@/lib/roles"

export interface SessionUser {
  id: string
  email: string
  fullName: string
  fullNameAm: string | null
  role: RoleCode
  branchId: string | null
  branch: { id: string; code: string; name: string; nameAm: string | null } | null
}

export type SessionState =
  | { status: "loading" }
  | { status: "anon" }
  | { status: "authed"; user: SessionUser }

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: "loading" })

  useEffect(() => {
    let alive = true
    api<{ user: SessionUser }>("/auth/me")
      .then((r) => {
        if (alive) setState({ status: "authed", user: r.user })
      })
      .catch(() => {
        if (alive) setState({ status: "anon" })
      })
    return () => {
      alive = false
    }
  }, [])

  return state
}