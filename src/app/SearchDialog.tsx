import { useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/icons'
import { Dialog } from '../components/Overlay'
import { useUi } from '../components/ui-context'
import { searchWorkspace, type SearchResult } from '../data/selectors'
import { useWorkspace } from '../data/workspace-context'
import { AchievementDialog } from '../features/achievements/Achievements'
import { TaskDrawer } from '../features/tasks/TaskDrawer'
import { paths } from './route'
import { t, type TextKey } from '../lib/language'

const TYPES: Record<SearchResult['type'], { label: TextKey; icon: IconName; to?: (r: SearchResult) => string }> = {
  folder: { label: 'Folder', icon: 'folder', to: (r) => paths.folder(r.id) },
  innovation: { label: 'Innovation', icon: 'layers', to: (r) => paths.innovation(r.id) },
  competition: { label: 'Competition', icon: 'trophy', to: (r) => paths.competition(r.id) },
  entry: { label: 'Entry', icon: 'trophy', to: (r) => paths.entry(r.competitionId!, r.id) },
  task: { label: 'Task', icon: 'tasks' },
  achievement: { label: 'Achievement', icon: 'award' },
}

export function SearchDialog() {
  const navigate = useNavigate()
  const { closeOverlay, openDialog, openDrawer } = useUi()
  const { ws } = useWorkspace()
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const results = searchWorkspace(ws, query)
  const open = (r: SearchResult) => {
    if (r.type === 'task') openDrawer(<TaskDrawer id={r.id} />)
    else if (r.type === 'achievement') openDialog(<AchievementDialog id={r.id} />)
    else { closeOverlay(); navigate(TYPES[r.type].to!(r)) }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === input.current && results[0]) {
      e.preventDefault()
      open(results[0])
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const buttons = [...list.current!.querySelectorAll('button')]
    if (!buttons.length) return
    e.preventDefault()
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = i < 0 ? (e.key === 'ArrowDown' ? 0 : buttons.length - 1) : i + (e.key === 'ArrowDown' ? 1 : -1)
    ;(buttons[next] ?? input.current)?.focus()
  }

  return (
    <Dialog title={t('Search workspace')}>
      <div onKeyDown={onKeyDown}>
        <input ref={input} className="search-box" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off"
          aria-label={t('Search workspace')} placeholder={t('Search folders, innovations, competitions, tasks or achievements…')} />
        <div ref={list} style={{ marginTop: 10 }}>
          {results.map((r) => (
            <button key={`${r.type}-${r.id}`} type="button" className="result" title={r.name} onClick={() => open(r)}>
              <Icon name={TYPES[r.type].icon} /><b>{r.name}</b><small>{t(TYPES[r.type].label)}</small>
            </button>
          ))}
          {!results.length && <p className="muted" style={{ padding: 13 }}>{t('No matching results.')}</p>}
        </div>
      </div>
    </Dialog>
  )
}
