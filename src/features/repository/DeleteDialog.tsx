import { useState } from 'react'
import { useNavigate } from 'react-router'
import { paths, useRoute } from '../../app/route'
import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { competitionsGroupId, folderPath } from '../../data/selectors'
import { useWorkspace } from '../../data/workspace-context'
import type { RecordRef } from './actions'
import { count, t } from '../../lib/language'

export function DeleteDialog({ record }: { record: RecordRef }) {
  const navigate = useNavigate()
  const route = useRoute()
  const { ws, repo, setPrefs } = useWorkspace()
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const { type, item } = record

  let info = t('This innovation will be removed. Linked competitions and tasks will stay in Invoult, but their association with this innovation will be removed.')
  if (type === 'folder') {
    const folders = ws.folders.filter((f) => f.parent_id === item.id).length
    const innovations = ws.innovations.filter((p) => p.folder_id === item.id).length
    info = folders || innovations
      ? t('Its {folders} and {innovations} will be moved to {place}. No contents will be deleted.', {
        folders: count(folders, '1 subfolder', '{n} subfolders'), innovations: count(innovations, '1 innovation', '{n} innovations'),
        place: folderPath(ws.folders, item.parent_id) || t('the repository root'),
      })
      : t('This empty folder will be removed.')
  }

  const remove = async () => {
    setPending(true)
    const { error } = await repo.remove(type, item.id)
    setPending(false)
    if (error) { toast(error); return }
    setPrefs(({ expanded }) => ({ expanded: expanded.filter((x) => x !== item.id && x !== competitionsGroupId(item.id)) }))
    closeOverlay()
    if (route.page === type && route.id === item.id) {
      navigate(type === 'folder' && item.parent_id ? paths.folder(item.parent_id) : '/innovations', { replace: true })
    }
    toast(type === 'folder' ? t('Folder deleted; contents preserved.') : t('Innovation deleted.'))
  }

  return (
    <Dialog title={t(`Delete ${type}?`)}>
      <p style={{ fontWeight: 550, marginBottom: 7 }}>{item.name}</p>
      <p className="muted">{info}</p>
      <div className="dialog-footer">
        <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
        <button type="button" className="btn primary" disabled={pending} onClick={() => void remove()}>{t('Delete')}</button>
      </div>
    </Dialog>
  )
}
