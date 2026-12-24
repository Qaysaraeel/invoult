// Recording through the bot: a message or poster becomes drafts, and buttons save or discard them.
// The database continues as the owner of the chat, so it applies the same rules as for the website.
import type { SupabaseClient } from '@supabase/supabase-js'
import { AiError, isBusy, type AiEnv } from './ai.ts'
import { ask, type Turn } from './answer.ts'
import { clean, type Context, type Proposal } from './proposal.ts'
import { call, refund, rpc, say, type Charge, type TelegramEnv } from './server.ts'

/** `later` keeps the function alive for work after the reply, so Telegram is not kept waiting. */
export type BotEnv = TelegramEnv & AiEnv & { later?: (work: Promise<unknown>) => void }
type Entity = { type: string; url?: string }
export type Message = {
  message_id: number; chat: { id: number; type: string }; from?: { language_code?: string }
  text?: string; caption?: string; entities?: Entity[]; caption_entities?: Entity[]
  photo?: { file_id: string; width: number; height: number }[]
  reply_to_message?: Message
}
export type Press = { id: string; data?: string; message?: Message }
export type Draft = { id: string; status: 'ready' | 'saved' | 'discarded'; version: string; proposal: Proposal; target: string; changed?: boolean }
type Started = { problem: 'off' | 'plan' | 'credits' | 'limit' } | { problem?: undefined; context: Context; charge: Charge; editing: string | null; history: Turn[] }

const TEXT = {
  reading: ['Reading…', 'Sedang dibaca…'],
  off: ['Turn on the AI assistant in Invoult first: Settings, Assistant.', 'Nyalakan dulu asisten AI di Invoult: Pengaturan, Asisten.'],
  plan: ['Your plan does not include Telegram. Open Plans & credits in Invoult to choose one that does.', 'Paket Anda belum mencakup Telegram. Buka Paket & kredit di Invoult untuk memilih paket yang mencakupnya.'],
  credits: ['You do not have enough AI credits for this message. Top up in Invoult: Plans & credits.', 'Kredit AI Anda tidak cukup untuk pesan ini. Isi ulang di Invoult: Paket & kredit.'],
  limit: ['You reached today’s limit. Send it again tomorrow.', 'Batas hari ini sudah tercapai. Kirim lagi besok.'],
  busy: ['The AI service is busy. Wait a minute, then try again.', 'Layanan AI sedang sibuk. Tunggu sebentar, lalu coba lagi.'],
  failed: ['This could not be read. Nothing was saved.', 'Pesan ini gagal dibaca. Tidak ada yang tersimpan.'],
  invalid: ['This is too long to read at once. Send it in parts.', 'Pesan ini terlalu panjang. Kirim dalam beberapa bagian.'],
  retry: ['Try again', 'Coba lagi'],
  resend: ['The original message is gone. Send it again.', 'Pesan aslinya sudah tidak ada. Kirim lagi.'],
  save: ['Save', 'Simpan'], edit: ['Edit', 'Ubah'], drop: ['Discard', 'Buang'],
  saved: ['SAVED IN INVOULT', 'TERSIMPAN DI INVOULT'], dropped: ['DISCARDED', 'DIBUANG'],
  change: ['Write what should change, for example: the deadline is 14 Feb.', 'Tulis yang perlu diubah, misalnya: tenggatnya 14 Feb.'],
  changed: ['This draft has changed. Check it, then press Save again.', 'Draf ini sudah berubah. Periksa dulu, lalu tekan Simpan lagi.'],
  gone: ['This draft no longer exists.', 'Draf ini sudah tidak ada.'],
  unsaved: ['It could not be saved. Check the draft in Invoult.', 'Gagal disimpan. Periksa drafnya di Invoult.'],
} satisfies Record<string, [string, string]>
const words = (language: string) => (key: keyof typeof TEXT) => TEXT[key][language === 'id' ? 1 : 0]!

const savable = ({ kind, name, competition_id }: Proposal) => (kind === 'update_competition' ? !!competition_id : !!name)

