import type { AttachmentParent } from './files'
import type { Achievement, Attachment, Competition, Entry, Folder, Innovation, RepoSort, Task, Workspace } from './types'
import { count, t } from '../lib/language'

export const byId = <T extends { id: string }>(list: T[], id: string | null | undefined) => list.find((x) => x.id === id)
export const competitionsGroupId = (innovationId: string) => `${innovationId}-competitions`

/** The folder and its ancestors, root first. Stops if the stored hierarchy contains a cycle. */
export function folderChain(folders: Folder[], id: string | null | undefined): Folder[] {
  const chain: Folder[] = []
  let current = byId(folders, id)
  while (current && !chain.includes(current)) {
    chain.unshift(current)
    current = byId(folders, current.parent_id)
  }
  return chain
}
export const folderPath = (folders: Folder[], id: string | null) => folderChain(folders, id).map((f) => f.name).join(' / ')

export function ordered<T extends Folder | Innovation>(items: T[], sort: RepoSort): T[] {
  return items.toSorted((a, b) => {
    switch (sort) {
      case 'name-asc': return a.name.localeCompare(b.name)
      case 'name-desc': return b.name.localeCompare(a.name)
      case 'recent': return b.updated_at.localeCompare(a.updated_at)
      case 'manual': return a.position - b.position
    }
  })
}

/** Reason a record cannot be saved under this parent and name, or ''. The database enforces the same rules. */
export function validateDestination(ws: Workspace, type: 'folder' | 'innovation', id: string | null, parentId: string | null, name: string) {
  const same = (other: string) => other.toLowerCase() === name.toLowerCase()
  if (parentId && !byId(ws.folders, parentId)) return t('Destination folder no longer exists.')
  if (type === 'innovation') return ws.innovations.some((p) => p.id !== id && same(p.name)) ? t('An innovation with this name already exists.') : ''
  if (id && folderChain(ws.folders, parentId).some((f) => f.id === id)) return t('A folder cannot be moved into itself or its descendants.')
  return ws.folders.some((f) => f.id !== id && f.parent_id === parentId && same(f.name)) ? t('A folder with this name already exists in that location.') : ''
}

export function folderLabel(ws: Workspace, folder: Folder) {
  const innovations = ws.innovations.filter((p) => p.folder_id === folder.id).length
  const folders = ws.folders.filter((f) => f.parent_id === folder.id).length
  return [count(innovations, '1 innovation', '{n} innovations'), folders && count(folders, '1 folder', '{n} folders')].filter(Boolean).join(' · ')
}

export const entryName = (ws: Workspace, entry: Entry) =>
  byId(ws.innovations, entry.innovation_id)?.name || entry.innovation_name_snapshot || t('Unlinked entry')

type Parent = { [K in 'innovation_id' | 'competition_id' | 'entry_id']?: string | null }
const belongsTo = (row: Parent, parent: Parent) => (Object.keys(parent) as (keyof Parent)[]).every((k) => row[k] === parent[k])

/** The one record a task or achievement belongs to, if any. */
export type Context = 'standalone' | `${'innovation' | 'competition' | 'entry'}:${string}`
export const contextOf = (row: Parent): Context =>
  row.entry_id ? `entry:${row.entry_id}` : row.competition_id ? `competition:${row.competition_id}`
    : row.innovation_id ? `innovation:${row.innovation_id}` : 'standalone'
export function contextColumns(context: string) {
  const [type, id] = context.split(':')
  return { innovation_id: null, competition_id: null, entry_id: null, ...(id && { [`${type}_id`]: id }) }
}
/** An innovation also covers its linked entries; a competition covers its entries only on request. */
export function inContext(ws: Workspace, row: Parent, context: string, includeEntries = false) {
  if (contextOf(row) === context) return true
  const entry = byId(ws.entries, row.entry_id)
  return !!entry && (context === `innovation:${entry.innovation_id}` || (includeEntries && context === `competition:${entry.competition_id}`))
}
/** Name of the linked record, or ''. */
export function contextLabel(ws: Workspace, row: Parent) {
  const entry = byId(ws.entries, row.entry_id)
  if (entry) return `${entryName(ws, entry)} · ${byId(ws.competitions, entry.competition_id)?.name ?? ''}`
  return byId(ws.competitions, row.competition_id)?.name ?? byId(ws.innovations, row.innovation_id)?.name ?? ''
}
export const taskLabel = (ws: Workspace, task: Task) => contextLabel(ws, task) || t('Unfiled')
export const achievementLabel = (ws: Workspace, a: Achievement) => contextLabel(ws, a) || a.context_snapshot || t('Standalone')

const oldestFirst = (a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at)

