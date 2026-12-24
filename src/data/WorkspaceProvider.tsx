import { onlineManager, QueryClient, QueryClientProvider, useMutation, useQueries, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { StatusScreen } from '../components/StatusScreen'
import { useIsAdmin } from '../features/admin/api'
import { forgetStickyState } from '../lib/sticky-state'
import { supabase } from '../lib/supabase'
import { sweepDeletions } from './files'
import { createRepository, errorMessage, fetchAll, TABLES } from './repository'
import { readPrefs } from './prefs'
import type { AiDraft, Prefs, Profile, WeeklySummary, Workspace } from './types'
import { WorkspaceContext, type WorkspaceStore } from './workspace-context'
import { setLanguage, t } from '../lib/language'

const KEYS = Object.keys(TABLES) as (keyof Workspace)[]
const PROFILE = ['profile']
const DRAFTS = ['drafts']
const SUMMARIES = ['summaries']
// Open chats also show what happened to their drafts.
const CHAT = ['chat']

type User = { id: string; email?: string; user_metadata?: { display_name?: unknown } }
type ProfileRow = Profile & { prefs: Partial<Prefs> }

async function loadProfile(user: User): Promise<ProfileRow> {
  const read = () => supabase.from('profiles').select('display_name, workspace_label, prefs').maybeSingle<ProfileRow>()
  let { data, error } = await read()
  if (!data && !error) {
    // First sign-in, with the name and language of the registration page. ignoreDuplicates keeps a row another tab may have just created.
    const created = await supabase.from('profiles')
      .upsert({ user_id: user.id, display_name: (String(user.user_metadata?.display_name ?? '').trim() || user.email?.split('@')[0] || 'Owner').slice(0, 60), prefs: localStorage.getItem('invoult-language') === 'id' ? { language: 'id' } : {} }, { onConflict: 'user_id', ignoreDuplicates: true })
    if (created.error) throw created.error
    ;({ data, error } = await read())
  }
  if (error) throw error
  if (!data) throw new Error('Profile is missing.')
  return data
}

const combine = (results: UseQueryResult<unknown[]>[]) => ({
  ws: results.every((r) => r.data) ? (Object.fromEntries(KEYS.map((k, i) => [k, results[i]!.data])) as unknown as Workspace) : null,
  failed: results.some((r) => r.isError),
})

/** Mount one per signed-in user: its cache is dropped on unmount, so nothing leaks into the next session. */
export function WorkspaceProvider({ user, children }: { user: User; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }))
  useEffect(() => forgetStickyState, [])
  return <QueryClientProvider client={client}><Loader user={user}>{children}</Loader></QueryClientProvider>
}

