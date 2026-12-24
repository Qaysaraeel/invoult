import { describe, expect, it } from 'vitest'
import { fixtureWorkspace as ws } from '../../tests/support/fixture'
import { folderChain, folderPath, ordered, pathToReveal, searchWorkspace, taskLabel } from './selectors'
import type { Folder } from './types'

const folder = (id: string, parent_id: string | null, position = 0, updated_at = ''): Folder =>
  ({ id, parent_id, name: id, description: '', color: 'blue', icon: 'none', position, pinned: false, updated_at })

describe('folders', () => {
  it('builds a path from the root', () => {
    expect(folderPath([folder('b', 'a'), folder('a', null)], 'b')).toBe('a / b')
  })
  it('stops when the stored hierarchy has a cycle', () => {
    expect(folderChain([folder('a', 'b'), folder('b', 'a')], 'a').map((f) => f.id)).toEqual(['b', 'a'])
  })
  it('sorts by every mode without mutating the input', () => {
    const list = [folder('b', null, 0, '2026-01-01'), folder('a', null, 1, '2026-02-01')]
    const ids = (sort: Parameters<typeof ordered>[1]) => ordered(list, sort).map((f) => f.id).join('')
    expect([ids('manual'), ids('name-asc'), ids('name-desc'), ids('recent')]).toEqual(['ba', 'ab', 'ba', 'ab'])
    expect(list[0]!.id).toBe('b')
  })
})

it('reveals the folder, innovation and competitions group', () => {
  expect(pathToReveal(ws, { innovationId: 'p1' })).toEqual(['f1', 'p1', 'p1-competitions'])
  expect(pathToReveal(ws, { innovationId: 'missing' })).toEqual([])
})

it('labels tasks by their context', () => {
  expect(ws.tasks.map((t) => taskLabel(ws, t))).toEqual(['Loyalin · VibeIT 2026', 'Skomda Showcase · Traspac 2027', 'DOAI 2027'])
})

describe('search', () => {
  it('covers every record type and ranks name matches first', () => {
    const results = searchWorkspace(ws, 'Loyalin')
    expect(results[0]).toMatchObject({ type: 'innovation', id: 'p1' })
    expect(results.map((r) => r.type)).toEqual(['innovation', 'entry', 'task', 'achievement'])
  })
  it('treats special characters as plain text', () => {
    expect(searchWorkspace(ws, '(.*')).toEqual([])
  })
  it('keeps the unlinked entry name from its snapshot', () => {
    const unlinked = { ...ws, innovations: [], entries: [{ ...ws.entries[0]!, innovation_id: null }] }
    expect(searchWorkspace(unlinked, 'loyalin')[0]?.name).toBe('Loyalin · VibeIT 2026')
  })
})
