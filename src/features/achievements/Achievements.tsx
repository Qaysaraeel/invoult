import { useState } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/Icon'
import { ExternalLink, Meta } from '../../components/Meta'
import { Dialog } from '../../components/Overlay'
import { ActionButton, EmptyState, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { achievementLabel, byId, inContext, latestFirst } from '../../data/selectors'
import type { Achievement, Innovation, Workspace } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel } from '../../lib/format'
import { useStickyState } from '../../lib/sticky-state'
import { AchievementForm, LEVELS } from './AchievementForm'
import { t } from '../../lib/language'

const SORTS = {
  recent: latestFirst,
  oldest: (a: Achievement, b: Achievement) => latestFirst(b, a),
  name: (a: Achievement, b: Achievement) => a.name.localeCompare(b.name),
}

function NewButton() {
  const { openDialog } = useUi()
  return <ActionButton label={t('New achievement')} icon="plus" className="btn primary" onClick={() => openDialog(<AchievementForm />)} />
}

export function AchievementsPage() {
  const { ws } = useWorkspace()
  const [f, setFilters] = useStickyState('achievement-filters', { query: '', archive: 'active', level: 'all', sort: 'recent' as keyof typeof SORTS })
  const q = f.query.trim().toLowerCase()
  const list = ws.achievements.filter((a) =>
    (f.archive === 'all' || a.archived === (f.archive === 'archived'))
    && (f.level === 'all' || a.level === f.level)
    && (!q || [a.name, a.result, a.organizer, a.level, t(a.level), a.notes, achievementLabel(ws, a)].join(' ').toLowerCase().includes(q)),
  ).sort(SORTS[f.sort])
  return (
    <>
      <PageHeading title={t('Achievements')} sub={t('Keep your results and supporting evidence in one place.')} actions={<NewButton />} />
      <div className="ach-controls">
        <label className="repo-search"><Icon name="search" />
          <input aria-label={t('Search achievements')} placeholder={t('Search achievements')} value={f.query} onChange={(e) => setFilters({ ...f, query: e.target.value })} />
        </label>
        <select className="repo-sort" aria-label={t('Achievement archive filter')} value={f.archive} onChange={(e) => setFilters({ ...f, archive: e.target.value })}>
          <option value="active">{t('Active records')}</option><option value="archived">{t('Archived')}</option><option value="all">{t('All records')}</option>
        </select>
        <select className="repo-sort" aria-label={t('Achievement level')} value={f.level} onChange={(e) => setFilters({ ...f, level: e.target.value })}>
          <option value="all">{t('All levels')}</option>{LEVELS.map((l) => <option key={l} value={l}>{t(l)}</option>)}
        </select>
        <select className="repo-sort" aria-label={t('Sort achievements')} value={f.sort} onChange={(e) => setFilters({ ...f, sort: e.target.value as keyof typeof SORTS })}>
          <option value="recent">{t('Most recent')}</option><option value="oldest">{t('Oldest first')}</option><option value="name">{t('Name A–Z')}</option>
        </select>
        <span className="ach-count">{t('{n} records', { n: list.length })}</span>
      </div>
      <List items={list} />
    </>
  )
}

export function InnovationAchievements({ innovation }: { innovation: Innovation }) {
  const { ws } = useWorkspace()
  return (
    <>
      <div className="cw-toolbar"><h2>{t('Achievements')}</h2><NewButton /></div>
      <List items={ws.achievements.filter((a) => !a.archived && inContext(ws, a, `innovation:${innovation.id}`)).sort(latestFirst)} />
    </>
  )
}

