import { Navigate, Outlet, useLocation } from 'react-router'
import { AppShell } from '../../app/AppShell'
import { StatusScreen } from '../../components/StatusScreen'
import { UiProvider } from '../../components/UiProvider'
import { WorkspaceProvider } from '../../data/WorkspaceProvider'
import { useSession } from './use-session'
import { t } from '../../lib/language'

export function ProtectedApp() {
  const session = useSession()
  const { pathname, search } = useLocation()
  if (session === undefined) return <StatusScreen title={t('Loading workspace…')} />
  if (!session) return <Navigate to="/login" replace state={{ from: pathname + search }} />
  return (
    <WorkspaceProvider key={session.user.id} user={session.user}>
      {/* Choosing the first plan comes before the workspace. */}
      <UiProvider>{pathname === '/start' ? <Outlet /> : <AppShell />}</UiProvider>
    </WorkspaceProvider>
  )
}
