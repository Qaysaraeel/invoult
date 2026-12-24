import { dueItems, type DueItem, type DueRows } from './reminders.ts'

type Named<T> = T extends (infer R)[] ? (R & { name: string })[] : never
/** One linked account, from the database function reminder_targets. */
export type Target = { owner: string; chat: number; language: string } & { [K in keyof DueRows]: Named<DueRows[K]> }

/** Today's date in Indonesia (WIB). */
export const todayWib = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })

const MAX_ROWS = 20
export const cut = (text: string) => { const chars = [...text]; return chars.length > 70 ? `${chars.slice(0, 69).join('')}…` : text }

const nameIn = (rows: { id: string; name: string }[], key: string) => cut(rows.find((r) => r.id === key)!.name)
/** Such as "Traspac 2027", "Traspac 2027 · Loyalin" or "Traspac 2027: Final". */
export function itemName(target: Pick<Target, 'competitions' | 'entries' | 'milestones' | 'tasks'>, { kind, id }: DueItem) {
  if (kind === 'task') return nameIn(target.tasks, id)
  if (kind === 'contest') return nameIn(target.competitions, id)
  const rows = kind === 'entry' ? target.entries : target.milestones
  return `${nameIn(target.competitions, rows.find((r) => r.id === id)!.competition_id)}${kind === 'entry' ? ' ·' : ':'} ${nameIn(rows, id)}`
}

/** The message for one account, or '' when there is nothing to say. A sample shows the whole week. */
export function reminderText(target: Target, today: string, sample = false): string {
  const id = target.language === 'id'
  const items = dueItems(target, today).filter(({ days }) => (sample ? days >= 0 : [0, 1, 7].includes(days)))
  if (!items.length && !sample) return ''
  const day = new Date(`${today}T00:00:00Z`).toLocaleDateString(id ? 'id-ID' : 'en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  const lines = [`${sample ? (id ? 'Contoh pengingat Invoult' : 'Invoult sample reminder') : (id ? 'Pengingat Invoult' : 'Invoult reminder')} · ${day}`]
  if (!items.length) lines.push('', id ? 'Tidak ada tenggat dalam 7 hari ke depan.' : 'No deadlines in the next 7 days.')
  let last = -1
  for (const item of items.slice(0, MAX_ROWS)) {
    if (item.days !== last) {
      last = item.days
      lines.push('', last === 0 ? (id ? 'HARI INI' : 'TODAY') : last === 1 ? (id ? 'BESOK' : 'TOMORROW') : id ? `${last} HARI LAGI` : `IN ${last} DAYS`)
    }
    const what = { task: id ? 'tugas' : 'task', contest: id ? 'tenggat lomba' : 'competition deadline', entry: id ? 'tenggat karya' : 'entry deadline', milestone: '' }[item.kind]
    lines.push(`• ${itemName(target, item)}${what && `: ${what}`}`)
  }
  const more = items.length - MAX_ROWS
  if (more > 0) lines.push('', id ? `dan ${more} lainnya di Invoult` : `and ${more} more in Invoult`)
  return lines.join('\n')
}
