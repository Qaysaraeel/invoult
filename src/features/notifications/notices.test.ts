import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dueItems } from '../../../supabase/functions/_shared/reminders'
import type { AiDraft, CompetitionStatus, Workspace } from '../../data/types'
import { fixtureWorkspace } from '../../../tests/support/fixture'
import { notices, unreadDrafts } from './notices'

const [c1] = fixtureWorkspace.competitions
const [task] = fixtureWorkspace.tasks
const make = (part: Partial<Workspace>): Workspace => ({ ...fixtureWorkspace, competitions: [], entries: [], milestones: [], tasks: [], ...part })
const keys = (ws: Workspace, today: string) => dueItems(ws, today).map((d) => `${d.kind} ${d.id} ${d.days}`)

describe('dueItems', () => {
  it('lists late items and the next 7 days, earliest first, and never a passed milestone', () => {
    expect(keys(fixtureWorkspace, '2026-06-11')).toEqual(['task t2 -2', 'milestone m1 1', 'task t1 7', 'entry e1 7'])
    expect(keys(fixtureWorkspace, '2026-06-19')).toEqual(['task t2 -10', 'task t1 -1', 'entry e1 -1', 'contest c1 7'])
  })
  it('skips what is done, over or handed in, but keeps milestones after handing in', () => {
    const milestones = [{ id: 'm', competition_id: 'c1', name: 'Final', milestone_date: '2026-06-26' }]
    const entries = [{ ...fixtureWorkspace.entries[0]!, deadline_override: '2026-06-25' }]
    const at = (status: CompetitionStatus, entry = entries[0]!.status) =>
      keys(make({ competitions: [{ ...c1!, status }], milestones, entries: [{ ...entries[0]!, status: entry }], tasks: [{ ...task!, status: 'Done' }] }), '2026-06-24')
    expect(at('Preparing')).toEqual(['entry e1 1', 'contest c1 2', 'milestone m 2'])
    expect(at('Submitted', 'Submitted')).toEqual(['milestone m 2'])
    for (const over of ['Won', 'Lost', 'Archived'] as const) expect(at(over)).toEqual([])
  })
  it('counts days across a change of month and year', () => {
    expect(keys(make({ tasks: [{ ...task!, deadline: '2027-01-01' }] }), '2026-12-31')).toEqual(['task t1 1'])
  })
})

describe('notices', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const ws = make({ tasks: [{ ...task!, entry_id: null, deadline: '2026-06-20' }] })
  const unread = (day: string, seen: string) => { vi.setSystemTime(new Date(`${day}T09:00:00`)); return notices(ws, seen).map((n) => n.unread) }

  it('is new a week before, a day before and on the day, and quiet in between', () => {
    const at = (day: string) => new Date(`${day}T08:00:00`).toISOString()
    expect(unread('2026-06-12', '')).toEqual([])
    expect(unread('2026-06-13', at('2026-06-12'))).toEqual([true])
    expect(unread('2026-06-16', at('2026-06-13'))).toEqual([false])
    expect(unread('2026-06-19', at('2026-06-16'))).toEqual([true])
    expect(unread('2026-06-20', at('2026-06-19'))).toEqual([true])
    expect(unread('2026-06-25', at('2026-06-20'))).toEqual([false])
    expect(unread('2026-06-25', 'broken')).toEqual([true])
  })
  it('counts drafts made after the list was opened', () => {
    const draft: AiDraft = { id: 'd', proposal: {} as AiDraft['proposal'], updated_at: '2026-06-20T10:00:00Z' }
    expect([unreadDrafts([draft], ''), unreadDrafts([draft], '2026-06-20T11:00:00Z'), unreadDrafts(null, '')]).toEqual([1, 0, 0])
  })
})
