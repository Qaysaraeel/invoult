import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useUi } from '../components/ui-context'
import { byId, pathToReveal } from '../data/selectors'
import { useWorkspace } from '../data/workspace-context'
import { Assistant } from '../features/assistant/Assistant'
import { ChatProvider } from '../features/assistant/ChatProvider'
import { IconRail } from './IconRail'
import { RepositorySidebar } from './RepositorySidebar'
import { useRoute } from './route'
import { SearchDialog } from './SearchDialog'
import { Topbar } from './Topbar'
import { useMediaQuery } from './use-media-query'
import { isDemo } from '../lib/demo'
import { t } from '../lib/language'

export function AppShell() {
  const { ws, prefs, setPrefs, issue, retry } = useWorkspace()
  const { openDialog, closeOverlay, closeMenu } = useUi()
  const { page, id, entryId } = useRoute()
  const { key: locationKey } = useLocation()
  const mobile = useMediaQuery('(max-width: 680px)')
  // Tied to one navigation: moving to another page closes the mobile sidebar.
  const [treeOpenAt, setTreeOpenAt] = useState<string | null>(null)
  const mobileTreeOpen = mobile && treeOpenAt === locationKey
  if (!mobile && treeOpenAt !== null) setTreeOpenAt(null)
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => { 
    document.body.classList.toggle('dark', prefs.dark)
    // main.tsx reads this before the profile has loaded, to avoid a light flash.
    if (!isDemo) localStorage.setItem('invoult-dark', String(prefs.dark))
  }, [prefs.dark])

  useEffect(() => { closeOverlay(); closeMenu() }, [locationKey, closeOverlay, closeMenu])

  const recordKey = `${page}/${id ?? ''}/${entryId ?? ''}`
  useEffect(() => {
    content.current?.scrollTo?.(0, 0)
    const reveal = pathToReveal(ws, {
      folderId: page === 'folder' ? id : undefined,
      innovationId: page === 'innovation' ? id : page === 'entry' ? byId(ws.entries, entryId)?.innovation_id : null,
    })
    if (reveal.length) setPrefs(({ expanded }) => ({ expanded: [...new Set([...expanded, ...reveal])] }))
    // Only when another record opens: re-running on data changes would undo a manual collapse.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordKey])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        // A drawer may hold unsaved edits.
        if (document.querySelector('.ws-drawer')) return
        setTreeOpenAt(null)
        openDialog(<SearchDialog />)
      } else if (e.key === 'Escape') setTreeOpenAt(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [openDialog])

  const toggleSidebar = () => {
    if (mobile) setTreeOpenAt(mobileTreeOpen ? null : locationKey)
    else setPrefs({ collapsed: !prefs.collapsed })
  }

  return (
    <ChatProvider><div className={`app ${prefs.collapsed ? 'collapsed' : ''} ${mobileTreeOpen ? 'mobile-tree-open' : ''}`} id="app">
      <IconRail />
      <button type="button" className="mobile-tree-backdrop" aria-label={t('Close repository sidebar')} onClick={() => setTreeOpenAt(null)} />
      <RepositorySidebar />
      <main className="main">
        <Topbar sidebarOpen={mobile ? mobileTreeOpen : !prefs.collapsed} onToggleSidebar={toggleSidebar} />
        {issue && (
          <div className="storage-warning" role="status">
            <div className="storage-text">{issue}</div>
            <button type="button" className="btn" onClick={retry}>{t('Retry')}</button>
          </div>
        )}
        <div className="content" ref={content}><div className="wrap"><Outlet /></div></div>
      </main>
      <Assistant />
    </div></ChatProvider>
  )
}
