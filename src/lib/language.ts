import { isDemo } from './demo'
import { indonesian } from './dictionary'

export type Language = 'en' | 'id'
export type TextKey = keyof typeof indonesian

let language: Language = 'en'

/** Changes what `t` returns from now on. The caller re-renders the app. */
export function setLanguage(next: Language) {
  if (next === language) return
  language = next
  document.documentElement.lang = next
  // main.tsx reads this before the profile has loaded, so the login page uses it too.
  if (!isDemo) localStorage.setItem('invoult-language', next)
}

/** The text in the current language. Call it while rendering, not in a module constant. */
export function t(key: TextKey, values: Record<string, string | number> = {}) {
  // One pass, so a value that itself contains braces stays as it is.
  return (language === 'id' ? indonesian[key] : key).replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match))
}

/** `t` with the singular or plural text; `{n}` is the number. */
export const count = (n: number, one: TextKey, many: TextKey) => t(n === 1 ? one : many, { n })

/** For Intl dates. */
export const locale = (english = 'en-GB') => (language === 'id' ? 'id-ID' : english)
