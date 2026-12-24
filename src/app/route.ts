import { useMatches } from 'react-router'
import { contextOf } from '../data/selectors'

export type Page =
  | 'home' | 'innovations' | 'folder' | 'innovation' | 'competitions' | 'competition' | 'entry'
  | 'tasks' | 'calendar' | 'achievements' | 'chat' | 'settings' | 'plan' | 'start' | 'notFound'

export type RouteInfo = { page: Page; id?: string; entryId?: string; tab?: string }

/** Reads the active leaf route, so the shell and the pages share one source. */
export function useRoute(): RouteInfo {
  const leaf = useMatches().at(-1)
  const page = (leaf?.handle as { page: Page } | undefined)?.page ?? 'notFound'
  return { page, id: leaf?.params.id, entryId: leaf?.params.entryId, tab: leaf?.params.tab }
}

/** The record whose page is open, as the default link for new tasks and achievements. */
export function useRouteContext() {
  const { page, id, entryId } = useRoute()
  return contextOf({ entry_id: entryId, competition_id: page === 'competition' ? id : null, innovation_id: page === 'innovation' ? id : null })
}

export const paths = {
  /** Null starts a new chat. */
  chat: (id: string | null) => `/chat/${id ?? 'new'}`,
  chatDrafts: '/chat/drafts',
  folder: (id: string) => `/folders/${id}`,
  innovation: (id: string, tab = 'Overview') => `/innovations/${id}${tabSegment(tab)}`,
  competition: (id: string, tab = 'Overview') => `/competitions/${id}${tabSegment(tab)}`,
  entry: (competitionId: string, id: string, tab = 'Overview') => `/competitions/${competitionId}/entries/${id}${tabSegment(tab)}`,
}
const tabSegment = (tab: string) => (tab === 'Overview' ? '' : `/${tab.toLowerCase()}`)

/** Maps a URL segment to a tab label; an unknown segment falls back to the first tab. */
export const resolveTab = (tabs: readonly string[], segment?: string) =>
  tabs.find((t) => t.toLowerCase() === segment?.toLowerCase()) ?? tabs[0]!
