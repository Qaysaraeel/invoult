import type { ReactNode } from 'react'
import { Mark } from './Mark'

/** Full-page state shown outside the app shell: loading, load failure, or missing setup. */
export function StatusScreen({ title, desc, action, children }: {
  title: string; desc?: string; action?: { label: string; onClick: () => void }; children?: ReactNode
}) {
  return (
    <main className="gate">
      <div className="gate-panel" role="status">
        <Mark />
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
        {children}
        {action && <button type="button" className="btn primary" onClick={action.onClick}>{action.label}</button>}
      </div>
    </main>
  )
}
