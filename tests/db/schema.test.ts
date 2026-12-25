// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDb, createUser } from '../support/db'

let db: PGlite
let alice: string
let bob: string
let n = 0
type Row = Record<string, unknown>

// One database for all tests, so its own test lowers the daily limit of all accounts.
beforeAll(async () => { db = await createDb(); await db.query('update demo_limits set ai_total = 100000') })
beforeEach(async () => {
  n += 1
  alice = await createUser(db, `alice${n}@example.test`)
  bob = await createUser(db, `bob${n}@example.test`)
})

const sql = <T = Row>(user: string | null, query: string, params: unknown[] = []) =>
  asUser(db, user, async (tx) => (await tx.query<T>(query, params)).rows)
const insert = async (user: string, table: string, values: Row) => {
  const keys = Object.keys(values)
  const rows = await sql<{ id: string }>(user,
    `insert into ${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(values))
  return rows[0]!.id
}
const one = async (user: string, query: string, params: unknown[] = []) => (await sql(user, query, params))[0]

const turn = async (user: string, chat: string | null, text = 'Q', drafts: string[] = []) =>
  (await one(user, 'select add_chat_turn($1, $2, $3, false, $4, $5) r', [chat, text, text, `Answer to ${text}`, drafts]))!.r as { chat: string; message: number }

/** One row in every table, all owned by `user`. */
async function fill(user: string) {
  const folder = await insert(user, 'folders', { name: 'F' })
  const innovation = await insert(user, 'innovations', { name: 'I', folder_id: folder })
  const competition = await insert(user, 'competitions', { name: 'C' })
  const entry = await insert(user, 'competition_entries', { competition_id: competition, innovation_id: innovation })
  const task = await insert(user, 'tasks', { name: 'T', innovation_id: innovation })
  const attachment = crypto.randomUUID()
  await insert(user, 'attachments', { id: attachment, kind: 'file', name: 'a.txt', size_bytes: 1, storage_path: `${user}/${attachment}`, innovation_id: innovation })
  const section = await insert(user, 'innovation_sections', { innovation_id: innovation, type: 'files', title: 'Docs' })
  await insert(user, 'section_attachments', { innovation_id: innovation, section_id: section, attachment_id: attachment })
  await insert(user, 'requirements', { competition_id: competition, text: 'R' })
  await insert(user, 'milestones', { competition_id: competition, name: 'M', milestone_date: '2027-01-01' })
  await insert(user, 'subtasks', { task_id: task, text: 'S' })
  await insert(user, 'achievements', { name: 'A' })
  await insert(user, 'profiles', { display_name: 'P' })
  await insert(user, 'storage_deletions', { storage_path: `${user}/old` })
  await insert(user, 'ai_drafts', { proposal: { kind: 'task', name: 'D' } })
  await sql(user, `select buy_demo('ambis')`)
  await sql(user, 'select start_ai_request()')
  await turn(user, null)
  await sql(user, 'select create_telegram_code()')
  await db.query('insert into reminder_log values ($1, current_date)', [user])
  await insert(user, 'telegram_messages', { chat_id: 1, message_id: 1 })
  await db.query(`insert into weekly_summaries (owner_id, week, text) values ($1, '2026-12-21', 'W')`, [user])
  return { folder, innovation, competition, entry, task, section, attachment }
}

describe('isolation between owners', () => {
  it('hides and protects every table', async () => {
    await fill(alice)
    const tables = (await db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`)).rows
    expect(tables).toHaveLength(28)
    for (const { tablename: t } of tables) {
      if (t === 'plans') {
        await expect(sql(alice, 'update plans set price = 0')).rejects.toThrow(/permission denied/)
        await expect(sql(null, 'update plans set price = 0')).rejects.toThrow(/permission denied/)
        continue
      }
      if (t === 'admins' || t === 'admin_log' || t === 'demo_limits') {
        for (const user of [alice, null]) for (const query of [`select 1 from ${t}`, `delete from ${t}`]) await expect(sql(user, query), t).rejects.toThrow(/permission denied/)
        await expect(sql(alice, 'insert into admins values ($1)', [alice])).rejects.toThrow(/permission denied/)
        continue
      }
      const owner = t === 'profiles' ? 'user_id' : 'owner_id'
      expect(await sql(alice, `select 1 from ${t}`), t).not.toHaveLength(0)
      expect(await sql(bob, `select 1 from ${t}`), t).toHaveLength(0)
      if (t === 'ai_usage' || t === 'memberships' || t === 'purchases') {
        // Read only, so nobody can reset their own limit or give themselves credits.
        await expect(sql(alice, `update ${t} set owner_id = owner_id`)).rejects.toThrow(/permission denied/)
        await expect(sql(alice, `insert into ${t} (owner_id) values ($1)`, [alice])).rejects.toThrow(/permission denied/)
        await expect(sql(alice, `delete from ${t}`)).rejects.toThrow(/permission denied/)
        await expect(sql(null, `select 1 from ${t}`)).rejects.toThrow(/permission denied/)
        continue
      }
      if (t === 'telegram_links' || t === 'reminder_log' || t === 'weekly_summaries') {
        // Nobody can point their link at a chat or a row at another account, or make up a row.
        await expect(sql(alice, `update ${t} set owner_id = $1`, [bob])).rejects.toThrow(/permission denied/)
        await expect(sql(alice, `insert into ${t} (owner_id) values ($1)`, [alice])).rejects.toThrow(/permission denied/)
        await expect(sql(null, `select 1 from ${t}`)).rejects.toThrow(/permission denied/)
        if (t !== 'reminder_log') expect(await sql(bob, `delete from ${t} returning 1`), t).toHaveLength(0)
        continue
      }
      if (t !== 'telegram_messages') expect(await sql(bob, `update ${t} set ${owner} = ${owner} returning 1`), t).toHaveLength(0)
      expect(await sql(bob, `delete from ${t} returning 1`), t).toHaveLength(0)
      await expect(sql(alice, `update ${t} set ${owner} = $1`, [bob]), t).rejects.toThrow()
      await expect(sql(null, `select 1 from ${t}`), t).rejects.toThrow(/permission denied/)
    }
  })

  it('refuses rows created for, or linked to, another owner', async () => {
    const a = await fill(alice)
    await expect(insert(bob, 'folders', { name: 'X', owner_id: alice })).rejects.toThrow(/row-level security/)
    await expect(insert(bob, 'folders', { name: 'X', parent_id: a.folder })).rejects.toThrow(/foreign key/)
    await expect(insert(bob, 'innovations', { name: 'X', folder_id: a.folder })).rejects.toThrow(/foreign key/)
    await expect(insert(bob, 'tasks', { name: 'X', entry_id: a.entry })).rejects.toThrow(/foreign key/)
    const c = await insert(bob, 'competitions', { name: 'X' })
    await expect(insert(bob, 'competition_entries', { competition_id: c, innovation_id: a.innovation })).rejects.toThrow(/foreign key/)
  })

  it('refuses function calls on another owner', async () => {
    const a = await fill(alice)
    const mine = await insert(bob, 'folders', { name: 'Mine' })
    await expect(sql(bob, 'select delete_folder($1)', [a.folder])).rejects.toThrow(/no longer exists/)
    await expect(sql(bob, `select swap_position('folders', $1, $2)`, [mine, a.folder])).rejects.toThrow(/no longer exists/)
    await expect(sql(bob, 'select link_entries(array[$1]::uuid[], array[$2]::uuid[])', [a.competition, a.innovation])).rejects.toThrow()
    await expect(sql(null, 'select delete_folder($1)', [a.folder])).rejects.toThrow(/permission denied/)
  })

  it('refuses new and replaced files when the account or the project is full', async () => {
    const MB = 1024 * 1024
    const add = (user: string, name: string, size: number) => sql(user, `insert into storage.objects (bucket_id, name, metadata) values ('attachments', $1, $2)`, [`${user}/${name}`, { size }])
    const replace = () => sql(alice, `update storage.objects set metadata = $1 where name = $2 returning 1`, [{ size: 20 * MB }, `${alice}/a`])
    await add(alice, 'a', 1)
    expect(await replace()).toHaveLength(1)
    await add(alice, 'b', 40 * MB)
    await expect(add(alice, 'c', 1)).rejects.toThrow(/row-level security/)
    await expect(replace()).rejects.toThrow(/row-level security/)
    await add(bob, 'a', 1)
    await db.query('update demo_limits set bytes_total = $1', [MB])
    await expect(add(bob, 'b', 1)).rejects.toThrow(/row-level security/)
    expect(await sql(alice, 'delete from storage.objects returning 1')).toHaveLength(2)
    await add(bob, 'b', 1)
    await db.query('delete from storage.objects')
    await db.query('update demo_limits set bytes_total = default')
  })

  it('isolates storage objects by the first path segment', async () => {
    const add = (user: string | null, path: string) => sql(user, `insert into storage.objects (bucket_id, name) values ('attachments', $1)`, [path])
    await add(alice, `${alice}/file`)
    await expect(add(bob, `${alice}/file2`)).rejects.toThrow(/row-level security/)
    await expect(add(null, `${alice}/file3`)).rejects.toThrow(/row-level security/)
    expect(await sql(bob, 'select 1 from storage.objects')).toHaveLength(0)
    expect(await sql(alice, 'select 1 from storage.objects')).toHaveLength(1)
    expect((await db.query<Row>('select public, file_size_limit from storage.buckets')).rows[0]).toEqual({ public: false, file_size_limit: 20971520 })
  })
})

