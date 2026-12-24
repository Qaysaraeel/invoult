import { useQuery } from '@tanstack/react-query'
import { dateLabel, toYmd } from '../../lib/format'
import type { TextKey } from '../../lib/language'
import { supabase } from '../../lib/supabase'

export type PlanId = 'free' | 'student' | 'ambis'
/** A row of `plans`: the one source of prices and limits. */
export type Plan = { id: PlanId | 'topup'; price: number; credits: number; history_days: number | null; telegram: boolean; weekly: boolean }
export type Purchase = { id: string; plan_id: Plan['id']; price: number; credits: number; is_demo: boolean; created_at: string }
export type Mine = { plan: PlanId; credits: number; quota: number; extra: number; period_end: string; history_days: number | null; telegram: boolean; weekly: boolean; hidden_chats: number }

export const PLAN_NAMES: Record<Plan['id'], TextKey> = { free: 'Free', student: 'Student', ambis: 'Ambis', topup: 'Top-up' }
export const rupiah = (price: number) => `Rp${price.toLocaleString('id-ID')}`
export const dayOf = (time: string) => dateLabel(toYmd(new Date(time)))

/** The owner's plan and credits. Undefined while loading or unavailable: then nothing is hidden, and the server still decides. */
export function usePlan() {
  return useQuery({ queryKey: ['plan'], queryFn: async () => {
    const { data, error } = await supabase.rpc('my_plan')
    if (error) throw error
    return data as Mine
  } }).data
}
export const usePlans = () => useQuery({ queryKey: ['plans'], staleTime: Infinity, queryFn: async () => {
  const { data, error } = await supabase.from('plans').select('*').order('position')
  if (error) throw error
  return data as Plan[]
} })
export const usePurchases = () => useQuery({ queryKey: ['purchases'], queryFn: async () => {
  const { data, error } = await supabase.from('purchases').select('*').order('created_at', { ascending: false }).limit(50)
  if (error) throw error
  return data as Purchase[]
} })
