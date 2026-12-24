import { useState } from 'react'
import { Dialog } from './Overlay'
import { useUi } from './ui-context'
import { t } from '../lib/language'

type Props = {
  title: string; name?: string; desc: string; confirmLabel?: string
  run: () => Promise<{ error: string }>
  /** Message after success. */
  done: string
  onDone?: () => void
}

/** Asks before a destructive action. Stays open when it fails. */
export function ConfirmDialog({ title, name, desc, confirmLabel = t('Confirm'), run, done, onDone }: Props) {
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const confirm = async () => {
    setPending(true)
    const { error } = await run()
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    onDone?.()
    toast(done)
  }
  return (
    <Dialog title={title}>
      {name && <p style={{ fontWeight: 550, marginBottom: 7 }}>{name}</p>}
      <p className="muted">{desc}</p>
      <div className="dialog-footer">
        <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
        <button type="button" className="btn primary" disabled={pending} onClick={() => void confirm()}>{confirmLabel}</button>
      </div>
    </Dialog>
  )
}
