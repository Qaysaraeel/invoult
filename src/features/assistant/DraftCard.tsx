import { useState, type FormEvent, type ReactNode } from 'react'
import type { Proposal } from '../../../supabase/functions/_shared/proposal'
import { paths } from '../../app/route'
import { Area, Choice, Field, UrlField } from '../../components/fields'
import { Icon } from '../../components/Icon'
import { ExternalLink } from '../../components/Meta'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { byId, contextColumns, contextLabel, contextOf, orderedCompetitions } from '../../data/selectors'
import type { AiDraft } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel, linkHost, safeHttpUrl } from '../../lib/format'
import { count, t, type TextKey } from '../../lib/language'
import { PRIORITIES } from '../tasks/logic'
import { ContextOptions } from '../tasks/parts'

/** What happened to a draft: saved at `path`, or discarded and still restorable by `id`. */
export type Notice = { name: string; path: string } | { id: string }
type Optional = 'organizer' | 'field' | 'deadline' | 'requirements' | 'registration_url' | 'guidebook_url' | 'notes' | 'description'
const TITLES = { new_competition: 'New competition', update_competition: 'Competition update', task: 'New task' } as const
const OPTIONAL: Record<Proposal['kind'], Partial<Record<Optional, TextKey>>> = {
  new_competition: { organizer: 'Organizer', field: 'Field / category', deadline: 'Deadline', requirements: 'Requirements', registration_url: 'Registration link', guidebook_url: 'Guidebook link', notes: 'Notes' },
  update_competition: { deadline: 'New deadline', requirements: 'New requirements', notes: 'Notes to add' },
  task: { deadline: 'Deadline', description: 'Description' },
}

