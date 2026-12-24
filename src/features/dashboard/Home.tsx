import type { ComponentType, ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/icons'
import { ActionButton, EmptyState, PageHeading, RecordIcon, Section } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { folderPath, latestFirst, linkedNames, ordered, orderedCompetitions, taskLabel } from '../../data/selectors'
import { availableWidgets } from '../../data/prefs'
import type { WidgetKey } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel, localDate, today } from '../../lib/format'
import { AchievementDialog } from '../achievements/Achievements'
import { FolderCard, InnovationTable } from '../repository/Explorer'
import { defaultFilters, filterTasks } from '../tasks/logic'
import { Due } from '../tasks/parts'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { WeeklyWidget } from '../weekly/Weekly'
import { CustomizeDialog } from './CustomizeDialog'
import { locale, t } from '../../lib/language'

export function HomePage() {
  const { prefs } = useWorkspace()
  const { openDialog } = useUi()
  const widgets = availableWidgets(prefs).filter((w) => w.shown)
  return (
    <>
      <PageHeading title={t('Overview')} actions={<ActionButton label={t('Customize')} icon="sliders" onClick={() => openDialog(<CustomizeDialog />)} />} />
      {widgets.length ? (
        <div className="dash-grid">
          {widgets.map(({ key, half }) => {
            const Widget = COMPONENTS[key]
            return <div key={key} className={`dash-module ${half ? 'half' : ''}`}><Widget /></div>
          })}
        </div>
      ) : <EmptyState title={t('Your dashboard is empty')} desc={t('Use Customize to add modules.')} icon="grid" />}
    </>
  )
}

function ViewAll({ to, label = t('View all') }: { to: string; label?: string }) {
  const navigate = useNavigate()
  return <button type="button" className="link" onClick={() => navigate(to)}>{label}<Icon name="arrow" /></button>
}

function Row({ icon, title, sub, onOpen, children }: { icon: ReactNode; title: string; sub: string; onOpen: () => void; children?: ReactNode }) {
  return (
    <button type="button" className="dash-compact-row" onClick={onOpen}>
      {icon}<div><strong>{title}</strong><small>{sub}</small></div>{children}<Icon name="right" />
    </button>
  )
}

function Stats() {
  const navigate = useNavigate()
  const { ws } = useWorkspace()
  const stats: [string, number, IconName, string][] = [
    [t('Innovations'), ws.innovations.length, 'folder', '/innovations'],
    [t('Competitions'), ws.competitions.length, 'trophy', '/competitions'],
    [t('Pending tasks'), ws.tasks.filter((t) => t.status !== 'Done').length, 'tasks', '/tasks'],
    [t('Achievements'), ws.achievements.filter((a) => !a.archived).length, 'award', '/achievements'],
  ]
  return (
    <div className="stats">
      {stats.map(([label, count, icon, to]) => (
        <button key={label} type="button" className="stat" onClick={() => navigate(to)}>
          <div className="stat-top"><span>{label}</span><Icon name={icon} /></div><div className="stat-num">{count}</div><div className="stat-foot" />
        </button>
      ))}
    </div>
  )
}

function Folders() {
  const { ws } = useWorkspace()
  const folders = ordered(ws.folders.filter((f) => !f.parent_id), 'manual').slice(0, 4)
  return (
    <Section title={t('Folders')} action={<ViewAll to="/innovations" label={t('All folders')} />}>
      {folders.length ? <div className="folder-grid">{folders.map((f) => <FolderCard key={f.id} folder={f} />)}</div>
        : <EmptyState title={t('No folders yet')} desc={t('Create a folder to organize your innovations.')} />}
    </Section>
  )
}

function RecentInnovations() {
  const { ws } = useWorkspace()
  const recent = ordered(ordered(ws.innovations, 'manual'), 'recent').slice(0, 4)
  return (
    <Section title={t('Recent innovations')} action={<ViewAll to="/innovations" />}>
      {recent.length ? <InnovationTable innovations={recent} />
        : <EmptyState title={t('No innovations yet')} desc={t('Create an innovation to start collecting your work.')} />}
    </Section>
  )
}

