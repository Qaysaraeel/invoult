import { useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Icon } from '../../components/Icon'
import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { folderColors } from '../../data/colors'
import { byId, validateDestination } from '../../data/selectors'
import type { FolderColor, FolderEmblem, InnovationStatus } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { parentOf, useRevealFolder, type RecordRef } from './actions'
import { DestinationSelect } from './DestinationSelect'
import { t, type TextKey } from '../../lib/language'

export const EMBLEMS: Record<FolderEmblem, TextKey> = {
  none: 'None', layers: 'Layers', briefcase: 'Business', code: 'Code', image: 'Design', globe: 'Web', star: 'Star',
}
export const STATUSES: InnovationStatus[] = ['Planning', 'In development', 'Active', 'Completed', 'Archived']

/** Creates a folder or innovation, or edits `record`. */
export function RecordForm({ type, record }: { type: RecordRef['type']; record?: RecordRef }) {
  const navigate = useNavigate()
  const route = useRoute()
  const { ws, repo } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const reveal = useRevealFolder()
  const [pending, setPending] = useState(false)
  const folder = record?.type === 'folder' ? record.item : undefined
  const innovation = record?.type === 'innovation' ? record.item : undefined
  const isFolder = type === 'folder'
  const parent = record ? parentOf(record)
    : route.page === 'folder' ? route.id ?? null
      : route.page === 'innovation' ? byId(ws.innovations, route.id)?.folder_id ?? null : null

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const name = text('name')
    const parentId = text('parent') || null
    const problem = name ? validateDestination(ws, type, record?.item.id ?? null, parentId, name) : t('Enter a name.')
    if (problem) { toast(problem); return }
    const values = isFolder
      ? { name, parent_id: parentId, description: text('description'), color: text('color') as FolderColor, icon: text('icon') as FolderEmblem }
      : { name, folder_id: parentId, short_description: text('desc'), status: text('status') as InnovationStatus }
    setPending(true)
    const { error, id } = await (record ? repo.update(type, record.item.id, values) : repo.create(type, values))
    setPending(false)
    if (error) { toast(error); return }
    reveal(parentId)
    closeOverlay()
    if (!record) navigate(paths[type](id!))
    toast(t(`${isFolder ? 'Folder' : 'Innovation'} ${record ? 'updated' : 'created'}.`))
  }

  return (
    <Dialog title={t(record ? `Edit ${type}` : `New ${type}`)}>
      <form onSubmit={submit}>
        <label className="field">{t('Name')}
          <input name="name" required maxLength={80} placeholder={isFolder ? t('e.g. Digital Business') : t('e.g. My innovation')} defaultValue={record?.item.name} autoComplete="off" />
        </label>
        {isFolder ? (
          <>
            <label className="field">{t('Description')} <span className="muted">{t('(optional)')}</span>
              <textarea name="description" maxLength={240} placeholder={t('What is this folder for?')} defaultValue={folder?.description} />
            </label>
            <fieldset className="color-field"><legend>{t('Folder color')}</legend>
              <div className="color-swatches">
                {Object.entries(folderColors).map(([key, palette]) => (
                  <label key={key} className="color-swatch" title={key}>
                    <input type="radio" name="color" value={key} aria-label={t(`${key as FolderColor} color`)} defaultChecked={(folder?.color ?? 'blue') === key} required />
                    <span style={{ '--swatch': palette[0] } as CSSProperties}><Icon name="check" /></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="field">{t('Folder emblem')}
              <select name="icon" defaultValue={folder?.icon ?? 'none'}>
                {Object.entries(EMBLEMS).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </label>
          </>
        ) : (
          <>
            <label className="field">{t('Short description')}
              <input name="desc" maxLength={120} placeholder={t('What is this innovation about?')} defaultValue={innovation?.short_description} />
            </label>
            <label className="field">{t('Status')}
              <select name="status" defaultValue={innovation?.status ?? 'Planning'}>{STATUSES.map((s) => <option key={s} value={s}>{t(s)}</option>)}</select>
            </label>
          </>
        )}
        <DestinationSelect label={isFolder ? t('Parent folder') : t('Location')} defaultValue={parent} excludeId={folder?.id} />
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{record ? t('Save changes') : t(`Create ${type}`)}</button>
        </div>
      </form>
    </Dialog>
  )
}
