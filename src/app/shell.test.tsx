import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { fixtureWorkspace } from '../../tests/support/fixture'
import { renderApp as open } from '../../tests/support/render-app'

it.each([
  ['/folders/nope', 'Folder not found'],
  ['/innovations/nope', 'Innovation not found'],
  ['/competitions/nope', 'Competition not found'],
  ['/competitions/c1/entries/nope', 'Entry not found'],
  ['/competitions/c2/entries/e1', 'Entry not found'],
  ['/nowhere/at/all', 'Page not found'],
])('shows a clear state for %s', (path, message) => {
  open(path)
  expect(screen.getByText(message)).toBeTruthy()
})

it('opens the tab named in the URL and falls back to Overview', () => {
  open('/competitions/c1/results')
  expect(screen.getByRole('button', { name: 'Results' }).className).toBe('on')
  open('/innovations/p1/bogus')
  expect(screen.getAllByRole('button', { name: 'Overview' }).at(-1)!.className).toBe('on')
})

it('renders when stored folders form a cycle', () => {
  const [a, b, ...rest] = fixtureWorkspace.folders
  open('/folders/f1', { ...fixtureWorkspace, folders: [{ ...a!, parent_id: b!.id }, { ...b!, parent_id: a!.id }, ...rest] })
  expect(screen.getByRole('heading', { name: 'Digital Business' })).toBeTruthy()
})

it('renders an empty workspace', () => {
  open('/dashboard', { folders: [], innovations: [], competitions: [], entries: [], tasks: [], achievements: [], subtasks: [], requirements: [], milestones: [], sections: [], attachments: [], sectionFiles: [] })
  expect(screen.getByText('All innovations')).toBeTruthy()
})