function UpcomingCompetitions() {
  const navigate = useNavigate()
  const { ws } = useWorkspace()
  const upcoming = orderedCompetitions(ws).filter((c) => !['Archived', 'Won', 'Lost'].includes(c.status))
    .sort((a, b) => (a.deadline ?? '9999-12-31').localeCompare(b.deadline ?? '9999-12-31')).slice(0, 6)
  return (
    <div className="home-deadlines">
      <Section title={t('Upcoming competitions')} action={<ViewAll to="/competitions" />}>
        {upcoming.length ? (
          <div className="surface">
            {upcoming.map((c) => {
              const date = c.deadline && localDate(c.deadline)
              const overdue = c.deadline !== null && c.deadline < today()
              return (
                <button key={c.id} type="button" className="deadline" title={c.name} onClick={() => navigate(paths.competition(c.id))}>
                  <div className="datebox">
                    {date ? <><b>{date.getDate()}</b><span>{date.toLocaleDateString(locale('en'), { month: 'short' })}</span></> : <span className="date-empty">{t('TBD')}</span>}
                  </div>
                  <div>
                    <strong>{c.name}</strong>
                    <div className="muted">
                      {`${linkedNames(ws, c.id).join(', ') || t('Not linked')} · ${!c.deadline ? t('Date not set') : overdue ? '' : t('Deadline')}`}
                      {overdue && <span className="tm-due overdue">{t('Overdue')}</span>}
                    </div>
                  </div>
                  <Icon name="right" />
                </button>
              )
            })}
          </div>
        ) : <EmptyState title={t('No active competition deadlines')} desc={t('Track a competition to see its preparation deadline.')} icon="trophy" />}
      </Section>
    </div>
  )
}

function PendingTasks() {
  const { ws } = useWorkspace()
  const { openDrawer } = useUi()
  const tasks = filterTasks(ws, 'standalone', defaultFilters).filter((t) => t.status !== 'Done').slice(0, 5)
  return (
    <Section title={t('Pending tasks')} action={<ViewAll to="/tasks" />}>
      {tasks.length ? (
        <div className="surface">
          {tasks.map((t) => (
            <Row key={t.id} title={t.name} sub={taskLabel(ws, t)} onOpen={() => openDrawer(<TaskDrawer id={t.id} />)}
              icon={<RecordIcon color="#7c899c"><Icon name="tasks" /></RecordIcon>}><Due task={t} /></Row>
          ))}
        </div>
      ) : <EmptyState title={t('No pending tasks')} desc={t('All tasks are complete.')} icon="tasks" />}
    </Section>
  )
}

function PinnedItems() {
  const navigate = useNavigate()
  const { ws } = useWorkspace()
  const rows = [
    ...ordered(ws.folders.filter((f) => f.pinned), 'manual').map((f) => (
      <Row key={f.id} title={f.name} sub={t('Folder')} onOpen={() => navigate(paths.folder(f.id))} icon={<RecordIcon color="#9b8b75"><Icon name="folder" /></RecordIcon>} />
    )),
    ...ordered(ws.innovations.filter((p) => p.pinned), 'manual').map((p) => (
      <Row key={p.id} title={p.name} sub={folderPath(ws.folders, p.folder_id) || t('Innovation')} onOpen={() => navigate(paths.innovation(p.id))}
        icon={<RecordIcon color={p.color}>{p.name.charAt(0).toUpperCase()}</RecordIcon>} />
    )),
  ].slice(0, 5)
  return (
    <Section title={t('Pinned items')} action={<ViewAll to="/innovations" />}>
      {rows.length ? <div className="surface">{rows}</div>
        : <EmptyState title={t('No pinned items')} desc={t('Pin folders or innovations from their item menu.')} icon="star" />}
    </Section>
  )
}

function RecentAchievements() {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const recent = ws.achievements.filter((a) => !a.archived).sort(latestFirst).slice(0, 4)
  return (
    <Section title={t('Recent achievements')} action={<ViewAll to="/achievements" />}>
      {recent.length ? (
        <div className="surface">
          {recent.map((a) => (
            <Row key={a.id} title={a.name} sub={[a.result, a.achieved_date && dateLabel(a.achieved_date)].filter(Boolean).join(' · ')}
              onOpen={() => openDialog(<AchievementDialog id={a.id} />)} icon={<div className="ach-emblem"><Icon name="award" /></div>} />
          ))}
        </div>
      ) : <EmptyState title={t('No achievements yet')} desc={t('Add an achievement to your portfolio.')} icon="award" />}
    </Section>
  )
}

const COMPONENTS: Record<WidgetKey, ComponentType> = {
  stats: Stats, weekly: WeeklyWidget, folders: Folders, recent: RecentInnovations, deadlines: UpcomingCompetitions,
  taskQueue: PendingTasks, pinned: PinnedItems, awards: RecentAchievements,
}
