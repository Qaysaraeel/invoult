import type { ReactNode } from 'react'
import { Icon } from './Icon'
import { useUi } from './ui-context'
import { t } from '../lib/language'

/** Content for `openDialog`. */
export function Dialog({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const { closeOverlay } = useUi()
  return (
    <>
      <div className="dialog-head">
        <h2 id="overlayTitle">{title}</h2>
        <button type="button" className="iconbtn" aria-label={t('Close')} onClick={closeOverlay}><Icon name="close" /></button>
      </div>
      {children}
      {footer && <div className="dialog-footer">{footer}</div>}
    </>
  )
}

/** Content for `openDrawer`. */
export function Drawer({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  const { closeOverlay } = useUi()
  return (
    <>
      <div className="ws-drawer-head">
        <h2 id="overlayTitle">{title}</h2>
        <button type="button" className="item-action" aria-label={t('Close')} title={t('Close')} onClick={closeOverlay}><Icon name="close" /></button>
      </div>
      <div className="ws-drawer-body">{children}</div>
      {footer && <div className="ws-drawer-footer">{footer}</div>}
    </>
  )
}
