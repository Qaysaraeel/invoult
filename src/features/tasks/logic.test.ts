import { describe, expect, it } from 'vitest'
import { fixtureWorkspace } from '../../../tests/support/fixture'
import { contextColumns, contextOf } from '../../data/selectors'
import type { Workspace } from '../../data/types'
import { competitionEvents } from '../calendar/events'
import { defaultFilters, filterTasks, tasksIn, withDone, withStatus } from './logic'

const base = fixtureWorkspace.tasks[2]!
const ws: Workspace = { ...fixtureWorkspace, tasks: [
  ...fixtureWorkspace.tasks,
  { ...base, id: 't4', name: 'Alone', competition_id: null, created_at: '2026-01-02' },
  { ...base, id: 't5', name: 'Direct', competition_id: null, innovation_id: 'p1', priority: 'Low', created_at: '2026-01-03' },
  { ...base, id: 't6', name: 'General', competition_id: 'c1', status: 'Done', created_at: '2026-01-04' },
] }
const ids = (list: { id: string }[]) => list.map((t) => t.id).join(' ')

describe('task contexts', () => {
  it('shows entry tasks in the innovation, and in the competition only on request', () => {
    expect(ids(tasksIn(ws, 'innovation:p1', false))).toBe('t1 t5')
    expect(ids(tasksIn(ws, 'competition:c1', false))).toBe('t6')
    expect(ids(tasksIn(ws, 'competition:c1', true))).toBe('t1 t6')
    expect(ids(tasksIn(ws, 'entry:e1', false))).toBe('t1')
    expect(tasksIn(ws, 'standalone', false)).toHaveLength(6)
  })
  it('converts to columns and back, clearing the previous link', () => {
    for (const context of ['standalone', 'innovation:p1', 'competition:c1', 'entry:e1']) expect(contextOf(contextColumns(context))).toBe(context)
    expect(contextColumns('entry:e1')).toEqual({ innovation_id: null, competition_id: null, entry_id: 'e1' })
  })
})

it('filters and sorts tasks, undated ones last', () => {
  const list = (patch: Partial<typeof defaultFilters>) => ids(filterTasks(ws, 'standalone', { ...defaultFilters, ...patch }))
  expect(list({})).toBe('t2 t1 t3 t4 t5 t6')
  expect(list({ sort: 'priority' })).toBe('t1 t2 t3 t4 t6 t5')
  expect(list({ sort: 'name' })).toBe('t4 t5 t3 t6 t1 t2')
  expect(list({ context: 'standalone' })).toBe('t4')
  expect(list({ context: 'competition:c1', status: 'Done' })).toBe('t6')
  expect(list({ query: ' vibeit ' })).toBe('t1 t6')
})

it('returns a reopened task to its last active status', () => {
  const task = ws.tasks[0]!
  const done = { ...task, ...withDone(task, true) }
  expect(done).toMatchObject({ status: 'Done', previous_active_status: 'In Progress' })
  expect(withStatus(done, 'Done')).toEqual({ status: 'Done' })
  expect(withDone(done, false)).toEqual({ status: 'In Progress' })
  expect(withDone(ws.tasks[5]!, false)).toEqual({ status: 'To Do' })
})

it('leaves out entry deadlines that repeat the competition deadline', () => {
  const kinds = (deadline_override: string | null) =>
    competitionEvents({ ...ws, entries: [{ ...ws.entries[0]!, deadline_override }] }).map((e) => e.kind)
  expect(kinds('2026-06-18')).toEqual(['contest', 'entry', 'milestone'])
  expect(kinds('2026-06-26')).toEqual(['contest', 'milestone'])
  expect(kinds(null)).toEqual(['contest', 'milestone'])
})