function List({ items }: { items: Achievement[] }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  if (!items.length) return <EmptyState title={t('No achievements found')} desc={t('Add an achievement or change the filters.')} icon="award" />
  return (
    <div className="surface ach-list">
      {items.map((a) => {
        const context = achievementLabel(ws, a)
        const open = () => openDialog(<AchievementDialog id={a.id} />)
        const sub = [a.level !== 'Unspecified' && t(a.level), context !== t('Standalone') && context, a.organizer].filter(Boolean).join(' · ')
        return (
          <div key={a.id} className="ach-row">
            <button type="button" className="ach-open" onClick={open}>
              <div className="ach-emblem"><Icon name="award" /></div>
              <div><strong>{a.name}</strong><small>{sub || t('Standalone achievement')}</small></div>
            </button>
            {a.archived && <span className="pill">{t('Archived')}</span>}
            <span className="pill green ach-result" title={a.result}>{a.result || t('Recorded')}</span>
            <span className="ach-date">{a.achieved_date ? dateLabel(a.achieved_date) : '—'}</span>
            <ActionButton small label={t('View achievement')} icon="right" onClick={open} />
          </div>
        )
      })}
    </div>
  )
}

function pathOf(ws: Workspace, a: Achievement) {
  const entry = byId(ws.entries, a.entry_id)
  if (entry) return paths.entry(entry.competition_id, entry.id, 'Results')
  if (a.competition_id) return paths.competition(a.competition_id, 'Results')
  return a.innovation_id && paths.innovation(a.innovation_id, 'Achievements')
}

export function AchievementDialog({ id }: { id: string }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, closeOverlay, toast } = useUi()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const a = byId(ws.achievements, id)
  if (!a) return <Dialog title={t('Achievement details')}><p className="muted">{t('This achievement no longer exists.')}</p></Dialog>
  const to = pathOf(ws, a)
  const label = achievementLabel(ws, a)
  const archive = async () => {
    setPending(true)
    const { error } = await repo.patch('achievements', a.id, { archived: !a.archived })
    setPending(false)
    if (!error) closeOverlay()
    toast(error || (a.archived ? t('Achievement restored.') : t('Achievement archived.')))
  }
  return (
    <Dialog title={t('Achievement details')}>
      <div className="ach-detail-head"><div className="ach-emblem"><Icon name="award" /></div><div><h2>{a.name}</h2><p>{a.result}</p></div></div>
      {a.archived && <span className="pill">{t('Archived')}</span>}
      <div className="ach-data">
        <Meta label={t('Linked workspace')}>
          {to ? <button type="button" className="cw-overview-link" onClick={() => { closeOverlay(); navigate(to) }}>{label}<Icon name="right" /></button>
            : <span className="muted">{a.context_snapshot ? t('{name} (historical)', { name: label }) : label}</span>}
        </Meta>
        <Meta label={t('Date achieved')}>{dateLabel(a.achieved_date)}</Meta>
        <Meta label={t('Organizer')}>{a.organizer}</Meta>
        <Meta label={t('Level')}>{t(a.level)}</Meta>
        <Meta label={t('Award / prize')}>{a.award}</Meta>
        <Meta label={t('Certificate / evidence')}><ExternalLink url={a.evidence_url} label={t('Open evidence')} /></Meta>
      </div>
      <h3>{t('Notes')}</h3>
      <p className="ach-detail-note">{a.notes || t('No notes yet.')}</p>
      <div className="ach-detail-actions">
        <ActionButton label={t('Delete')} icon="trash" onClick={() => openDialog(
          <ConfirmDialog title={t('Delete achievement?')} name={a.name} confirmLabel={t('Delete')} done={t('Achievement deleted. Linked records retained.')}
            desc={t('Only the achievement record will be removed. Linked results, innovations and competitions are retained.')} run={() => repo.discard('achievements', a.id)} />)} />
        <ActionButton label={a.archived ? t('Restore') : t('Archive')} icon={a.archived ? 'up' : 'folder'} disabled={pending} onClick={() => void archive()} />
        <ActionButton label={t('Edit')} icon="edit" className="btn primary" onClick={() => openDialog(<AchievementForm achievement={a} />)} />
      </div>
    </Dialog>
  )
}