/** Everything that Save would write, as plain text. */
export function draftText({ proposal: p, status, target }: Draft, language: string) {
  const id = language === 'id'
  const say = (en: string, idText: string) => (id ? idText : en)
  const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString(id ? 'id-ID' : 'en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
  const field = (label: string, value: string) => (value ? [`${label}: ${value}`] : [])
  const list = (label: string, items: string[]) => (items.length ? ['', label, ...items.map((i) => `• ${i}`)] : [])
  const head = status === 'saved' ? words(language)('saved') : status === 'discarded' ? words(language)('dropped')
    : p.kind === 'task' ? say('NEW TASK', 'TUGAS BARU') : p.kind === 'update_competition' ? say('CHANGE COMPETITION', 'UBAH LOMBA') : say('NEW COMPETITION', 'LOMBA BARU')
  const text = [
    head, (p.kind === 'update_competition' ? target : p.name) || say('Which one? Press Edit and write the name.', 'Yang mana? Tekan Ubah, lalu tulis namanya.'), '',
    ...(p.kind === 'task' ? field(say('For', 'Untuk'), target) : []),
    ...field(say('Organizer', 'Penyelenggara'), p.organizer), ...field(say('Field', 'Bidang'), p.field),
    ...field(say('Deadline', 'Tenggat'), p.deadline && (p.old_deadline ? `${day(p.old_deadline)} → ${day(p.deadline)}` : day(p.deadline))),
    ...(p.kind === 'task' ? field(say('Priority', 'Prioritas'), id ? { Low: 'Rendah', Medium: 'Sedang', High: 'Tinggi' }[p.priority] : p.priority) : []),
    ...list(say('Milestones', 'Tahapan'), p.milestones.map((m) => `${day(m.date)}: ${m.name}`)),
    ...list(say('Requirements', 'Persyaratan'), p.requirements),
    ...(p.notes || p.description ? ['', p.kind === 'update_competition' ? say('Added to notes', 'Ditambahkan ke catatan') : p.kind === 'task' ? say('Description', 'Deskripsi') : say('Notes', 'Catatan'), p.notes || p.description] : []),
    ...(p.registration_url || p.guidebook_url ? [''] : []),
    ...field(say('Registration', 'Pendaftaran'), p.registration_url), ...field(say('Guidebook', 'Panduan'), p.guidebook_url),
    // The other remarks of the AI are left out, as on the website.
    ...(status === 'ready' && p.check.some((c) => UNREAD.test(c)) ? ['', ...p.check.filter((c) => UNREAD.test(c))] : []),
  ].join('\n').replace(/\n{3,}/g, '\n\n').trim()
  // Telegram accepts 4,096 characters. The rest can be read in Invoult.
  return text.length > 3900 ? `${text.slice(0, 3900)}…\n\n${say('Too long to show here. See all of it in Invoult.', 'Terlalu panjang untuk ditampilkan. Lihat lengkapnya di Invoult.')}` : text
}
const UNREAD = /^(Unreadable date|Tanggal tidak terbaca): /

function buttons({ id, status, version, proposal }: Draft, language: string) {
  const t = words(language)
  const button = (action: 'save' | 'edit' | 'drop') => ({ text: t(action), callback_data: `${action}:${id}:${version}` })
  return { inline_keyboard: status === 'ready' ? [[...(savable(proposal) ? [button('save')] : []), button('edit'), button('drop')]] : [] }
}

/** The text with the addresses that are hidden behind words in it. */
export const textOf = ({ text, caption, entities, caption_entities }: Message) =>
  [text ?? caption ?? '', ...(entities ?? caption_entities ?? []).flatMap((e) => (e.type === 'text_link' && e.url ? e.url : []))].join('\n').trim().slice(0, 10_000)

async function photoOf(env: BotEnv, photo: NonNullable<Message['photo']>) {
  // Sizes come smallest first. The website sends at most 2,000 pixels too.
  const { file_id } = photo.filter((p) => Math.max(p.width, p.height) <= 2000).at(-1) ?? photo[0]!
  const { ok, result } = await call(env, 'getFile', { file_id })
  // The address holds the bot token, so an error that repeats it must not travel further.
  const response = ok && await fetch(`${env.telegramUrl ?? 'https://api.telegram.org'}/file/bot${env.botToken}/${(result as { file_path: string }).file_path}`,
    { signal: AbortSignal.timeout(20_000) }).catch(() => null)
  if (!response || !response.ok) throw new Error('photo')
  return btoa(Array.from(new Uint8Array(await response.arrayBuffer()), (b) => String.fromCharCode(b)).join(''))
}

/** Reads one message. `claim` makes sure it happens once, also when Telegram repeats it. */
export async function capture(env: BotEnv, db: SupabaseClient, message: Message, language: string, claim = message.message_id) {
  const chat = message.chat.id
  const started = await rpc<Started | null>(db, 'telegram_start', { p_chat: chat, p_message: claim, p_image: !!message.photo })
  if (!started) return
  if (started.problem) return void await say(env, chat, words(language)(started.problem))
  const work = read(env, db, message, language, started)
  if (env.later) env.later(work)
  else await work
}

async function read(env: BotEnv, db: SupabaseClient, message: Message, language: string, { context, charge, editing, history }: Extract<Started, { context: Context }>) {
  const t = words(language)
  const chat = message.chat.id
  // Answers the message, so Try again can find it.
  const status = await call(env, 'sendMessage', { chat_id: chat, text: t('reading'), reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true } })
  const show = async (text: string, reply_markup?: object) => {
    const edited = status.ok && (await call(env, 'editMessageText', { chat_id: chat, message_id: (status.result as Message).message_id, text, reply_markup, link_preview_options: { is_disabled: true } })).ok
    if (!edited) await say(env, chat, text)
  }
  let stored = false
  try {
    const text = textOf(message)
    const answer = await ask(env, context, { message: text, image: message.photo && await photoOf(env, message.photo) }, history, editing)
    const drafts = await rpc<Draft[]>(db, 'telegram_finish', {
      p_chat: chat, p_text: text, p_has_image: !!message.photo, p_reply: answer.reply.slice(0, 20_000),
      p_drafts: answer.drafts.slice(0, 10).map((d) => ({ id: context.drafts.some((x) => x.id === d.draft_id) ? d.draft_id : '', proposal: clean(d, context) })),
    })
    stored = true
    await show(answer.reply.trim().slice(0, 4000) || '✓')
    for (const draft of drafts) await say(env, chat, draftText(draft, language), buttons(draft, language))
  } catch (error) {
    if (!stored) await refund(db, charge)
    // The kind of failure only: messages can repeat what the owner wrote.
    console.error('capture', error instanceof AiError ? `ai ${error.status}` : (error as { code?: string }).code ?? (error as Error).name)
    if (error instanceof AiError && error.status === 413) return void await show(t('invalid'))
    await show(t(isBusy(error) ? 'busy' : 'failed'), { inline_keyboard: [[{ text: t('retry'), callback_data: 'retry' }]] })
  }
}