describe('folders', () => {
  it('rejects cycles', async () => {
    const a = await insert(alice, 'folders', { name: 'A' })
    const b = await insert(alice, 'folders', { name: 'B', parent_id: a })
    const c = await insert(alice, 'folders', { name: 'C', parent_id: b })
    for (const parent of [a, b, c]) {
      await expect(sql(alice, 'update folders set parent_id = $1 where id = $2', [parent, a])).rejects.toThrow(/into itself/)
    }
    await sql(alice, 'update folders set parent_id = null where id = $1', [c])
  })

  it('rejects duplicate names per parent, including the root, ignoring case', async () => {
    const a = await insert(alice, 'folders', { name: 'Same' })
    await expect(insert(alice, 'folders', { name: 'sAME' })).rejects.toThrow(/folders_name_key/)
    await insert(alice, 'folders', { name: 'Same', parent_id: a })
    await insert(bob, 'folders', { name: 'Same' })
  })

  it('moves contents to the parent on delete, even when a child has the same name', async () => {
    const root = await insert(alice, 'folders', { name: 'Root' })
    const mid = await insert(alice, 'folders', { name: 'Mid', parent_id: root })
    const child = await insert(alice, 'folders', { name: 'Mid', parent_id: mid })
    const inn = await insert(alice, 'innovations', { name: 'I', folder_id: mid })
    await sql(alice, 'select delete_folder($1)', [mid])
    expect(await one(alice, 'select name, parent_id from folders where id = $1', [child])).toEqual({ name: 'Mid', parent_id: root })
    expect(await one(alice, 'select folder_id from innovations where id = $1', [inn])).toEqual({ folder_id: root })
  })

  it('changes nothing when a subfolder name conflicts', async () => {
    const mid = await insert(alice, 'folders', { name: 'Mid' })
    await insert(alice, 'folders', { name: 'Clash' })
    await insert(alice, 'folders', { name: 'clash', parent_id: mid })
    const free = await insert(alice, 'folders', { name: 'Free', parent_id: mid })
    await expect(sql(alice, 'select delete_folder($1)', [mid])).rejects.toThrow(/conflicting subfolders/)
    expect(await one(alice, 'select parent_id from folders where id = $1', [free])).toEqual({ parent_id: mid })
    expect(await one(alice, 'select name from folders where id = $1', [mid])).toEqual({ name: 'Mid' })
  })
})

describe('innovations', () => {
  it('rejects duplicate names across the workspace', async () => {
    const f = await insert(alice, 'folders', { name: 'F' })
    await insert(alice, 'innovations', { name: 'Loyalin' })
    await expect(insert(alice, 'innovations', { name: 'LOYALIN', folder_id: f })).rejects.toThrow(/innovations_name_key/)
  })

  it('puts new folders last and new innovations first, and swaps neighbours', async () => {
    const names = async (t: string) => (await sql<{ name: string }>(alice, `select name from ${t} order by position`)).map((r) => r.name).join('')
    const a = await insert(alice, 'folders', { name: 'a' })
    const b = await insert(alice, 'folders', { name: 'b' })
    for (const name of ['a', 'b']) await insert(alice, 'innovations', { name })
    expect([await names('folders'), await names('innovations')]).toEqual(['ab', 'ba'])
    await sql(alice, `select swap_position('folders', $1, $2)`, [a, b])
    expect(await names('folders')).toBe('ba')
    await expect(sql(alice, `select swap_position('profiles', $1, $2)`, [a, b])).rejects.toThrow(/Unsupported/)
  })

  it('keeps updated_at on pin and reorder, and moves it on edits and section changes', async () => {
    const id = await insert(alice, 'innovations', { name: 'I' })
    await db.exec(`alter table innovations disable trigger touch_updated_at; update innovations set updated_at = '2020-01-01' where id = '${id}'; alter table innovations enable trigger touch_updated_at`)
    const year = async () => ((await one(alice, 'select updated_at from innovations where id = $1', [id]))!.updated_at as Date).getUTCFullYear()
    await sql(alice, 'update innovations set pinned = true, position = 5 where id = $1', [id])
    expect(await year()).toBe(2020)
    await sql(alice, `update innovation_sections set payload = '{"text":"x"}' where innovation_id = $1 and builtin = 'about'`, [id])
    expect(await year()).toBeGreaterThan(2020)
  })

  it('counts attaching and detaching a file as an edit of the innovation', async () => {
    const x = await fill(alice)
    for (const change of ['delete from section_attachments', `insert into section_attachments (innovation_id, section_id, attachment_id) values ('${x.innovation}', '${x.section}', '${x.attachment}')`]) {
      // An old date, because two quick statements can share the same clock tick.
      await db.exec(`alter table innovations disable trigger touch_updated_at; update innovations set updated_at = '2020-01-01'; alter table innovations enable trigger touch_updated_at`)
      await sql(alice, change)
      expect(((await one(alice, 'select updated_at u from innovations'))!.u as Date).getUTCFullYear(), change).toBeGreaterThan(2020)
    }
  })

  it('creates the default sections once', async () => {
    const id = await insert(alice, 'innovations', { name: 'I', short_description: 'Hello' })
    const sections = () => sql(alice, 'select builtin, payload from innovation_sections where innovation_id = $1 order by position', [id])
    expect(await sections()).toEqual([{ builtin: 'about', payload: { text: 'Hello' } }, { builtin: 'quick-links', payload: { items: [] } }])
    await sql(alice, 'delete from innovation_sections where innovation_id = $1', [id])
    await sql(alice, `update innovations set name = 'J' where id = $1`, [id])
    expect(await sections()).toEqual([])
    await expect(insert(alice, 'innovation_sections', { innovation_id: id, type: 'checklist', title: 'X', payload: {} })).rejects.toThrow(/payload_check/)
  })
})

