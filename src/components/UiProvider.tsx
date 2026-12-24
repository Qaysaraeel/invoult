import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ContextMenu } from './ContextMenu'
import { UiContext, type MenuRequest, type Ui } from './ui-context'

type Overlay = { kind: 'dialog' | 'drawer'; node: ReactNode; key: number }

const FOCUSABLE =
  'button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]'
const focusable = (panel: HTMLElement) =>
  [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0)

const same = (node: ReactNode) => node

/** `guard` can put something else in place of a dialog or drawer; it has to keep its identity. */
export function UiProvider({ children, guard = same }: { children: ReactNode; guard?: (node: ReactNode) => ReactNode }) {
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [menu, setMenu] = useState<MenuRequest | null>(null)
  const [message, setMessage] = useState('')
  const [toastVisible, setToastVisible] = useState(false)
  const toastTimer = useRef<number>(undefined)
  const origin = useRef<HTMLElement | null>(null)
  const panel = useRef<HTMLElement>(null)
  const nextKey = useRef(0)

  const open = useCallback((kind: Overlay['kind'], node: ReactNode) => {
    // Replacing one overlay with another keeps the element that opened the first.
    if (!panel.current) origin.current = document.activeElement as HTMLElement | null
    setMenu(null)
    const shown = guard(node)
    setOverlay({ kind: shown === node ? kind : 'dialog', node: shown, key: ++nextKey.current })
  }, [guard])

  const ui = useMemo<Ui>(() => ({
    openDialog: (node) => open('dialog', node),
    openDrawer: (node) => open('drawer', node),
    closeOverlay: () => setOverlay(null),
    openMenu: setMenu,
    closeMenu: () => setMenu(null),
    toast: (text) => {
      setMessage(text)
      setToastVisible(true)
      window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToastVisible(false), 3000)
    },
  }), [open])

  const isOpen = overlay !== null
  useLayoutEffect(() => {
    if (!isOpen) return
    const app = document.getElementById('app')
    if (app) app.inert = true
    return () => {
      if (app) app.inert = false
      const target = origin.current?.isConnected ? origin.current : document.getElementById('topCollapse')
      origin.current = null
      target?.focus()
    }
  }, [isOpen])

  useEffect(() => {
    if (!overlay) return
    const el = panel.current
    ;(el?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea') ?? el?.querySelector('button'))?.focus()
  }, [overlay])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setOverlay(null)
        return
      }
      if (e.key !== 'Tab' || !panel.current) return
      const items = focusable(panel.current)
      const first = items[0]
      const last = items.at(-1)
      const active = document.activeElement
      const outside = !panel.current.contains(active)
      if (!first || !last) e.preventDefault()
      else if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen])

  const closeOnBackdrop = (e: React.MouseEvent) => { if (e.target === e.currentTarget) setOverlay(null) }

  return (
    <UiContext value={ui}>
      {children}
      {overlay?.kind === 'dialog' && (
        <div className="overlay open" role="presentation" onClick={closeOnBackdrop}>
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="overlayTitle"
            ref={panel as React.Ref<HTMLDivElement>} key={overlay.key}>{overlay.node}</div>
        </div>
      )}
      {overlay?.kind === 'drawer' && (
        <div className="ws-drawer-shade open" onClick={closeOnBackdrop}>
          <aside className="ws-drawer" role="dialog" aria-modal="true" aria-labelledby="overlayTitle"
            ref={panel} key={overlay.key}>{overlay.node}</aside>
        </div>
      )}
      {menu && <ContextMenu key={menu.label} {...menu} onClose={ui.closeMenu} />}
      <div className={`toast ${toastVisible ? 'show' : ''}`} role="status">{message}</div>
    </UiContext>
  )
}
