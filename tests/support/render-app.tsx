import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AppShell } from '../../src/app/AppShell'
import { createRoutes } from '../../src/app/router'
import { UiProvider } from '../../src/components/UiProvider'
import type { Repository } from '../../src/data/repository'
import { forgetStickyState } from '../../src/lib/sticky-state'
import { WorkspaceContext } from '../../src/data/workspace-context'
import { fixturePrefs, fixtureProfile, fixtureWorkspace } from './fixture'

const ok = async () => ({ error: '', id: 'f1' })

/** Renders the real routes and shell over fixture data, without a session or network. */
export function renderApp(path: string, ws = fixtureWorkspace, repo: Partial<Repository> = {}) {
  function Shell() {
    const [prefs, setPrefsState] = useState(fixturePrefs)
    return (
      <WorkspaceContext value={{
        ws, prefs, drafts: [], summaries: null, profile: fixtureProfile, issue: '', retry() {}, saveProfile: ok,
        setPrefs: (patch) => setPrefsState((p) => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) })),
        repo: { ask: async () => ({ problem: 'off' }), summarize: async () => ({ problem: 'off' }), listChats: async () => [], readChat: async () => null, renameChat: ok, deleteChat: ok, deleteAllChats: ok, saveDraft: ok, discardDraft: ok, restoreDraft: ok, create: ok, update: ok, swap: ok, remove: ok, insert: ok, patch: ok, discard: ok, addRequirements: ok, link: async () => ({ error: '', created: 1 }), attach: ok, detach: ok, replace: ok,
          upload: async () => ({ error: '', added: 1 }), ...repo },
      }}>
        <UiProvider><AppShell /></UiProvider>
      </WorkspaceContext>
    )
  }
  forgetStickyState()
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={createMemoryRouter(createRoutes(<Shell />), { initialEntries: [path] })} />
    </QueryClientProvider>)
}
