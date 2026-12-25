import { FunctionsFetchError, type SupabaseClient } from '@supabase/supabase-js'
import type { AssistantReply, AssistantRequest } from '../../supabase/functions/_shared/handler'
import type { WeeklyReply } from '../../supabase/functions/_shared/weekly'
import type { Proposal } from '../../supabase/functions/_shared/proposal'
import { keepFiles, purgeFiles, storeFile, uploadFiles, type AttachmentParent } from './files'
import type { Attachment, ChatMessage, ChatSummary, Folder, Innovation, Profile, Replacement, Workspace } from './types'
import { t } from '../lib/language'

type Key = keyof Workspace
export const TABLES: Record<Key, string> = {
  folders: 'folders', innovations: 'innovations', competitions: 'competitions',
  entries: 'competition_entries', tasks: 'tasks', subtasks: 'subtasks', achievements: 'achievements',
  requirements: 'requirements', milestones: 'milestones', sections: 'innovation_sections', attachments: 'attachments', sectionFiles: 'section_attachments',
}
/** Lists that change along with a list; "last updated" of an innovation follows its sections and files, that of a task its subtasks. */
const REFRESH = {
  sections: ['sections', 'sectionFiles', 'innovations'],
  attachments: ['attachments', 'sectionFiles', 'innovations'],
  competitions: ['competitions'],
  entries: ['entries'],
  requirements: ['requirements'],
  milestones: ['milestones'],
  tasks: ['tasks'],
  subtasks: ['subtasks', 'tasks'],
  achievements: ['achievements'],
} satisfies Partial<Record<Key, Key[]>>
/** Lists that lose rows when a row is deleted, beyond those in REFRESH. */
const CASCADE: Partial<Record<Key, Key[]>> = {
  tasks: ['subtasks'],
  entries: ['requirements', 'tasks', 'subtasks', 'achievements', 'attachments'],
  competitions: ['entries', 'requirements', 'milestones', 'tasks', 'subtasks', 'achievements', 'attachments'],
}
export type EditableKey = keyof typeof REFRESH

type DbError = { code?: string; message: string }
export type RecordType = 'folder' | 'innovation'
export type RecordValues = Partial<Omit<Folder, 'id'> & Omit<Innovation, 'id'>>
/** `error` is a message for the user, or '' on success. */
export type Outcome = { error: string; id?: string }

export type Repository = {
  /** Sends a message to the assistant. Drafts it makes appear in the store. */
  ask: (request: AssistantRequest) => Promise<AssistantReply | { problem: 'offline' }>
  /** Makes this week's summary, which then appears in the store. */
  summarize: () => Promise<WeeklyReply | { problem: 'offline' }>
  /** Writes a draft to the workspace; `id` is the competition or task. */
  saveDraft: (id: string, proposal: Proposal) => Promise<Outcome>
  discardDraft: (id: string) => Promise<Outcome>
  /** 50 chats from `offset`, last used first. This and `readChat` throw on failure. */
  listChats: (search: string, offset: number) => Promise<ChatSummary[]>
  /** The newest 50 messages, or the 50 before a message. Null when there is no such chat. */
  readChat: (id: string, before: number | null) => Promise<{ title: string; messages: ChatMessage[] } | null>
  renameChat: (id: string, title: string) => Promise<Outcome>
  deleteChat: (id: string) => Promise<Outcome>
  deleteAllChats: () => Promise<Outcome>
  /** Undoes a discard. */
  restoreDraft: (id: string) => Promise<Outcome>
  create: (type: RecordType, values: RecordValues) => Promise<Outcome>
  update: (type: RecordType, id: string, values: RecordValues) => Promise<Outcome>
  swap: (type: RecordType | 'section', a: string, b: string) => Promise<Outcome>
  remove: (type: RecordType, id: string) => Promise<Outcome>
  insert: <K extends EditableKey>(key: K, values: Partial<Workspace[K][number]>) => Promise<Outcome>
  patch: <K extends EditableKey>(key: K, id: string, values: Partial<Workspace[K][number]>) => Promise<Outcome>
  /** Deletes the row, everything that belongs to it, and the stored files. */
  discard: (key: EditableKey, id: string) => Promise<Outcome>
  /** Creates the missing entries, each with a copy of the competition's requirements. */
  link: (competitionIds: string[], innovationIds: string[]) => Promise<Outcome & { created: number }>
  attach: (section: { id: string; innovation_id: string }, attachmentIds: string[]) => Promise<Outcome>
  detach: (sectionId: string, attachmentId: string) => Promise<Outcome>
  addRequirements: (entryId: string, texts: string[]) => Promise<Outcome>
  /** Uploads one by one and stops at the first failure; `added` counts the files that were saved. */
  upload: (parent: AttachmentParent, sectionId: string | undefined, files: File[]) => Promise<Outcome & { added: number }>
  /** Replaces the whole workspace, or leaves it as it is and returns an error. */
  replace: (next: Replacement & { profile: Profile }) => Promise<Outcome>
}

