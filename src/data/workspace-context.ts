import { createContext, useContext } from 'react'
import type { Outcome, Repository } from './repository'
import type { AiDraft, Prefs, Profile, WeeklySummary, Workspace } from './types'

export type WorkspaceStore = {
  ws: Workspace
  profile: Profile
  prefs: Prefs
  setPrefs: (patch: Partial<Prefs> | ((prefs: Prefs) => Partial<Prefs>)) => void
  saveProfile: (profile: Profile) => Promise<Outcome>
  repo: Repository
  /** Waiting drafts, or null while they are loading or could not be loaded. */
  drafts: AiDraft[] | null
  /** Newest first, or null while they are loading, could not be loaded, or the assistant is off. */
  summaries: WeeklySummary[] | null
  /** Connection or sync problem to show above the page, or ''. */
  issue: string
  retry: () => void
}

export const WorkspaceContext = createContext<WorkspaceStore | null>(null)

export function useWorkspace() {
  const store = useContext(WorkspaceContext)
  if (!store) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return store
}
