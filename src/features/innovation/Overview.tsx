import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Dialog } from '../../components/Overlay'
import { ActionButton } from '../../components/ui'
import { useUi, type MenuItem } from '../../components/ui-context'
import { sectionsOf } from '../../data/selectors'
import type { CheckItem, ChecklistSection, LinksSection, Section, SectionType, TableSection, TextSection } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { linkHost, safeHttpUrl } from '../../lib/format'
import { FileSectionBody } from './Files'
import { SectionEditor } from './SectionEditor'
import { emptyPayload, SECTION_TYPES, sectionTitle } from './sections'
import { WsEmpty } from './WsEmpty'
import { t } from '../../lib/language'

export function InnovationOverview({ innovationId }: { innovationId: string }) {
  const { ws } = useWorkspace()
  const { openDialog } = useUi()
  const [inlineId, setInlineId] = useState('')
  const sections = sectionsOf(ws, innovationId)
  return (
    <div className="ws-overview">
      {sections.map((s, i) => (
        <SectionCard key={s.id} section={s} before={sections[i - 1]} after={sections[i + 1]}
          inline={inlineId === s.id} setInline={(on) => setInlineId(on ? s.id : '')} />
      ))}
      <button type="button" className="ws-add-section" onClick={() => openDialog(<NewSectionDialog innovationId={innovationId} />)}>
        <Icon name="plus" />{t('Add custom section')}
      </button>
    </div>
  )
}

type CardProps = { section: Section; before?: Section; after?: Section; inline: boolean; setInline: (on: boolean) => void }

function SectionCard({ section, before, after, inline, setInline }: CardProps) {
  const { repo } = useWorkspace()
  const { openDialog, openDrawer, openMenu, toast } = useUi()
  const edit = (add = false) => {
    setInline(false)
    openDrawer(<SectionEditor section={section} add={add} />)
  }
  const swap = async (other: Section) => toast((await repo.swap('section', section.id, other.id)).error || t('Section order updated.'))
  const items: MenuItem[] = [
    { label: t('Edit section'), icon: 'edit', onSelect: () => edit() },
    ...(before ? [{ label: t('Move earlier'), icon: 'up' as const, onSelect: () => void swap(before) }] : []),
    ...(after ? [{ label: t('Move later'), icon: 'down' as const, onSelect: () => void swap(after) }] : []),
    'divider',
    { label: t('Delete section'), icon: 'trash', danger: true, onSelect: () => openDialog(<DeleteSectionDialog section={section} />) },
  ]
  return (
    <section className="ws-block" aria-label={sectionTitle(section)}>
      <div className="ws-block-head">
        <div><Icon name={SECTION_TYPES[section.type].icon} className="ws-type-icon" /><h2>{sectionTitle(section)}</h2></div>
        <ActionButton small label={t('Edit {name}', { name: sectionTitle(section) })} icon="edit" onClick={() => (section.type === 'text' ? setInline(true) : edit())} />
        <ActionButton small label={t('Section actions')} icon="more" aria-haspopup="menu"
          onClick={(e) => openMenu({ label: sectionTitle(section), items, anchor: e.currentTarget })} />
      </div>
      {section.type === 'text' && (inline ? <InlineText section={section} onClose={() => setInline(false)} /> : (
        <div className="ws-block-content">
          {section.payload.text ? <p className="ws-text">{section.payload.text}</p> : <p className="ws-muted">{t('This section is empty.')}</p>}
        </div>
      ))}
      {section.type === 'links' && <Links section={section} onAdd={() => edit(true)} />}
      {section.type === 'checklist' && <Checklist section={section} onAdd={() => edit(true)} />}
      {section.type === 'table' && <Table section={section} onEdit={() => edit()} />}
      {(section.type === 'files' || section.type === 'gallery') && <FileSectionBody section={section} />}
    </section>
  )
}

function InlineText({ section, onClose }: { section: TextSection; onClose: () => void }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const text = String(new FormData(e.currentTarget).get('text') ?? '')
    setPending(true)
    const { error } = await repo.patch('sections', section.id, { payload: { text } })
    setPending(false)
    if (error) { toast(error); return }
    onClose()
    toast(t('Section saved.'))
  }
  return (
    <div className="ws-block-content">
      <form onSubmit={submit}>
        <textarea name="text" className="ws-inline-text" maxLength={20000} aria-label={t('Edit {name}', { name: sectionTitle(section) })} defaultValue={section.payload.text} autoFocus />
        <div className="ws-inline-footer">
          <ActionButton label={t('Cancel')} icon="close" onClick={onClose} />
          <button type="submit" className="btn primary" disabled={pending}>{t('Save changes')}</button>
        </div>
      </form>
    </div>
  )
}

