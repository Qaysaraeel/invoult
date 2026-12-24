import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/icons'

/** Empty state inside a section or file list. */
export function WsEmpty({ icon, title, desc, action }: { icon: IconName; title: string; desc: string; action?: ReactNode }) {
  return <div className="ws-empty"><Icon name={icon} /><div><strong>{title}</strong><span>{desc}</span></div>{action}</div>
}
