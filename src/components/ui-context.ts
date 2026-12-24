import { createContext, useContext, type ReactNode } from 'react'
import type { IconName } from './icons'

export type MenuItem =
  | { label: string; icon: IconName; danger?: boolean; onSelect: () => void }
  | 'divider'

export type MenuRequest = {
  label: string
  items: MenuItem[]
  /** Element the menu belongs to; focus returns here. */
  anchor: HTMLElement
  /** Pointer position for right-click; defaults to below the anchor. */
  at?: { x: number; y: number }
}

export type Ui = {
  /** Opens a dialog. It replaces any open dialog or drawer. */
  openDialog: (node: ReactNode) => void
  /** Opens a side drawer. It replaces any open dialog or drawer. */
  openDrawer: (node: ReactNode) => void
  closeOverlay: () => void
  openMenu: (menu: MenuRequest) => void
  closeMenu: () => void
  toast: (message: string) => void
}

export const UiContext = createContext<Ui | null>(null)

export function useUi() {
  const ui = useContext(UiContext)
  if (!ui) throw new Error('useUi must be used inside UiProvider')
  return ui
}
