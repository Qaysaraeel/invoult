import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Area, Choice, Field, UrlField } from '../../components/fields'
import { FormDialog } from '../../components/FormDialog'
import { Icon } from '../../components/Icon'
import { Dialog } from '../../components/Overlay'
import { ActionButton, RecordIcon } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { entryName, folderPath, orderedCompetitions, pathToReveal } from '../../data/selectors'
import type { Competition, CompetitionStatus, Entry, Innovation, Milestone, Requirement } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { safeHttpUrl } from '../../lib/format'
import { parentOf, recordOf, type Scope } from './scope'
import { count, t } from '../../lib/language'

export const STATUSES: CompetitionStatus[] = ['Interested', 'Planning', 'Preparing', 'Submitted', 'Finalist', 'Won', 'Lost', 'Archived']

/** Creates a competition, linked to `innovation` if given, or edits `competition`. */
export function CompetitionForm({ competition: c, innovation }: { competition?: Competition; innovation?: Innovation }) {
  const { repo } = useWorkspace()
  const navigate = useNavigate()
  return (
    <FormDialog title={c ? t('Edit competition') : t('New competition')} submitLabel={c ? t('Save changes') : t('Create competition')} save={async (text) => {
      const name = text('name')
      const guidebook_url = safeHttpUrl(text('guidebook_url'))
      const registration_url = safeHttpUrl(text('registration_url'))
      if (!name) return { error: t('Enter a competition name.') }
      if ((text('guidebook_url') && !guidebook_url) || (text('registration_url') && !registration_url)) return { error: t('Enter valid HTTP or HTTPS links.') }
      const values = {
        name, guidebook_url, registration_url, organizer: text('organizer'), field: text('field'), deadline: text('deadline') || null,
        status: text('status') as CompetitionStatus, team: text('team'), notes: text('notes'), gaps: text('gaps'),
      }
      if (c) return { error: (await repo.patch('competitions', c.id, values)).error, done: t('Competition updated.') }
      const { error, id } = await repo.insert('competitions', values)
      if (error) return { error }
      const entry = innovation && await repo.insert('entries', { competition_id: id!, innovation_id: innovation.id })
      navigate(entry?.id ? paths.entry(id!, entry.id) : paths.competition(id!))
      return { error: '', done: entry?.error ? t('Competition created, but the innovation could not be linked.') : t('Competition created.') }
    }}>
      <Field label={t('Competition name')} name="name" required placeholder={t('e.g. VibeIT')} defaultValue={c?.name} />
      <div className="cw-form-grid">
        <Field label={t('Organizer')} name="organizer" placeholder={t('e.g. University')} defaultValue={c?.organizer} />
        <Field label={t('Field / category')} name="field" placeholder={t('e.g. UI/UX')} defaultValue={c?.field} />
        <Field label={t('Deadline')} name="deadline" type="date" defaultValue={c?.deadline ?? ''} />
        <Choice label={t('Status')} name="status" options={STATUSES} value={c?.status ?? 'Planning'} />
      </div>
      <UrlField label={t('Guidebook link')} name="guidebook_url" defaultValue={c?.guidebook_url} />
      <UrlField label={t('Registration link')} name="registration_url" defaultValue={c?.registration_url} />
      <Area label={t('Team members')} name="team" value={c?.team} placeholder={t('Names and roles')} />
      <Area label={t('Notes')} name="notes" value={c?.notes} />
      <Area label={t('Gaps / improvements')} name="gaps" value={c?.gaps} />
      {innovation && <p className="ws-muted" style={{ marginBottom: 12 }}>{t('This competition will be linked to {name}.', { name: innovation.name })}</p>}
    </FormDialog>
  )
}

