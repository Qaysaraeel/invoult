import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAll } from './repository'
import type { Attachment } from './types'

export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const SIGNED_URL_SECONDS = 3600
const SWEEP_AFTER_MS = 60 * 60 * 1000
/** Keeps the paths of one request within a safe URL length. */
const BATCH = 50

const IMAGE = /^image\/(png|jpeg|webp|gif|bmp|avif)$/i
export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif'
export const isImageType = (type: string) => IMAGE.test(type)
export const isImage = (file: Attachment) => file.kind === 'file' && isImageType(file.mime_type ?? '')

const bucket = (client: SupabaseClient) => client.storage.from('attachments')
const dequeue = (client: SupabaseClient, paths: string[]) => client.from('storage_deletions').delete().in('storage_path', paths)

/** Deletes stored files whose metadata is already gone. Whatever fails stays queued in `storage_deletions`. */
export async function purgeFiles(client: SupabaseClient, paths: string[]) {
  for (let i = 0; i < paths.length; i += BATCH) {
    const batch = paths.slice(i, i + BATCH)
    const { error } = await bucket(client).remove(batch)
    if (!error) await dequeue(client, batch)
  }
}

/** Finishes deletions and uploads that an earlier visit left behind. */
export async function sweepDeletions(client: SupabaseClient) {
  const queue = await fetchAll<{ storage_path: string; created_at: string }>(client, 'storage_deletions', ['storage_path'])
  // A recent row may belong to an upload still running in another tab.
  const paths = queue.filter((q) => Date.parse(q.created_at) < Date.now() - SWEEP_AFTER_MS).map((q) => q.storage_path)
  for (let i = 0; i < paths.length; i += BATCH) {
    const batch = paths.slice(i, i + BATCH)
    const { data, error } = await client.from('attachments').select('storage_path').in('storage_path', batch)
    if (error) return
    const live = new Set(data.map((x) => x.storage_path as string))
    if (live.size) await dequeue(client, [...live])
    await purgeFiles(client, batch.filter((p) => !live.has(p)))
  }
}

/** The record a file belongs to. */
export type AttachmentParent = { innovation_id: string } | { competition_id: string } | { entry_id: string }

/** Uploads files for metadata that is saved next. They stay queued for deletion until `keepFiles` is called. */
export async function uploadFiles(client: SupabaseClient, files: [path: string, file: Blob][]) {
  for (let i = 0; i < files.length; i += BATCH) {
    const { error } = await client.from('storage_deletions')
      .upsert(files.slice(i, i + BATCH).map(([storage_path]) => ({ storage_path })), { onConflict: 'storage_path', ignoreDuplicates: true })
    if (error) throw error
  }
  await inParallel(files, async ([path, file]) => {
    const { error } = await bucket(client).upload(path, file, { contentType: file.type, upsert: true })
    if (error) throw error
  })
}
export async function keepFiles(client: SupabaseClient, paths: string[]) {
  for (let i = 0; i < paths.length; i += BATCH) await dequeue(client, paths.slice(i, i + BATCH))
}

/** Runs a few at a time. After a failure it waits for the ones still running, so nothing finishes behind the caller's back. */
export async function inParallel<T>(items: T[], run: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += 5) {
    const failed = (await Promise.allSettled(items.slice(i, i + 5).map(run))).find((r) => r.status === 'rejected')
    if (failed) throw failed.reason
  }
}

/** Stores one file and its metadata, or neither. Throws when it could not be saved. */
export async function storeFile(client: SupabaseClient, userId: string, parent: AttachmentParent, file: File) {
  const id = crypto.randomUUID()
  const path = `${userId}/${id}`
  const type = file.type || 'application/octet-stream'
  // Queued for deletion first, so a file left by a closed tab is always found again.
  const queued = await client.from('storage_deletions').insert({ storage_path: path })
  if (queued.error) throw queued.error
  const upload = await bucket(client).upload(path, new Blob([file], { type }), { contentType: type })
  if (upload.error) {
    await purgeFiles(client, [path])
    throw upload.error
  }
  const saved = await client.from('attachments').insert({
    id, kind: 'file', name: (file.name || 'Attachment').slice(0, 160), mime_type: type, size_bytes: file.size, storage_path: path, ...parent,
  })
  if (saved.error) {
    // The row may exist even though the reply was lost. Only delete the file once it is known to be unused.
    const { data, error } = await client.from('attachments').select('id').eq('id', id)
    if (!error && !data.length) await purgeFiles(client, [path])
    if (!data?.length) throw saved.error
  }
  await dequeue(client, [path])
  return id
}

export async function signedUrls(client: SupabaseClient, paths: string[]) {
  const { data, error } = await bucket(client).createSignedUrls(paths, SIGNED_URL_SECONDS)
  if (error) throw error
  return Object.fromEntries(data.map((x) => [x.path, x.signedUrl]))
}

export async function downloadUrl(client: SupabaseClient, file: Attachment) {
  const { data, error } = await bucket(client).createSignedUrl(file.storage_path!, SIGNED_URL_SECONDS, { download: file.name })
  if (error) throw error
  return data.signedUrl
}

export async function readFile(client: SupabaseClient, file: Attachment) {
  const { data, error } = await bucket(client).download(file.storage_path!)
  if (error) throw error
  return data
}
