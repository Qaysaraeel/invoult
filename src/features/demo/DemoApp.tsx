import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { isValidElement, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { AppShell } from '../../app/AppShell'
import { createRoutes } from '../../app/router'
import { SearchDialog } from '../../app/SearchDialog'
import { useUi } from '../../components/ui-context'
import { UiProvider } from '../../components/UiProvider'
import { WorkspaceContext, type WorkspaceStore } from '../../data/workspace-context'
import { setLanguage } from '../../lib/language'
import { AchievementDialog } from '../achievements/Achievements'
import { DayDialog } from '../calendar/Calendar'
import { PreviewDialog } from '../innovation/PreviewDialog'
import { Notifications } from '../notifications/NotificationBell'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { demoPrefs, demoProfile, demoWorkspace } from './data'
import { SignUpDialog, SignUpPage } from './SignUp'
import { demoRepository } from './store'

/** The real app over example data, for looking around. */
export function DemoApp() {
  const [router] = useState(() => {
    setLanguage('id')
    document.title = 'Demo Invoult'
    // Without the login and superadmin pages.
    const app = createRoutes(<DemoShell />).find((route) => route.element)!
    for (const route of app.children!) if (['/settings', '/plan', '/start'].includes(route.path!)) route.Component = SignUpPage
    return createBrowserRouter([app], { basename: '/demo' })
  })
  return <RouterProvider router={router} />
}

// Everything else that opens is a form or a question before a change.
const VIEWS: unknown[] = [SearchDialog, TaskDrawer, AchievementDialog, DayDialog, PreviewDialog, Notifications]
const onlyViews = (node: ReactNode) => (isValidElement(node) && VIEWS.includes(node.type) ? node : <SignUpDialog />)

// Set by SignUpOpener: the repository is outside UiProvider.
let askToSignUp = () => {}
const repo = demoRepository(() => askToSignUp())

function DemoShell() {
  // Plans are not loaded here, so their queries fail at once and nothing is limited.
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }))
  const [ws] = useState(demoWorkspace)
  const [prefs, setPrefsState] = useState(() => demoPrefs(document.body.classList.contains('dark')))
  const setPrefs = useCallback<WorkspaceStore['setPrefs']>((patch) =>
    setPrefsState((p) => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch) })), [])
  // The landing page shows a running mascot until now.
  useEffect(() => { window.parent.postMessage('invoult-demo-ready', location.origin) }, [])
  return (
    <QueryClientProvider client={client}>
      <WorkspaceContext value={{
        ws, drafts: [], prefs, setPrefs, profile: demoProfile, saveProfile: async () => ({ error: '' }),
        repo, summaries: null, issue: '', retry() {},
      }}>
        <UiProvider guard={onlyViews}><SignUpOpener /><AppShell /></UiProvider>
      </WorkspaceContext>
    </QueryClientProvider>
  )
}

function SignUpOpener() {
  const { openDialog } = useUi()
  useEffect(() => { askToSignUp = () => openDialog(<SignUpDialog />) }, [openDialog])
  return null
}