/** A short summary of what the assistant proposed. Edit opens the fields that have a value; the others can be added. */
export function DraftCard({ draft: { id, proposal: p }, onDone }: { draft: AiDraft; onDone: (notice: Notice) => void }) {
  const { ws, repo } = useWorkspace()
  const { toast } = useUi()
  const isUpdate = p.kind === 'update_competition'
  const isTask = p.kind === 'task'
  const proposed = byId(ws.competitions, p.competition_id)?.id ?? ''
  const rows = () => p.milestones.map((m, key) => ({ ...m, key }))
  const [pending, setPending] = useState(false)
  const [editing, setEditing] = useState(!isUpdate && !p.name)
  const [added, setAdded] = useState<Optional[]>([])
  const [competitionId, setCompetitionId] = useState(proposed)
  const [milestones, setMilestones] = useState(rows)
  const target = isUpdate ? byId(ws.competitions, competitionId) : undefined
  const parent = { entry_id: null, competition_id: proposed || null, innovation_id: byId(ws.innovations, p.innovation_id)?.id ?? null }
  const context = contextOf(parent)

  const run = async (action: () => Promise<{ error: string }>, done = '') => {
    if (pending) return
    setPending(true)
    const { error } = await action()
    setPending(false)
    if (error || done) toast(error || done)
  }
  const save = async (form: FormData) => {
    // Only the fields on screen are in the form. The rest is saved as proposed.
    const text = (name: Optional | 'name' | 'priority') => String(form.get(name) ?? p[name]).trim()
    const names = form.getAll('milestone').map((x) => String(x).trim())
    const dates = form.getAll('milestone_date').map(String)
    const next: Proposal & { entry_id?: string | null } = {
      ...p, name: isUpdate ? '' : text('name'), organizer: text('organizer'), field: text('field'), deadline: text('deadline'), notes: text('notes'), description: text('description'),
      registration_url: safeHttpUrl(text('registration_url')), guidebook_url: safeHttpUrl(text('guidebook_url')),
      requirements: String(form.get('requirements') ?? p.requirements.join('\n')).split('\n').map((r) => r.trim().slice(0, 240)).filter(Boolean),
      milestones: editing ? names.map((name, i) => ({ name, date: dates[i]! })) : p.milestones,
      competition_id: competitionId, old_deadline: target?.deadline ?? '',
    }
    if (isTask) {
      const columns = contextColumns(String(form.get('context') ?? context))
      Object.assign(next, { ...columns, competition_id: columns.competition_id ?? '', innovation_id: columns.innovation_id ?? '', priority: text('priority') })
    }
    if (!isUpdate && !next.name) return { error: isTask ? t('Enter a task name.') : t('Enter a competition name.') }
    if (next.milestones.some((m) => !m.name || !m.date)) return { error: t('Enter a milestone and date.') }
    if ((text('registration_url') && !next.registration_url) || (text('guidebook_url') && !next.guidebook_url)) return { error: t('Enter valid HTTP or HTTPS links.') }
    const result = await repo.saveDraft(id, next)
    if (!result.error) onDone({ name: next.name || target!.name, path: isTask ? '/tasks' : paths.competition(result.id!) })
    return result
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(() => save(form), t('Draft saved.'))
  }
  const discard = async () => {
    const result = await repo.discardDraft(id)
    if (!result.error) onDone({ id })
    return result
  }
  const toggle = () => {
    setEditing(!editing)
    setAdded([])
    setMilestones(rows)
    setCompetitionId(proposed)
  }

  const optional = Object.entries(OPTIONAL[p.kind]) as [Optional, TextKey][]
  const input = ([name, key]: [Optional, TextKey]) => {
    const isNew = added.includes(name)
    if (!isNew && !p[name].length) return null
    const props = { label: t(key), name, autoFocus: isNew }
    if (name === 'requirements') return <Area key={name} {...props} value={p.requirements.join('\n')} placeholder={t('One requirement per line.')} />
    const value = p[name]
    if (name === 'notes' || name === 'description') return <Area key={name} {...props} value={value} />
    if (name === 'registration_url' || name === 'guidebook_url') return <UrlField key={name} {...props} defaultValue={value} />
    return <Field key={name} {...props} type={name === 'deadline' ? 'date' : 'text'} defaultValue={value} />
  }
  const link = (url: string, label: string) => safeHttpUrl(url) && <ExternalLink url={url} label={`${label}: ${linkHost(url)}`} />
  // Only dates that were left out (`DATE_PROBLEM` in proposal.ts). The owner does not want the assistant's own remarks here.
  const unread = p.check.filter((c) => /^(Unreadable date|Tanggal tidak terbaca): /.test(c))
  const long = p.notes || p.description
  const about = isTask
    ? [context === 'standalone' ? t('New task') : t('Task for {name}', { name: contextLabel(ws, parent) }), t(`${p.priority} priority`)]
    : [t(TITLES[p.kind]), p.organizer, p.field]
  if (!isUpdate && !p.deadline) about.push(t('No deadline'))
  const dates = [
    ...p.milestones.map((m) => ({ date: m.date, name: isUpdate ? t('Add {name}', { name: m.name }) : m.name, main: false })),
    ...(p.deadline ? [{ date: p.deadline, name: t('Deadline'), main: true }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const more = (label: string, content: ReactNode) => <details><summary>{label}<Icon name="right" /></summary>{content}</details>

  return (
    <form className="ai-draft" aria-label={`${t(TITLES[p.kind])} ${p.name || (target?.name ?? '')}`} onSubmit={submit}>
      <div className="ai-draft-head">
        <span className={`project-icon ${p.kind}`}><Icon name={isTask ? 'tasks' : 'trophy'} /></span>
        <div><h3>{(isUpdate ? target?.name : p.name) || t(TITLES[p.kind])}</h3><small>{about.filter(Boolean).join(' · ')}</small></div>
        <ActionButton small label={t('Discard')} icon="close" onClick={() => void run(discard)} />
      </div>
      {isUpdate && (editing || !proposed) && (
        <label className="field">{t('Competition')}
          <select required value={competitionId} onChange={(e) => setCompetitionId(e.target.value)}>
            <option value="">{t('Choose a competition')}</option>
            {orderedCompetitions(ws).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      {editing ? <div className="ai-fields">
        {!isUpdate && <Field label={isTask ? t('Task name') : t('Competition name')} name="name" required defaultValue={p.name} />}
        {isTask && <>
          <label className="field">{t('Linked workspace')}
            <select name="context" defaultValue={context}><ContextOptions standalone={t('Standalone tasks')} /></select>
          </label>
          <Choice label={t('Priority')} name="priority" options={PRIORITIES} value={p.priority} />
        </>}
        {optional.map(input)}
        {target && (p.deadline || added.includes('deadline')) && <p className="ws-muted ai-old">{t('Deadline now: {date}', { date: dateLabel(target.deadline) })}</p>}
        {milestones.length > 0 && <fieldset className="ai-milestones">
          <legend>{isUpdate ? t('New milestones') : t('Milestones')}</legend>
          {milestones.map((m) => (
            <div key={m.key}>
              <input name="milestone" aria-label={t('Milestone')} required maxLength={160} defaultValue={m.name} autoFocus={!m.name} />
              <input name="milestone_date" aria-label={t('Milestone date')} type="date" required defaultValue={m.date} />
              <ActionButton small label={t('Remove milestone')} icon="close" onClick={() => setMilestones((all) => all.filter((x) => x !== m))} />
            </div>
          ))}
        </fieldset>}
        <div className="ai-add">
          {optional.filter(([name]) => !p[name].length && !added.includes(name)).map(([name, key]) => (
            <button key={name} type="button" className="btn" onClick={() => setAdded([...added, name])}>+ {t(key)}</button>
          ))}
          {!isTask && <button type="button" className="btn" onClick={() => setMilestones((all) => [...all, { name: '', date: '', key: Math.max(-1, ...all.map((m) => m.key)) + 1 }])}>+ {t('Milestone')}</button>}
        </div>
      </div> : <>
        {dates.length > 0 && <ul className="ai-dates">{dates.map((d, i) => (
          <li key={i} className={d.main ? 'main' : undefined}><b>{dateLabel(d.date)}</b>
            <span>{d.name}{d.main && target?.deadline && target.deadline !== d.date && <small>{t('previously {date}', { date: dateLabel(target.deadline) })}</small>}</span></li>
        ))}</ul>}
        <div className="ai-more">
          {link(p.registration_url, t('Registration link'))}
          {link(p.guidebook_url, t('Guidebook link'))}
          {p.requirements.length > 0 && more(count(p.requirements.length, '1 requirement', '{n} requirements'), <ul>{p.requirements.map((r, i) => <li key={i}>{r}</li>)}</ul>)}
          {long && more(isTask ? t('Description') : t('Notes'), <p>{long}</p>)}
        </div>
      </>}
      {unread.length > 0 && <div className="ai-check"><span className="ai-sr">{t('Check these points')}</span>{unread.map((c, i) => <p key={i}>{c}</p>)}</div>}
      <div className="ai-actions">
        <button type="submit" className="btn primary" disabled={pending}>{t('Save')}</button>
        <button type="button" className="btn" disabled={pending} onClick={toggle}>{editing ? t('Cancel') : t('Edit')}</button>
      </div>
    </form>
  )
}
