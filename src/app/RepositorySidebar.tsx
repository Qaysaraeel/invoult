import type { CSSProperties, ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { useUi } from '../components/ui-context'
import { folderColors } from '../data/colors'
import { byId, competitionsGroupId, innovationEntries, ordered } from '../data/selectors'
import type { Innovation } from '../data/types'
import { useWorkspace } from '../data/workspace-context'
import { useRecordMenu, type RecordRef } from '../features/repository/actions'
import { useDragSource, useDropTarget } from '../features/repository/drag'
import { RecordForm } from '../features/repository/RecordForm'
import { RecordMenuButton } from '../features/repository/RecordMenuButton'
import { paths, resolveTab, useRoute } from './route'
import { SearchDialog } from './SearchDialog'
import { t } from '../lib/language'

export function RepositorySidebar() {
  const navigate = useNavigate()
  const route = useRoute()
  const { openDialog } = useUi()
  const { ws, prefs, profile } = useWorkspace()
  const root = useDropTarget(null)

  const favorites: RecordRef[] = [
    ...ordered(ws.folders, 'manual').filter((f) => f.pinned).map((item) => ({ type: 'folder' as const, item })),
    ...ordered(ws.innovations, 'manual').filter((p) => p.pinned).map((item) => ({ type: 'innovation' as const, item })),
  ]

  return (
    <aside className="sidebar" id="repositorySidebar" aria-label={t('Innovation repository')}>
      <div className="brand">
        <div className="brand-text">
          <div className="brand-name">invoult.</div>
          <div className="brand-sub">{profile.workspace_label}</div>
        </div>
      </div>
      <button type="button" className="search-trigger" aria-label={t('Search')} onClick={() => openDialog(<SearchDialog />)}>
        <span className="search-icon"><Icon name="search" /></span><span>{t('Search workspace')}</span><kbd className="shortcut">⌘ K</kbd>
      </button>
      <div className="side-scroll">
        {favorites.length > 0 && (
          <div className="favorite-list">
            <div className="label">{t('Favorites')}</div>
            {favorites.map(({ type, item }) => (
              <button key={item.id} type="button" title={item.name}
                className={`favorite-row ${route.page === type && route.id === item.id ? 'selected' : ''}`}
                onClick={() => navigate(paths[type](item.id))}>
                <Icon name="star" /><span>{item.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="tree">
          <div className="label">
            {t('Folders')}{' '}
            <button type="button" className="iconbtn" title={t('New folder')} aria-label={t('New folder')}
              onClick={() => openDialog(<RecordForm type="folder" />)}><Icon name="plus" /></button>
          </div>
          <button type="button" className={`repository-root ${route.page === 'innovations' ? 'selected' : ''} ${root.className}`} {...root.props}
            onClick={() => navigate('/innovations')}>
            <Icon name="folder" /><span>{t('All innovations')}</span><span className="tree-count">{ws.innovations.length}</span>
          </button>
          <div>
            <FolderBranch parentId={null} />
            {ordered(ws.innovations.filter((p) => !p.folder_id), prefs.repoSort).map((p) => <InnovationBranch key={p.id} innovation={p} />)}
          </div>
        </div>
      </div>
      <div className="side-bottom">
        <div className="profile">
          <div className="avatar">{(Array.from(profile.display_name.trim())[0] ?? 'I').toUpperCase()}</div>
          <div><strong>{profile.display_name}</strong><small>{profile.workspace_label}</small></div>
        </div>
      </div>
    </aside>
  )
}

function Chevron({ id, name }: { id: string; name: string }) {
  const { ws, prefs, setPrefs } = useWorkspace()
  const open = prefs.expanded.includes(id)
  const toggle = () => setPrefs(({ expanded }) => {
    if (expanded.includes(id)) return { expanded: expanded.filter((x) => x !== id) }
    // Opening an innovation also opens its Competitions group.
    const added = byId(ws.innovations, id) ? [id, competitionsGroupId(id)] : [id]
    return { expanded: [...new Set([...expanded, ...added])] }
  })
  return (
    <button type="button" className="chevron" aria-label={t(open ? 'Collapse {name}' : 'Expand {name}', { name })} aria-expanded={open} onClick={toggle}>
      <Icon name={open ? 'down' : 'right'} />
    </button>
  )
}

function RecordRow({ record, className, children }: { record: RecordRef; className: string; children: ReactNode }) {
  const menu = useRecordMenu(record)
  const drag = useDragSource(record)
  return (
    <div className={`tree-row ${className} ${drag.className}`} onContextMenu={menu.onContextMenu} {...drag.props}>
      {children}
      <RecordMenuButton name={record.item.name} onOpen={menu.open} />
    </div>
  )
}

/** The drop zone wraps the row only, so it does not cover the folder's children. */
function FolderDropZone({ folderId, children }: { folderId: string; children: ReactNode }) {
  const drop = useDropTarget(folderId)
  return <div className={drop.className} {...drop.props}>{children}</div>
}

function FolderBranch({ parentId }: { parentId: string | null }) {
  const navigate = useNavigate()
  const route = useRoute()
  const { ws, prefs } = useWorkspace()
  return ordered(ws.folders.filter((f) => f.parent_id === parentId), prefs.repoSort).map((folder) => {
    const innovations = ordered(ws.innovations.filter((p) => p.folder_id === folder.id), prefs.repoSort)
    const count = innovations.length + ws.folders.filter((f) => f.parent_id === folder.id).length
    return (
      <div key={folder.id}>
        <FolderDropZone folderId={folder.id}><RecordRow record={{ type: 'folder', item: folder }} className={route.page === 'folder' && route.id === folder.id ? 'selected' : ''}>
          <Chevron id={folder.id} name={folder.name} />
          <span style={{ '--fc': folderColors[folder.color][0] } as CSSProperties}><Icon name="folder" className="folder-mini" /></span>
          <button type="button" className="tree-name" title={folder.name} onClick={() => navigate(paths.folder(folder.id))}>{folder.name}</button>
          <span className="tree-count">{count}</span>
        </RecordRow></FolderDropZone>
        {prefs.expanded.includes(folder.id) && (
          <div className="children">
            <FolderBranch parentId={folder.id} />
            {innovations.map((p) => <InnovationBranch key={p.id} innovation={p} />)}
          </div>
        )}
      </div>
    )
  })
}

function InnovationBranch({ innovation }: { innovation: Innovation }) {
  const navigate = useNavigate()
  const route = useRoute()
  const { ws, prefs } = useWorkspace()
  const groupId = competitionsGroupId(innovation.id)
  const entries = innovationEntries(ws, innovation.id)
  const selected = route.page === 'innovation' && route.id === innovation.id
  const onCompetitionsTab = resolveTab(['Overview', 'Competitions'], route.tab) === 'Competitions'
  return (
    <>
      <RecordRow record={{ type: 'innovation', item: innovation }} className={`project-tree-row ${selected && !onCompetitionsTab ? 'selected' : ''}`}>
        <Chevron id={innovation.id} name={innovation.name} />
        <Icon name="folder" className="folder-mini" />
        <button type="button" className="tree-name" title={innovation.name} onClick={() => navigate(paths.innovation(innovation.id))}>{innovation.name}</button>
      </RecordRow>
      {prefs.expanded.includes(innovation.id) && (
        <div className="children project-branches">
          <div className={`tree-row tree-group ${selected && onCompetitionsTab ? 'selected' : ''}`}>
            <Chevron id={groupId} name={`${innovation.name} competitions`} />
            <Icon name="folder" className="folder-mini" />
            <button type="button" className="tree-name" title={t('Competitions')}
              onClick={() => navigate(paths.innovation(innovation.id, 'Competitions'))}>{t('Competitions')}</button>
            <span className="tree-count">{entries.length}</span>
          </div>
          {prefs.expanded.includes(groupId) && entries.length > 0 && (
            <div className="children competition-branches">
              {entries.map((entry) => {
                const name = byId(ws.competitions, entry.competition_id)?.name ?? ''
                return (
                  <div key={entry.id} className={`tree-row competition-tree-row ${route.page === 'entry' && route.entryId === entry.id ? 'selected' : ''}`}>
                    <Icon name="trophy" className="folder-mini" />
                    <button type="button" className="tree-name" title={name}
                      onClick={() => navigate(paths.entry(entry.competition_id, entry.id))}>{name}</button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </>
  )
}
