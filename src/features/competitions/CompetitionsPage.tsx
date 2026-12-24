import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { Icon } from '../../components/Icon'
import { ActionButton, EmptyState, PageHeading, Pill, RecordIcon } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { linkedNames, orderedCompetitions } from '../../data/selectors'
import type { Competition } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel } from '../../lib/format'
import { useStickyState } from '../../lib/sticky-state'
import { CompetitionForm, STATUSES } from './forms'
import { CompetitionMenu } from './menus'
import { count, t } from '../../lib/language'

export function CompetitionsPage() {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const [query, setQuery] = useStickyState('competition-query', '')
  const [status, setStatus] = useStickyState('competition-status', 'all')
  const q = query.trim().toLowerCase()
  const total = ws.competitions.length
  const items = orderedCompetitions(ws).map((c) => ({ c, linked: linkedNames(ws, c.id) })).filter(({ c, linked }) =>
    (status === 'all' || c.status === status)
    && (!q || [c.name, c.organizer, c.field, linked.join(', ') || t('Not linked')].join(' ').toLowerCase().includes(q)))
  return (
    <>
      <PageHeading title={t('Competitions')} sub={t('Manage competitions and innovation entries.')} actions={
        <ActionButton label={t('New competition')} icon="plus" className="btn primary" onClick={() => openDialog(<CompetitionForm />)} />
      } />
      <div className="toolbar">
        <span className="repo-summary">{count(total, '1 competition', '{n} competitions')}</span>
        <div className="repo-tools">
          <label className="repo-search"><Icon name="search" />
            <input aria-label={t('Search competitions')} placeholder={t('Search competitions')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="repo-sort" aria-label={t('Filter by status')} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">{t('All statuses')}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
          </select>
        </div>
      </div>
      <div>
        {!items.length ? <EmptyState title={t('No competitions found')} desc={t('Create a competition or adjust your filters.')} icon="trophy" /> : (
          <div className="surface">
            <table className="table cw-competition-table">
              <thead><tr>
                <th>{t('Competition')}</th><th className="cw-linked-col">{t('Innovations')}</th><th className="cw-date-col">{t('Deadline')}</th><th>{t('Status')}</th>
                <th className="action-cell" aria-label={t('Actions')} />
              </tr></thead>
              <tbody>{items.map(({ c, linked }) => <Row key={c.id} competition={c} linked={linked} />)}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function Row({ competition: c, linked }: { competition: Competition; linked: string[] }) {
  const navigate = useNavigate()
  const open = () => navigate(paths.competition(c.id))
  const names = linked.join(', ')
  return (
    // data-contest carries the prototype's pointer and hover styles.
    <tr data-contest={c.id} tabIndex={0} aria-label={t('Open {name}', { name: c.name })} onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }}>
      <td>
        <div className="project-cell">
          <RecordIcon color="#a58a5f"><Icon name="trophy" /></RecordIcon>
          <div><b>{c.name}</b><small>{[c.organizer, c.field].filter(Boolean).join(' · ') || t('Competition')}</small></div>
        </div>
      </td>
      <td className="cw-linked-cell cw-linked-col" title={names || t('Not linked')}>{linked.length ? t('{n} linked · {names}', { n: linked.length, names }) : t('No links')}</td>
      <td className="cw-date-col muted">{dateLabel(c.deadline)}</td>
      <td><Pill status={c.status} /></td>
      <td className="action-cell" onClick={(e) => e.stopPropagation()}><CompetitionMenu competition={c} /></td>
    </tr>
  )
}
