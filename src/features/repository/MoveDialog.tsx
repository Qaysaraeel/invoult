import { useState, type FormEvent } from 'react'
import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { parentOf, useMoveRecord, type RecordRef } from './actions'
import { DestinationSelect } from './DestinationSelect'
import { t } from '../../lib/language'

export function MoveDialog({ record }: { record: RecordRef }) {
  const { closeOverlay } = useUi()
  const move = useMoveRecord()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const parentId = String(new FormData(e.currentTarget).get('parent')) || null
    setPending(true)
    const moved = await move(record, parentId)
    setPending(false)
    if (moved) closeOverlay()
  }
  return (
    <Dialog title={t(`Move ${record.type}`)}>
      <p className="muted" style={{ fontSize: 12, marginBottom: 14 }}>{record.item.name}</p>
      <form onSubmit={submit}>
        <DestinationSelect label={t('Destination')} defaultValue={parentOf(record)} excludeId={record.type === 'folder' ? record.item.id : undefined} />
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{t('Move')}</button>
        </div>
      </form>
    </Dialog>
  )
}
