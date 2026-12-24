import type { MouseEvent } from 'react'
import { useUi, type MenuItem } from '../../components/ui-context'
import { createElement } from 'react'
import { folderChain, folderPath, ordered, validateDestination } from '../../data/selectors'
import type { Folder, Innovation } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { DeleteDialog } from './DeleteDialog'
import { MoveDialog } from './MoveDialog'
import { RecordForm } from './RecordForm'
import { t } from '../../lib/language'

export type RecordRef = { type: 'folder'; item: Folder } | { type: 'innovation'; item: Innovation }
export const parentOf = (record: RecordRef) => (record.type === 'folder' ? record.item.parent_id : record.item.folder_id)

/** Opens a folder and its ancestors in the sidebar tree. */
export function useRevealFolder() {
  const { ws, setPrefs } = useWorkspace()
  return (folderId: string | null) => {
    const chain = folderChain(ws.folders, folderId).map((f) => f.id)
    setPrefs(({ expanded }) => ({ expanded: [...new Set([...expanded, ...chain])] }))
  }
}

/** Resolves to true when the record was moved. */
export function useMoveRecord() {
  const { ws, repo } = useWorkspace()
  const { toast } = useUi()
  const reveal = useRevealFolder()
  return async (record: RecordRef, parentId: string | null) => {
    const { type, item } = record
    const problem = parentOf(record) === parentId ? t('Already in this location.') : validateDestination(ws, type, item.id, parentId, item.name)
    const error = problem || (await repo.update(type, item.id, type === 'folder' ? { parent_id: parentId } : { folder_id: parentId })).error
    if (error) { toast(error); return false }
    reveal(parentId)
    toast(t('Moved to {place}.', { place: folderPath(ws.folders, parentId) || t('repository root') }))
    return true
  }
}

/** Actions menu of a folder or innovation, opened from its button or by right-click. */
export function useRecordMenu(record: RecordRef) {
  const { openMenu, openDialog, toast } = useUi()
  const { ws, repo, setPrefs } = useWorkspace()
  const { type, item } = record

  const open = (anchor: HTMLElement, at?: { x: number; y: number }) => {
    const siblings = ordered<Folder | Innovation>(type === 'folder'
      ? ws.folders.filter((f) => f.parent_id === item.parent_id)
      : ws.innovations.filter((p) => p.folder_id === item.folder_id), 'manual')
    const index = siblings.findIndex((x) => x.id === item.id)
    const pin = async () => {
      const { error } = await repo.update(type, item.id, { pinned: !item.pinned })
      toast(error || (item.pinned ? t('Removed from favorites.') : t('Pinned to favorites.')))
    }
    const swap = async (other: string) => {
      const { error } = await repo.swap(type, item.id, other)
      if (!error) setPrefs({ repoSort: 'manual' })
      toast(error || t('Item order updated.'))
    }
    const before = siblings[index - 1]
    const after = siblings[index + 1]
    const items: MenuItem[] = [
      { label: t(`Edit ${type}`), icon: 'edit', onSelect: () => openDialog(createElement(RecordForm, { type, record })) },
      { label: t('Move to…'), icon: 'move', onSelect: () => openDialog(createElement(MoveDialog, { record })) },
      { label: item.pinned ? t('Unpin') : t('Pin to favorites'), icon: 'pin', onSelect: () => void pin() },
      ...(before || after ? ['divider' as const] : []),
      ...(before ? [{ label: t('Move earlier'), icon: 'up' as const, onSelect: () => void swap(before.id) }] : []),
      ...(after ? [{ label: t('Move later'), icon: 'down' as const, onSelect: () => void swap(after.id) }] : []),
      'divider',
      { label: t(`Delete ${type}`), icon: 'trash', danger: true, onSelect: () => openDialog(createElement(DeleteDialog, { record })) },
    ]
    openMenu({ label: item.name, items, anchor, at })
  }

  const onContextMenu = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault()
    open(e.currentTarget.querySelector<HTMLElement>('.item-action')!, { x: e.clientX, y: e.clientY })
  }
  return { open, onContextMenu }
}
