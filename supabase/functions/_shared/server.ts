// Shared by the functions that also run without a signed-in owner: telegram and weekly.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export type TelegramEnv = { supabaseUrl: string; secretKey: string; botToken: string; telegramUrl?: string }

export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' }

// The capital in Authorization matters: supabase-js adds its own, and two spellings are sent as one doubled header.
export const connect = (env: { supabaseUrl: string }, key: string, authorization?: string) => createClient(env.supabaseUrl, key, {
  global: authorization ? { headers: { Authorization: authorization } } : {}, auth: { persistSession: false, autoRefreshToken: false },
})
export async function rpc<T>(db: SupabaseClient, name: string, args?: object): Promise<T> {
  const { data, error } = await db.rpc(name, args)
  if (error) throw error
  return data as T
}
/** What a message cost, from the database function start_ai_message. */
export type Charge = { owner: string; credits: number; extra: number }
/** Gives the credits back when there was no answer. `server` is a client with the secret key. A failure is only logged. */
export async function refund(server: SupabaseClient, charge: Charge) {
  const { error } = await server.rpc('refund_ai_message', { p_charge: charge })
  if (error) console.error('refund', error.code)
}
/** The signed-in owner of a request, checked by the server, and a client that acts as them. */
export async function signedIn(env: { supabaseUrl: string }, req: Request) {
  const authorization = req.headers.get('authorization') ?? ''
  const db = connect(env, req.headers.get('apikey') || 'none', authorization)
  const { data: { user } } = await db.auth.getUser(authorization.replace(/^Bearer /i, ''))
  return { db, user }
}

/** `status` is 0 when no answer came back, so the message may or may not have arrived. */
type Called = { ok: boolean; status: number; result?: unknown }
export async function call(env: TelegramEnv, method: string, body: object): Promise<Called> {
  try {
    const response = await fetch(`${env.telegramUrl ?? 'https://api.telegram.org'}/bot${env.botToken}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    })
    return { ok: response.ok, status: response.status, result: (await response.json().catch(() => ({})) as { result?: unknown }).result }
  } catch {
    // Not logged: the error repeats the address, which holds the bot token.
    return { ok: false, status: 0 }
  }
}
// Plain text, so nothing in a name can act as formatting.
export const say = (env: TelegramEnv, chat: number, text: string, reply_markup?: object) => call(env, 'sendMessage', { chat_id: chat, text, reply_markup, link_preview_options: { is_disabled: true } })
