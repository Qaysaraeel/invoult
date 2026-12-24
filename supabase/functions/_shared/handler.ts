// The assistant's web endpoint. It runs as the signed-in owner, so row level security applies to everything it reads and writes.
import { AiError, isBusy, type AiEnv } from './ai.ts'
import { ask, type Turn } from './answer.ts'
import { clean, type Answer, type Context } from './proposal.ts'
import { connect, CORS, refund, signedIn, type Charge } from './server.ts'

export type Env = AiEnv & { supabaseUrl: string; secretKey: string }
/** `image` is a JPEG as base64. `chat` is null to start a new chat. */
export type AssistantRequest = { message: string; image?: string; chat: string | null }
export type Problem = 'off' | 'limit' | 'credits' | 'busy' | 'failed' | 'invalid' | 'gone'
/** `chat` and `message` say where the question was stored. */
export type AssistantReply = { reply: string; drafts: string[]; chat: string; message: number } | { problem: Problem }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_IMAGE = 4_000_000

function readRequest(body: unknown): AssistantRequest | null {
  const { message, image, chat } = (body ?? {}) as Partial<AssistantRequest>
  if (typeof message !== 'string' || message.length > 10_000) return null
  if (chat !== null && (typeof chat !== 'string' || !UUID.test(chat))) return null
  if (image !== undefined && (typeof image !== 'string' || image.length > MAX_IMAGE)) return null
  if (!message.trim() && !image) return null
  return { message, image, chat }
}

/** From the first message, else from the first draft. Cut by character, so an emoji is never split. */
function titleOf(message: string, answer: Answer, language: string | null) {
  const text = [message, answer.drafts[0]?.name ?? ''].map((s) => s.replace(/\s+/g, ' ').trim()).find(Boolean)
  return [...(text ?? (language === 'id' ? 'Gambar' : 'Image'))].slice(0, 60).join('').trim()
}

export async function handle(req: Request, env: Env): Promise<Response> {
  const send = (body: AssistantReply | null, status = 200) => Response.json(body, { status, headers: CORS })
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const { db, user } = await signedIn(env, req)
  if (!user) return send(null, 401)
  const request = readRequest(await req.json().catch(() => null))
  if (!request) return send({ problem: 'invalid' })

  let charge: Charge | null = null
  try {
    const loaded = await db.rpc('assistant_context')
    if (loaded.error) throw loaded.error
    const context = loaded.data as Context
    if (!context.enabled) return send({ problem: 'off' })
    let history: Turn[] = []
    if (request.chat) {
      const read = await db.from('chat_messages').select('role, text').eq('chat_id', request.chat).order('id', { ascending: false }).limit(4)
      if (read.error) throw read.error
      history = (read.data as Turn[]).reverse()
      // A chat always holds at least one question and answer.
      if (!history.length) return send({ problem: 'gone' })
    }
    const started = await db.rpc('start_ai_message', { p_image: !!request.image })
    if (started.error) throw started.error
    if (started.data.problem) return send({ problem: started.data.problem })
    charge = started.data as Charge

    const answer = await ask(env, context, request, history)
    const drafts: string[] = []
    for (const draft of answer.drafts.slice(0, 10)) {
      const proposal = clean(draft, context)
      const known = context.drafts.some((d) => d.id === draft.draft_id)
      const saved = known
        ? await db.from('ai_drafts').update({ proposal }).eq('id', draft.draft_id).eq('status', 'ready').select('id').single()
        : await db.from('ai_drafts').insert({ proposal }).select('id').single()
      if (saved.error) throw saved.error
      drafts.push(saved.data.id as string)
    }
    const stored = await db.rpc('add_chat_turn', {
      p_chat: request.chat, p_title: titleOf(request.message, answer, context.language), p_text: request.message.trim(), p_has_image: !!request.image,
      p_reply: answer.reply.slice(0, 20_000), p_drafts: drafts,
    })
    if (stored.error) throw stored.error
    return send({ reply: answer.reply, drafts, ...stored.data as { chat: string; message: number } })
  } catch (error) {
    if (charge) await refund(connect(env, env.secretKey), charge)
    // Deleted on another device while the assistant was reading.
    if ((error as Error).message === 'chat_gone') return send({ problem: 'gone' })
    const status = error instanceof AiError ? error.status : null
    // The kind of failure only: messages can repeat what the owner wrote.
    console.error('assistant', status === null ? (error as { code?: string }).code ?? (error as Error).name : `ai ${status}`)
    // 413: more tokens than the plan accepts in one request.
    return send({ problem: status === 413 ? 'invalid' : isBusy(error) ? 'busy' : 'failed' })
  }
}