describe('delete rules', () => {
  it('innovation: keeps the entry, task and achievements, removes its files', async () => {
    const x = await fill(alice)
    await sql(alice, `update innovations set name = 'Renamed' where id = $1`, [x.innovation])
    await sql(alice, 'update achievements set innovation_id = $1', [x.innovation])
    await sql(alice, 'delete from innovations where id = $1', [x.innovation])
    expect(await one(alice, 'select innovation_id, innovation_name_snapshot s from competition_entries')).toEqual({ innovation_id: null, s: 'Renamed' })
    expect(await one(alice, 'select innovation_id from tasks')).toEqual({ innovation_id: null })
    expect(await one(alice, 'select innovation_id, context_snapshot s from achievements')).toEqual({ innovation_id: null, s: 'Renamed' })
    expect(await sql(alice, 'select 1 from attachments')).toHaveLength(0)
    expect(await sql(alice, 'select 1 from storage_deletions where storage_path = $1', [`${alice}/${x.attachment}`])).toHaveLength(1)
  })

  it('entry: removes its children and keeps the achievement as historical', async () => {
    const x = await fill(alice)
    await insert(alice, 'requirements', { entry_id: x.entry, text: 'own' })
    await insert(alice, 'tasks', { name: 'entry task', entry_id: x.entry })
    await sql(alice, 'update achievements set entry_id = $1, from_result = true', [x.entry])
    await sql(alice, 'delete from competition_entries where id = $1', [x.entry])
    expect(await sql(alice, 'select text from requirements')).toEqual([{ text: 'R' }])
    expect(await sql(alice, 'select name from tasks')).toEqual([{ name: 'T' }])
    expect(await one(alice, 'select entry_id, competition_id, context_snapshot s from achievements')).toEqual({ entry_id: null, competition_id: null, s: 'I · C' })
  })

  it('competition: keeps innovations and names both sides in entry achievements', async () => {
    const x = await fill(alice)
    await sql(alice, 'update achievements set entry_id = $1', [x.entry])
    await insert(alice, 'achievements', { name: 'General', competition_id: x.competition })
    await sql(alice, 'delete from competitions where id = $1', [x.competition])
    expect(await sql(alice, 'select context_snapshot s from achievements order by name')).toEqual([{ s: 'I · C' }, { s: 'C' }])
    expect(await sql(alice, 'select 1 from competition_entries')).toHaveLength(0)
    expect(await sql(alice, 'select 1 from innovations')).toHaveLength(1)
  })

  it('user: removes everything and still queues the files', async () => {
    const x = await fill(alice)
    await insert(alice, 'folders', { name: 'Child', parent_id: x.folder })
    await db.query('delete from auth.users where id = $1', [alice])
    expect((await db.query('select 1 from folders where owner_id = $1', [alice])).rows).toHaveLength(0)
    expect((await db.query('select 1 from storage_deletions where owner_id = $1', [alice])).rows).toHaveLength(2)
  })
})

it('links entries once and copies general requirements as independent items', async () => {
  const c = await insert(alice, 'competitions', { name: 'C' })
  const [i, j] = [await insert(alice, 'innovations', { name: 'I' }), await insert(alice, 'innovations', { name: 'J' })]
  await insert(alice, 'requirements', { competition_id: c, text: 'PDF', is_done: true })
  const link = (ids: string[]) => one(alice, 'select link_entries(array[$1]::uuid[], $2::uuid[]) n', [c, ids])
  expect(await link([i])).toEqual({ n: 1 })
  expect(await link([i, j])).toEqual({ n: 1 })
  expect(await sql(alice, 'select text, is_done from requirements where entry_id is not null')).toEqual([{ text: 'PDF', is_done: false }, { text: 'PDF', is_done: false }])
})

it('allows one recorded result per competition or entry, and one scope per achievement', async () => {
  const x = await fill(alice)
  await insert(alice, 'achievements', { name: 'A1', competition_id: x.competition, from_result: true })
  await insert(alice, 'achievements', { name: 'A2', entry_id: x.entry, from_result: true })
  await expect(insert(alice, 'achievements', { name: 'A3', entry_id: x.entry, from_result: true })).rejects.toThrow(/entry_result_key/)
  await expect(insert(alice, 'achievements', { name: 'A4', entry_id: x.entry, competition_id: x.competition })).rejects.toThrow(/check/)
})

it('rejects unsafe URLs and files stored under a foreign path', async () => {
  await expect(insert(alice, 'competitions', { name: 'C', guidebook_url: 'javascript:alert(1)' })).rejects.toThrow(/check/)
  const x = await fill(alice)
  await expect(insert(alice, 'attachments', { kind: 'file', name: 'f', size_bytes: 1, storage_path: `${bob}/x`, innovation_id: x.innovation })).rejects.toThrow(/check/)
})

it('counts a subtask change as an edit of its task', async () => {
  const task = await insert(alice, 'tasks', { name: 'T' })
  const subtask = await insert(alice, 'subtasks', { task_id: task, text: 'S' })
  await db.exec(`alter table tasks disable trigger touch_updated_at; update tasks set updated_at = '2020-01-01'; alter table tasks enable trigger touch_updated_at`)
  await sql(alice, 'update subtasks set is_done = true where id = $1', [subtask])
  expect(await one(alice, `select updated_at > '2021-01-01' as touched from tasks where id = $1`, [task])).toEqual({ touched: true })
})

describe('telegram', () => {
  const server = <T = unknown>(query: string, params: unknown[] = []) =>
    asUser(db, null, async (tx) => (await tx.query<{ r: T }>(`select ${query} r`, params)).rows[0]!.r, 'service_role')
  const code = async (user: string) => (await one(user, 'select create_telegram_code() r'))!.r as string
  const link = async (user: string, chat: number) => server('link_telegram($1, $2)', [await code(user), chat])
  type Target = { owner: string; tasks: { name: string }[]; competitions: unknown[] }
  const targets = (day: string, owner: string | null = null) => server<Target[]>('reminder_targets($1, $2)', [day, owner])

  it('links a chat once per code, and never one that belongs to another account', async () => {
    const first = await code(alice)
    const second = await code(alice)
    expect(await server('link_telegram($1, 101)', [first])).toBe('expired')
    expect(await server('link_telegram($1, 101)', [second])).toBe('linked')
    expect(await server('link_telegram($1, 102)', [second])).toBe('expired')
    // Telegram delivering the same message twice.
    expect(await server('link_telegram($1, 101)', [second])).toBe('linked')
    expect(await link(bob, 101)).toBe('taken')
    const late = await code(bob)
    await db.query(`update telegram_links set code_expires_at = now() - interval '1 second' where owner_id = $1`, [bob])
    expect(await server('link_telegram($1, 103)', [late])).toBe('expired')
    expect(await server('telegram_language(101)')).toBe('en')
    await server('unlink_telegram(101)')
    expect(await server('telegram_language(101)')).toBeNull()
  })

  it('gives the schedule each account with only its own rows, once a day, and only when wanted', async () => {
    for (const [user, name, chat] of [[alice, 'Hers', 201], [bob, 'His', 202]] as const) {
      await fill(user)
      await sql(user, 'update tasks set name = $1', [name])
      await link(user, chat)
    }
    const mine = async (day: string) => (await targets(day)).filter((x) => x.owner === alice || x.owner === bob)
    const all = await mine('2030-01-01')
    expect(all.map((x) => [x.owner, x.tasks.map((k) => k.name), x.competitions.length]).sort()).toEqual([[alice, ['Hers'], 1], [bob, ['His'], 1]].sort())
    expect((await targets('2030-01-01', bob)).map((x) => x.owner)).toEqual([bob])
    expect([await server('claim_reminder($1, $2)', [alice, '2030-01-01']), await server('claim_reminder($1, $2)', [alice, '2030-01-01'])]).toEqual([true, false])
    expect((await mine('2030-01-01')).map((x) => x.owner)).toEqual([bob])
    await server('release_reminder($1, $2)', [alice, '2030-01-01'])
    await sql(bob, 'update telegram_links set reminders = false')
    expect((await mine('2030-01-01')).map((x) => x.owner)).toEqual([alice])
  })

  it('keeps the server functions and tables away from everyone else', async () => {
    const calls = ['telegram_language(1)', `link_telegram('x', 1)`, 'unlink_telegram(1)', 'reminder_targets(current_date, null)', `claim_reminder('${bob}', current_date)`,
      `release_reminder('${bob}', current_date)`, `is_reminder_secret('x')`]
    for (const user of [alice, null]) for (const call of calls) await expect(sql(user, `select ${call}`), call).rejects.toThrow(/permission denied/)
    await expect(sql(null, 'select create_telegram_code()')).rejects.toThrow(/permission denied/)
    for (const t of ['telegram_links', 'tasks', 'profiles']) await expect(server(`(select count(*) from ${t})`), t).rejects.toThrow(/permission denied/)
  })
})

