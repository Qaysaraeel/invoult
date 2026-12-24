import { useState } from 'react'

const kept = new Map<string, unknown>()

/** State that survives leaving a page, such as filters, until sign-out or reload. Use one component per key at a time. */
export function useStickyState<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState(() => (kept.has(key) ? kept.get(key) as T : initial))
  return [value, (next) => { kept.set(key, next); setValue(next) }]
}
export const forgetStickyState = () => kept.clear()
