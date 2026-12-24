import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Plan, PlanId } from '../plan/plan'

export type Account = {
  id: string; email: string | null; name: string | null; created_at: string; last_sign_in_at: string | null
  plan: PlanId; credits: number; quota: number; extra: number; period_end: string | null; requests: number
}
export type Day = { day: string; requests: number }
/** One account in detail. Counts only, never names or contents. */
type Detail = Account & {
  telegram: boolean; innovations: number; competitions: number; storage: number; days: Day[]
  purchases: { id: string; plan: Plan['id']; price: number; created_at: string }[]
}
type Admin = { id: string; email: string | null; name: string | null; created_at: string }
type Overview = {
  accounts: number; new_accounts: number; ai_accounts: number; telegram: number; purchases: number; purchase_value: number
  plans: Record<PlanId, number>; days: Day[]
}
type Numbers = Pick<Plan, 'price' | 'credits' | 'history_days'>
export type Change = { id: number; created_at: string; admin: string | null; target: string | null; target_id: string | null } & (
  | { action: 'account'; plan: PlanId | null; detail: { extra: number; reason: string } }
  | { action: 'plan'; plan: Plan['id']; detail: { before: Numbers; after: Numbers } })

/** The database checks on every call that the caller is an admin. */
async function call<T>(name: string, args?: object) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data as T
}
export const useIsAdmin = () => useQuery({ queryKey: ['is-admin'], staleTime: Infinity, retry: false, queryFn: () => call<boolean>('is_admin') })
export const useOverview = () => useQuery({ queryKey: ['admin', 'overview'], queryFn: () => call<Overview>('admin_overview') })
export const useAttention = () => useQuery({ queryKey: ['admin', 'attention'], queryFn: () => call<Account[]>('admin_attention') })
export const useAccount = (id: string) => useQuery({ queryKey: ['admin', 'account', id], queryFn: () => call<Detail | null>('admin_account', { p_account: id }) })
export const useAdmins = () => useQuery({ queryKey: ['admin', 'admins'], queryFn: () => call<Admin[]>('admin_admins') })
const nextOffset = <T,>(pages: T[][], more: boolean) => (more ? pages.flat().length : undefined)
export const useHistory = (account?: string) => useInfiniteQuery({
  queryKey: ['admin', 'history', account], initialPageParam: 0,
  queryFn: ({ pageParam }) => call<Change[]>('admin_history', { p_account: account, p_offset: pageParam }),
  getNextPageParam: (last, pages) => nextOffset(pages, last.length === 50),
})
export const useAccounts = (search: string, plan: PlanId | '' = '') => useInfiniteQuery({
  queryKey: ['admin', 'accounts', search, plan], initialPageParam: 0,
  queryFn: ({ pageParam }) => call<{ total: number; rows: Account[] }>('admin_accounts', { p_search: search, p_offset: pageParam, p_plan: plan || undefined }),
  getNextPageParam: (last, pages) => { const rows = pages.map((p) => p.rows); return nextOffset(rows, last.rows.length > 0 && rows.flat().length < last.total) },
})

/** The admin's own name. Empty until it is filled in. */
export const useMe = () => useQuery({ queryKey: ['me'], staleTime: Infinity, queryFn: async () => {
  const { data, error } = await supabase.from('profiles').select('display_name').maybeSingle<{ display_name: string }>()
  if (error) throw error
  return data?.display_name ?? ''
} })
export function useSaveName() {
  const client = useQueryClient()
  return async (display_name: string) => {
    const { data } = await supabase.auth.getSession()
    const user_id = data.session?.user.id
    const found = await supabase.from('profiles').update({ display_name }).eq('user_id', user_id).select('user_id').maybeSingle()
    // An admin who never opened the app has no profile yet.
    const { error } = found.data || found.error ? found : await supabase.from('profiles').insert({ user_id, display_name })
    if (error) return { error: 'Nama belum tersimpan. Periksa koneksi, lalu coba lagi.' }
    await Promise.all([['me'], ['admin', 'admins']].map((queryKey) => client.invalidateQueries({ queryKey })))
    return { error: '' }
  }
}

/** Saves a change and reloads what the page shows. */
export function useChange() {
  const client = useQueryClient()
  return async (name: 'admin_change_account' | 'admin_change_plan', args: object) => {
    const { error } = await supabase.rpc(name, args)
    if (error) return { error: 'Perubahan belum tersimpan. Periksa isian dan koneksi, lalu coba lagi.' }
    await Promise.all([['admin'], ['plans']].map((queryKey) => client.invalidateQueries({ queryKey })))
    return { error: '' }
  }
}