describe('plans and credits', () => {
  type Plan = { plan: string; credits: number; quota: number; extra: number; period_end: string; hidden_chats: number }
  const server = (query: string, params: unknown[] = []) => asUser(db, null, async (tx) => (await tx.query(`select ${query}`, params)).rows, 'service_role')
  const plan = async (user: string) => (await one(user, 'select my_plan() r'))!.r as Plan
  const pay = async (user: string, image = false) => (await one(user, 'select start_ai_message($1) r', [image]))!.r as Row
  const buy = (user: string, item: string) => sql(user, 'select buy_demo($1)', [item])
  const set = (user: string, change: string) => db.query(`update memberships set ${change} where owner_id = $1`, [user])

  it('takes monthly credits first, never goes below zero, and gives back what it took', async () => {
    expect(await plan(alice)).toMatchObject({ plan: 'free', credits: 30, quota: 30, extra: 0 })
    expect(await pay(alice, true)).toEqual({ owner: alice, credits: 2, extra: 0 })
    await buy(alice, 'topup')
    await set(alice, 'credits = 1')
    const charge = await pay(alice, true)
    expect(charge).toEqual({ owner: alice, credits: 1, extra: 1 })
    expect(await plan(alice)).toMatchObject({ credits: 0, extra: 49 })
    await server('refund_ai_message($1)', [charge])
    expect(await plan(alice)).toMatchObject({ credits: 1, extra: 50 })
    // A new period started before the refund.
    await set(alice, 'credits = 30')
    await server('refund_ai_message($1)', [charge])
    expect(await plan(alice)).toMatchObject({ credits: 30 })
    await set(alice, 'credits = 1, extra = 0')
    const before = await one(alice, 'select requests from ai_usage')
    expect(await pay(alice, true)).toEqual({ problem: 'credits' })
    expect(await one(alice, 'select requests from ai_usage')).toEqual(before)
    expect(await Promise.all([pay(alice), pay(alice)])).toEqual([{ owner: alice, credits: 1, extra: 0 }, { problem: 'credits' }])
    await db.query('update ai_usage set requests = 20 where owner_id = $1', [alice])
    await set(alice, 'credits = 5')
    expect(await pay(alice)).toEqual({ problem: 'limit' })
    expect(await plan(alice)).toMatchObject({ credits: 5 })
  })

  it('starts a plan at once, returns to free after 30 days, and keeps top-up credits', async () => {
    await buy(alice, 'topup')
    await buy(alice, 'student')
    expect(await plan(alice)).toMatchObject({ plan: 'student', credits: 150, extra: 50 })
    for (const item of ['student', 'free', 'other']) await expect(buy(alice, item), item).rejects.toThrow('cannot be chosen')
    await buy(alice, 'ambis')
    expect(await plan(alice)).toMatchObject({ plan: 'ambis', credits: 400, extra: 50 })
    expect(await sql(alice, 'select plan_id, price, is_demo from purchases order by created_at')).toEqual([
      { plan_id: 'topup', price: 7000, is_demo: true }, { plan_id: 'student', price: 19000, is_demo: true }, { plan_id: 'ambis', price: 49000, is_demo: true }])
    await set(alice, `period_end = now() - interval '35 days', credits = 3`)
    const after = await plan(alice)
    expect(after).toMatchObject({ plan: 'free', credits: 30, extra: 50 })
    // The second free period, counted from the day the paid one ended.
    expect(Math.round((Date.parse(after.period_end) - Date.now()) / 86_400_000)).toBe(25)
    await pay(alice)
    expect(await plan(alice)).toMatchObject({ credits: 29, period_end: after.period_end })
  })

  it('lets each plan and the top-up be chosen once per 30 days', async () => {
    for (const item of ['topup', 'student', 'ambis']) await buy(alice, item)
    for (const item of ['topup', 'student']) await expect(buy(alice, item), item).rejects.toThrow('demo_bought')
    expect(await plan(alice)).toMatchObject({ plan: 'ambis', credits: 400, extra: 50 })
    await buy(bob, 'topup')
    await db.query(`update purchases set created_at = now() - interval '31 days' where owner_id = $1`, [alice])
    await buy(alice, 'topup')
    expect(await plan(alice)).toMatchObject({ extra: 100 })
  })

  it('stops the AI for everyone at the shared daily limit, without taking credits', async () => {
    await pay(alice)
    const used = (await db.query<{ n: number }>('select sum(requests)::int n from ai_usage where day = (now() at time zone $1)::date', ['Asia/Jakarta'])).rows[0]!.n
    await db.query('update demo_limits set ai_total = $1', [used + 1])
    try {
      expect(await pay(bob)).toMatchObject({ credits: 1 })
      for (const user of [alice, bob]) expect(await pay(user)).toEqual({ problem: 'limit' })
      expect(await plan(bob)).toMatchObject({ credits: 29 })
    } finally { await db.query('update demo_limits set ai_total = 100000') }
  })

  it('hides old chats on the free plan and shows them again after an upgrade', async () => {
    await turn(alice, (await turn(alice, null, 'Old')).chat)
    await db.query(`update chats set updated_at = now() - interval '31 days' where owner_id = $1`, [alice])
    await turn(alice, null, 'New')
    const titles = async () => ((await one(alice, `select list_chats('', 0) r`))!.r as { title: string }[]).map((c) => c.title)
    expect([await titles(), (await plan(alice)).hidden_chats]).toEqual([['New'], 1])
    await buy(alice, 'student')
    expect([await titles(), (await plan(alice)).hidden_chats]).toEqual([['New', 'Old'], 0])
  })

  it('leaves accounts without the feature out of reminders and summaries', async () => {
    await insert(alice, 'profiles', { display_name: 'P', prefs: { assistant: true } })
    await db.query('insert into telegram_links (owner_id, chat_id) values ($1, 900)', [alice])
    const reached = async () => Promise.all(['reminder_targets', 'weekly_targets'].map(async (f) =>
      ((await server(`jsonb_array_length(${f}(current_date, $1)) n`, [alice]))[0] as { n: number }).n))
    const message = async (id: number) => ((await server('telegram_start(900, $1) r', [id]))[0] as { r: Row }).r
    expect(await reached()).toEqual([0, 0])
    expect(await message(1)).toEqual({ problem: 'plan' })
    await buy(alice, 'student')
    expect(await reached()).toEqual([1, 0])
    expect(await message(2)).toMatchObject({ charge: { credits: 1 } })
    await buy(alice, 'ambis')
    expect(await reached()).toEqual([1, 1])
    await set(alice, 'credits = 0')
    expect(await message(3)).toEqual({ problem: 'credits' })
  })

  it('lets nobody refund or buy for another account', async () => {
    await buy(bob, 'topup')
    for (const user of [alice, null]) await expect(sql(user, 'select refund_ai_message($1)', [{ owner: alice, credits: 0, extra: 99 }])).rejects.toThrow(/permission denied/)
    await expect(sql(alice, 'select my_membership()')).rejects.toThrow(/permission denied/)
    for (const call of ['my_plan()', 'start_ai_message(false)', `buy_demo('topup')`]) await expect(sql(null, `select ${call}`), call).rejects.toThrow(/permission denied/)
    // Asking about someone else tells nothing.
    await buy(bob, 'ambis')
    expect(await one(alice, 'select (plan_of($1)).id', [bob])).toEqual({ id: 'free' })
  })
})

