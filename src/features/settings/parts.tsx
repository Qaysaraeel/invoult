import type { ReactNode } from 'react'

export const Group = ({ title, children }: { title: string; children: ReactNode }) =>
  <section className="settings-group"><h2>{title}</h2><div className="surface">{children}</div></section>
export const Row = ({ title, desc, children }: { title: string; desc: string; children: ReactNode }) =>
  <div className="setting-row"><div><h3>{title}</h3><p>{desc}</p></div>{children}</div>
export const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) =>
  <button type="button" className={`toggle ${on ? 'on' : ''}`} role="switch" aria-label={label} aria-checked={on} onClick={() => onChange(!on)} />