export function EntryForm({ competition, entry }: { competition: Competition; entry: Entry }) {
  const { ws, repo } = useWorkspace()
  return (
    <FormDialog title={t('Edit competition entry')} submitLabel={t('Save changes')} save={async (text) => ({
      error: (await repo.patch('entries', entry.id, {
        status: text('status') as CompetitionStatus, deadline_override: text('deadline') || null, team: text('team'), notes: text('notes'), gaps: text('gaps'),
      })).error,
      done: t('Entry updated.'),
    })}>
      <p className="ws-muted" style={{ marginBottom: 14 }}>{`${entryName(ws, entry)} · ${competition.name}`}</p>
      <div className="cw-form-grid">
        <Choice label={t('Entry status')} name="status" options={STATUSES} value={entry.status} />
        <Field label={t('Entry deadline (optional)')} name="deadline" type="date" defaultValue={entry.deadline_override ?? ''} />
      </div>
      <p className="ws-muted" style={{ marginBottom: 12 }}>{t('Leave the deadline empty to use the competition deadline.')}</p>
      <Area label={t('Entry team')} name="team" value={entry.team} placeholder={t('Team members and roles')} />
      <Area label={t('Notes')} name="notes" value={entry.notes} />
      <Area label={t('Gaps / improvements')} name="gaps" value={entry.gaps} />
    </FormDialog>
  )
}

export function RequirementForm({ scope, item }: { scope: Scope; item?: Requirement }) {
  const { repo } = useWorkspace()
  return (
    <FormDialog title={item ? t('Edit requirement') : t('Add requirement')} submitLabel={item ? t('Save changes') : t('Add requirement')} save={async (get) => {
      const text = get('text')
      if (!text) return { error: t('Enter a requirement.') }
      const { error } = await (item ? repo.patch('requirements', item.id, { text }) : repo.insert('requirements', { ...parentOf(scope), text }))
      return { error, done: t('Requirement saved.') }
    }}>
      <Area label={t('Requirement')} name="text" value={item?.text} placeholder={t('e.g. Upload PDF proposal')} />
    </FormDialog>
  )
}

export function MilestoneForm({ competition, item }: { competition: Competition; item?: Milestone }) {
  const { repo } = useWorkspace()
  return (
    <FormDialog title={item ? t('Edit milestone') : t('Add milestone')} submitLabel={item ? t('Save changes') : t('Add milestone')} save={async (text) => {
      const values = { name: text('name'), milestone_date: text('date') }
      if (!values.name || !values.milestone_date) return { error: t('Enter a milestone and date.') }
      const { error } = await (item ? repo.patch('milestones', item.id, values) : repo.insert('milestones', { ...values, competition_id: competition.id }))
      return { error, done: t('Milestone saved.') }
    }}>
      <Field label={t('Milestone')} name="name" required placeholder={t('e.g. Proposal submission')} defaultValue={item?.name} />
      <Field label={t('Date')} name="date" type="date" required defaultValue={item?.milestone_date} />
    </FormDialog>
  )
}

export function ResultForm({ scope }: { scope: Scope }) {
  const { repo } = useWorkspace()
  const r = recordOf(scope)
  return (
    <FormDialog title={t('Edit result')} submitLabel={t('Save result')} save={async (text) => {
      const result_certificate_url = safeHttpUrl(text('certificate'))
      if (text('certificate') && !result_certificate_url) return { error: t('Enter a valid certificate URL.') }
      const values = {
        result_certificate_url, result_placement: text('placement'), result_award: text('award'),
        result_feedback: text('feedback'), result_evaluation: text('evaluation'),
      }
      return { error: (await repo.patch(scope.entry ? 'entries' : 'competitions', r.id, values)).error, done: t('Result saved.') }
    }}>
      <Field label={t('Placement / result')} name="placement" placeholder={t('e.g. Finalist, Juara 1')} defaultValue={r.result_placement} />
      <Field label={t('Award / prize')} name="award" defaultValue={r.result_award} />
      <UrlField label={t('Certificate link')} name="certificate" defaultValue={r.result_certificate_url} />
      <Area label={t('Judge feedback')} name="feedback" value={r.result_feedback} />
      <Area label={t('Evaluation / lessons learned')} name="evaluation" value={r.result_evaluation} />
    </FormDialog>
  )
}

type Option = { id: string; name: string; detail: string; search: string; icon: ReactNode }

/** Searchable options. Hidden ones stay in the form, so a search never drops a selection. */
function ChoiceList({ choices, single }: { choices: Option[]; single?: boolean }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  return (
    <>
      <input className="cw-choose-search" placeholder={t('Search available items...')} aria-label={t('Search available items')} autoComplete="off"
        value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      <div className="cw-choose-list">
        {choices.map((c) => (
          <label key={c.id} className="ws-attach-choice" hidden={!c.search.toLowerCase().includes(q)}>
            <input type={single ? 'radio' : 'checkbox'} name="ids" value={c.id} />
            {c.icon}<div><strong>{c.name}</strong><small>{c.detail}</small></div>
          </label>
        ))}
      </div>
    </>
  )
}