export async function press(env: BotEnv, db: SupabaseClient, { id, data = '', message }: Press, language: string) {
  const t = words(language)
  // Without an answer the button keeps spinning. A text pops up over the chat.
  const answer = (text?: string) => call(env, 'answerCallbackQuery', { callback_query_id: id, text, show_alert: !!text })
  if (!message) return void await answer(t('gone'))
  const at = { chat_id: message.chat.id, message_id: message.message_id }
  if (data === 'retry') {
    await answer()
    const original = message.reply_to_message
    if (!original) return void await call(env, 'editMessageText', { ...at, text: t('resend') })
    await call(env, 'editMessageReplyMarkup', at)
    // Its own claim: the message was already taken once, and a second press must not read it twice.
    return capture(env, db, { ...original, chat: message.chat }, language, -message.message_id)
  }
  const [, action, draftId, version] = /^(save|edit|drop):([0-9a-f-]{36}):(\d+)$/.exec(data) ?? []
  if (!action) return void await answer()
  let draft: Draft | null
  try {
    draft = await rpc<Draft | null>(db, 'telegram_press', { p_chat: message.chat.id, p_action: action, p_id: draftId, p_version: version })
  } catch (error) {
    console.error('press', (error as { code?: string }).code ?? (error as Error).name)
    return void await answer(t('unsaved'))
  }
  if (!draft) {
    await answer()
    return void await call(env, 'editMessageText', { ...at, text: t('gone') })
  }
  await answer(draft.changed ? t('changed') : undefined)
  if (action === 'edit' && draft.status === 'ready') return void await say(env, message.chat.id, t('change'))
  await call(env, 'editMessageText', { ...at, text: draftText(draft, language), reply_markup: buttons(draft, language), link_preview_options: { is_disabled: true } })
}
