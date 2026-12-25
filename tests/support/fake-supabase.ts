// Test-only stand-in for the Supabase endpoints the app calls. Requests run on PGlite with the real migrations and
// row level security, so browser tests cover the actual schema. Any email signs in with TEST_PASSWORD.
import type { PGlite, Transaction } from '@electric-sql/pglite'
import { createServer } from 'node:http'
import { handle } from '../../supabase/functions/_shared/handler.ts'
import { handleTelegram } from '../../supabase/functions/_shared/telegram.ts'
import { handleWeekly } from '../../supabase/functions/_shared/weekly.ts'
import { fakeGroq } from './fake-groq.ts'
import { asUser, createDb, createUser } from './db.ts'
import { fixtureFiles, fixturePrefs, fixtureProfile, fixtureWorkspace as ws } from './fixture.ts'
import { FAKE_PORT, FAKE_REMINDER_SECRET, fixtureId, TEST_PASSWORD } from './test-ids.ts'

const ident = (name: string) => {
  if (!/^[a-z_]+$/.test(name)) throw Object.assign(new Error(`Bad identifier ${name}`), { code: '22023' })
  return name
}
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

function session(id: string, email: string) {
  const expires_at = Math.floor(Date.now() / 1000) + 3600
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp: expires_at, role: 'authenticated' })}.fake`,
    refresh_token: 'fake', token_type: 'bearer', expires_in: 3600, expires_at,
    user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' },
  }
}

async function insert(tx: Transaction, table: string, rows: Record<string, unknown>[], suffix = '') {
  const keys = Object.keys(rows[0]!).map(ident)
  const params: unknown[] = []
  const values = rows.map((r) => `(${keys.map((k) => `$${params.push(r[k])}`)})`)
  return (await tx.query<Record<string, unknown>>(`insert into ${ident(table)} (${keys}) values ${values} ${suffix} returning *`, params)).rows
}

const stored = new Map<string, { bytes: Buffer; type: string }>()
const addObject = (tx: Transaction, path: string, size: number) => tx.query(`insert into storage.objects (bucket_id, name, metadata) values ('attachments', $1, jsonb_build_object('size', $2::bigint))`, [path, size])
const objectNames = async (tx: Transaction) => (await tx.query<{ name: string }>('select name from storage.objects')).rows.map((r) => r.name)

/** Replaces the user's data with the prototype seed. */
async function seed(db: PGlite, email: string, plan: string) {
  const user = await createUser(db, email)
  await db.query('delete from memberships where owner_id = $1', [user])
  await db.query('delete from purchases where owner_id = $1', [user])
  if (plan !== 'free') await asUser(db, user, (tx) => tx.query('select buy_demo($1)', [plan]))
  const ids = <T extends object>(row: T) => Object.fromEntries(Object.entries(row).map(([k, v]) =>
    [k, (k === 'id' || k.endsWith('_id')) && v ? fixtureId(email, v as string) : v]))
  await asUser(db, user, async (tx) => {
    for (const t of ['achievements', 'tasks', 'competitions', 'innovations', 'folders', 'profiles']) await tx.exec(`delete from ${t}`)
    await insert(tx, 'profiles', [{ ...fixtureProfile, prefs: JSON.stringify({
      ...fixturePrefs, expanded: [fixtureId(email, 'f1'), fixtureId(email, 'p1'), `${fixtureId(email, 'p1')}-competitions`] }) }])
    await insert(tx, 'folders', ws.folders.map(ids))
    await insert(tx, 'innovations', ws.innovations.map(ids))
    await insert(tx, 'competitions', ws.competitions.map(ids))
    await insert(tx, 'competition_entries', ws.entries.map(ids))
    await insert(tx, 'requirements', ws.requirements.map(ids))
    await insert(tx, 'milestones', ws.milestones.map(ids))
    await insert(tx, 'tasks', ws.tasks.map(ids))
    await insert(tx, 'subtasks', ws.subtasks.map(ids))
    await insert(tx, 'achievements', ws.achievements.map(ids))
    await tx.query('delete from innovation_sections where innovation_id = $1', [fixtureId(email, 'p5')])
    await insert(tx, 'innovation_sections', ws.sections.map(ids))
    await insert(tx, 'attachments', ws.attachments.map(ids).map((f) => ({ ...f, storage_path: f.storage_path && `${user}/${f.id}` })))
    await insert(tx, 'section_attachments', ws.sectionFiles.map(ids))
    await tx.exec('delete from storage.objects; delete from storage_deletions')
    for (const { id, mime_type } of ws.attachments) {
      if (!mime_type) continue
      const path = `${user}/${fixtureId(email, id)}`
      stored.set(path, { bytes: fixtureFiles[id]!, type: mime_type })
      await addObject(tx, path, fixtureFiles[id]!.length)
    }
  })
}

/** The Storage endpoints the app uses. Row level security on storage.objects decides what a user can reach. */
async function storage(tx: Transaction, method: string, path: string, body: Buffer, contentType = '') {
  const json = () => JSON.parse(body.toString()) as { paths?: string[]; prefixes?: string[] }
  const visible = await objectNames(tx)
  const signed = (name: string) => `/object/sign/attachments/${name}?token=fake`
  const name = path.split('/').slice(-2).join('/')
  if (method === 'DELETE') {
    const gone = json().prefixes!.filter((p) => visible.includes(p))
    await tx.query('delete from storage.objects where name = any($1)', [gone])
    gone.forEach((p) => stored.delete(p))
    return gone.map((p) => ({ name: p }))
  }
  if (path === 'object/sign/attachments') return json().paths!.map((p) => ({ path: p, error: null, signedURL: visible.includes(p) ? signed(p) : null }))
  if (method === 'POST' && !path.startsWith('object/sign/')) {
    const form = await new Response(new Uint8Array(body), { headers: { 'content-type': contentType } }).formData()
    const file = form.get('') as File
    await addObject(tx, name, file.size)
    stored.set(name, { bytes: Buffer.from(await file.arrayBuffer()), type: file.type })
    return { Id: name, Key: `attachments/${name}` }
  }
  if (!visible.includes(name)) throw new Error('Object not found')
  return method === 'POST' ? { signedURL: signed(name) } : stored.get(name)!
}

async function rest(tx: Transaction, method: string, path: string, url: URL, body: unknown, prefer: string) {
  if (path.startsWith('rpc/')) {
    const args = Object.entries(body as object)
    const { rows } = await tx.query<{ r: unknown }>(
      `select ${ident(path.slice(4))}(${args.map(([k], i) => `${ident(k)} => $${i + 1}`)}) as r`, args.map(([, v]) => v))
    // The tests share one server: a scheduled run only sees accounts with Telegram, so it cannot reach into other tests.
    if (path === 'rpc/weekly_targets' && !(body as { p_owner: string | null }).p_owner) return { rows: (rows[0]!.r as { chat: number | null }[]).filter((x) => x.chat) }
    return { rows: rows[0]!.r }
  }
  const table = ident(path)
  const params: unknown[] = []
  const filters = [...url.searchParams].flatMap(([k, v]) =>
    v.startsWith('eq.') ? `${ident(k)} = $${params.push(v.slice(3))}`
      : v.startsWith('in.(') ? `${ident(k)}::text = any($${params.push(v.slice(4, -1).split(','))})` : [])
  const where = filters.length ? `where ${filters.join(' and ')}` : ''
  if (method === 'POST') return { rows: await insert(tx, table, [body].flat() as never, prefer.includes('ignore-duplicates') ? 'on conflict do nothing' : '') }
  if (method === 'DELETE') return { rows: (await tx.query(`delete from ${table} ${where} returning *`, params)).rows }
  if (method === 'PATCH') {
    const set = Object.entries(body as object).map(([k, v]) => `${ident(k)} = $${params.push(v)}`)
    return { rows: (await tx.query(`update ${table} set ${set} ${where} returning *`, params)).rows }
  }
  const total = (await tx.query<{ n: number }>(`select count(*)::int n from ${table} ${where}`, params)).rows[0]!.n
  const order = url.searchParams.get('order')?.split(',').map((o) => `${ident(o.split('.')[0]!)}${o.includes('.desc') ? ' desc' : ''}`)
  const offset = Number(url.searchParams.get('offset') ?? 0)
  // Capped well below the client's page size, to exercise paging.
  const { rows } = await tx.query(`select * from ${table} ${where} ${order ? `order by ${order}` : ''} limit 4 offset ${offset}`, params)
  return { rows, range: `${rows.length ? `${offset}-${offset + rows.length - 1}` : '*'}/${total}` }
}

const db = await createDb()
// The tests share one database, so together they pass the daily limit of all accounts.
await db.query('update demo_limits set ai_total = 1000000, bytes_total = 1000000000000')
const SECRET_KEY = 'fake-secret-key'
await db.query(`insert into vault.decrypted_secrets values ('reminder_secret', $1)`, [FAKE_REMINDER_SECRET])
/** What the bot sent, oldest first, as it looks after edits. */
const telegram: { message_id: number; chat_id: number; text: string; reply_markup?: { inline_keyboard: { text: string; callback_data: string }[][] } }[] = []
const alerts: { callback_query_id: string; text?: string }[] = []
let webhook: { secret_token: string } | undefined
createServer(async (req, res) => {
  const send = (status: number, data?: unknown, headers = {}) => {
    res.writeHead(status, {
      'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization',
      'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range', ...headers,
    })
    res.end(data === undefined ? undefined : JSON.stringify(data))
  }
  if (req.method === 'OPTIONS' || req.url === '/') return send(200)
  try {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(chunk as Buffer)
    const raw = Buffer.concat(chunks)
    const url = new URL(req.url!, 'http://localhost')
    const sendFile = ({ bytes, type }: { bytes: Buffer; type: string }) => {
      const name = url.searchParams.get('download')
      res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*', ...(name && { 'content-disposition': `attachment; filename="${name}"` }) })
      res.end(bytes)
    }
    if (req.method === 'GET' && url.pathname.startsWith('/storage/v1/object/sign/')) {
      const file = stored.get(url.pathname.split('/').slice(-2).join('/'))
      return file ? sendFile(file) : send(400, { message: 'Object not found' })
    }
    const isStorage = url.pathname.startsWith('/storage/v1/')
    const body = raw.length && !isStorage ? JSON.parse(raw.toString()) : undefined
    if (url.pathname === '/groq') { const { status, data } = fakeGroq(body); return send(status, data) }
    if (url.pathname.startsWith('/telegram/botfake/')) {
      const method = url.pathname.split('/').at(-1)
      if (method === 'setWebhook') webhook = body
      if (method === 'sendMessage') {
        // Chats below zero have blocked the bot.
        if (body.chat_id < 0) return send(403, { ok: false })
        telegram.push({ ...body, message_id: 1_000_000 + telegram.length })
        return send(200, { ok: true, result: telegram.at(-1) })
      }
      if (method === 'answerCallbackQuery') alerts.push(body)
      if (method?.startsWith('editMessage')) Object.assign(telegram.find((m) => m.message_id === body.message_id)!, { reply_markup: undefined }, body)
      if (method === 'getFile') return body.file_id === 'broken' ? send(400, { ok: false }) : send(200, { ok: true, result: { file_path: 'photos/1.jpg' } })
      return send(200, { ok: true, result: { username: 'invoult_test_bot' } })
    }
    if (url.pathname === '/telegram/file/botfake/photos/1.jpg') return sendFile({ bytes: Buffer.from([255, 216, 255]), type: 'image/jpeg' })
    if (url.pathname === '/test/telegram/messages') return send(200, telegram.filter((m) => String(m.chat_id) === url.searchParams.get('chat')))
    if (url.pathname === '/test/telegram/alert') return send(200, alerts.findLast((a) => a.callback_query_id === url.searchParams.get('id')) ?? {})
    if (url.pathname === '/test/telegram') return send(200, telegram.filter((m) => String(m.chat_id) === url.searchParams.get('chat')).map((m) => m.text))
    if (url.pathname === '/test/telegram/send') {
      const self = `http://127.0.0.1:${FAKE_PORT}`
      const answer = await fetch(`${self}/functions/v1/telegram`, { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': webhook?.secret_token ?? '' }, body: raw.toString() })
      return send(answer.status)
    }
    if (url.pathname === '/functions/v1/telegram' || url.pathname === '/functions/v1/weekly') {
      const run = url.pathname.endsWith('weekly') ? handleWeekly : handleTelegram
      const self = `http://127.0.0.1:${FAKE_PORT}`
      const headers = Object.fromEntries(Object.entries(req.headers).flatMap(([k, v]) => (/^(authorization|apikey|content-type|x-telegram-bot-api-secret-token|x-reminder-secret)$/.test(k) ? [[k, String(v)]] : [])))
      const answer = await run(new Request(self + req.url, { method: req.method, headers, body: raw.toString() }), { supabaseUrl: self, secretKey: SECRET_KEY, botToken: 'fake', telegramUrl: `${self}/telegram`, apiKey: 'fake', model: 'fake-model', aiUrl: `${self}/groq` })
      return send(answer.status, await answer.json())
    }
    if (url.pathname === '/functions/v1/assistant') {
      const self = `http://127.0.0.1:${FAKE_PORT}`
      const headers = Object.fromEntries(['authorization', 'apikey', 'content-type'].flatMap((h) => (req.headers[h] ? [[h, String(req.headers[h])]] : [])))
      const answer = await handle(new Request(self + req.url, { method: req.method, headers, body: raw.toString() }), { supabaseUrl: self, secretKey: SECRET_KEY, apiKey: 'fake', model: 'fake-model', aiUrl: `${self}/groq` })
      return send(answer.status, await answer.json())
    }
    if (url.pathname === '/test/seed') { await seed(db, body.email, body.plan); return send(204) }
    if (url.pathname === '/test/admin') { await db.query('insert into admins values ($1) on conflict do nothing', [await createUser(db, body.email)]); return send(204) }
    if (url.pathname === '/test/storage') {
      const id = await createUser(db, body.email)
      return send(200, await asUser(db, id, async (tx) => {
        if (body.queue) await tx.query(`insert into storage_deletions (storage_path, created_at) values ($1, now() - interval '2 hours') on conflict (storage_path) do update set created_at = excluded.created_at`, [`${id}/${body.queue}`])
        return {
          files: (await objectNames(tx)).map((n) => n.split('/')[1]).sort(),
          queue: (await tx.query<{ p: string }>('select storage_path p from storage_deletions')).rows.map((r) => r.p.split('/')[1]),
        }
      }))
    }
    if (url.pathname === '/auth/v1/token') {
      if (body.password !== TEST_PASSWORD) return send(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return send(200, session(await createUser(db, body.email), body.email))
    }
    // Like a project without email confirmation.
    if (url.pathname === '/auth/v1/signup') return send(200, session(await createUser(db, body.email), body.email))
    if (url.pathname === '/auth/v1/logout') return send(204)
    // As strict as the real server, which refuses a header that holds the token twice.
    const token = /^Bearer [^\s,]+$/.test(req.headers.authorization ?? '') ? req.headers.authorization!.split('.')[1] : undefined
    const user = token ? (JSON.parse(Buffer.from(token, 'base64url').toString()) as { sub: string }).sub : null
    if (url.pathname === '/auth/v1/user') return user ? send(200, { id: user, aud: 'authenticated' }) : send(401, { code: 'bad_jwt', msg: 'invalid JWT' })
    if (isStorage) {
      const result = await asUser(db, user, (tx) => storage(tx, req.method!, url.pathname.replace('/storage/v1/', ''), raw, req.headers['content-type']))
      return 'bytes' in result ? sendFile(result) : send(200, result)
    }
    const { rows, range } = await asUser(db, user, (tx) =>
      rest(tx, req.method!, url.pathname.replace('/rest/v1/', ''), url, body, String(req.headers.prefer ?? '')), req.headers.apikey === SECRET_KEY ? 'service_role' : undefined)
    if (!req.headers.accept?.includes('vnd.pgrst.object')) return send(200, rows, range ? { 'content-range': range } : {})
    const list = rows as unknown[]
    return list.length === 1 ? send(200, list[0]) : send(406, { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object', details: `The result contains ${list.length} rows` })
  } catch (e) {
    const { code, message } = e as { code?: string; message: string }
    send(400, { code, message })
  }
}).listen(FAKE_PORT, '127.0.0.1')
