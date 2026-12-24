// Which dates need attention. The website uses this now and the Telegram reminder will too, so they never disagree.
export type DueKind = 'task' | 'contest' | 'entry' | 'milestone'
/** `days` until the date; negative when it is late. */
export type DueItem = { kind: DueKind; id: string; date: string; days: number }
export type DueRows = {
  competitions: { id: string; deadline: string | null; status: string }[]
  entries: { id: string; competition_id: string; deadline_override: string | null; status: string }[]
  milestones: { id: string; competition_id: string; milestone_date: string }[]
  tasks: { id: string; deadline: string | null; status: string }[]
}

const OVER = ['Won', 'Lost', 'Archived']
/** The work is handed in, so its deadline no longer matters. Later milestones still do. */
const SENT = [...OVER, 'Submitted', 'Finalist']

/** Late items and those at most 7 days away, earliest first. `today` is a date such as 2026-12-31. */
export function dueItems({ competitions, entries, milestones, tasks }: DueRows, today: string): DueItem[] {
  const open = new Map(competitions.filter((c) => !OVER.includes(c.status)).map((c) => [c.id, c]))
  const items: DueItem[] = []
  const add = (kind: DueKind, id: string, date: string | null) => {
    if (!date) return
    const days = (Date.parse(date) - Date.parse(today)) / 86_400_000
    // A milestone that has passed is over, not late.
    if (days <= 7 && (days >= 0 || kind !== 'milestone')) items.push({ kind, id, date, days })
  }
  for (const t of tasks) if (t.status !== 'Done') add('task', t.id, t.deadline)
  for (const c of open.values()) if (!SENT.includes(c.status)) add('contest', c.id, c.deadline)
  for (const e of entries) {
    const c = open.get(e.competition_id)
    if (c && !SENT.includes(e.status) && e.deadline_override !== c.deadline) add('entry', e.id, e.deadline_override)
  }
  for (const m of milestones) if (open.has(m.competition_id)) add('milestone', m.id, m.milestone_date)
  return items.sort((a, b) => a.date.localeCompare(b.date))
}