describe('recording through Telegram', () => {
  type Draft = { id: string; version: string; status: string; target: string; changed: boolean; proposal: Row }
  const server = <T = unknown>(query: string, params: unknown[] = []) =>
    asUser(db, null, async (tx) => (await tx.query<{ r: T }>(`select ${query} r`, params)).rows[0]!.r, 'service_role')
  let chat = 5000
  let hers = 0
  let his = 0
  beforeEach(async () => {
    ;[hers, his] = [chat += 1, chat += 1]
    for (const [user, id] of [[alice, hers], [bob, his]] as const) {
      await insert(user, 'profiles', { display_name: 'P', prefs: { assistant: true } })
      await sql(user, `select buy_demo('student')`)
      await server('link_telegram($1, $2)', [(await one(user, 'select create_telegram_code() r'))!.r, id])
    }
  })
  const start = (id: number, message = 1) => server<Row & { context: { competitions: { name: string }[] }; history: Row[] }>('telegram_start($1, $2)', [id, message])
  const proposal = { kind: 'new_competition', name: 'ABC', deadline: '2027-02-12', milestones: [], requirements: ['Video'] }
  const finish = (id: number, drafts: object[] = [{ id: '', proposal }]) => server<Draft[]>(`telegram_finish($1, 'Q', false, 'A', $2)`, [id, JSON.stringify(drafts)])
  const press = (id: number, action: string, draft: Draft) => server<Draft | null>('telegram_press($1, $2, $3, $4)', [id, action, draft.id, draft.version])

  it('takes a message once, counts it, and only sees the account of the chat', async () => {
    await insert(alice, 'competitions', { name: 'Hers' })
    await insert(bob, 'competitions', { name: 'His' })
    expect((await start(hers)).context.competitions.map((c) => c.name)).toEqual(['Hers'])
    expect(await start(hers)).toBeNull()
    expect((await start(his)).context.competitions.map((c) => c.name)).toEqual(['His'])
    expect(await one(alice, 'select requests from ai_usage')).toEqual({ requests: 1 })
    await sql(alice, 'update profiles set prefs = $1', [{}])
    expect(await start(hers, 2)).toEqual({ problem: 'off' })
    await sql(alice, 'update profiles set prefs = $1', [{ assistant: true }])
    await db.query('update ai_usage set requests = 20 where owner_id = $1', [alice])
    expect(await start(hers, 3)).toEqual({ problem: 'limit' })
    await expect(start(1)).rejects.toThrow('unlinked')
  })

  it('works for the login role of the API, and gives nothing to the bot itself', async () => {
    // Its own database, because the session authorization stays behind in a shared one.
    const own = await createDb()
    const user = await createUser(own, 'own@example.test')
    await own.query(`insert into memberships values ($1, 'student', now() + interval '1 day', 5)`, [user])
    await own.query('insert into telegram_links (owner_id, chat_id) values ($1, 1)', [user])
    await own.query(`insert into profiles (user_id, display_name, prefs) values ($1, 'P', '{"assistant": true}')`, [user])
    await own.exec('create role authenticator noinherit; grant anon, authenticated, service_role to authenticator; set session authorization authenticator')
    const as = (query: string) => own.transaction(async (tx) => {
      await tx.exec('set local role service_role')
      return (await tx.query<{ r: unknown }>(`select ${query} r`)).rows[0]!.r
    })
    expect(await as(`telegram_start(1, 1) -> 'history'`)).toEqual([])
    // The next request on the same connection starts clean.
    expect(await as(`array[current_user::text, coalesce(current_setting('request.jwt.claim.sub', true), '')]`)).toEqual(['service_role', ''])
    await expect(as('(select count(*) from public.ai_drafts)')).rejects.toThrow(/permission denied/)
    await own.close()
  })

  it('stores drafts and one chat, and saves a draft once', async () => {
    const [draft] = await finish(hers)
    await finish(hers, [])
    expect(await sql(alice, 'select title from chats')).toEqual([{ title: 'Telegram' }])
    expect((await start(hers)).history).toEqual(['Q', 'A', 'Q', 'A'].map((text, i) => ({ role: i % 2 ? 'assistant' : 'user', text })))
    // Another account cannot press the button, even with the right id.
    expect(await press(his, 'save', draft!)).toBeNull()
    expect(await sql(alice, 'select 1 from competitions')).toHaveLength(0)
    expect(await press(hers, 'save', draft!)).toMatchObject({ status: 'saved', changed: false })
    expect(await press(hers, 'save', draft!)).toMatchObject({ status: 'saved' })
    expect(await press(hers, 'drop', draft!)).toMatchObject({ status: 'saved' })
    expect(await sql(alice, 'select name from competitions')).toEqual([{ name: 'ABC' }])
    expect(await sql(bob, 'select 1 from competitions')).toHaveLength(0)
    // The chat can be deleted on the website; the next message starts a new one.
    await sql(alice, 'delete from chats')
    await finish(hers, [])
    expect(await sql(alice, 'select 1 from chats')).toHaveLength(1)
  })

  it('never saves what the owner has not seen', async () => {
    const [draft] = await finish(hers)
    expect(await press(hers, 'edit', draft!)).toMatchObject({ status: 'ready' })
    expect(await start(hers)).toMatchObject({ editing: draft!.id })
    const [fixed] = await finish(hers, [{ id: draft!.id, proposal: { ...proposal, name: 'ABCD' } }])
    expect(fixed!.id).toBe(draft!.id)
    expect(await start(hers, 2)).toMatchObject({ editing: null })
    expect(await press(hers, 'save', draft!)).toMatchObject({ status: 'ready', changed: true, proposal: { name: 'ABCD' } })
    expect(await press(hers, 'drop', fixed!)).toMatchObject({ status: 'discarded' })

    const competition = await insert(alice, 'competitions', { name: 'C', deadline: '2027-01-01' })
    const [update] = await finish(hers, [{ id: '', proposal: { ...proposal, kind: 'update_competition', competition_id: competition, old_deadline: '2027-01-01' } }])
    await sql(alice, `update competitions set deadline = '2027-01-05'`)
    const again = await press(hers, 'save', update!)
    expect(again).toMatchObject({ status: 'ready', changed: true, target: 'C', proposal: { old_deadline: '2027-01-05' } })
    expect(await press(hers, 'save', again!)).toMatchObject({ status: 'saved' })
    expect(await one(alice, 'select deadline from competitions')).toEqual({ deadline: '2027-02-12' })
  })

  it('keeps the functions away from everyone else', async () => {
    for (const user of [alice, null]) for (const call of [`telegram_owner(${his})`, `act_as_telegram_owner(${his})`, `telegram_start(${his}, 1)`,
      `telegram_finish(${his}, '', false, '', '[]')`, `telegram_press(${his}, 'save', gen_random_uuid(), '')`]) {
      await expect(sql(user, `select ${call}`), call).rejects.toThrow(/permission denied/)
    }
  })
})

