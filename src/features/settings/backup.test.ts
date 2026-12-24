// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { readPrefs } from '../../data/prefs'
import { byId, contextLabel, entriesOf, sectionFilesOf, sectionsOf } from '../../data/selectors'
import { readBackup } from './backup'
import { demoWorkspace } from './demo'

const UUID = /^[0-9a-f]{8}-/
const state = {
  folders: [{ id: 'f1', name: 'Ideas', color: 'amber', parent: null }, { id: 'f2', name: 'ideas', color: 'nope', parent: null }, { id: 'f3', name: 'Ideas', color: 'blue', parent: 'f1' }],
  projects: [
    { id: 'p1', name: 'App', desc: 'Short', about: 'Long text', folder: 'f3', status: 'Active', color: '#4e956b', updatedAt: 1750000000000 },
    { id: 'p2', name: 'Site', desc: '', folder: null, status: 'Odd', color: '#abc', workspace: {
      files: [{ id: 'x1', kind: 'local', name: 'a.txt', size: 2, mime: 'text/plain', data: 'data:text/plain;base64,aGk=' }, { id: 'x2', kind: 'link', name: 'Doc', url: 'https://example.com/' }],
      sections: [
        { id: 'quick-links', type: 'links', title: 'Quick links', items: [{ id: 'l1', label: 'Ok', url: 'example.com' }, { id: 'l2', label: 'Bad', url: 'javascript:alert(1)' }] },
        { id: 's2', type: 'files', title: 'Docs', fileIds: ['x2', 'x1', 'x1'] },
        { id: 's3', type: 'table', title: 'T', columns: ['A', 'B'], rows: [['1']] },
      ] } },
  ],
  contests: [
    { id: 'c1', name: 'Newest', org: 'Web', date: '2026-02-30', status: 'Preparing', timeline: [{ id: 'm1', name: 'Pitch', date: '2026-06-01' }],
      requirements: [{ id: 'r1', text: 'PDF', done: true }], result: { placement: 'Won', certificateUrl: '' },
      entries: [{ id: 'e1', projectId: 'p1', status: 'Won', deadline: '2026-05-01', resources: [{ id: 'x1', kind: 'local', name: 'b.txt', size: 2, mime: 'text/plain', data: 'data:text/plain;base64,aGk=' }] }, { id: 'e2', projectId: 'p1' }] },
    { id: 'c2', name: 'Oldest', entries: [{ id: 'e1', projectId: null, projectNameSnapshot: 'Gone' }] },
  ],
  tasks: [
    { id: 't1', name: 'Entry task', status: 'Done', done: true, lastActiveStatus: 'Review', competitionId: 'c1', entryId: 'e1', projectId: 'p1', subtasks: [{ id: 'u1', text: 'Step', done: true }] },
    { id: 't2', name: 'Loose', competitionId: null, projectId: null },
  ],
  achievements: [
    { id: 'a1', name: 'Kept', result: '1st', competitionId: 'c1', entryId: 'e1', fromResult: true, contextSnapshot: 'App · Newest' },
    { id: 'a2', name: 'Lost source', result: '2nd', competitionId: 'c1', entryId: 'deleted', fromResult: true, contextSnapshot: 'Old · Newest' },
  ],
  prefs: { dark: true, expanded: ['f1', 'p1-competitions', 'gone'], taskViews: { global: 'board', 'entry:c1:e1': 'calendar', 'project:gone': 'list' },
    widgets: { stats: false }, widgetOrder: ['awards', 'stats'], widgetWidths: { awards: 'half', stats: 'half' }, profile: { name: 'Ana', workspace: 'Lab' } },
}
const json = (patch: object = {}, outer: object = {}) =>
  new Blob([JSON.stringify({ format: 'invoult-backup', version: 1, exportedAt: '2026-06-15T00:00:00.000Z', state: { ...state, ...patch }, ...outer })])

