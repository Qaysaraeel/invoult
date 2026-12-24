// The AI service, used by the assistant and the weekly summary.
export type AiEnv = { apiKey: string; model: string; aiUrl?: string }
const GROQ = 'https://api.groq.com/openai/v1/chat/completions'

/** The AI service failed: its HTTP status, or 0 when it could not be reached. */
export class AiError extends Error {
  status: number
  constructor(status: number) { super('ai'); this.status = status }
}
/** Worth trying again later. */
export const isBusy = (error: unknown) => error instanceof AiError && (error.status === 0 || error.status === 429 || error.status >= 500)

/** An answer in the shape of `schema`. */
export async function complete<T>(env: AiEnv, schema: object, max_completion_tokens: number, messages: object[]): Promise<T> {
  const response = await fetch(env.aiUrl ?? GROQ, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.apiKey}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(60_000),
    body: JSON.stringify({
      model: env.model, max_completion_tokens,
      response_format: { type: 'json_schema', json_schema: { name: 'answer', strict: true, schema } },
      messages,
    }),
  }).catch(() => { throw new AiError(0) })
  if (!response.ok) throw new AiError(response.status)
  const [choice] = (await response.json() as { choices: { finish_reason: string; message: { content: string } }[] }).choices
  // Anything else is cut off, and must not be used.
  if (choice?.finish_reason !== 'stop') throw new AiError(response.status)
  return JSON.parse(choice.message.content) as T
}
