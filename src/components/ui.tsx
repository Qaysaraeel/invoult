import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './icons'
import { t, type TextKey } from '../lib/language'

const PILL_COLORS: Record<string, string> = {
  Active: 'green', 'In development': 'green', Completed: 'green', Won: 'green',
  Preparing: 'blue', Submitted: 'blue', Finalist: 'blue',
  Archived: '', Lost: '',
}

type ActionButtonProps = { label: string; icon: IconName; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>

/** Icon with its label, or only the icon when `small`. */
export function ActionButton({ label, icon, small, ...button }: ActionButtonProps) {
  return (
    <button type="button" className={small ? 'item-action' : 'btn'} aria-label={label} title={label} {...button}>
      <Icon name={icon} />{!small && label}
    </button>
  )
}

export function Pill({ status }: { status: TextKey }) {
  return <span className={`pill ${PILL_COLORS[status] ?? 'amber'}`}>{t(status)}</span>
}

export function EmptyState({ title, desc, icon = 'folder' }: { title: string; desc: string; icon?: IconName }) {
  return <div className="surface empty"><Icon name={icon} /><h2>{title}</h2><p>{desc}</p></div>
}

export function PageHeading({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="heading">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      <div className="heading-actions">{actions}</div>
    </div>
  )
}

export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) =>
  <section className="section"><div className="section-title"><h2>{title}</h2>{action}</div>{children}</section>

export function RecordIcon({ color, children }: { color: string; children: ReactNode }) {
  return <div className="project-icon" style={{ '--pc': color } as CSSProperties}>{children}</div>
}

export function Tabs({ tabs, active, onSelect, className = '' }: { tabs: readonly TextKey[]; active: string; onSelect: (tab: string) => void; className?: string }) {
  return (
    <div className={`tabs ${className}`}>
      {tabs.map((tab) => (
        <button key={tab} type="button" className={tab === active ? 'on' : ''} aria-current={tab === active ? 'page' : undefined}
          onClick={() => onSelect(tab)}>{t(tab)}</button>
      ))}
    </div>
  )
}