describe('prototype backups', () => {
  it('converts records, links, files and preferences', async () => {
    const { workspace: ws, prefs, profile, files, issues } = await readBackup(json())
    expect(ws.folders.map((f) => f.name)).toEqual(['Ideas', 'ideas (2)', 'Ideas'])
    expect(byId(ws.folders, ws.folders[2]!.parent_id)?.name).toBe('Ideas')
    const [app, site] = ws.innovations
    expect(app).toMatchObject({ id: expect.stringMatching(UUID), folder_id: ws.folders[2]!.id, status: 'Active', updated_at: '2025-06-15T15:06:40.000Z' })
    // Never opened in the prototype, so it gets the default sections.
    expect(sectionsOf(ws, app!.id).map((s) => [s.builtin, s.payload])).toEqual([['about', { text: 'Long text' }], ['quick-links', { items: [] }]])
    const [links, docs, table] = sectionsOf(ws, site!.id)
    expect(links).toMatchObject({ builtin: 'quick-links', payload: { items: [{ label: 'Ok', url: 'https://example.com/' }] } })
    expect(sectionFilesOf(ws, docs!.id).map((f) => f.name)).toEqual(['Doc', 'a.txt'])
    expect(table!.payload).toEqual({ columns: ['A', 'B'], rows: [['1', '']] })

    expect(ws.competitions.toSorted((a, b) => b.created_at.localeCompare(a.created_at)).map((c) => c.name)).toEqual(['Newest', 'Oldest'])
    const newest = ws.competitions.find((c) => c.name === 'Newest')!
    expect(newest).toMatchObject({ field: 'Web', deadline: null, result_placement: 'Won' })
    const [first, second] = entriesOf(ws, newest.id)
    expect([first!.innovation_id, second!.innovation_id]).toEqual([app!.id, null])
    // Both competitions have an entry called e1, and two files share the id x1.
    expect(new Set(ws.entries.map((e) => e.id)).size).toBe(3)
    expect(await Promise.all([...files.values()].map((f) => f.text()))).toEqual(['hi', 'hi'])
    expect([...files.keys()].every((id) => byId(ws.attachments, id)?.kind === 'file')).toBe(true)

    expect(ws.tasks[0]).toMatchObject({ entry_id: first!.id, innovation_id: null, competition_id: null, previous_active_status: 'Review' })
    expect(ws.achievements.map((a) => [contextLabel(ws, a), a.context_snapshot, a.from_result])).toEqual([['App · Newest', '', true], ['', 'Old · Newest', false]])
    expect(profile).toEqual({ display_name: 'Ana', workspace_label: 'Lab' })
    expect(prefs).toMatchObject({ dark: true, expanded: [ws.folders[0]!.id, `${app!.id}-competitions`], taskViews: { standalone: 'board', [`entry:${first!.id}`]: 'calendar' } })
    expect(prefs.widgets.slice(0, 3)).toEqual([{ key: 'awards', shown: false, half: true }, { key: 'stats', shown: false, half: false }, { key: 'weekly', shown: true, half: false }])
    expect(issues).toHaveLength(4)
  })

  it.each([
    ['text', new Blob(['hello']), /not a valid/],
    ['another file', new Blob(['{"a":1}']), /exported by Invoult/],
    ['a newer version', json({}, { version: 3 }), /exported by Invoult/],
    ['no tasks list', json({ tasks: undefined }), /invalid/],
    ['a repeated id', json({ folders: [state.folders[0], state.folders[0]] }), /invalid/],
    ['a dangling folder', json({ projects: [{ ...state.projects[0], folder: 'gone' }] }), /invalid/],
    ['a dangling task', json({ tasks: [{ id: 't', name: 'T', competitionId: 'gone' }] }), /invalid/],
    ['an unknown section', json({ projects: [{ ...state.projects[0], workspace: { files: [], sections: [{ id: 's', type: 'html', title: 'X' }] } }] }), /invalid/],
    ['a damaged file', json({ contests: [{ id: 'c', name: 'C', entries: [], resources: [{ id: 'x', kind: 'local', name: 'x', data: 'data:text/plain;base64,%%%' }] }] }), /invalid/],
    ['an unsafe file link', json({ contests: [{ id: 'c', name: 'C', entries: [], resources: [{ id: 'x', kind: 'link', name: 'x', url: 'javascript:alert(1)' }] }] }), /invalid/],
  ])('refuses %s', async (_, file, message) => {
    await expect(readBackup(file)).rejects.toThrow(message)
  })
})

describe('ZIP backups', () => {
  const { workspace, prefs } = demoWorkspace()
  const zip = (patch: object = {}, files: Record<string, Uint8Array> = {}) => new Blob([zipSync({
    'workspace.json': strToU8(JSON.stringify({ format: 'invoult-backup', version: 2, profile: { display_name: 'A', workspace_label: 'B', prefs }, workspace: { ...workspace, ...patch } })), ...files,
  }) as Uint8Array<ArrayBuffer>])
  const attachment = { id: 'x', kind: 'file', name: 'note.txt', mime_type: 'text/plain', size_bytes: 2, innovation_id: workspace.innovations[0]!.id, competition_id: null, entry_id: null }

  it('gives everything a new id and keeps the links', async () => {
    const next = await readBackup(zip({ attachments: [attachment] }, { 'files/x': strToU8('hi') }))
    expect(next.workspace.innovations[0]!.id).not.toBe(workspace.innovations[0]!.id)
    expect(next.workspace.innovations.map((p) => [p.name, byId(next.workspace.folders, p.folder_id)?.name]))
      .toEqual(workspace.innovations.map((p) => [p.name, byId(workspace.folders, p.folder_id)?.name]))
    expect(next.prefs.expanded).toEqual([next.workspace.folders[0]!.id, next.workspace.innovations[0]!.id, `${next.workspace.innovations[0]!.id}-competitions`])
    expect(await next.files.get(next.workspace.attachments[0]!.id)?.text()).toBe('hi')
  })
  it('refuses missing or changed files and incomplete data', async () => {
    await expect(readBackup(zip({ attachments: [attachment] }))).rejects.toThrow('“note.txt” is missing')
    await expect(readBackup(zip({ attachments: [attachment] }, { 'files/x': strToU8('longer') }))).rejects.toThrow(/invalid/)
    await expect(readBackup(zip({ subtasks: undefined }))).rejects.toThrow(/invalid/)
    await expect(readBackup(zip({ sections: [{ ...workspace.sections[0], payload: { text: 5 } }] }))).rejects.toThrow(/invalid/)
    await expect(readBackup(zip().slice(0, 200))).rejects.toThrow(/damaged/)
  })
})

it('reads unknown or missing preferences as defaults', () => {
  const prefs = readPrefs({ view: 'cards', taskViews: { standalone: 'x', 'entry:1': 'board' }, widgets: [{ key: 'awards', shown: true, half: true }, { key: 'awards' }, { key: 'nope' }, null] })
  expect(prefs).toMatchObject({ dark: false, view: 'grid', taskViews: { 'entry:1': 'board' } })
  expect(prefs.widgets.map((w) => w.key)).toEqual(['awards', 'stats', 'weekly', 'folders', 'recent', 'deadlines', 'taskQueue', 'pinned'])
  expect(readPrefs(null)).toEqual(readPrefs({}))
})
