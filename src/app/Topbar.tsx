import { Fragment, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { useUi } from '../components/ui-context'
import { byId, entryName, folderChain } from '../data/selectors'
import { useWorkspace } from '../data/workspace-context'
import { NotificationBell } from '../features/notifications/NotificationBell'
import { useDropTarget } from '../features/repository/drag'
import { CreateDialog } from './CreateDialog'
import { paths, useRoute, type Page } from './route'
import { SearchDialog } from './SearchDialog'
import { t, type TextKey } from '../lib/language'

const PAGE_LABELS: Partial<Record<Page, TextKey>> = {
  home: 'Home', chat: 'AI chat', innovations: 'Innovations', competitions: 'Competitions', tasks: 'Tasks',
  calendar: 'Calendar', achievements: 'Achievements', settings: 'Settings', plan: 'Plans & credits',
}

export function Topbar({ sidebarOpen, onToggleSidebar }: { sidebarOpen: boolean; onToggleSidebar: () => void }) {
  const { openDialog } = useUi()
  return (
    <header className="topbar">
      <button type="button" className="iconbtn" id="topCollapse" title={t('Toggle repository sidebar')} aria-controls="repositorySidebar"
        aria-label={t(sidebarOpen ? 'Collapse repository sidebar' : 'Expand repository sidebar')} aria-expanded={sidebarOpen}
        onClick={onToggleSidebar}><Icon name="panel" /></button>
      <Breadcrumbs />
      <div className="spacer" />
      <button type="button" className="iconbtn top-search" aria-label={t('Search workspace')} title={t('Search workspace')}
        onClick={() => openDialog(<SearchDialog />)}><Icon name="search" /></button>
      <NotificationBell />
      <button type="button" className="btn primary" onClick={() => openDialog(<CreateDialog />)} aria-label={t('Create new')}>
        <Icon name="plus" /><span className="label-text">{t('Create new')}</span><Icon name="down" />
      </button>
    </header>
  )
}

function Breadcrumbs() {
  const navigate = useNavigate()
  const { page, id, entryId } = useRoute()
  const { ws } = useWorkspace()

  const trail: { label: string; to: string; className?: string }[] = []
  let current: string = t(PAGE_LABELS[page] ?? 'Not found')
  if (page === 'folder' || page === 'innovation') {
    trail.push({ label: t('Innovations'), to: '/innovations' })
    const innovation = page === 'innovation' ? byId(ws.innovations, id) : undefined
    const chain = folderChain(ws.folders, page === 'folder' ? id : innovation?.folder_id)
    const folder = page === 'folder' ? chain.pop() : undefined
    trail.push(...chain.map((f) => ({ label: f.name, to: paths.folder(f.id) })))
    current = (folder ?? innovation)?.name ?? t('Not found')
  } else if (page === 'competition' || page === 'entry') {
    trail.push({ label: t('Competitions'), to: '/competitions' })
    const competition = byId(ws.competitions, id)
    current = competition?.name ?? t('Not found')
    if (page === 'entry' && competition) {
      trail.push({ label: competition.name, to: paths.competition(competition.id, 'Entries'), className: 'cw-breadcrumb-entry' })
      const entry = byId(ws.entries, entryId)
      current = entry ? entryName(ws, entry) : t('Not found')
    }
  }

  const root = useDropTarget(null)

  const crumb = (label: ReactNode, to: string, className = '') => (
    <button type="button" className={to === '/innovations' ? root.className : className} onClick={() => navigate(to)}
      {...(to === '/innovations' ? root.props : {})}>{label}</button>
  )
  return (
    <nav className="breadcrumbs" aria-label={t('Breadcrumbs')}>
      {crumb(t('Workspace'), '/dashboard')}
      {trail.map((t) => <Fragment key={t.to}><Icon name="right" />{crumb(t.label, t.to, t.className)}</Fragment>)}
      <Icon name="right" /><b aria-current="page">{current}</b>
    </nav>
  )
}
