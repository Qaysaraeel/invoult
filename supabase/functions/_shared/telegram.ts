// The Telegram bot. Three callers: Telegram itself, the daily schedule, and a signed-in owner in Settings.
// Only the first two work without a session. They reach the data through a few database functions, never through a table.
import type { SupabaseClient } from '@supabase/supabase-js'
import { call, connect, CORS, rpc, say, signedIn, type TelegramEnv } from './server.ts'
import { capture, press, type BotEnv, type Message, type Press } from './telegram-capture.ts'
import { reminderText, todayWib, type Target } from './reminder-text.ts'

export type TelegramRequest = { action: 'link' | 'sample' }
export type TelegramReply = { url: string } | { sent: true } | { problem: 'off' | 'plan' | 'unlinked' | 'blocked' | 'failed' }

type Update = { message?: Message; callback_query?: Press }

const REPLIES = {
  linked: ['Connected. I send your deadlines every day at 08:00 WIB. Send me a poster or an announcement to record it. Send /stop to disconnect.', 'Terhubung. Saya mengirim tenggat Anda setiap hari pukul 08.00 WIB. Kirim poster atau teks pengumuman untuk mencatatnya. Kirim /stop untuk memutuskan.'],
  expired: ['This code has expired or was already used. Open Settings in Invoult and connect again.', 'Kode ini sudah kedaluwarsa atau sudah dipakai. Buka Pengaturan di Invoult, lalu hubungkan lagi.'],
  taken: ['This chat is connected to another Invoult account. Send /stop first, then open the link again.', 'Chat ini terhubung ke akun Invoult lain. Kirim /stop dulu, lalu buka lagi tautannya.'],
  stopped: ['Disconnected. You will not get reminders anymore.', 'Terputus. Anda tidak akan menerima pengingat lagi.'],
  unknown: ['This chat is not connected yet. Open Settings in Invoult and choose Connect Telegram.', 'Chat ini belum terhubung. Buka Pengaturan di Invoult, lalu pilih Hubungkan Telegram.'],
  help: ['Send a poster or an announcement and I prepare a draft. Nothing is saved until you press Save. You can also ask about your schedule. Reminders come at 08:00 WIB. Send /stop to disconnect.', 'Kirim poster atau teks pengumuman, lalu saya siapkan drafnya. Tidak ada yang tersimpan sebelum Anda menekan Simpan. Anda juga bisa bertanya tentang jadwal. Pengingat datang pukul 08.00 WIB. Kirim /stop untuk memutuskan.'],
  unsupported: ['I can only read text and photos. Send a poster as a photo, not as a file.', 'Saya hanya bisa membaca teks dan foto. Kirim poster sebagai foto, bukan file.'],
} satisfies Record<string, [string, string]>

/** What Telegram sends back to prove a message comes from it. Derived, so there is no second secret to set. */
async function webhookSecret(env: TelegramEnv) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`webhook:${env.botToken}`))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function onMessage(env: BotEnv, db: SupabaseClient, message: Message | undefined) {
  // Groups are ignored: a reminder there would show an owner's plans to others.
  if (!message || message.chat.type !== 'private') return
  const chat = message.chat.id
  const text = message.text ?? ''
  const code = /^\/start ([0-9a-f]{32})$/.exec(text)?.[1]
  let language = await rpc<string | null>(db, 'telegram_language', { p_chat: chat })
  let reply: keyof typeof REPLIES = language ? 'help' : 'unknown'
  if (code) {
    reply = await rpc<'linked' | 'expired' | 'taken'>(db, 'link_telegram', { p_code: code, p_chat: chat })
    language ??= await rpc<string | null>(db, 'telegram_language', { p_chat: chat })
  } else if (text === '/stop' && language) {
    await rpc(db, 'unlink_telegram', { p_chat: chat })
    reply = 'stopped'
  } else if (language && !text.startsWith('/')) {
    if (text || message.photo) return capture(env, db, message, language)
    reply = 'unsupported'
  }
  await say(env, chat, REPLIES[reply][(language ?? message.from?.language_code)?.startsWith('id') ? 1 : 0]!)
}

