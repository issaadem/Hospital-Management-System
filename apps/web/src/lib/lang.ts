import { useSyncExternalStore } from "react"

export type Lang = "am" | "en"

const KEY = "lang"
const listeners = new Set<() => void>()

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function getSnapshot(): Lang {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "am"
  } catch {
    return "am"
  }
}

function getServerSnapshot(): Lang {
  return "am"
}

export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // storage unavailable: the choice just will not persist
  }
  document.documentElement.lang = next
  listeners.forEach((callback) => callback())
}

export function useLang() {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const t = (en: string, am: string) => (lang === "am" ? am : en)
  return { lang, t }
}