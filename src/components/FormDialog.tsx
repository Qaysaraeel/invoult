import { useState, type FormEvent, type ReactNode } from 'react'
import { Dialog } from './Overlay'
import { useUi } from './ui-context'
import { t } from '../lib/language'

type Props = {
  title: string; submitLabel: string; children: ReactNode
  /** Validates and saves. `text` reads a trimmed field. An error keeps the form open; `done` is the success message. */
  save: (text: (name: string) => string, form: FormData) => Promise<{ error: string; done?: string }>
}

export function FormDialog({ title, submitLabel, children, save }: Props) {
  const { closeOverlay, toast } = useUi()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    setPending(true)
    const { error, done } = await save((name) => String(form.get(name) ?? '').trim(), form)
    setPending(false)
    if (error) { toast(error); return }
    closeOverlay()
    if (done) toast(done)
  }
  return (
    <Dialog title={title}>
      <form onSubmit={submit}>
        {children}
        <div className="dialog-footer">
          <button type="button" className="btn" onClick={closeOverlay}>{t('Cancel')}</button>
          <button type="submit" className="btn primary" disabled={pending}>{submitLabel}</button>
        </div>
      </form>
    </Dialog>
  )
}