function Links({ section, onAdd }: { section: LinksSection; onAdd: () => void }) {
  const links = section.payload.items.flatMap((l) => ({ ...l, url: safeHttpUrl(l.url) })).filter((l) => l.url)
  const add = <ActionButton label={t('Add link')} icon="plus" onClick={onAdd} />
  if (!links.length) return <WsEmpty icon="link" title={t('No links yet')} desc={t('Add your GitHub, design files, demo or reference links.')} action={add} />
  return (
    <>
      {links.map((l) => (
        <a key={l.id} className="ws-link-row" href={l.url} target="_blank" rel="noopener noreferrer">
          <div className="ws-link-icon"><Icon name="link" /></div>
          <div className="ws-link-info"><strong>{l.label || linkHost(l.url)}</strong><small>{linkHost(l.url)}</small></div>
          <Icon name="external" />
        </a>
      ))}
      <div className="ws-block-footer">{add}</div>
    </>
  )
}

function Checklist({ section, onAdd }: { section: ChecklistSection; onAdd: () => void }) {
  const { repo } = useWorkspace()
  const { toast } = useUi()
  const client = useQueryClient()
  // Ticks show at once. Saves run one at a time, each with every tick so far, so quick clicks never undo each other.
  const [unsaved, setUnsaved] = useState<CheckItem[] | null>(null)
  const key = ['checklist', section.id]
  const { mutate } = useMutation({
    mutationKey: key,
    scope: { id: key.join() },
    mutationFn: (items: CheckItem[]) => repo.patch('sections', section.id, { payload: { items } }),
    onSuccess: ({ error }) => { if (error) toast(error) },
    onSettled: () => { if (client.isMutating({ mutationKey: key }) === 1) setUnsaved(null) },
  })
  const items = unsaved ?? section.payload.items
  const add = <ActionButton label={t('Add item')} icon="plus" onClick={onAdd} />
  if (!items.length) return <WsEmpty icon="tasks" title={t('No checklist items')} desc={t('Add a first step to this section.')} action={add} />
  const done = items.filter((x) => x.done).length
  const toggle = (id: string, checked: boolean) => {
    const next = items.map((x) => (x.id === id ? { ...x, done: checked } : x))
    setUnsaved(next)
    mutate(next)
  }
  return (
    <>
      <div className="ws-block-content" style={{ paddingBottom: 7 }}>
        <div className="ws-check-summary">
          <div className="ws-progress" role="img" aria-label={t('{done} of {total} items complete', { done, total: items.length })}>
            <span style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
          </div>
          <small>{t('{done} / {total} done', { done, total: items.length })}</small>
        </div>
      </div>
      <div className="ws-check-list">
        {items.map((x) => (
          <label key={x.id} className={`ws-check-row ${x.done ? 'done' : ''}`}>
            <input type="checkbox" checked={x.done} onChange={(e) => toggle(x.id, e.target.checked)} /><span>{x.text}</span>
          </label>
        ))}
      </div>
      <div className="ws-block-footer">{add}</div>
    </>
  )
}

function Table({ section, onEdit }: { section: TableSection; onEdit: () => void }) {
  const { columns, rows } = section.payload
  if (!rows.length) {
    return <WsEmpty icon="table" title={t('No table data')} desc={t('Define columns and add rows.')} action={<ActionButton label={t('Edit table')} icon="plus" onClick={onEdit} />} />
  }
  return (
    <>
      <div className="ws-table-wrap">
        <table className="ws-table">
          <thead><tr>{columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((_, j) => <td key={j}>{r[j]}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="ws-block-footer"><ActionButton label={t('Edit table')} icon="edit" onClick={onEdit} /></div>
    </>
  )
}

function NewSectionDialog({ innovationId }: { innovationId: string }) {
  const { repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    const type = form.get('sectionType') as SectionType
    const title = String(form.get('title') ?? '').trim() || t(SECTION_TYPES[type].title)
    setPending(true)
    const { error } = await repo.insert('sections', { innovation_id: innovationId, type, title, payload: emptyPayload(type) } as Partial<Section>)
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    toast(t('Section added.'))
  }
  return (
    <Dialog title={t('Add custom section')}>
      <form onSubmit={submit}>
        <div className="ws-type-grid">
          {Object.entries(SECTION_TYPES).map(([type, def]) => (
            <label key={type} className="ws-type-option">
              <input type="radio" name="sectionType" value={type} defaultChecked={type === 'text'} required />
              <span className="ws-type-choice"><Icon name={def.icon} />{t(def.label)}</span>
            </label>
          ))}
        </div>
        <label className="field">{t('Section name')} <span className="muted">{t('(optional)')}</span>
          <input name="title" maxLength={80} placeholder={t('Give this section a name')} />
        </label>
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{t('Add section')}</button>
        </div>
      </form>
    </Dialog>
  )
}

function DeleteSectionDialog({ section }: { section: Section }) {
  const { repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const keepsFiles = section.type === 'files' || section.type === 'gallery'
  const remove = async () => {
    setPending(true)
    const { error } = await repo.discard('sections', section.id)
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    toast(t('Section deleted.'))
  }
  return (
    <Dialog title={t('Delete section?')}>
      <p style={{ fontWeight: 550, marginBottom: 8 }}>{sectionTitle(section)}</p>
      <p className="muted">{t('This section and its content will be removed.')}{keepsFiles && ` ${t('Files remain in the project’s Files tab.')}`}</p>
      <div className="dialog-footer">
        <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
        <button type="button" className="btn primary" disabled={pending} onClick={() => void remove()}>{t('Delete section')}</button>
      </div>
    </Dialog>
  )
}
