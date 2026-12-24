import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/Icon'
import { ExternalLink, Meta } from '../../components/Meta'
import { ActionButton, Pill, RecordIcon } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { useSaved } from '../../components/use-saved'
import { byId, entriesOf, entryDeadline, entryName, entryProgress, filesOf, innovationEntries, linkedNames, requirementsOf } from '../../data/selectors'
import type { Competition, Entry, Innovation, Requirement } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel, localDate } from '../../lib/format'
import { RecordResultButton } from '../achievements/RecordResultButton'
import { FileRow, FilesInfo, LinkDialog, UploadButton } from '../innovation/Files'
import { WsEmpty } from '../innovation/WsEmpty'
import { CompetitionForm, EntryForm, LinkCompetitionsDialog, LinkInnovationsDialog, MilestoneForm, RequirementForm, ResultForm } from './forms'
import { EntryMenu } from './menus'
import { parentOf, recordOf, type Scope } from './scope'
import { count, locale, t } from '../../lib/language'

const Block = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="ws-block" aria-label={title}>
    <div className="ws-block-head"><div><h2>{title}</h2></div>{action}</div>
    <div className="ws-block-content">{children}</div>
  </section>
)
const Note = ({ text }: { text: string }) => (text ? <p className="cw-note">{text}</p> : <p className="ws-muted">{t('Not added yet.')}</p>)

const RecordLink = ({ name, onClick }: { name: string; onClick: () => void }) =>
  <button type="button" className="cw-overview-link" style={{ padding: 0 }} onClick={onClick}>{name}<Icon name="right" /></button>

export function CompetitionOverview({ competition: c }: { competition: Competition }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const navigate = useNavigate()
  const linked = linkedNames(ws, c.id)
  const total = entriesOf(ws, c.id).length
  const edit = <ActionButton small label={t('Edit')} icon="edit" onClick={() => openDialog(<CompetitionForm competition={c} />)} />
  return (
    <div className="cw-surface">
      <div className="cw-meta-grid">
        <Meta label={t('Organizer')}>{c.organizer}</Meta>
        <Meta label={t('Field')}>{c.field}</Meta>
        <Meta label={t('Deadline')}>{dateLabel(c.deadline)}</Meta>
        <Meta label={t('Status')}><Pill status={c.status} /></Meta>
        <Meta label={t('Team')}>{c.team}</Meta>
        <Meta label={t('Linked innovations')}>{linked.join(', ') || t('Not linked')}</Meta>
      </div>
      <Block title={t('Competition links')} action={edit}>
        <div className="cw-meta-grid">
          <Meta label={t('Guidebook')}><ExternalLink url={c.guidebook_url} label={t('Open guidebook')} /></Meta>
          <Meta label={t('Registration')}><ExternalLink url={c.registration_url} label={t('Open registration')} /></Meta>
        </div>
      </Block>
      <Block title={t('Notes')} action={edit}><Note text={c.notes} /></Block>
      <Block title={t('Gaps & evaluation notes')} action={edit}><Note text={c.gaps} /></Block>
      <Block title={t('Entries')}>
        <p className="ws-muted" style={{ marginBottom: 12 }}>
          {`${count(linked.length, '1 linked innovation', '{n} linked innovations')} · ${count(total, '1 total entry', '{n} total entries')}`}
        </p>
        <div className="cw-note-actions">
          <button type="button" className="btn" onClick={() => navigate(paths.competition(c.id, 'Entries'))}><Icon name="folder" />{t('Manage entries')}</button>
          <ActionButton label={t('Link innovation')} icon="plus" onClick={() => openDialog(<LinkInnovationsDialog competition={c} />)} />
        </div>
      </Block>
    </div>
  )
}