describe('weekly summary', () => {
  const server = <T = unknown>(query: string, params: unknown[] = []) =>
    asUser(db, null, async (tx) => (await tx.query<{ r: T }>(`select ${query} r`, params)).rows[0]!.r, 'service_role')
  type Target = { owner: string; chat: number | null; done: string[]; tasks: { name: string }[] }
  const targets = async (day: string, owner: string | null = null) =>
    (await server<Target[]>('weekly_targets($1, $2)', [day, owner])).filter((x) => x.owner === alice || x.owner === bob)
  const assistant = async (user: string, on: boolean) => {
    await db.query(`insert into memberships values ($1, 'ambis', now() + interval '1 day', 1) on conflict do nothing`, [user])
    return sql(user, `insert into profiles (display_name, prefs) values ('P', $1) on conflict (user_id) do update set prefs = excluded.prefs`, [{ assistant: on }])
  }

  it('records when a task was finished, and forgets it when the task is reopened', async () => {
    const at = async (id: string) => (await one(alice, 'select completed_at is not null as set, completed_at = now() as now from tasks where id = $1', [id]))!.set
    const task = await insert(alice, 'tasks', { name: 'T' })
    expect(await at(task)).toBe(false)
    await sql(alice, `update tasks set status = 'Done' where id = $1`, [task])
    expect(await at(task)).toBe(true)
    await db.query(`update tasks set completed_at = '2026-01-01' where id = $1`, [task])
    await sql(alice, `update tasks set name = 'U', status = 'Done' where id = $1`, [task])
    expect(((await one(alice, 'select completed_at c from tasks where id = $1', [task]))!.c as Date).getUTCFullYear()).toBe(2026)
    expect(await one(alice, `select completed_at < '2026-02-01' as kept from tasks where id = $1`, [task])).toEqual({ kept: true })
    await sql(alice, `update tasks set status = 'Review' where id = $1`, [task])
    expect(await at(task)).toBe(false)
    expect(await at(await insert(alice, 'tasks', { name: 'New', status: 'Done' }))).toBe(true)
    // From a backup made before the date existed.
    expect(await at(await insert(alice, 'tasks', { name: 'Old', status: 'Done', created_at: '2026-01-01' }))).toBe(false)
  })

  it('gives the server only accounts with the assistant on, each with its own rows', async () => {
    for (const [user, name] of [[alice, 'Hers'], [bob, 'His']] as const) {
      await insert(user, 'tasks', { name, deadline: '2030-01-08' })
      await insert(user, 'tasks', { name: `${name} done`, status: 'Done' })
      const old = await insert(user, 'tasks', { name: `${name} long ago`, status: 'Done' })
      await db.query(`update tasks set completed_at = now() - interval '9 days' where id = $1`, [old])
    }
    const day = (await one(alice, `select (now() at time zone 'Asia/Jakarta')::date::text d`))!.d as string
    expect(await targets(day)).toEqual([])
    await assistant(alice, true)
    await assistant(bob, false)
    expect((await targets(day)).map((x) => [x.owner, x.chat, x.done, x.tasks.map((k) => k.name)])).toEqual([[alice, null, ['Hers done'], ['Hers']]])
    expect(await targets(day, bob)).toEqual([])
  })

  it('makes one summary a week, and lets a failed run be repeated', async () => {
    await assistant(alice, true)
    const start = (day: string) => server('start_weekly($1, $2)', [alice, day])
    const finish = (day: string, text: string) => server('finish_weekly($1, $2, $3, $4)', [alice, day, { done: 1 }, text])
    expect([await start('2030-01-07'), await start('2030-01-08')]).toEqual([true, false])
    await finish('2030-01-08', '')
    expect(await start('2030-01-08')).toBe(true)
    await db.query(`update weekly_summaries set created_at = now() - interval '4 minutes' where owner_id = $1`, [alice])
    expect(await start('2030-01-09')).toBe(true)
    await finish('2030-01-09', 'Text')
    await finish('2030-01-09', 'Other')
    await finish('2030-01-09', '')
    expect(await one(alice, 'select week::text, facts, text from weekly_summaries')).toEqual({ week: '2030-01-07', facts: { done: 1 }, text: 'Text' })
    await db.query(`update weekly_summaries set created_at = now() - interval '4 minutes' where owner_id = $1`, [alice])
    expect(await start('2030-01-13')).toBe(false)
    expect(await targets('2030-01-13')).toEqual([])
    expect(await start('2030-01-14')).toBe(true)
  })

  it('keeps the server functions away from everyone else', async () => {
    for (const user of [alice, null]) for (const call of ['weekly_targets(current_date, null)', `start_weekly('${bob}', current_date)`, `finish_weekly('${bob}', current_date, '{}', 'x')`]) {
      await expect(sql(user, `select ${call}`), call).rejects.toThrow(/permission denied/)
    }
  })
})

describe('replace_workspace', () => {
  const TABLES = ['folders', 'innovations', 'innovation_sections', 'competitions', 'competition_entries', 'requirements', 'milestones',
    'tasks', 'subtasks', 'attachments', 'section_attachments', 'achievements']
  type Data = Record<string, Row[]> & { profile: Row }
  /** Everything the user owns, in the shape a restore sends. */
  const read = async (user: string) => {
    const data: Row = { profile: { display_name: 'N', workspace_label: 'W', prefs: { dark: true } } }
    for (const t of TABLES) data[t] = (await sql(user, `select to_jsonb(t) - 'owner_id' as row from ${t} t order by to_jsonb(t)::text`)).map((r) => r.row)
    return data as Data
  }
  const replace = (user: string | null, data: unknown) => sql(user, 'select replace_workspace($1)', [data])

  it('stores every table exactly as given, including edit times, and queues old files', async () => {
    const x = await fill(alice)
    await insert(alice, 'requirements', { entry_id: x.entry, text: 'R' })
    await insert(alice, 'milestones', { competition_id: x.competition, name: 'M', milestone_date: '2026-06-01' })
    await insert(alice, 'subtasks', { task_id: x.task, text: 'S' })
    const done = await insert(alice, 'tasks', { name: 'Finished', status: 'Done' })
    await db.query(`update tasks set completed_at = '2026-02-03', created_at = '2026-02-01' where id = $1`, [done])
    await insert(alice, 'achievements', { name: 'A', entry_id: x.entry, from_result: true })
    const other = await fill(bob).then(() => read(bob))
    const data = await read(alice)
    for (const t of TABLES) for (const row of data[t]!) if ('updated_at' in row) row.updated_at = '2020-01-02T00:00:00+00:00'
    for (const t of TABLES) expect(data[t], t).not.toHaveLength(0)
    await replace(alice, data)
    expect(await read(alice)).toEqual(data)
    expect(await one(alice, 'select display_name, prefs from profiles')).toEqual({ display_name: 'N', prefs: { dark: true } })
    expect(await sql(alice, 'select 1 from storage_deletions where storage_path = $1', [`${alice}/${x.attachment}`])).toHaveLength(1)
    expect(await read(bob)).toEqual(other)
  })

  it('changes nothing when any part is refused', async () => {
    const x = await fill(alice)
    const before = await read(alice)
    const [f, g] = [crypto.randomUUID(), crypto.randomUUID()]
    const folder = before.folders![0]!
    const broken: [string, Partial<Data>][] = [
      ['a missing table', { tasks: undefined }],
      ['an unknown status', { tasks: [{ ...before.tasks![0], status: 'Nope' }] }],
      ['a dangling link', { innovations: [] }],
      ['a file outside the own folder', { attachments: [{ ...before.attachments![0], storage_path: `${bob}/${x.attachment}` }] }],
      ['a folder cycle', { folders: [folder, { ...folder, id: f, parent_id: g, name: 'F1' }, { ...folder, id: g, parent_id: f, name: 'G1' }] }],
      ['a missing profile', { profile: undefined }],
    ]
    for (const [name, patch] of broken) {
      await expect(replace(alice, { ...before, ...patch }), name).rejects.toThrow()
      expect(await read(alice), name).toEqual(before)
    }
  })

  it('ignores a forged owner and refuses visitors', async () => {
    await fill(alice)
    const data = await read(alice)
    const id = crypto.randomUUID()
    const empty = Object.fromEntries(TABLES.map((t) => [t, []]))
    await insert(alice, 'profiles', { display_name: 'P' }).catch(() => {})
    await replace(alice, { ...empty, profile: data.profile, folders: [{ ...data.folders![0], id, owner_id: bob }] })
    expect((await db.query('select owner_id from folders where id = $1', [id])).rows).toEqual([{ owner_id: alice }])
    await expect(replace(null, data)).rejects.toThrow(/permission denied/)
  })
})

