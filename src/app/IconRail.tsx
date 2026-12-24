import { useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import type { IconName } from '../components/icons'
import { Mark } from '../components/Mark'
import { useWorkspace } from '../data/workspace-context'
import { useRoute, type Page } from './route'
import { t, type TextKey } from '../lib/language'

const NAV: { label: TextKey; icon: IconName; to: string; pages: Page[] }[] = [
  { label: 'Home', icon: 'home', to: '/dashboard', pages: ['home'] },
  { label: 'AI chat', icon: 'chat', to: '/chat', pages: ['chat'] },
  { label: 'Innovations', icon: 'folder', to: '/innovations', pages: ['innovations', 'folder', 'innovation'] },
  { label: 'Competitions', icon: 'trophy', to: '/competitions', pages: ['competitions', 'competition', 'entry'] },
  { label: 'Tasks', icon: 'tasks', to: '/tasks', pages: ['tasks'] },
  { label: 'Calendar', icon: 'calendar', to: '/calendar', pages: ['calendar'] },
  { label: 'Achievements', icon: 'award', to: '/achievements', pages: ['achievements'] },
]
const SETTINGS: (typeof NAV)[number] = { label: 'Settings', icon: 'settings', to: '/settings', pages: ['settings', 'plan'] }

export function IconRail() {
  const navigate = useNavigate()
  const { page } = useRoute()
  const { prefs, setPrefs } = useWorkspace()

  const item = ({ label, icon, to, pages }: (typeof NAV)[number]) => {
    const on = pages.includes(page)
    return (
      <button key={to} type="button" className={`nav ${on ? 'selected' : ''}`} title={t(label)} aria-label={t(label)}
        aria-current={on ? 'page' : undefined} onClick={() => navigate(to)}>
        <Icon name={icon} /><span>{t(label)}</span>
      </button>
    )
  }

  return (
    <nav className="rail" aria-label={t('Main navigation')}>
      <button type="button" className="rail-brand" aria-label={t('Invoult Home')} title={t('Home')} onClick={() => navigate('/dashboard')}>
        <Mark />
      </button>
      <div className="rail-nav">{NAV.map(item)}</div>
      <div className="rail-bottom">
        <button type="button" className="iconbtn" aria-label={t('Toggle appearance')} title={t('Toggle appearance')}
          onClick={() => setPrefs({ dark: !prefs.dark })}><Icon name={prefs.dark ? 'sun' : 'moon'} /></button>
        <div>{item(SETTINGS)}</div>
      </div>
    </nav>
  )
}
