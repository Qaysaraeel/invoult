import { paths } from '../../app/route'
import { byId, entryName, taskLabel } from '../../data/selectors'
import type { EventKind, Task, Workspace } from '../../data/types'
import { t } from '../../lib/language'

export type CalendarEvent = {
  kind: EventKind; id: string; date: string; title: string; subtitle: string; done?: boolean
  /** Page to open. Tasks open their drawer instead. */
  to?: string
}

export const taskEvents = (ws: Workspace, tasks: Task[]): CalendarEvent[] => tasks.flatMap((t) => t.deadline
  ? { kind: 'task' as const, id: t.id, date: t.deadline, title: t.name, subtitle: taskLabel(ws, t), done: t.status === 'Done' } : [])

/** Competition deadlines, milestones, and the deadlines of entries that differ from their competition's. */
export const competitionEvents = (ws: Workspace): CalendarEvent[] => [
  ...ws.competitions.flatMap((c) => c.deadline
    ? { kind: 'contest' as const, id: c.id, date: c.deadline, title: c.name, subtitle: t('Competition deadline'), to: paths.competition(c.id) } : []),
  ...ws.entries.flatMap((e) => {
    const c = byId(ws.competitions, e.competition_id)
    return c && e.deadline_override && e.deadline_override !== c.deadline
      ? { kind: 'entry' as const, id: e.id, date: e.deadline_override, title: `${entryName(ws, e)} · ${c.name}`, subtitle: t('Entry deadline'), to: paths.entry(c.id, e.id) } : []
  }),
  ...ws.milestones.map((m) => ({
    kind: 'milestone' as const, id: m.id, date: m.milestone_date, title: m.name,
    subtitle: t('{name} · Milestone', { name: byId(ws.competitions, m.competition_id)?.name ?? '' }), to: paths.competition(m.competition_id, 'Timeline'),
  })),
]
export const chronological = (a: CalendarEvent, b: CalendarEvent) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)