async function onPress(env: BotEnv, db: SupabaseClient, query: Press) {
  const chat = query.message?.chat
  const language = chat?.type === 'private' ? await rpc<string | null>(db, 'telegram_language', { p_chat: chat.id }) : null
  if (language) return press(env, db, query, language)
  await call(env, 'answerCallbackQuery', { callback_query_id: query.id, text: REPLIES.unknown[0], show_alert: true })
}

/** Sends today's reminders. Every account stands alone: a failure for one never stops the others. */
async function sendDaily(env: TelegramEnv, db: SupabaseClient) {
  const today = todayWib()
  // shortcut: all accounts in one answer, read in pages once there are thousands.
  for (const target of await rpc<Target[]>(db, 'reminder_targets', { p_day: today, p_owner: null })) {
    try {
      const text = reminderText(target, today)
      const claim = { p_owner: target.owner, p_day: today }
      if (!text || !await rpc<boolean>(db, 'claim_reminder', claim)) continue
      const { ok, status } = await say(env, target.chat, text)
      // Without an answer it may have arrived, and one reminder too few is better than two.
      if (!ok && status) await rpc(db, 'release_reminder', claim)
      if (!ok) console.error('reminder', status)
    } catch (error) {
      console.error('reminder', (error as { code?: string }).code ?? (error as Error).name)
    }
  }
}

/** Repeated each time, so it also repairs itself after the token or the kinds of updates change. */
const setHook = async (env: TelegramEnv) => (await call(env, 'setWebhook', {
  url: `${env.supabaseUrl}/functions/v1/telegram`, secret_token: await webhookSecret(env), allowed_updates: ['message', 'callback_query'] })).ok

async function forOwner(env: TelegramEnv, db: SupabaseClient, user: string, action: unknown): Promise<TelegramReply> {
  if (action === 'link') {
    const me = await call(env, 'getMe', {})
    if (!me.ok) return { problem: 'failed' }
    if (!await setHook(env)) return { problem: 'failed' }
    return { url: `https://t.me/${(me.result as { username: string }).username}?start=${await rpc<string>(db, 'create_telegram_code')}` }
  }
  if (action !== 'sample') return { problem: 'failed' }
  const today = todayWib()
  // `user` was checked by getUser, and the database returns only that owner's rows.
  const [target] = await rpc<Target[]>(connect(env, env.secretKey), 'reminder_targets', { p_day: today, p_owner: user })
  if (!target) return { problem: 'unlinked' }
  // For chats that were linked before the bot had buttons.
  if (!await setHook(env)) return { problem: 'failed' }
  const { ok, status } = await say(env, target.chat, reminderText(target, today, true))
  return ok ? { sent: true } : { problem: status === 403 ? 'blocked' : 'failed' }
}

export async function handleTelegram(req: Request, env: BotEnv): Promise<Response> {
  const send = (body: TelegramReply | null, status = 200) => Response.json(body, { status, headers: CORS })
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const fromTelegram = req.headers.get('x-telegram-bot-api-secret-token')
  const fromSchedule = req.headers.get('x-reminder-secret')
  try {
    if (fromTelegram !== null) {
      // Without a token the expected secret could be computed by anyone.
      if (!env.botToken || fromTelegram !== await webhookSecret(env)) return send(null, 401)
      const { message, callback_query } = await req.json() as Update
      const db = connect(env, env.secretKey)
      await (callback_query ? onPress(env, db, callback_query) : onMessage(env, db, message))
      return send(null)
    }
    if (fromSchedule !== null) {
      const db = connect(env, env.secretKey)
      if (!await rpc<boolean>(db, 'is_reminder_secret', { p_secret: fromSchedule })) return send(null, 401)
      if (env.botToken) await sendDaily(env, db)
      return send(null)
    }
    const { db, user } = await signedIn(env, req)
    if (!user) return send(null, 401)
    if (!env.botToken) return send({ problem: 'off' })
    if (!(await rpc<{ telegram: boolean }>(db, 'my_plan')).telegram) return send({ problem: 'plan' })
    return send(await forOwner(env, db, user.id, (await req.json().catch(() => null) as TelegramRequest | null)?.action))
  } catch (error) {
    console.error('telegram', (error as { code?: string }).code ?? (error as Error).name)
    // An error status makes Telegram deliver the message again.
    return fromTelegram !== null || fromSchedule !== null ? send(null, 500) : send({ problem: 'failed' })
  }
}