describe('assistant drafts', () => {
  const save = async (user: string, id: string, proposal: Row) =>
    (await one(user, 'select save_ai_draft($1, $2) as id', [id, proposal]))!.id as string
  const draft = (user: string) => insert(user, 'ai_drafts', { proposal: {} })
  const lists = { milestones: [], requirements: [] }

  it('saves a new competition with its timeline and requirements, only once', async () => {
    const id = await draft(alice)
    const proposal = { kind: 'new_competition', name: 'Hackathon', organizer: 'ABC', deadline: '2027-02-12', notes: 'Rp50.000',
      milestones: [{ name: 'Final', date: '2027-02-20' }], requirements: ['Proposal', 'Video'] }
    const competition = await save(alice, id, proposal)
    expect(await save(alice, id, proposal)).toBe(competition)
    expect(await sql(alice, 'select name, organizer, deadline, notes, status from competitions')).toEqual(
      [{ name: 'Hackathon', organizer: 'ABC', deadline: '2027-02-12', notes: 'Rp50.000', status: 'Planning' }])
    expect(await sql(alice, 'select name, milestone_date from milestones')).toEqual([{ name: 'Final', milestone_date: '2027-02-20' }])
    expect((await sql(alice, 'select text from requirements order by position')).map((r) => r.text)).toEqual(['Proposal', 'Video'])
  })

  it('adds to a competition without replacing its notes, and stops when the deadline changed meanwhile', async () => {
    const c = await insert(alice, 'competitions', { name: 'C', deadline: '2027-01-17', notes: 'Old' })
    const id = await draft(alice)
    const proposal = { ...lists, kind: 'update_competition', competition_id: c, deadline: '2027-01-06', old_deadline: '2027-01-10', notes: 'New',
      milestones: [{ name: 'Final', date: '2027-01-17' }] }
    await expect(save(alice, id, proposal)).rejects.toThrow('draft_stale')
    expect(await sql(alice, 'select 1 from milestones')).toHaveLength(0)
    expect(await save(alice, id, { ...proposal, old_deadline: '2027-01-17' })).toBe(c)
    expect(await one(alice, 'select deadline, notes from competitions')).toEqual({ deadline: '2027-01-06', notes: 'Old\n\nNew' })
    // No new deadline: the current one stays.
    await save(alice, await draft(alice), { ...lists, kind: 'update_competition', competition_id: c, deadline: '' })
    expect((await one(alice, 'select deadline from competitions'))!.deadline).toBe('2027-01-06')
  })

  it('changes nothing when one part is refused', async () => {
    const id = await draft(alice)
    await expect(save(alice, id, { ...lists, kind: 'new_competition', name: 'C', milestones: [{ name: ' ', date: '2027-01-01' }] })).rejects.toThrow()
    expect(await sql(alice, 'select 1 from competitions')).toHaveLength(0)
    expect((await one(alice, 'select status from ai_drafts'))!.status).toBe('ready')
  })

  it('never saves for, into or from another account, or after a draft is discarded', async () => {
    const c = await insert(alice, 'competitions', { name: 'C' })
    const hers = await draft(alice)
    await expect(save(bob, hers, { kind: 'task', name: 'T' })).rejects.toThrow('no longer exists')
    await expect(save(bob, await draft(bob), { ...lists, kind: 'update_competition', competition_id: c, notes: 'x' })).rejects.toThrow('no longer exists')
    await expect(save(bob, await draft(bob), { kind: 'task', name: 'T', competition_id: c })).rejects.toThrow(/foreign key/)
    await sql(alice, `update ai_drafts set status = 'discarded'`)
    await expect(save(alice, hers, { kind: 'task', name: 'T' })).rejects.toThrow('no longer exists')
    expect(JSON.stringify(await one(bob, 'select assistant_context() x'))).not.toContain(c)
  })

  type Chat = { title: string; messages: { id: number; text: string; drafts: Row[] }[] }
  const read = async (user: string, chat: string, before: number | null = null) => (await one(user, 'select read_chat($1, $2) r', [chat, before]))!.r as Chat
  const list = async (user: string, search = '', offset = 0) => (await one(user, 'select list_chats($1, $2) r', [search, offset]))!.r as { id: string; title: string }[]

  it('keeps chats in pages, with drafts as they are now', async () => {
    const id = await draft(alice)
    const { chat } = await turn(alice, null, 'First', [id])
    expect((await read(alice, chat)).messages[1]!.drafts).toMatchObject([{ id, status: 'ready' }])
    await sql(alice, `update ai_drafts set status = 'discarded'`)
    expect((await read(alice, chat)).messages[1]!.drafts).toMatchObject([{ id, status: 'discarded' }])
    for (let i = 0; i < 30; i += 1) await turn(alice, chat, `q${i}`)
    const newest = (await read(alice, chat)).messages
    expect(newest).toHaveLength(50)
    expect(newest.at(-1)!.text).toBe('Answer to q29')
    expect((await read(alice, chat, newest[0]!.id)).messages.map((m) => m.text).slice(0, 3)).toEqual(['First', 'Answer to First', 'q0'])
    await sql(alice, 'delete from chats')
    expect(await sql(alice, 'select 1 from chat_messages')).toHaveLength(0)
    expect(await sql(alice, 'select 1 from ai_drafts')).toHaveLength(1)
  })

  it('lists the last used chat first and finds words in titles and messages, not wildcards', async () => {
    const a = (await turn(alice, null, 'Traspac')).chat
    // PGlite's clock counts whole milliseconds.
    const later = () => new Promise((done) => setTimeout(done, 5))
    await later()
    const b = (await turn(alice, null, 'Jadwal 100%')).chat
    await later()
    expect((await list(alice)).map((c) => c.id)).toEqual([b, a])
    await turn(alice, a, 'poster')
    expect((await list(alice)).map((c) => c.id)).toEqual([a, b])
    // Renaming does not move it.
    await sql(alice, `update chats set title = 'Renamed' where id = $1`, [b])
    expect((await list(alice)).map((c) => c.id)).toEqual([a, b])
    expect((await list(alice, 'POSTER')).map((c) => c.id)).toEqual([a])
    expect((await list(alice, 'renamed')).map((c) => c.id)).toEqual([b])
    expect((await list(alice, '%')).map((c) => c.id)).toEqual([b])
    expect(await list(alice, '', 2)).toEqual([])
  })

  it('never reads or writes a chat of another account', async () => {
    const id = await draft(alice)
    const { chat } = await turn(alice, null, 'Secret', [id])
    expect(await list(bob)).toEqual([])
    expect(await read(bob, chat)).toBeNull()
    await expect(turn(bob, chat)).rejects.toThrow('chat_gone')
    await expect(sql(bob, `insert into chat_messages (chat_id, role, text) values ($1, 'user', 'x')`, [chat])).rejects.toThrow(/foreign key/)
    await expect(sql(bob, `insert into chat_messages (chat_id, owner_id, role, text) values ($1, $2, 'user', 'x')`, [chat, alice])).rejects.toThrow(/row-level security/)
    // A draft id that is not the owner's shows nothing.
    expect((await read(bob, (await turn(bob, null, 'Q', [id])).chat)).messages[1]!.drafts).toEqual([])
    await expect(sql(null, `select list_chats('', 0)`)).rejects.toThrow(/permission denied/)
  })

  it('stops counting at the daily limit and is off until the owner turns it on', async () => {
    const start = async () => (await one(alice, 'select start_ai_request() ok'))!.ok
    for (let i = 0; i < 20; i += 1) expect(await start()).toBe(true)
    expect(await start()).toBe(false)
    const enabled = async () => ((await one(alice, 'select assistant_context() x'))!.x as Row).enabled
    expect(await enabled()).toBe(false)
    await insert(alice, 'profiles', { display_name: 'A', prefs: {} })
    expect(await enabled()).toBe(false)
    await sql(alice, `update profiles set prefs = '{"assistant":true}'`)
    expect(await enabled()).toBe(true)
  })
})

