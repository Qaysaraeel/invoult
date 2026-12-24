// Pages of one innovation, competition or entry: a header, tabs, and the feature behind each tab.
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { EmptyState, Pill, RecordIcon, Tabs } from '../components/ui'
import { byId, entryName } from '../data/selectors'
import type { Innovation } from '../data/types'
import { useWorkspace } from '../data/workspace-context'
import { paths, resolveTab, useRoute } from './route'
import { InnovationAchievements } from '../features/achievements/Achievements'
import { CompetitionMenu, EntryMenu } from '../features/competitions/menus'
import { CompetitionEntries, CompetitionOverview, EntryOverview, InnovationCompetitions, Requirements, Resources, Results, Timeline } from '../features/competitions/tabs'
import { InnovationFiles } from '../features/innovation/Files'
import { InnovationOverview } from '../features/innovation/Overview'
import { useRecordMenu } from '../features/repository/actions'
import { TaskWorkspace } from '../features/tasks/TaskWorkspace'
import { t, type TextKey } from '../lib/language'

const INNOVATION_TABS = ['Overview', 'Files', 'Competitions', 'Tasks', 'Achievements'] as const
const COMPETITION_TABS = ['Overview', 'Entries', 'Requirements', 'Timeline', 'Tasks', 'Resources', 'Results'] as const
const ENTRY_TABS = ['Overview', 'Requirements', 'Tasks', 'Resources', 'Results'] as const

export const NotFoundPage = () => <EmptyState title={t('Page not found')} desc={t('Use the navigation to return to your workspace.')} icon="search" />

function DetailHead({ icon, title, sub, status, actions }: { icon: ReactNode; title: string; sub: string; status: TextKey; actions: ReactNode }) {
  return (
    <div className="detail-head">
      {icon}
      <div><h1>{title}</h1><p>{sub}</p></div>
      <div className="spacer" />
      <Pill status={status} />
      {actions}
    </div>
  )
}

function InnovationActions({ innovation }: { innovation: Innovation }) {
  const menu = useRecordMenu({ type: 'innovation', item: innovation })
  return (
    <button type="button" className="btn" aria-label={t('Innovation actions')} aria-haspopup="menu"
      onClick={(e) => menu.open(e.currentTarget)}><Icon name="more" /></button>
  )
}

export function InnovationPage() {
  const navigate = useNavigate()
  const { id, tab: segment } = useRoute()
  const innovation = byId(useWorkspace().ws.innovations, id)
  if (!innovation) return <EmptyState title={t('Innovation not found')} desc={t('Return to the repository.')} />
  const tab = resolveTab(INNOVATION_TABS, segment)
  return (
    <>
      <DetailHead title={innovation.name} sub={innovation.short_description} status={innovation.status}
        actions={<InnovationActions innovation={innovation} />}
        icon={<RecordIcon color={innovation.color}>{innovation.name.charAt(0).toUpperCase()}</RecordIcon>} />
      <Tabs tabs={INNOVATION_TABS} active={tab} onSelect={(t) => navigate(paths.innovation(innovation.id, t))} />
      {tab === 'Overview' ? <InnovationOverview key={innovation.id} innovationId={innovation.id} />
        : tab === 'Files' ? <InnovationFiles innovationId={innovation.id} />
          : tab === 'Competitions' ? <InnovationCompetitions innovation={innovation} />
            : tab === 'Tasks' ? <TaskWorkspace />
              : <InnovationAchievements innovation={innovation} />}
    </>
  )
}

export function CompetitionPage() {
  const navigate = useNavigate()
  const { id, tab: segment } = useRoute()
  const competition = byId(useWorkspace().ws.competitions, id)
  if (!competition) return <EmptyState title={t('Competition not found')} desc={t('Return to competitions.')} icon="trophy" />
  const tab = resolveTab(COMPETITION_TABS, segment)
  return (
    <>
      <DetailHead title={competition.name} status={competition.status}
        actions={<CompetitionMenu competition={competition} />}
        sub={[competition.organizer, competition.field].filter(Boolean).join(' · ') || t('Competition workspace')}
        icon={<RecordIcon color="#a58a5f"><Icon name="trophy" /></RecordIcon>} />
      <Tabs className="cw-tabs" tabs={COMPETITION_TABS} active={tab} onSelect={(t) => navigate(paths.competition(competition.id, t))} />
      {tab === 'Overview' && <CompetitionOverview competition={competition} />}
      {tab === 'Entries' && <CompetitionEntries competition={competition} />}
      {tab === 'Requirements' && <Requirements scope={{ competition }} />}
      {tab === 'Timeline' && <Timeline competition={competition} />}
      {tab === 'Tasks' && <TaskWorkspace />}
      {tab === 'Resources' && <Resources scope={{ competition }} />}
      {tab === 'Results' && <Results scope={{ competition }} />}
    </>
  )
}

export function EntryPage() {
  const navigate = useNavigate()
  const { id, entryId, tab: segment } = useRoute()
  const { ws } = useWorkspace()
  const competition = byId(ws.competitions, id)
  const entry = byId(ws.entries, entryId)
  if (!competition || entry?.competition_id !== competition.id) return <EmptyState title={t('Entry not found')} desc={t('Return to competitions.')} icon="trophy" />
  const innovation = byId(ws.innovations, entry.innovation_id)
  const tab = resolveTab(ENTRY_TABS, segment)
  return (
    <>
      <DetailHead title={entryName(ws, entry)} sub={`${competition.name} · ${innovation ? t('Competition entry') : t('Unlinked entry')}`} status={entry.status}
        actions={<EntryMenu competition={competition} entry={entry} />}
        icon={innovation
          ? <RecordIcon color={innovation.color}>{innovation.name.charAt(0).toUpperCase()}</RecordIcon>
          : <RecordIcon color="#888"><Icon name="layers" /></RecordIcon>} />
      <Tabs className="cw-tabs" tabs={ENTRY_TABS} active={tab} onSelect={(t) => navigate(paths.entry(competition.id, entry.id, t))} />
      {tab === 'Overview' && <EntryOverview competition={competition} entry={entry} />}
      {tab === 'Requirements' && <Requirements scope={{ competition, entry }} />}
      {tab === 'Tasks' && <TaskWorkspace />}
      {tab === 'Resources' && <Resources scope={{ competition, entry }} />}
      {tab === 'Results' && <Results scope={{ competition, entry }} />}
    </>
  )
}
