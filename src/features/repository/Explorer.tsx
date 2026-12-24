import { useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Icon } from '../../components/Icon'
import { EmptyState, PageHeading, Pill, RecordIcon, Section } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { folderColors } from '../../data/colors'
import { byId, folderLabel, folderPath, ordered } from '../../data/selectors'
import type { Folder, Innovation, RepoSort } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { useRecordMenu } from './actions'
import { useDragSource, useDropTarget } from './drag'
import { RecordForm } from './RecordForm'
import { RecordMenuButton } from './RecordMenuButton'
import { t, type TextKey } from '../../lib/language'

export const SORTS: [RepoSort, TextKey][] = [['manual', 'Manual order'], ['name-asc', 'Name A–Z'], ['name-desc', 'Name Z–A'], ['recent', 'Last updated']]

/** The Innovations page and, with a folder id in the URL, the page of that folder. */
export function ExplorerPage() {
  const { page, id } = useRoute()
  const folder = byId(useWorkspace().ws.folders, id)
  if (page === 'folder' && !folder) return <EmptyState title={t('Folder not found')} desc={t('Return to the repository.')} />
  // The key clears the search box when another folder opens.
  return <Explorer key={id ?? 'root'} folder={folder} />
}

function Explorer({ folder }: { folder?: Folder }) {
  const { ws, prefs, setPrefs } = useWorkspace()
  const { openDialog } = useUi()
  const [query, setQuery] = useState('')
  const q = query.toLowerCase().trim()
  const matches = (...parts: string[]) => !q || parts.join(' ').toLowerCase().includes(q)
  const folders = ordered(ws.folders.filter((f) => f.parent_id === (folder?.id ?? null) && matches(f.name, f.description)), prefs.repoSort)
  // The root lists every innovation; a folder lists only its own.
  const innovations = ordered(ws.innovations.filter((p) => (!folder || p.folder_id === folder.id) && matches(p.name, p.short_description, p.status)), prefs.repoSort)
  const newFolder = () => openDialog(<RecordForm type="folder" />)

  return (
    <>
      <PageHeading title={folder?.name ?? t('Innovations')} sub={folder ? folder.description : t('Organize and access your innovation repository.')}
        actions={<>
          {folder && <FolderActions folder={folder} />}
          <button type="button" className="btn" onClick={newFolder}><Icon name="folderPlus" />{t('New folder')}</button>
          <button type="button" className="btn primary" onClick={() => openDialog(<RecordForm type="innovation" />)}><Icon name="plus" />{t('New innovation')}</button>
        </>} />
      <div className="toolbar">
        <span className="repo-summary">{t('{folders} folders · {innovations} innovations', { folders: folders.length, innovations: innovations.length })}</span>
        <div className="repo-tools">
          <label className="repo-search"><Icon name="search" />
            <input aria-label={t('Search in repository')} placeholder={t('Search this view')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="repo-sort" aria-label={t('Sort repository')} value={prefs.repoSort} onChange={(e) => setPrefs({ repoSort: e.target.value as RepoSort })}>
            {SORTS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </select>
          <div className="seg">
            {(['grid', 'list'] as const).map((view) => (
              <button key={view} type="button" className={prefs.view === view ? 'on' : ''} aria-label={view === 'grid' ? t('Grid view') : t('List view')}
                aria-pressed={prefs.view === view} onClick={() => setPrefs({ view })}><Icon name={view} /></button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <Section title={t('Folders')}>
          {!folders.length && q ? <EmptyState title={t('No matching folders')} desc={t('Try a different search.')} />
            : prefs.view === 'list' ? (
              <div className="surface">
                {folders.map((f) => <FolderRow key={f.id} folder={f} />)}
                {!q && <button type="button" className="folder-list-row" onClick={newFolder}><Icon name="folderPlus" />{t('New folder')}</button>}
              </div>
            ) : (
              <div className="folder-grid">
                {folders.map((f) => <FolderCard key={f.id} folder={f} />)}
                {!q && <button type="button" className="folder-card folder-new" onClick={newFolder}><Icon name="folderPlus" /><b>{t('New folder')}</b></button>}
              </div>
            )}
        </Section>
        <Section title={t('Innovations')}>
          {innovations.length ? <InnovationTable innovations={innovations} />
            : q ? <EmptyState title={t('No matching innovations')} desc={t('Try a different search.')} icon="layers" />
              : <EmptyState title={t('No innovations yet')} desc={t('Create an innovation to start collecting your work.')} />}
        </Section>
      </div>
    </>
  )
}

const PinMarker = () => <span className="pin-inline" role="img" aria-label={t('Pinned')}><Icon name="pin" /></span>

function FolderActions({ folder }: { folder: Folder }) {
  const menu = useRecordMenu({ type: 'folder', item: folder })
  return (
    <button type="button" className="btn" aria-label={t('Folder actions')} title={t('Folder actions')} aria-haspopup="menu"
      onClick={(e) => menu.open(e.currentTarget)}><Icon name="more" /></button>
  )
}

function folderStyles({ color }: Folder) {
  const [back, front, light, tint] = folderColors[color]
  return { '--back': back, '--front': front, '--light': light, '--tint': tint, '--fc': back } as CSSProperties
}

/** Everything a folder tile and a folder row share. */
function useFolderItem(folder: Folder) {
  const navigate = useNavigate()
  const { ws } = useWorkspace()
  const record = { type: 'folder', item: folder } as const
  return {
    menu: useRecordMenu(record), drag: useDragSource(record), drop: useDropTarget(folder.id),
    label: folderLabel(ws, folder), open: () => navigate(paths.folder(folder.id)),
  }
}

export function FolderCard({ folder }: { folder: Folder }) {
  const { menu, drag, drop, label, open } = useFolderItem(folder)
  return (
    <div className={`folder-tile ${drop.className}`} onContextMenu={menu.onContextMenu} {...drop.props}>
      <button type="button" className={`folder-card ${drag.className}`} style={folderStyles(folder)} aria-label={`${folder.name}, ${label}`}
        title={folder.description || folder.name} onClick={open} {...drag.props}>
        <div className="folder-art" aria-hidden="true">
          <div className="folder-model">
            <div className="folder-back" />
            {label !== t('{n} innovations', { n: 0 }) && <><div className="folder-paper" /><div className="folder-paper second" /></>}
            <div className="folder-face">{folder.icon !== 'none' && <span className="folder-emblem"><Icon name={folder.icon} /></span>}</div>
          </div>
        </div>
        <div className="folder-caption"><b>{folder.name}</b></div>
        <div className="folder-meta">{label}</div>
      </button>
      {folder.pinned && <span className="pin-indicator" role="img" aria-label={t('Pinned')}><Icon name="pin" /></span>}
      <RecordMenuButton name={folder.name} onOpen={menu.open} />
    </div>
  )
}

function FolderRow({ folder }: { folder: Folder }) {
  const { menu, drag, drop, label, open } = useFolderItem(folder)
  return (
    <div className={`folder-row-wrap ${drop.className}`} onContextMenu={menu.onContextMenu} {...drop.props}>
      <button type="button" className={`folder-list-row ${drag.className}`} style={folderStyles(folder)} onClick={open} {...drag.props}>
        <Icon name="folder" /><b>{folder.name}</b>{folder.pinned && <PinMarker />}<small>{label}</small><Icon name="right" />
      </button>
      <RecordMenuButton name={folder.name} onOpen={menu.open} />
    </div>
  )
}

export function InnovationTable({ innovations }: { innovations: Innovation[] }) {
  return (
    <div className="surface">
      <table className="table project-table">
        <thead><tr><th>{t('Name')}</th><th>{t('Status')}</th><th className="folder-column">{t('Folder')}</th><th className="action-cell" aria-label={t('Actions')} /></tr></thead>
        <tbody>{innovations.map((p) => <InnovationRow key={p.id} innovation={p} />)}</tbody>
      </table>
    </div>
  )
}

function InnovationRow({ innovation }: { innovation: Innovation }) {
  const navigate = useNavigate()
  const { ws } = useWorkspace()
  const record = { type: 'innovation', item: innovation } as const
  const menu = useRecordMenu(record)
  const drag = useDragSource(record)
  const open = () => navigate(paths.innovation(innovation.id))
  return (
    <tr className={drag.className} tabIndex={0} aria-label={t('Open {name}', { name: innovation.name })} onClick={open} onContextMenu={menu.onContextMenu}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} {...drag.props}>
      <td>
        <div className="project-cell">
          <RecordIcon color={innovation.color}>{innovation.name.charAt(0).toUpperCase()}</RecordIcon>
          <div><b>{innovation.name}{innovation.pinned && <PinMarker />}</b><small>{innovation.short_description}</small></div>
        </div>
      </td>
      <td><Pill status={innovation.status} /></td>
      <td className="muted folder-column" title={folderPath(ws.folders, innovation.folder_id)}>{byId(ws.folders, innovation.folder_id)?.name ?? t('Unfiled')}</td>
      <td className="action-cell"><RecordMenuButton name={innovation.name} onOpen={menu.open} /></td>
    </tr>
  )
}