export function EntryOverview({ competition: c, entry: e }: { competition: Competition; entry: Entry }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const navigate = useNavigate()
  const innovation = byId(ws.innovations, e.innovation_id)
  const edit = <ActionButton small label={t('Edit')} icon="edit" onClick={() => openDialog(<EntryForm competition={c} entry={e} />)} />
  return (
    <div className="cw-surface">
      <div className="cw-meta-grid">
        <Meta label={t('Competition')}><RecordLink name={c.name} onClick={() => navigate(paths.competition(c.id))} /></Meta>
        <Meta label={t('Innovation')}>
          {innovation ? <RecordLink name={innovation.name} onClick={() => navigate(paths.innovation(innovation.id))} /> : <span className="muted">{t('Unlinked entry')}</span>}
        </Meta>
        <Meta label={t('Entry status')}><Pill status={e.status} /></Meta>
        <Meta label={t('Effective deadline')}>{dateLabel(entryDeadline(c, e))}</Meta>
        <Meta label={t('Entry team')}>{e.team}</Meta>
        <Meta label={t('Deadline source')}>{e.deadline_override ? t('Entry-specific deadline') : c.deadline ? t('Inherited from competition') : t('Not set')}</Meta>
      </div>
      {!innovation && (
        <Block title={t('Unlinked innovation')}>
          <p className="ws-muted" style={{ marginBottom: 12 }}>{t('Preparation data is retained. Relink this entry to an existing innovation.')}</p>
          <ActionButton label={t('Relink innovation')} icon="link" onClick={() => openDialog(<LinkInnovationsDialog competition={c} entry={e} />)} />
        </Block>
      )}
      <Block title={t('Entry notes')} action={edit}><Note text={e.notes} /></Block>
      <Block title={t('Gaps & improvements')} action={edit}><Note text={e.gaps} /></Block>
    </div>
  )
}

