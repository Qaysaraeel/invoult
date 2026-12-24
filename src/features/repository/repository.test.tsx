import type { SupabaseClient } from '@supabase/supabase-js'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { fixtureWorkspace as ws } from '../../../tests/support/fixture'
import { renderApp } from '../../../tests/support/render-app'
import { errorMessage, fetchAll } from '../../data/repository'
import { validateDestination } from '../../data/selectors'

it('validates destinations and names like the prototype', () => {
  const nested = { ...ws, folders: ws.folders.map((f) => (f.id === 'f2' ? { ...f, parent_id: 'f1' } : f)) }
  expect(validateDestination(nested, 'folder', 'f1', 'f2', 'Digital Business')).toMatch(/into itself/)
  expect(validateDestination(nested, 'folder', 'f1', 'f1', 'Digital Business')).toMatch(/into itself/)
  expect(validateDestination(ws, 'folder', null, null, 'ANIMATION')).toMatch(/already exists/)
  expect(validateDestination(ws, 'folder', null, 'f1', 'Animation')).toBe('')
  expect(validateDestination(ws, 'folder', 'f4', null, 'animation')).toBe('')
  expect(validateDestination(ws, 'innovation', null, 'f4', 'loyalin')).toMatch(/already exists/)
  expect(validateDestination(ws, 'innovation', 'p1', 'gone', 'Loyalin')).toMatch(/no longer exists/)
})

it('reads every row when the server caps its responses below the requested page', async () => {
  const all = Array.from({ length: 25 }, (_, id) => ({ id }))
  const query = { select: () => query, order: () => query, range: async (from: number) => ({ data: all.slice(from, from + 10), error: null, count: 25 }) }
  expect(await fetchAll({ from: () => query } as unknown as SupabaseClient, 'folders')).toHaveLength(25)
})

it('does not show raw database errors', () => {
  expect(errorMessage({ code: '23505', message: 'duplicate key value violates unique constraint "folders_name_key"' })).toMatch(/folder with this name/)
  expect(errorMessage({ message: 'TypeError: Failed to fetch' })).toMatch(/not saved/)
  expect(errorMessage({ code: 'XX000', message: 'internal detail' })).toBe('Could not save your changes. Try again.')
})

it('keeps the form and its input when saving fails, and submits once on a double click', async () => {
  let finish: (outcome: { error: string }) => void = () => {}
  const create = vi.fn(() => new Promise<{ error: string }>((resolve) => { finish = resolve }))
  const user = userEvent.setup()
  renderApp('/innovations', ws, { create })
  await user.click(screen.getByRole('button', { name: 'New innovation' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('Name'), '  Draft idea ')
  await user.dblClick(dialog.getByRole('button', { name: 'Create innovation' }))
  expect(create).toHaveBeenCalledExactlyOnceWith('innovation', { name: 'Draft idea', folder_id: null, short_description: '', status: 'Planning' })
  finish({ error: 'Could not reach the server. Your changes were not saved.' })
  await screen.findByText(/were not saved/)
  expect((dialog.getByLabelText('Name') as HTMLInputElement).value).toBe('  Draft idea ')
})

it('hides a folder and its descendants from its own move destinations', async () => {
  const nested = { ...ws, folders: ws.folders.map((f) => (f.id === 'f2' ? { ...f, parent_id: 'f1' } : f)) }
  const user = userEvent.setup()
  renderApp('/folders/f1', nested)
  await user.click(screen.getByRole('button', { name: 'Folder actions' }))
  await user.click(screen.getByRole('menuitem', { name: 'Move to…' }))
  const options = within(screen.getByLabelText('Destination')).getAllByRole('option').map((o) => o.textContent)
  expect(options).toEqual(['Repository root', 'AI & Software', 'Animation'])
})
