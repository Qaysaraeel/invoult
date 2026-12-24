// One question to the assistant, from the website or the Telegram bot.
import { complete, type AiEnv } from './ai.ts'
import { ANSWER_SCHEMA, SYSTEM, type Answer, type Context } from './proposal.ts'

export type Turn = { role: 'user' | 'assistant'; text: string }

/** `editing` is the waiting draft whose Edit button was pressed just before. */
export async function ask(env: AiEnv, context: Context, { message, image }: { message: string; image?: string }, history: Turn[], editing?: string | null): Promise<Answer> {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
  const weekday = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Jakarta', weekday: 'long' })
  // The free plan allows 8,000 tokens a minute, so the answer and the earlier turns are kept short.
  return complete<Answer>(env, ANSWER_SCHEMA, 2500, [
    { role: 'system', content: SYSTEM },
    ...history.map((turn) => ({ role: turn.role, content: turn.text.slice(0, 1000) || '(image)' })),
    { role: 'user', content: [
      ...(image ? [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }] : []),
      { type: 'text', text: `<workspace>${JSON.stringify({ ...context, enabled: undefined })}</workspace>\n<today>${today}, ${weekday}</today>\n<message>${message}</message>${editing ? `\n<editing>${editing}</editing> The owner just pressed Edit on the draft with this draft_id. Unless the message is clearly about something else, it corrects that draft.` : ''}` },
    ] },
  ])
}