const Toolbar = ({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) => (
  <div className="cw-toolbar">
    {sub ? <div><h2>{title}</h2><small className="muted">{sub}</small></div> : <h2>{title}</h2>}
    <div className="cw-action-group">{children}</div>
  </div>
)

/** `showCompetition` names the row after the competition, for lists inside an innovation. */
function EntryRow({ competition: c, entry: e, showCompetition }: { competition: Competition; entry: Entry; showCompetition?: boolean }) {
  const { ws } = useWorkspace()
  const navigate = useNavigate()
  const innovation = byId(ws.innovations, e.innovation_id)
  const { count, done } = entryProgress(ws, e.id)
  const title = showCompetition ? c.name : entryName(ws, e)
  const sub = showCompetition ? c.field || c.organizer || t('Competition entry')
    : innovation ? innovation.short_description || t('Innovation entry') : t('Unlinked innovation')
  return (
    <div className="cw-entry-row">
      <button type="button" className="cw-entry-open" onClick={() => navigate(paths.entry(c.id, e.id))}>
        {showCompetition ? <RecordIcon color="#a58a5f"><Icon name="trophy" /></RecordIcon>
          : innovation ? <RecordIcon color={innovation.color}>{innovation.name.charAt(0).toUpperCase()}</RecordIcon>
            : <RecordIcon color="#89898f"><Icon name="folder" /></RecordIcon>}
        <div><strong>{title}</strong><small>{sub}</small></div>
      </button>
      <div className="cw-entry-status"><Pill status={e.status} /></div>
      <div className="cw-entry-progress">
        <small>{t('{done} / {total} complete', { done, total: count })}</small>
        <div className="ws-progress"><span style={{ width: `${count ? Math.round((done / count) * 100) : 0}%` }} /></div>
      </div>
      <span className="cw-entry-deadline">{dateLabel(entryDeadline(c, e))}</span>
      <EntryMenu competition={c} entry={e} />
    </div>
  )
}

export function CompetitionEntries({ competition: c }: { competition: Competition }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const entries = entriesOf(ws, c.id)
  return (
    <>
      <Toolbar title={t('Competition entries')}>
        <ActionButton label={t('Link innovations')} icon="plus" onClick={() => openDialog(<LinkInnovationsDialog competition={c} />)} />
      </Toolbar>
      <div className="surface">
        {entries.length ? entries.map((e) => <EntryRow key={e.id} competition={c} entry={e} />)
          : <WsEmpty icon="layers" title={t('No entries yet')} desc={t('Link one or more innovations to this competition.')} />}
      </div>
    </>
  )
}

export function InnovationCompetitions({ innovation }: { innovation: Innovation }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const entries = innovationEntries(ws, innovation.id)
  return (
    <>
      <Toolbar title={t('Linked competitions')}>
        <ActionButton label={t('Link competition')} icon="link" onClick={() => openDialog(<LinkCompetitionsDialog innovation={innovation} />)} />
        <ActionButton label={t('New competition')} icon="plus" className="btn primary" onClick={() => openDialog(<CompetitionForm innovation={innovation} />)} />
      </Toolbar>
      <div className="surface">
        {entries.length ? entries.map((e) => <EntryRow key={e.id} competition={byId(ws.competitions, e.competition_id)!} entry={e} showCompetition />)
          : <WsEmpty icon="trophy" title={t('No linked competitions')} desc={t('Link existing competitions or create a new one for this innovation.')} />}
      </div>
    </>
  )
}

export function Requirements({ scope }: { scope: Scope }) {
  const { ws, repo } = useWorkspace()
  const { openDialog, toast } = useUi()
  const items = requirementsOf(ws, parentOf(scope))
  const copy = async () => {
    const seen = new Set(items.map((r) => r.text.toLowerCase()))
    const missing = requirementsOf(ws, { competition_id: scope.competition.id }).map((r) => r.text).filter((text) => {
      const isNew = !seen.has(text.toLowerCase())
      seen.add(text.toLowerCase())
      return isNew
    })
    if (!missing.length) { toast(t('No new competition requirements to copy.')); return }
    const { error } = await repo.addRequirements(scope.entry!.id, missing)
    toast(error || count(missing.length, '1 requirement copied.', '{n} requirements copied.'))
  }
  return (
    <>
      <Toolbar title={t('Requirements')} sub={t('{done} of {total} complete', { done: items.filter((r) => r.is_done).length, total: items.length })}>
        {scope.entry && <ActionButton label={t('Copy competition requirements')} icon="file" onClick={() => void copy()} />}
        <ActionButton label={t('Add requirement')} icon="plus" onClick={() => openDialog(<RequirementForm scope={scope} />)} />
      </Toolbar>
      <div className="surface">
        {items.length ? items.map((r) => <RequirementRow key={r.id} scope={scope} item={r} />)
          : <WsEmpty icon="tasks" title={t('No requirements yet')} desc={t('Add submission rules, required files or other checkpoints.')} />}
      </div>
    </>
  )
}

function RequirementRow({ scope, item }: { scope: Scope; item: Requirement }) {
  const { repo } = useWorkspace()
  const { openDialog } = useUi()
  const [done, setDone] = useSaved(item.is_done, (is_done) => repo.patch('requirements', item.id, { is_done }))
  return (
    <div className="cw-task-row">
      <label className={`cw-task-label ${done ? 'done' : ''}`}>
        <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /><div><strong>{item.text}</strong></div>
      </label>
      <ActionButton small label={t('Edit requirement')} icon="edit" onClick={() => openDialog(<RequirementForm scope={scope} item={item} />)} />
      <ActionButton small label={t('Delete requirement')} icon="trash" onClick={() => openDialog(
        <ConfirmDialog title={t('Delete requirement?')} name={item.text} desc={t('This checklist item will be removed.')} done={t('Requirement deleted.')}
          run={() => repo.discard('requirements', item.id)} />)} />
    </div>
  )
}

export function Timeline({ competition: c }: { competition: Competition }) {
  const { ws, repo } = useWorkspace()
  const { openDialog } = useUi()
  const dates = [
    ...ws.milestones.filter((m) => m.competition_id === c.id).map((item) => ({ item, name: item.name, date: item.milestone_date })),
    ...(c.deadline ? [{ item: null, name: t('Competition deadline'), date: c.deadline }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <>
      <div className="cw-toolbar"><h2>{t('Timeline')}</h2>
        <ActionButton label={t('Add milestone')} icon="plus" onClick={() => openDialog(<MilestoneForm competition={c} />)} />
      </div>
      <div className="surface">
        {!dates.length && <WsEmpty icon="calendar" title={t('No dates yet')} desc={t('Set a deadline or add competition milestones.')} />}
        {dates.map(({ item, name, date }) => (
          <div key={item?.id ?? 'deadline'} className="cw-milestone-row">
            <div className="datebox"><b>{localDate(date).getDate()}</b><span>{localDate(date).toLocaleDateString(locale('en'), { month: 'short' })}</span></div>
            <div><h3>{name}</h3><small>{dateLabel(date)}</small></div>
            {item ? (
              <>
                <ActionButton small label={t('Edit milestone')} icon="edit" onClick={() => openDialog(<MilestoneForm competition={c} item={item} />)} />
                <ActionButton small label={t('Delete milestone')} icon="trash" onClick={() => openDialog(
                  <ConfirmDialog title={t('Delete milestone?')} name={name} desc={t('This milestone will be removed from the competition timeline.')} done={t('Milestone deleted.')}
                    run={() => repo.discard('milestones', item.id)} />)} />
              </>
            ) : <span className="pill amber">{t('Deadline')}</span>}
          </div>
        ))}
      </div>
    </>
  )
}

export function Resources({ scope }: { scope: Scope }) {
  const { ws, repo } = useWorkspace()
  const { openDialog } = useUi()
  const parent = parentOf(scope)
  const files = filesOf(ws, parent)
  return (
    <>
      <Toolbar title={scope.entry ? t('Entry resources') : t('Competition resources')}>
        <ActionButton label={t('Add document link')} icon="link" onClick={() => openDialog(<LinkDialog parent={parent} example={t('Submission proposal')} />)} />
        <UploadButton label={t('Upload files')} parent={parent} />
      </Toolbar>
      <div className="surface">
        {files.length ? files.map((f) => (
          <FileRow key={f.id} file={f} showType={false} action={
            <ActionButton small label={t('Delete resource')} icon="trash" onClick={() => openDialog(
              <ConfirmDialog title={t('Delete resource?')} name={f.name} desc={t('This attachment will be removed from this workspace.')} done={t('Resource deleted.')}
                run={() => repo.discard('attachments', f.id)} />)} />
          } />
        )) : <WsEmpty icon="folder" title={t('No resources yet')} desc={t('Add guidebooks, submission files, proposal links or supporting documents.')} />}
      </div>
      <FilesInfo />
    </>
  )
}

export function Results({ scope }: { scope: Scope }) {
  const { openDialog } = useUi()
  const r = recordOf(scope)
  return (
    <div className="cw-surface">
      <Toolbar title={scope.entry ? t('Entry result') : t('Competition result')}>
        <RecordResultButton {...scope} />
        <ActionButton label={t('Edit result')} icon="edit" onClick={() => openDialog(<ResultForm scope={scope} />)} />
      </Toolbar>
      <div className="cw-meta-grid">
        <Meta label={t('Placement / result')}>{r.result_placement}</Meta>
        <Meta label={t('Award / prize')}>{r.result_award}</Meta>
        <Meta label={t('Certificate')}><ExternalLink url={r.result_certificate_url} label={t('Open certificate')} /></Meta>
        <Meta label={t('Current status')}><Pill status={r.status} /></Meta>
      </div>
      <Block title={t('Judge feedback')}><Note text={r.result_feedback} /></Block>
      <Block title={t('Evaluation & lessons learned')}><Note text={r.result_evaluation} /></Block>
    </div>
  )
}
