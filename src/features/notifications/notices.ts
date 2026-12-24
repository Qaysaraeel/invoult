import { dueItems, type DueItem } from '../../../supabase/functions/_shared/reminders'
import type { AiDraft, Workspace } from '../../data/types'
import { addDays, localDate, today } from '../../lib/format'
import { competitionEvents, taskEvents, type CalendarEvent } from '../calendar/events'

export type Notice = CalendarEvent & { days: number; unread: boolean }

/** An item is news three times: a week before, a day before, and on the day itself. */
const newsAt = ({ date, days }: DueItem) => localDate(addDays(date, days <= 0 ? 0 : days === 1 ? -1 : -7)).getTime()

/** What can be opened from a date, by kind and id. */
export const eventsOf = (ws: Workspace) => new Map([...taskEvents(ws, ws.tasks), ...competitionEvents(ws)].map((e) => [`${e.kind}:${e.id}`, e]))

/** `seen` is when the list was last opened, or ''. */
export function notices(ws: Workspace, seen: string): Notice[] {
  const since = Date.parse(seen) || 0
  const events = eventsOf(ws)
  return dueItems(ws, today()).flatMap((item) => {
    const event = events.get(`${item.kind}:${item.id}`)
    return event ? { ...event, days: item.days, unread: newsAt(item) > since } : []
  })
}
/** Whether something from the server is newer than the last look at the list. */
export const isNew = (at: string, seen: string) => Date.parse(at) > (Date.parse(seen) || 0)
export const unreadDrafts = (drafts: AiDraft[] | null, seen: string) =>
  (drafts ?? []).filter((d) => isNew(d.updated_at, seen)).length