/** Links innovations to a competition, or relinks one unlinked `entry`. */
export function LinkInnovationsDialog({ competition, entry }: { competition: Competition; entry?: Entry }) {
  const { ws, repo } = useWorkspace()
  const { closeOverlay } = useUi()
  const navigate = useNavigate()
  const route = useRoute()
  const title = entry ? t('Relink innovation') : t('Link innovations')
  const linked = new Set(ws.entries.filter((e) => e.competition_id === competition.id).map((e) => e.innovation_id))
  const choices = ws.innovations.filter((p) => !linked.has(p.id)).sort((a, b) => a.position - b.position).map((p) => {
    const path = folderPath(ws.folders, p.folder_id)
    return {
      id: p.id, name: p.name, detail: path || t('Repository root'), search: `${p.name} ${path}`,
      icon: <RecordIcon color={p.color}>{p.name.charAt(0).toUpperCase()}</RecordIcon>,
    }
  })
  if (!choices.length) {
    return (
      <Dialog title={title} footer={<button type="button" className="btn" onClick={closeOverlay}>{t('Close')}</button>}>
        <p className="muted">{t('No unlinked innovations available. Create one in the repository first.')}</p>
      </Dialog>
    )
  }
  return (
    <FormDialog title={title} submitLabel={entry ? t('Relink entry') : t('Link selected')} save={async (_, form) => {
      const ids = form.getAll('ids') as string[]
      if (entry) {
        if (!ids[0]) return { error: t('Select an innovation not already linked.') }
        return { error: (await repo.patch('entries', entry.id, { innovation_id: ids[0] })).error, done: t('Entry relinked.') }
      }
      if (!ids.length) return { error: t('Choose at least one unlinked innovation.') }
      const { error, created } = await repo.link([competition.id], ids)
      if (!error && route.page === 'competition' && route.id === competition.id) navigate(paths.competition(competition.id, 'Entries'))
      return { error, done: count(created, '1 innovation linked.', '{n} innovations linked.') }
    }}>
      <ChoiceList choices={choices} single={!!entry} />
    </FormDialog>
  )
}

export function LinkCompetitionsDialog({ innovation }: { innovation: Innovation }) {
  const { ws, repo, setPrefs } = useWorkspace()
  const { openDialog, closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const linked = new Set(ws.entries.filter((e) => e.innovation_id === innovation.id).map((e) => e.competition_id))
  const choices = orderedCompetitions(ws).filter((c) => !linked.has(c.id)).map((c) => ({
    id: c.id, name: c.name, detail: c.field || c.organizer || t('Competition'), search: `${c.name} ${c.field} ${c.organizer}`,
    icon: <RecordIcon color="#a58a5f"><Icon name="trophy" /></RecordIcon>,
  }))
  const create = <ActionButton label={t('New competition')} icon="plus" className="btn primary" onClick={() => openDialog(<CompetitionForm innovation={innovation} />)} />
  if (!choices.length) {
    return (
      <Dialog title={t('Link competitions')} footer={<><button type="button" className="btn" onClick={closeOverlay}>{t('Close')}</button>{create}</>}>
        <p className="muted">{t('No additional competitions are available to link.')}</p>
      </Dialog>
    )
  }
  // Not a FormDialog: this footer offers a new competition in place of Cancel.
  return (
    <Dialog title={t('Link competitions')}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        const ids = new FormData(e.currentTarget).getAll('ids') as string[]
        if (pending) return
        if (!ids.length) { toast(t('Choose at least one available competition.')); return }
        setPending(true)
        const { error, created } = await repo.link(ids, [innovation.id])
        setPending(false)
        if (error) { toast(error); return }
        setPrefs(({ expanded }) => ({ expanded: [...new Set([...expanded, ...pathToReveal(ws, { innovationId: innovation.id })])] }))
        closeOverlay()
        toast(count(created, '1 competition linked.', '{n} competitions linked.'))
      }}>
        <ChoiceList choices={choices} />
        <div className="dialog-footer">{create}<button type="submit" className="btn primary" disabled={pending}>{t('Link selected')}</button></div>
      </form>
    </Dialog>
  )
}
