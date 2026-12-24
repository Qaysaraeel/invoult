import { handleTelegram } from '../_shared/telegram.ts'

declare const EdgeRuntime: { waitUntil: (work: Promise<unknown>) => void }
const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}') as Record<string, string>

Deno.serve((req) => handleTelegram(req, {
  supabaseUrl: Deno.env.get('SUPABASE_URL')!,
  secretKey: keys.default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  botToken: Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '',
  apiKey: Deno.env.get('GROQ_API_KEY') ?? '',
  model: Deno.env.get('ASSISTANT_MODEL') || 'qwen/qwen3.8-27b',
  later: (work) => EdgeRuntime.waitUntil(work),
}))
