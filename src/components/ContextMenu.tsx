import { useEffect, useLayoutEffect, useRef } from 'react'
import { Icon } from './Icon'
import type { MenuRequest } from './ui-context'
import { t } from '../lib/language'

const MENU_WIDTH = 188

export function ContextMenu({ label, items, anchor, at, onClose }: MenuRequest & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current!
    const r = anchor.getBoundingClientRect()
    const { x, y } = at ?? { x: r.right - MENU_WIDTH, y: r.bottom + 4 }
    el.style.left = `${Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8))}px`
    el.style.top = `${Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8))}px`
    el.querySelector('button')?.focus({ preventScroll: true })
  }, [anchor, at])

  useEffect(() => {
    const onPointer = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const onScroll = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        // Capture phase: the shell must not also react to this Escape.
        e.stopPropagation()
        anchor.focus()
        onClose()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const buttons = [...ref.current!.querySelectorAll('button')]
      const step = e.key === 'ArrowDown' ? 1 : -1
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
      buttons[(i + step + buttons.length) % buttons.length]?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onClose)
    }
  }, [anchor, onClose])

  return (
    <div className="context-menu open" role="menu" aria-label={t('Item actions')} ref={ref}>
      <div className="context-label">{label}</div>
      {items.map((item, i) => item === 'divider'
        ? <div className="context-divider" key={i} />
        : (
          <button key={i} type="button" role="menuitem" className={`context-item ${item.danger ? 'danger' : ''}`}
            onClick={() => {
              // Focus the anchor first so an overlay opened here returns focus to it.
              anchor.focus()
              onClose()
              item.onSelect()
            }}>
            <Icon name={item.icon} /><span>{item.label}</span>
          </button>
        ))}
    </div>
  )
}
