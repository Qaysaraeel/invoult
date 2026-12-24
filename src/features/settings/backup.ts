// Backup format 2: a ZIP with workspace.json and one entry per stored file, named files/<attachment id>.
import type { SupabaseClient } from '@supabase/supabase-js'
import { strFromU8, strToU8, unzipSync, Zip, ZipDeflate, ZipPassThrough } from 'fflate'
import { inParallel, MAX_FILE_BYTES, readFile } from '../../data/files'
import { isRecord, readPrefs } from '../../data/prefs'
import { fetchAll, TABLES } from '../../data/repository'
import type { Attachment, Prefs, Profile, Replacement, Workspace } from '../../data/types'
import { safeHttpUrl } from '../../lib/format'
import { convertV1 } from './backup-v1'
import { t } from '../../lib/language'

/** Its message is written for the user. */
export class BackupError extends Error {}
export const invalid = (): never => { throw new BackupError(t('The backup has invalid or unsupported workspace records.')) }

export type Row = Record<string, unknown>
type Key = keyof Workspace
const KEYS = Object.keys(TABLES) as Key[]
/** A checked backup, plus notes about anything that had to be changed. */
export type Backup = Replacement & { issues: string[] }
/** Backup contents before the ids are checked and replaced. */
export type Draft = { workspace: Record<Key, Row[]>; prefs: Prefs; profile?: Profile; files: Map<string, Blob>; issues: string[] }

const MAX_ROWS = 20_000
const MAX_JSON_BYTES = 64 * 1024 * 1024
/** Larger than the 1 GB of storage in the Free Plan. */
const MAX_ZIP_BYTES = 1.2 * 1024 ** 3

/** The value as a list of records. */
export function rowsOf(value: unknown): Row[] {
  return Array.isArray(value) && value.length <= MAX_ROWS && value.every(isRecord) ? value : invalid()
}

// Export ---------------------------------------------------------------------

/** Reads everything from the server again, so the backup never contains an outdated list. Throws if anything is missing. */
export async function exportBackup(client: SupabaseClient): Promise<Blob> {
  const [profile, ...lists] = await Promise.all([
    client.from('profiles').select('display_name, workspace_label, prefs').single(),
    ...KEYS.map((key) => fetchAll<Row>(client, TABLES[key], key === 'sectionFiles' ? ['section_id', 'attachment_id'] : undefined)),
  ])
  if (profile.error) throw profile.error
  // Owner and storage path are set again on restore.
  const workspace = Object.fromEntries(KEYS.map((key, i) => [key, lists[i]!.map((row) => ({ ...row, owner_id: undefined, storage_path: undefined }))]))

  const parts: Blob[] = []
  const zip = new Zip((error, chunk) => {
    if (error) throw error
    // A Blob per chunk lets the browser keep large files outside memory.
    parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
  })
  const add = (entry: ZipDeflate | ZipPassThrough, bytes: Uint8Array) => { zip.add(entry); entry.push(bytes, true) }
  add(new ZipDeflate('workspace.json'), strToU8(JSON.stringify(
    { format: 'invoult-backup', version: 2, exportedAt: new Date().toISOString(), profile: profile.data, workspace }, null, 2)))
  const files = (lists[KEYS.indexOf('attachments')] as unknown as Attachment[]).filter((f) => f.kind === 'file')
  await inParallel(files, async (f) => {
    // Most files are compressed already, so they are only stored.
    add(new ZipPassThrough(`files/${f.id}`), new Uint8Array(await (await readFile(client, f)).arrayBuffer()))
  })
  zip.end()
  return new Blob(parts, { type: 'application/zip' })
}

// Import ---------------------------------------------------------------------

/** Reads and checks a backup of either format. Throws BackupError; nothing is sent to the server. */
export async function readBackup(file: Blob): Promise<Backup> {
  if (file.size > MAX_ZIP_BYTES) throw new BackupError(t('Backup is too large.'))
  const isZip = (await file.slice(0, 2).text()) === 'PK'
  // The prototype limits its own backups to 7 MB.
  if (!isZip && file.size > 7 * 1024 * 1024) throw new BackupError(t('Backup is too large.'))
  return finish(isZip ? readZip(new Uint8Array(await file.arrayBuffer())) : convertV1(readJson(await file.text(), 1)))
}

function readJson(text: string, version: number): Row {
  let data: unknown
  try { data = JSON.parse(text) } catch { throw new BackupError(t('This file is not a valid Invoult backup.')) }
  if (!isRecord(data) || data.format !== 'invoult-backup' || data.version !== version) throw new BackupError(t('Choose a backup exported by Invoult.'))
  return data
}

