import { useState, type InputHTMLAttributes } from 'react'
import { Drawer } from '../../components/Overlay'
import { ActionButton } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import type { ChecklistSection, LinksSection, Section, TableSection } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { cleanDraft, MAX_COLUMNS, MAX_ROWS, sectionTitle } from './sections'
import { t } from '../../lib/language'

type EditorProps<S> = { draft: S; onChange: (draft: S) => void }

const replaceAt = <T,>(list: T[], index: number, value: T) => list.map((x, i) => (i === index ? value : x))
const removeAt = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index)
const blankLink = () => ({ id: crypto.randomUUID(), label: '', url: '' })
const blankCheck = () => ({ id: crypto.randomUUID(), text: '', done: false })

function Field({ label, onValue, ...input }: { label: string; onValue: (value: string) => void } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="field">{label}<input type="text" {...input} onChange={(e) => onValue(e.target.value)} /></label>
}

/** Drawer content. `add` starts with one more empty item. Nothing is stored until Save changes. */
export function SectionEditor({ section, add }: { section: Section; add?: boolean }) {
  const { repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const shownTitle = sectionTitle(section)
  const [draft, setDraft] = useState<Section>(() => {
    if (add && section.type === 'links') return { ...section, title: shownTitle, payload: { items: [...section.payload.items, blankLink()] } }
    if (add && section.type === 'checklist') return { ...section, title: shownTitle, payload: { items: [...section.payload.items, blankCheck()] } }
    return { ...section, title: shownTitle }
  })

  const save = async () => {
    const clean = cleanDraft(draft)
    if (typeof clean === 'string') { toast(clean); return }
    setPending(true)
    const { error } = await repo.patch('sections', section.id, { title: clean.title === shownTitle ? section.title : clean.title, payload: clean.payload } as Partial<Section>)
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    toast(t('Section saved.'))
  }

  return (
    <Drawer title={t(`Edit ${draft.type} section`)} footer={
      <>
        <ActionButton label={t('Cancel')} icon="close" onClick={closeOverlay} />
        <button type="button" className="btn primary" disabled={pending} onClick={() => void save()}>{t('Save changes')}</button>
      </>
    }>
      <Field label={t('Section name')} maxLength={80} value={draft.title} onValue={(title) => setDraft({ ...draft, title })} />
      {draft.type === 'text' && (
        <label className="field">{t('Content')}
          <textarea maxLength={20000} style={{ minHeight: 200 }} value={draft.payload.text}
            onChange={(e) => setDraft({ ...draft, payload: { text: e.target.value } })} />
        </label>
      )}
      {draft.type === 'links' && <LinksEditor draft={draft} onChange={setDraft} />}
      {draft.type === 'checklist' && <ChecklistEditor draft={draft} onChange={setDraft} />}
      {draft.type === 'table' && <TableEditor draft={draft} onChange={setDraft} />}
      {(draft.type === 'files' || draft.type === 'gallery') && (
        <p className="ws-muted">{t('Manage the section’s attachments directly from its upload and choose existing controls.')}</p>
      )}
    </Drawer>
  )
}

function LinksEditor({ draft, onChange }: EditorProps<LinksSection>) {
  const { items } = draft.payload
  const set = (next: typeof items) => onChange({ ...draft, payload: { items: next } })
  return (
    <>
      {items.map((item, i) => (
        <div className="ws-editor-item" key={item.id}>
          <div className="ws-editor-item-head">{t('Link {n}', { n: i + 1 })}
            <ActionButton small label={t('Remove link')} icon="close" onClick={() => set(removeAt(items, i))} />
          </div>
          <Field label={t('Label')} maxLength={100} placeholder={t('e.g. GitHub repository')} value={item.label} onValue={(label) => set(replaceAt(items, i, { ...item, label }))} />
          <Field label={t('URL')} maxLength={1000} placeholder="https://..." value={item.url} onValue={(url) => set(replaceAt(items, i, { ...item, url }))} />
        </div>
      ))}
      <ActionButton label={t('Add another link')} icon="plus" onClick={() => set([...items, blankLink()])} />
    </>
  )
}

function ChecklistEditor({ draft, onChange }: EditorProps<ChecklistSection>) {
  const { items } = draft.payload
  const set = (next: typeof items) => onChange({ ...draft, payload: { items: next } })
  return (
    <>
      <div className="field">{t('Items')}</div>
      {items.map((item, i) => (
        <div className="ws-editor-check-row" key={item.id}>
          <input type="checkbox" aria-label={t('Item completed')} checked={item.done} onChange={(e) => set(replaceAt(items, i, { ...item, done: e.target.checked }))} />
          <input type="text" maxLength={240} aria-label={t('Checklist item {n}', { n: i + 1 })} placeholder={t('New checklist item')} value={item.text}
            onChange={(e) => set(replaceAt(items, i, { ...item, text: e.target.value }))} />
          <ActionButton small label={t('Remove item')} icon="close" onClick={() => set(removeAt(items, i))} />
        </div>
      ))}
      <ActionButton label={t('Add item')} icon="plus" onClick={() => set([...items, blankCheck()])} />
    </>
  )
}

function TableEditor({ draft, onChange }: EditorProps<TableSection>) {
  const { columns, rows } = draft.payload
  const set = (payload: Partial<TableSection['payload']>) => onChange({ ...draft, payload: { columns, rows, ...payload } })
  return (
    <>
      <div className="field">{t('Columns')}</div>
      {columns.map((column, i) => (
        <div className="ws-column-edit" key={i}>
          <span>{i + 1}</span>
          <input aria-label={t('Column {n} name', { n: i + 1 })} maxLength={60} value={column} onChange={(e) => set({ columns: replaceAt(columns, i, e.target.value) })} />
          {columns.length > 1 && (
            <ActionButton small label={t('Remove column')} icon="close"
              onClick={() => set({ columns: removeAt(columns, i), rows: rows.map((r) => removeAt(r, i)) })} />
          )}
        </div>
      ))}
      <div className="ws-editor-toolbar">
        {columns.length < MAX_COLUMNS && (
          <ActionButton label={t('Add column')} icon="plus"
            onClick={() => set({ columns: [...columns, t('Column {n}', { n: columns.length + 1 })], rows: rows.map((r) => [...r, '']) })} />
        )}
      </div>
      <div className="field">{t('Rows')}</div>
      {rows.map((row, i) => (
        <div className="ws-editor-item" key={i}>
          <div className="ws-editor-item-head">{t('Row {n}', { n: i + 1 })}
            <ActionButton small label={t('Remove row')} icon="close" onClick={() => set({ rows: removeAt(rows, i) })} />
          </div>
          {columns.map((column, j) => (
            <Field key={j} label={column || t('Column {n}', { n: j + 1 })} maxLength={300} value={row[j] ?? ''}
              onValue={(value) => set({ rows: replaceAt(rows, i, replaceAt(row, j, value)) })} />
          ))}
        </div>
      ))}
      {rows.length < MAX_ROWS && <ActionButton label={t('Add row')} icon="plus" onClick={() => set({ rows: [...rows, columns.map(() => '')] })} />}
    </>
  )
}