function Loader({ user, children }: { user: User; children: ReactNode }) {
  const client = useQueryClient()
  // Asked together with the workspace, so nobody waits longer. If it fails, the account is treated as a user.
  const { data: isAdmin, isPending: checking } = useIsAdmin()
  const { ws, failed } = useQueries({
    queries: KEYS.map((key) => ({ queryKey: ['ws', key], queryFn: () => fetchAll<unknown>(supabase, TABLES[key], key === 'sectionFiles' ? ['section_id', 'attachment_id'] : undefined) })),
    combine,
  })
  // Preferences change locally first, so a background refetch must not overwrite them.
  const { data: row, isError: profileFailed } = useQuery({ queryKey: PROFILE, queryFn: () => loadProfile(user), staleTime: Infinity })
  const { data: drafts = null } = useQuery({
    queryKey: DRAFTS, enabled: row ? readPrefs(row.prefs).assistant : false,
    queryFn: async () => {
      const { data, error } = await supabase.from('ai_drafts').select('id, proposal, updated_at').eq('status', 'ready').order('created_at')
      if (error) throw error
      return data as AiDraft[]
    },
  })
  const { data: summaries = null } = useQuery({
    queryKey: SUMMARIES, enabled: row ? readPrefs(row.prefs).assistant : false,
    queryFn: async () => {
      const { data, error } = await supabase.from('weekly_summaries').select('week, facts, text, created_at').order('week', { ascending: false }).limit(52)
      if (error) throw error
      // Without text it is still being made.
      return (data as WeeklySummary[]).filter((s) => s.text)
    },
  })
  const online = useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline())
  // The shared scope sends one request at a time, each with the latest value, so an older write can never land last.
  const lastSaved = useRef<ProfileRow['prefs']>(undefined)
  const { mutate: savePrefs, isError: prefsFailed } = useMutation({
    scope: { id: 'prefs' },
    mutationFn: async () => {
      const prefs = client.getQueryData<ProfileRow>(PROFILE)?.prefs
      // An earlier request in this queue already sent the latest value.
      if (prefs === lastSaved.current) return
      const { error } = await supabase.from('profiles').update({ prefs }).eq('user_id', user.id)
      if (error) throw error
      lastSaved.current = prefs
    },
  })

  const setPrefs = useCallback<WorkspaceStore['setPrefs']>((patch) => {
    const current = client.getQueryData<ProfileRow>(PROFILE)
    if (!current) return
    const prefs = readPrefs(current.prefs)
    const next = { ...prefs, ...(typeof patch === 'function' ? patch(prefs) : patch) }
    if (JSON.stringify(next) === JSON.stringify(prefs)) return
    client.setQueryData<ProfileRow>(PROFILE, { ...current, prefs: next })
    savePrefs()
  }, [client, savePrefs])

  const retry = useCallback(() => {
    void client.refetchQueries({ predicate: (q) => q.state.status === 'error' })
    if (prefsFailed) savePrefs()
  }, [client, prefsFailed, savePrefs])

  const repo = useMemo(() => createRepository(supabase, user.id, (keys) =>
    Promise.all(keys.flatMap((key) => (key === 'profile' ? [PROFILE] : key === 'summaries' ? [SUMMARIES] : key === 'drafts' ? [DRAFTS, CHAT] : key === 'chats' ? [['chats'], CHAT] : [['ws', key]]))
      .map((queryKey) => client.invalidateQueries({ queryKey })))), [client, user.id])

  const saveProfile = useCallback<WorkspaceStore['saveProfile']>(async (profile) => {
    const { error } = await supabase.from('profiles').update(profile).eq('user_id', user.id).select('user_id').single()
    if (error) return { error: errorMessage(error) }
    // Not refetched: that could overwrite preferences that are still being saved.
    client.setQueryData<ProfileRow>(PROFILE, (current) => current && { ...current, ...profile })
    return { error: '' }
  }, [client, user.id])

  // Housekeeping: a failure leaves the queue for the next visit.
  useEffect(() => { sweepDeletions(supabase).catch(() => {}) }, [])

  // While rendering, so this render and everything below it already use the language.
  if (row) setLanguage(readPrefs(row.prefs).language)

  const issue = !online ? t('You are offline. Changes cannot be saved until the connection returns.')
    : failed ? t('Could not refresh your workspace. The data shown may be out of date.')
      : prefsFailed ? t('Your view preferences could not be saved.') : ''

  const store = useMemo<WorkspaceStore | null>(() => ws && row
    ? { ws, profile: row, prefs: readPrefs(row.prefs), setPrefs, saveProfile, repo, drafts, summaries, issue, retry }
    : null, [ws, row, setPrefs, saveProfile, repo, drafts, summaries, issue, retry])

  // Admins have no workspace, only the superadmin page.
  if (isAdmin) return <Navigate to="/admin" replace />
  if (!store || checking) {
    return failed || profileFailed
      ? <StatusScreen title={t('Could not load your workspace')} desc={t('Check your connection, then try again.')} action={{ label: t('Try again'), onClick: retry }} />
      : <StatusScreen title={online ? t('Loading workspace…') : t('You are offline')} desc={online ? '' : t('Your workspace will load when the connection returns.')} />
  }
  return <WorkspaceContext value={store}>{children}</WorkspaceContext>
}