export function errorMessage({ code, message }: DbError) {
  if (message.includes('folders_name_key')) return t('A folder with this name already exists in that location.')
  if (message.includes('innovations_name_key')) return t('An innovation with this name already exists.')
  if (message.includes('competition_entries_owner_id_competition')) return t('This innovation is already linked to the competition.')
  if (/achievements_(competition|entry)_result_key/.test(message)) return t('This competition result is already recorded.')
  if (message === 'demo_bought') return t('In this demo, each plan and top-up can be chosen once per 30 days.')
  // Only the storage limit can cause this: the app never writes for another account.
  if (message.includes('row-level security')) return t('There is no storage room left. Delete files you no longer need, or add a link instead.')
  if (message === 'draft_stale') return t('The deadline changed after this draft was opened. Check it again, then save.')
  if (code === 'PGRST116' || message === 'This item no longer exists.') return t('This item no longer exists.')
  if (code === '23503') return /(parent|folder)_id_fkey/.test(message) ? t('Destination folder no longer exists.') : t('This item no longer exists.')
  // Raised by our own database functions, already written for the user.
  if (/^(A folder cannot|Move or rename|This item)/.test(message)) return message
  if (/fetch|network|load failed/i.test(message)) return t('Could not reach the server. Your changes were not saved.')
  return t('Could not save your changes. Try again.')
}

/** Reads a whole table. The API caps rows per response, so keep asking until the reported total is reached. */
export async function fetchAll<T>(client: SupabaseClient, table: string, order = ['id']): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    let query = client.from(table).select('*', { count: 'exact' })
    for (const column of order) query = query.order(column)
    const { data, error, count } = await query.range(rows.length, rows.length + 999)
    if (error) throw error
    rows.push(...(data as T[]))
    if (!data.length || rows.length >= (count ?? 0)) return rows
  }
}

