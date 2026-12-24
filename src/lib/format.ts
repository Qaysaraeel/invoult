import { locale, t } from './language'
/** The normalised URL, or '' unless it is a valid HTTP(S) address. Adds https:// when the scheme is missing. */
export function safeHttpUrl(value: string | null | undefined) {
  let raw = (value ?? '').trim()
  if (!raw || /\s/.test(raw)) return ''
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`
  try {
    const url = new URL(raw)
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.href : ''
  } catch { return '' }
}

export function linkHost(value: string) {
  try { return new URL(value).hostname.replace(/^www\./, '') } catch { return value }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

/** A date-only value such as 2026-12-31, shown without a timezone shift. */
export const localDate = (value: string) => new Date(`${value}T00:00:00`)
export const dateLabel = (value: string | null) =>
  value ? localDate(value).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : t('Not set')
/** The local calendar day of a Date, as a date-only value. */
export const toYmd = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
export const today = () => toYmd(new Date())
export const addDays = (value: string, days: number) => {
  const d = localDate(value)
  return toYmd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days))
}
