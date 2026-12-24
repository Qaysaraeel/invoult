// Proves on a real Supabase project that one user cannot reach another user's rows or files.
// Run with `npm run test:remote`; needs the two test users in .env.local. Removes everything it creates.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const env = (name: string) => {
  const value = process.env[name]
  if (!value) { console.error(`Missing ${name} in .env.local`); process.exit(1) }
  return value
}
const url = env('VITE_SUPABASE_URL')
const key = env('VITE_SUPABASE_PUBLISHABLE_KEY')
// A secret key bypasses row level security, so the result would mean nothing.
if (!key.startsWith('sb_publishable_')) { console.error('VITE_SUPABASE_PUBLISHABLE_KEY must start with sb_publishable_'); process.exit(1) }

const connect = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const signIn = async (user: 'A' | 'B') => {
  const client = connect()
  const { data, error } = await client.auth.signInWithPassword({ email: env(`TEST_USER_${user}_EMAIL`), password: env(`TEST_USER_${user}_PASSWORD`) })
  if (error) { console.error(`Test user ${user} cannot sign in: ${error.message}`); process.exit(1) }
  return { client, id: data.user.id }
}

let failed = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failed += 1
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ` (${JSON.stringify(detail)})`}`)
}

const a = await signIn('A')
const b = await signIn('B')
if (a.id === b.id) { console.error('The two test users must be different accounts.'); process.exit(1) }
const anon = connect()

const tag = `isolation-${crypto.randomUUID()}`
const created: { table: string; match: Record<string, string> }[] = []
const add = async (table: string, values: Record<string, unknown>, keys = ['id']) => {
  const { data, error } = await a.client.from(table).insert(values).select().single()
  if (error) throw new Error(`Cannot create a row in ${table}: ${error.message}`)
  created.push({ table, match: Object.fromEntries(keys.map((k) => [k, data[k]])) })
  return data.id as string
}
const visible = async (client: SupabaseClient, table: string, match: Record<string, string>) =>
  (await client.from(table).select('*').match(match)).data?.length ?? 0

const file = crypto.randomUUID()
const path = `${a.id}/${file}`
const bucket = (client: SupabaseClient) => client.storage.from('attachments')
try {
  const folder = await add('folders', { name: tag })
  const innovation = await add('innovations', { name: tag, folder_id: folder })
  const competition = await add('competitions', { name: tag })
  await add('competition_entries', { competition_id: competition, innovation_id: innovation })
  const task = await add('tasks', { name: tag })
  await add('subtasks', { task_id: task, text: tag })
  await add('requirements', { competition_id: competition, text: tag })
  await add('milestones', { competition_id: competition, name: tag, milestone_date: '2027-01-01' })
  await add('achievements', { name: tag })
  const section = await add('innovation_sections', { innovation_id: innovation, type: 'files', title: tag })
  await add('attachments', { id: file, kind: 'file', name: 'a.txt', size_bytes: 1, storage_path: path, innovation_id: innovation })
  await add('section_attachments', { innovation_id: innovation, section_id: section, attachment_id: file }, ['section_id', 'attachment_id'])
  await add('storage_deletions', { storage_path: `${a.id}/${tag}` }, ['storage_path'])
  // The app may already have made this user's profile; it is left in place.
  await a.client.from('profiles').upsert({ display_name: 'Test' }, { onConflict: 'user_id', ignoreDuplicates: true })

  for (const { table, match } of [...created, { table: 'profiles', match: { user_id: a.id } }]) {
    const owner = table === 'profiles' ? 'user_id' : 'owner_id'
    const before = await visible(a.client, table, match)
    const read = await visible(b.client, table, match)
    const update = await b.client.from(table).update({ [owner]: b.id }).match(match).select()
    const remove = await b.client.from(table).delete().match(match).select()
    const open = await anon.from(table).select('*').match(match)
    const after = await visible(a.client, table, match)
    check(`${table}: other user and visitor are kept out`,
      before === 1 && read === 0 && !update.data?.length && !remove.data?.length && open.error?.code === '42501' && after === 1,
      { before, read, updated: update.data?.length, deleted: remove.data?.length, visitor: open.error?.code ?? 'allowed', after })
  }

  const forged = await b.client.from('folders').insert({ name: tag, owner_id: a.id }).select()
  check('B cannot create a row owned by A', forged.error?.code === '42501', forged.error?.code)
  const linked = await b.client.from('folders').insert({ name: `${tag}-b`, parent_id: folder }).select()
  if (linked.data?.length) await b.client.from('folders').delete().match({ id: linked.data[0].id })
  check("B cannot use A's folder as a parent", linked.error?.code === '23503', linked.error?.code)

  const child = await add('folders', { name: tag, parent_id: folder })
  const cycle = await a.client.from('folders').update({ parent_id: child }).match({ id: folder }).select()
  check('a folder cycle is refused', cycle.error?.code === '23514', cycle.error?.code)
  const duplicate = await a.client.from('folders').insert({ name: tag.toUpperCase() }).select()
  if (duplicate.data?.length) await a.client.from('folders').delete().match({ id: duplicate.data[0].id })
  check('a duplicate folder name is refused', duplicate.error?.code === '23505', duplicate.error?.code)

  // The test users must not be admins.
  for (const table of ['admins', 'admin_log']) {
    const read = await a.client.from(table).select('*').limit(1)
    check(`${table}: a user cannot read it`, read.error?.code === '42501', read.error?.code ?? 'allowed')
  }
  for (const [name, args] of [['admin_overview', {}], ['admin_accounts', { p_search: '', p_offset: 0 }], ['admin_account', { p_account: b.id }], ['admin_attention', {}], ['admin_history', {}], ['admin_admins', {}],
    ['admin_change_account', { p_account: a.id, p_plan: 'ambis', p_extra: 0, p_reason: tag }]] as const) {
    const user = await a.client.rpc(name, args), visitor = await anon.rpc(name, args)
    check(`${name}: only for admins`, user.error?.code === '42501' && visitor.error?.code === '42501', { user: user.error?.code ?? 'allowed', visitor: visitor.error?.code ?? 'allowed' })
  }

  const upload = await bucket(a.client).upload(path, new Blob(['x']))
  check('A can upload and read a file', !upload.error && !(await bucket(a.client).download(path)).error, upload.error?.message)
  check("B cannot read A's file", Boolean((await bucket(b.client).download(path)).error))
  check("B cannot list A's files", !(await bucket(b.client).list(a.id)).data?.length)
  check("B cannot get a link to A's file", Boolean((await bucket(b.client).createSignedUrl(path, 60)).error))
  check("B cannot overwrite A's file", Boolean((await bucket(b.client).upload(path, new Blob(['y']), { upsert: true })).error))
  check("B cannot upload into A's folder", Boolean((await bucket(b.client).upload(`${a.id}/${tag}`, new Blob(['y']))).error))
  await bucket(b.client).remove([path])
  const kept = await bucket(a.client).download(path)
  check("B cannot delete or change A's file", !kept.error && (await kept.data.text()) === 'x')
  check('the file has no public address', !(await fetch(bucket(a.client).getPublicUrl(path).data.publicUrl)).ok)
} catch (e) {
  check('the test ran to the end', false, (e as Error).message)
} finally {
  await bucket(a.client).remove([path, `${a.id}/${tag}`])
  // Newest first, so a child folder goes before its parent. Deleting the attachment queues its file, hence the last line.
  for (const { table, match } of created.reverse()) await a.client.from(table).delete().match(match)
  await a.client.from('storage_deletions').delete().match({ storage_path: path })
  let left = (await bucket(a.client).list(a.id, { search: file })).data?.length ?? 0
  for (const { table, match } of created) left += await visible(a.client, table, match)
  check('test data is removed', left === 0, { left })
}
console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed')
process.exitCode = failed ? 1 : 0