export function createRepository(client: SupabaseClient, userId: string, refresh: (keys: (Key | 'profile' | 'drafts' | 'chats' | 'summaries')[]) => Promise<unknown>): Repository {
  const table = (type: RecordType | 'section') => TABLES[type === 'folder' ? 'folders' : type === 'section' ? 'sections' : 'innovations']
  const finish = async (
    request: PromiseLike<{ data: unknown; error: DbError | null }>,
    keys: (Key | 'drafts' | 'chats')[] = ['folders', 'innovations'],
  ): Promise<Outcome> => {
    const { data, error } = await request
    if (error) {
      void refresh(keys)
      return { error: errorMessage(error) }
    }
    await refresh(keys)
    return { error: '', id: (data as { id: string } | null)?.id }
  }
  const link = (section: { id: string; innovation_id: string }, ids: string[]) => client.from(TABLES.sectionFiles).upsert(
    ids.map((attachment_id) => ({ innovation_id: section.innovation_id, section_id: section.id, attachment_id })),
    { onConflict: 'section_id,attachment_id', ignoreDuplicates: true },
  )
  // .single() turns "no row matched" into an error, so a record deleted elsewhere is never reported as saved.
  const deleteRow = (key: Key, id: string) => client.from(TABLES[key]).delete().eq('id', id).select('id').single()

  const pathsWhere = async (column: string, ids: string[]) => {
    const { data } = await client.from(TABLES.attachments).select('storage_path').in(column, ids)
    return (data ?? []).flatMap((f) => (f.storage_path as string | null) ?? [])
  }
  /** Files that go with a row. A path missed here is still queued by the database and removed on a later visit. */
  const pathsOf = async (key: Key, id: string) => {
    switch (key) {
      case 'innovations': return pathsWhere('innovation_id', [id])
      case 'attachments': return pathsWhere('id', [id])
      case 'entries': return pathsWhere('entry_id', [id])
      case 'competitions': {
        const { data } = await client.from(TABLES.entries).select('id').eq('competition_id', id)
        return [...await pathsWhere('competition_id', [id]), ...await pathsWhere('entry_id', (data ?? []).map((e) => e.id as string))]
      }
      default: return []
    }
  }
  const destroy = async (key: Key, id: string, keys: Key[]) => {
    const paths = await pathsOf(key, id)
    const result = await finish(deleteRow(key, id), keys)
    if (!result.error) void purgeFiles(client, paths)
    return result
  }

  const read = async <T>(name: string, args: object) => {
    const { data, error } = await client.rpc(name, args)
    if (error) throw error
    return data as T
  }

  return {
    listChats: (p_search, p_offset) => read('list_chats', { p_search, p_offset }),
    // Anything else in the address is not a chat, and the database would refuse it.
    readChat: async (p_id, p_before) => (/^[0-9a-f-]{36}$/i.test(p_id) ? read('read_chat', { p_id, p_before }) : null),
    renameChat: (id, title) => finish(client.from('chats').update({ title }).eq('id', id).select('id').single(), ['chats']),
    deleteChat: (id) => finish(client.from('chats').delete().eq('id', id).select('id').single(), ['chats']),
    deleteAllChats: () => finish(client.from('chats').delete().eq('owner_id', userId), ['chats']),
    ask: async (body) => {
      const { data, error } = await client.functions.invoke<AssistantReply>('assistant', { body })
      if (error || !data) return { problem: error instanceof FunctionsFetchError ? 'offline' : 'failed' }
      if ('drafts' in data && data.drafts.length) await refresh(['drafts'])
      return data
    },
    summarize: async () => {
      const { data, error } = await client.functions.invoke<WeeklyReply>('weekly', { body: {} })
      // Also after a problem: another tab may have made it, or a reply was lost.
      await refresh(['summaries'])
      if (error || !data) return { problem: error instanceof FunctionsFetchError ? 'offline' : 'failed' }
      return data
    },
    saveDraft: (id, proposal) => finish(
      client.rpc('save_ai_draft', { p_id: id, p_proposal: proposal }).then((r) => ({ ...r, data: { id: r.data as string } })),
      ['competitions', 'milestones', 'requirements', 'tasks', 'drafts']),
    discardDraft: (id) => finish(client.from('ai_drafts').update({ status: 'discarded' }).eq('id', id).select('id').single(), ['drafts']),
    restoreDraft: (id) => finish(client.from('ai_drafts').update({ status: 'ready' }).eq('id', id).eq('status', 'discarded').select('id').single(), ['drafts']),
    create: (type, values) => finish(client.from(table(type)).insert(values).select('id').single(),
      type === 'innovation' ? ['folders', 'innovations', 'sections'] : undefined),
    update: (type, id, values) => finish(
      client.from(table(type)).update(values).eq('id', id).select('id').single(),
      type === 'innovation' && values.name ? ['folders', 'innovations', 'entries'] : undefined,
    ),
    swap: (type, a, b) => finish(client.rpc('swap_position', { p_table: table(type), p_a: a, p_b: b }), type === 'section' ? REFRESH.sections : undefined),
    remove: (type, id) => type === 'folder'
      ? finish(client.rpc('delete_folder', { p_id: id }))
      : destroy('innovations', id, ['entries', 'tasks', 'achievements', 'sections', ...REFRESH.attachments]),
    insert: (key, values) => finish(client.from(TABLES[key]).insert(values as object).select('id').single(), REFRESH[key]),
    patch: (key, id, values) => finish(client.from(TABLES[key]).update(values as object).eq('id', id).select('id').single(), REFRESH[key]),
    discard: (key, id) => destroy(key, id, [...REFRESH[key], ...(CASCADE[key] ?? [])]),
    link: async (competitionIds, innovationIds) => {
      let created = 0
      const request = client.rpc('link_entries', { p_competition_ids: competitionIds, p_innovation_ids: innovationIds })
        .then((r) => { created = (r.data as number | null) ?? 0; return { ...r, data: null } })
      return { ...await finish(request, ['entries', 'requirements']), created }
    },
    addRequirements: (entry_id, texts) => finish(client.from(TABLES.requirements).insert(texts.map((text) => ({ entry_id, text }))), REFRESH.requirements),
    attach: (section, ids) => finish(link(section, ids), REFRESH.attachments),
    detach: (sectionId, attachmentId) => finish(
      client.from(TABLES.sectionFiles).delete().eq('section_id', sectionId).eq('attachment_id', attachmentId), REFRESH.attachments),
    upload: async (parent, sectionId, files) => {
      let added = 0
      let error = ''
      try {
        for (const file of files) {
          const id = await storeFile(client, userId, parent, file)
          added += 1
          const linked = sectionId && 'innovation_id' in parent && await link({ id: sectionId, ...parent }, [id])
          if (linked && linked.error) throw linked.error
        }
      } catch (e) {
        error = errorMessage(e as DbError)
      }
      await refresh(REFRESH.attachments)
      return { error, added }
    },
    replace: async ({ workspace, prefs, profile, files, keepSummaries }) => {
      const pathOf = (id: string) => `${userId}/${id}`
      const uploads = [...files].map(([id, file]): [string, Blob] => [pathOf(id), file])
      const added = uploads.map(([path]) => path)
      const unchanged = (e: DbError) => ({ error: e.message.includes('row-level security') ? errorMessage(e) : /fetch|network|load failed/i.test(e.message)
        ? t('Could not reach the server. Your workspace was not changed.') : t('This data could not be saved. Your workspace was not changed.') })
      let old: string[]
      try {
        old = (await fetchAll<Attachment>(client, TABLES.attachments)).flatMap((f) => f.storage_path ?? [])
        await uploadFiles(client, uploads)
      } catch (e) {
        await purgeFiles(client, added)
        return unchanged(e as DbError)
      }
      const rows = { ...workspace, attachments: workspace.attachments.map((f) => ({ ...f, storage_path: f.kind === 'file' ? pathOf(f.id) : null })) }
      const { error } = await client.rpc('replace_workspace', { p_data: {
        ...Object.fromEntries((Object.keys(TABLES) as Key[]).map((key) => [TABLES[key], rows[key]])), profile: { ...profile, prefs },
      } })
      if (error) {
        // The change may have been made even though the reply was lost. An empty workspace has no row to look for.
        const key = (Object.keys(TABLES) as Key[]).find((k) => k !== 'sectionFiles' && workspace[k].length)
        const probe = key ? await client.from(TABLES[key]).select('id').eq('id', (workspace[key][0] as { id: string }).id) : { data: [], error: null }
        // Unknown outcome: the uploads stay queued, and a later visit removes them only if unused.
        if (probe.error) return { error: t('The connection was lost. Reload the page to see whether your workspace was replaced.') }
        if (!probe.data.length) {
          await purgeFiles(client, added)
          return unchanged(error)
        }
      }
      await keepFiles(client, added)
      if (!keepSummaries) await client.from('weekly_summaries').delete().eq('owner_id', userId)
      void purgeFiles(client, old)
      await refresh([...Object.keys(TABLES) as Key[], 'profile', 'summaries'])
      return { error: '' }
    },
  }
}
