import { useState, type DragEvent } from 'react'
import { useUi } from '../../components/ui-context'
import { validateDestination } from '../../data/selectors'
import { useWorkspace } from '../../data/workspace-context'
import { parentOf, useMoveRecord, type RecordRef } from './actions'

// Only one drag can happen at a time, and drop targets need it during dragover, where dataTransfer is unreadable.
let dragged: RecordRef | null = null

export function useDragSource(record: RecordRef) {
  const { closeMenu } = useUi()
  const [dragging, setDragging] = useState(false)
  return {
    className: dragging ? 'dragging' : '',
    props: {
      draggable: true,
      onDragStart: (e: DragEvent) => {
        e.stopPropagation()
        dragged = record
        closeMenu()
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', record.item.id)
        // Wait a frame so the drag image is taken before the source fades.
        requestAnimationFrame(() => setDragging(dragged?.item.id === record.item.id))
      },
      onDragEnd: () => { dragged = null; setDragging(false) },
    },
  }
}

/** folderId null is the repository root. */
export function useDropTarget(folderId: string | null) {
  const { ws } = useWorkspace()
  const move = useMoveRecord()
  const [over, setOver] = useState(false)
  const accepts = () => dragged !== null && parentOf(dragged) !== folderId
    && !validateDestination(ws, dragged.type, dragged.item.id, folderId, dragged.item.name)
  return {
    className: over ? 'drop-target' : '',
    props: {
      onDragOver: (e: DragEvent) => {
        if (!accepts()) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        setOver(true)
      },
      onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) },
      onDrop: (e: DragEvent) => {
        setOver(false)
        if (!accepts()) return
        e.preventDefault()
        const record = dragged!
        dragged = null
        void move(record, folderId)
      },
    },
  }
}
