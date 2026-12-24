import { t } from '../../lib/language'
import { Icon } from '../../components/Icon'

export function RecordMenuButton({ name, onOpen }: { name: string; onOpen: (anchor: HTMLElement) => void }) {
  return (
    <button type="button" className="item-action" aria-label={t('Actions for {name}', { name })} title={t('Actions for {name}', { name })} aria-haspopup="menu"
      onClick={(e) => { e.stopPropagation(); onOpen(e.currentTarget) }}><Icon name="more" /></button>
  )
}