export const orderedCompetitions = (ws: Workspace) => ws.competitions.toSorted((a, b) => oldestFirst(b, a))
export const entriesOf = (ws: Workspace, competitionId: string) => ws.entries.filter((e) => e.competition_id === competitionId).sort(oldestFirst)
/** An innovation's entries, in the order of the competition list. */
export const innovationEntries = (ws: Workspace, innovationId: string) =>
  orderedCompetitions(ws).flatMap((c) => ws.entries.filter((e) => e.innovation_id === innovationId && e.competition_id === c.id))
export const requirementsOf = (ws: Workspace, parent: { competition_id: string } | { entry_id: string }) =>
  ws.requirements.filter((r) => belongsTo(r, parent)).sort((a, b) => a.position - b.position)
export const linkedNames = (ws: Workspace, competitionId: string) =>
  entriesOf(ws, competitionId).flatMap((e) => byId(ws.innovations, e.innovation_id)?.name ?? [])
export const entryDeadline = (competition: Competition, entry: Entry) => entry.deadline_override ?? competition.deadline
export function entryProgress(ws: Workspace, entryId: string) {
  const done = [
    ...requirementsOf(ws, { entry_id: entryId }).map((r) => r.is_done),
    ...ws.tasks.filter((t) => t.entry_id === entryId).map((t) => t.status === 'Done'),
  ]
  return { count: done.length, done: done.filter(Boolean).length }
}

export const subtasksOf = (ws: Workspace, taskId: string) =>
  ws.subtasks.filter((s) => s.task_id === taskId).sort((a, b) => a.position - b.position)
export const latestFirst = (a: Achievement, b: Achievement) =>
  (b.achieved_date ?? '').localeCompare(a.achieved_date ?? '') || b.updated_at.localeCompare(a.updated_at)

export const sectionsOf = (ws: Workspace, innovationId: string) =>
  ws.sections.filter((s) => s.innovation_id === innovationId).sort((a, b) => a.position - b.position)
export const filesOf = (ws: Workspace, parent: AttachmentParent) =>
  ws.attachments.filter((f) => belongsTo(f, parent)).sort(oldestFirst)
export const sectionFilesOf = (ws: Workspace, sectionId: string): Attachment[] =>
  ws.sectionFiles.filter((x) => x.section_id === sectionId).sort((a, b) => a.position - b.position)
    .flatMap((x) => byId(ws.attachments, x.attachment_id) ?? [])

/** Tree nodes that must be open for a record to be visible in the sidebar. */
export function pathToReveal(ws: Workspace, target: { folderId?: string; innovationId?: string | null }): string[] {
  if (target.folderId) return folderChain(ws.folders, target.folderId).map((f) => f.id)
  const innovation = byId(ws.innovations, target.innovationId)
  if (!innovation) return []
  return [...folderChain(ws.folders, innovation.folder_id).map((f) => f.id), innovation.id, competitionsGroupId(innovation.id)]
}

export type SearchResult = {
  type: 'folder' | 'innovation' | 'competition' | 'entry' | 'task' | 'achievement'
  id: string
  competitionId?: string
  name: string
}

export function searchWorkspace(ws: Workspace, input: string): SearchResult[] {
  const query = input.trim().toLowerCase()
  const all: (SearchResult & { text: string })[] = [
    ...ws.folders.map((f) => ({ type: 'folder' as const, id: f.id, name: f.name, text: `${f.description} ${folderPath(ws.folders, f.id)}` })),
    ...ws.innovations.map((p) => ({ type: 'innovation' as const, id: p.id, name: p.name, text: `${p.short_description} ${p.status} ${t(p.status)} ${folderPath(ws.folders, p.folder_id)}` })),
    ...ws.competitions.map((c) => ({ type: 'competition' as const, id: c.id, name: c.name, text: `${c.organizer} ${c.field}` })),
    ...ws.entries.map((e) => ({
      type: 'entry' as const, id: e.id, competitionId: e.competition_id,
      name: `${entryName(ws, e)} · ${byId(ws.competitions, e.competition_id)?.name ?? ''}`, text: `${e.team} ${e.notes}`,
    })),
    ...ws.tasks.map((t) => ({ type: 'task' as const, id: t.id, name: t.name, text: `${taskLabel(ws, t)} ${t.description}` })),
    ...ws.achievements.map((a) => ({ type: 'achievement' as const, id: a.id, name: a.name, text: `${a.result} ${achievementLabel(ws, a)} ${a.notes}` })),
  ]
  const score = (name: string) => {
    const n = name.toLowerCase()
    return n === query ? 0 : n.startsWith(query) ? 1 : n.includes(query) ? 2 : 3
  }
  return all
    .filter((x) => `${x.name} ${x.text}`.toLowerCase().includes(query))
    .sort((a, b) => (query ? score(a.name) - score(b.name) : 0))
    .slice(0, 30)
}
