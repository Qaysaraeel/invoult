import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isDemo } from './demo'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isConfigured = Boolean(url && key)
// App.tsx renders setup instructions instead of the app when this is not configured. The demo has no client, so it cannot reach an account.
export const supabase = (isConfigured && !isDemo ? createClient(url!, key!) : null) as SupabaseClient