function readZip(bytes: Uint8Array): Draft {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes, { filter: (f) => (f.name === 'workspace.json' ? f.originalSize <= MAX_JSON_BYTES : f.name.startsWith('files/') && f.originalSize <= MAX_FILE_BYTES) })
  } catch { throw new BackupError(t('This file is damaged or is not a valid Invoult backup.')) }
  const json = entries['workspace.json']
  if (!json) throw new BackupError(t('Choose a backup exported by Invoult.'))
  const { workspace, profile } = readJson(strFromU8(json), 2)
  if (!isRecord(workspace) || !isRecord(profile)) return invalid()
  const { display_name, workspace_label, prefs } = profile
  if (typeof display_name !== 'string' || typeof workspace_label !== 'string') return invalid()
  const lists = Object.fromEntries(KEYS.map((key) => [key, rowsOf(workspace[key])])) as Draft['workspace']
  const files = new Map(lists.attachments.filter((f) => f.kind === 'file').map((f) => {
    const content = entries[`files/${String(f.id)}`]
    if (!content) throw new BackupError(t('The backup is incomplete: “{name}” is missing.', { name: String(f.name) }))
    return [f.id as string, new Blob([content as Uint8Array<ArrayBuffer>], { type: String(f.mime_type || 'application/octet-stream') })]
  }))
  return { workspace: lists, prefs: readPrefs(prefs), profile: { display_name, workspace_label }, files, issues: [] }
}

const REFERENCES: Record<string, Key> = {
  parent_id: 'folders', folder_id: 'folders', innovation_id: 'innovations', competition_id: 'competitions', entry_id: 'entries',
  task_id: 'tasks', section_id: 'sections', attachment_id: 'attachments',
}

/** Checks what the database cannot, and gives every record a new id so a backup can be restored into any account. */
export function finish({ workspace, prefs, profile, files, issues }: Draft): Backup {
  const ids = Object.fromEntries(KEYS.map((key) => {
    const map = new Map<unknown, string>()
    if (key !== 'sectionFiles') for (const { id } of workspace[key]) {
      if (typeof id !== 'string' || !id || map.has(id)) invalid()
      map.set(id, crypto.randomUUID())
    }
    return [key, map]
  })) as Record<Key, Map<unknown, string>>

  for (const s of workspace.sections) if (!payloadOk(s.type, s.payload)) invalid()
  for (const f of workspace.attachments) {
    if (f.kind === 'link' ? !safeHttpUrl(String(f.external_url)) : files.get(f.id as string)?.size !== f.size_bytes) invalid()
  }

  const convert = (key: Key) => {
    // Small positions keep imported records before everything added later.
    const rank = new Map(workspace[key].toSorted((a, b) => Number(a.position) - Number(b.position)).map((row, i) => [row, i]))
    return workspace[key].map((row) => {
      const next: Row = { ...row }
      if ('id' in row) next.id = ids[key].get(row.id)
      if ('position' in row) next.position = rank.get(row)
      for (const [column, target] of Object.entries(REFERENCES)) if (row[column] != null) next[column] = ids[target].get(row[column]) ?? invalid()
      return next
    })
  }
  const newTreeId = (id: string) => {
    const group = id.endsWith('-competitions') && ids.innovations.get(id.slice(0, -'-competitions'.length))
    return ids.folders.get(id) ?? ids.innovations.get(id) ?? (group ? `${group}-competitions` : [])
  }
  const newContext = (context: string) => {
    const [type, id] = context.split(':')
    if (!id) return context === 'standalone' ? context : undefined
    const next = REFERENCES[`${type}_id`] && ids[REFERENCES[`${type}_id`]!].get(id)
    return next && `${type}:${next}`
  }
  return {
    workspace: Object.fromEntries(KEYS.map((key) => [key, convert(key)])) as unknown as Workspace,
    prefs: {
      ...prefs, expanded: prefs.expanded.flatMap(newTreeId),
      taskViews: Object.fromEntries(Object.entries(prefs.taskViews).flatMap(([context, view]) => {
        const next = newContext(context)
        return next ? [[next, view]] : []
      })),
    },
    profile, issues,
    files: new Map([...files].map(([id, file]) => [ids.attachments.get(id)!, file])),
  }
}

/** Section content is shown without further checks, so its shape must be right. */
function payloadOk(type: unknown, payload: unknown) {
  if (!isRecord(payload)) return false
  const text = (...values: unknown[]) => values.every((v) => typeof v === 'string')
  const items = (check: (item: Row) => boolean) => Array.isArray(payload.items) && payload.items.every((i) => isRecord(i) && text(i.id) && check(i))
  switch (type) {
    case 'text': return text(payload.text)
    case 'links': return items((l) => text(l.label, l.url) && safeHttpUrl(l.url as string) !== '')
    case 'checklist': return items((c) => text(c.text) && typeof c.done === 'boolean')
    case 'table': {
      const { columns, rows } = payload
      return Array.isArray(columns) && text(...columns) && Array.isArray(rows)
        && rows.every((r) => Array.isArray(r) && text(...r))
    }
    default: return type === 'files' || type === 'gallery'
  }
}