describe('superadmin', () => {
  const calls = ['admin_overview()', `admin_accounts('', 0)`, `admin_change_account(auth.uid(), 'ambis', 0, 'x')`, `admin_change_plan('student', 1, 1, null)`, 'admin_history()', 'admin_attention()', 'admin_account(auth.uid())', 'admin_admins()']
  const promote = (user: string) => db.query('insert into admins values ($1)', [user])
  const change = (plan: string | null, extra: number | null, reason = 'Juri lomba') => sql(alice, 'select admin_change_account($1, $2, $3, $4)', [bob, plan, extra, reason])
  const found = async () => ((await one(alice, 'select admin_accounts($1, 0) r', [`BOB${n}@`]))!.r as { total: number; rows: Row[] })

  it('refuses everyone who is not an admin', async () => {
    expect(await one(bob, 'select is_admin() r')).toEqual({ r: false })
    for (const call of calls) {
      await expect(sql(bob, `select ${call}`), call).rejects.toThrow(/Only for admins/)
      await expect(sql(null, `select ${call}`), call).rejects.toThrow(/permission denied/)
    }
    await expect(sql(null, 'select is_admin()')).rejects.toThrow(/permission denied/)
    await expect(sql(bob, 'select admin_rows(array[auth.uid()])')).rejects.toThrow(/permission denied/)
    // Losing the row ends the access at once.
    await promote(alice)
    await sql(alice, 'select admin_overview()')
    await db.query('delete from admins where user_id = $1', [alice])
    await expect(sql(alice, 'select admin_overview()')).rejects.toThrow(/Only for admins/)
  })

  it('gives plans and credits, and records it', async () => {
    await promote(alice)
    expect((await found()).rows).toMatchObject([{ id: bob, plan: 'free', credits: 30, extra: 0, period_end: null }])
    await change(null, 20)
    expect((await found()).rows).toMatchObject([{ plan: 'free', credits: 30, extra: 20 }])
    await change('student', null)
    expect(await found()).toMatchObject({ total: 1, rows: [{ plan: 'student', credits: 150, extra: 20 }] })
    expect((await one(bob, 'select my_plan() r'))!.r).toMatchObject({ plan: 'student', credits: 150, extra: 20 })
    for (const [plan, extra, reason] of [[null, 0, 'x'], [null, -5, 'x'], [null, 1001, 'x'], ['topup', 0, 'x'], ['student', 0, ' ']] as const) await expect(change(plan, extra, reason)).rejects.toThrow()
    expect((await one(alice, 'select admin_history() r'))!.r).toMatchObject([{ action: 'account', plan: 'student', target: `bob${n}@example.test` }, { plan: null, detail: { extra: 20, reason: 'Juri lomba' } }])
    expect(await sql(bob, 'select 1 from purchases')).toHaveLength(0)
  })

  it('changes prices within limits', async () => {
    await promote(alice)
    const set = (...values: unknown[]) => sql(alice, 'select admin_change_plan($1, $2, $3, $4)', values)
    await set('student', 25000, 200, null)
    expect(await one(bob, `select price, credits from plans where id = 'student'`)).toEqual({ price: 25000, credits: 200 })
    for (const values of [['student', 0, 200, null], ['free', 100, 30, 30], ['student', -1, 1, null], ['student', 1, 0, null], ['free', 0, 30, 0], ['none', 1, 1, null]]) await expect(set(...values)).rejects.toThrow()
    await set('student', 19000, 150, null)
    const { days, plans } = (await one(alice, 'select admin_overview() r'))!.r as { days: Row[]; plans: Row }
    expect(days).toHaveLength(60)
    expect(Object.keys(plans).sort()).toEqual(['ambis', 'free', 'student'])
  })

  it('shows one account, who needs attention, and leaves admins out of the lists', async () => {
    const attention = async () => ((await one(alice, 'select admin_attention() r'))!.r as Row[]).map((a) => a.id)
    const detail = async (id: string) => (await one(alice, 'select admin_account($1) r', [id]))!.r as Row | null
    const accounts = async () => ((await one(alice, 'select admin_overview() r'))!.r as { accounts: number }).accounts
    await promote(alice)
    const before = await accounts()
    await change('student', 0)
    expect(await attention()).not.toContain(bob)
    await db.query('update memberships set credits = 15 where owner_id = $1', [bob])
    expect(await attention()).toContain(bob)
    await db.query(`update memberships set credits = 150, period_end = now() + interval '3 days' where owner_id = $1`, [bob])
    expect(await attention()).toContain(bob)
    expect(await detail(bob)).toMatchObject({ id: bob, plan: 'student', telegram: false, innovations: 0, storage: 0, purchases: [] })
    expect((await detail(bob))!.days).toHaveLength(30)
    expect(await detail('00000000-0000-4000-8000-000000000000')).toBeNull()
    const filtered = async (plan: string) => ((await one(alice, 'select admin_accounts($1, 0, $2) r', [`bob${n}@`, plan]))!.r as { total: number }).total
    expect([await filtered('student'), await filtered('free')]).toEqual([1, 0])
    expect((await one(alice, 'select admin_history($1) r', [bob]))!.r).toMatchObject([{ target_id: bob }])
    expect((await one(alice, 'select admin_history($1, 1) r', [bob]))!.r).toEqual([])
    await promote(bob)
    expect((await found()).total).toBe(0)
    expect(await accounts()).toBe(before - 1)
    expect(((await one(alice, 'select admin_admins() r'))!.r as Row[]).map((a) => a.id)).toEqual(expect.arrayContaining([alice, bob]))
  })
})
