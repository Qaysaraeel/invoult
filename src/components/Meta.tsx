import type { ReactNode } from 'react'
import { linkHost, safeHttpUrl } from '../lib/format'
import { Icon } from './Icon'
import { t } from '../lib/language'

export const Meta = ({ label, children }: { label: string; children: ReactNode }) =>
  <div className="cw-meta"><small>{label}</small><strong>{children || t('Not set')}</strong></div>

export function ExternalLink({ url, label }: { url: string; label: string }) {
  const safe = safeHttpUrl(url)
  if (!safe) return <span className="muted">{t('Not set')}</span>
  return <a className="cw-overview-link" href={safe} target="_blank" rel="noopener noreferrer">{label || linkHost(safe)}<Icon name="external" /></a>
}
