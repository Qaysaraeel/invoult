import { useNavigate } from 'react-router'
import { paths } from '../../app/route'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/icons'
import { Drawer } from '../../components/Overlay'
import { EmptyState } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import type { EventKind } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { dateLabel } from '../../lib/format'
import { count, t } from '../../lib/language'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { summaryOfWeek } from '../weekly/current'
import { WeeklyDrawer } from '../weekly/Weekly'
import { isNew, notices, unreadDrafts, type Notice } from './notices'

const ICONS: Record<EventKind, IconName> = { task: 'tasks', contest: 'trophy', entry: 'layers', milestone: 'calendar' }

export function NotificationBell() {
  const { ws, drafts, summaries, prefs, setPrefs } = useWorkspace()
  const { openDrawer } = useUi()
  const seen = prefs.notificationsSeen
  const weekly = summaryOfWeek(summaries ?? [])
  const unread = notices(ws, seen).filter((n) => n.unread).length + unreadDrafts(drafts, seen) + (weekly && isNew(weekly.created_at, seen) ? 1 : 0)
  return (
    <button type="button" className="iconbtn bell" title={t('Notifications')}
      aria-label={unread ? count(unread, 'Notifications, 1 new', 'Notifications, {n} new') : t('Notifications')}
      onClick={() => {
        // The list keeps the old time, so it can still mark what is new.
        openDrawer(<Notifications seen={seen} />)
        setPrefs({ notificationsSeen: new Date().toISOString() })
      }}>
      <Icon name="bell" />{unread > 0 && <span className="bell-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
    </button>
  )
}

const when = (days: number) => days < 0 ? count(-days, '1 day late', '{n} days late')
  : days === 0 ? t('Today') : days === 1 ? t('Tomorrow') : t('In {n} days', { n: days })

export function Notifications({ seen }: { seen: string }) {
  const { ws, drafts, summaries } = useWorkspace()
  const weekly = summaryOfWeek(summaries ?? [])
  const { openDrawer, closeOverlay } = useUi()
  const navigate = useNavigate()
  const all = notices(ws, seen)
  const groups: [string, Notice[]][] = [
    [t('Overdue'), all.filter((n) => n.days < 0)],
    [t('Today'), all.filter((n) => n.days === 0)],
    [t('Next 7 days'), all.filter((n) => n.days > 0)],
  ]
  const go = (to: string) => { closeOverlay(); navigate(to) }
  const row = (key: string, icon: IconName, title: string, sub: string, unread: boolean, onOpen: () => void, due?: Notice) => (
    <button key={key} type="button" className="dash-compact-row due-row" onClick={onOpen}>
      <Icon name={icon} />
      <div><strong>{title}</strong><small>{sub}</small></div>
      {due && <span className={`tm-due ${due.days < 0 ? 'overdue' : ''}`}>{when(due.days)}</span>}
      {unread && <span className="notice-new" role="img" aria-label={t('New')} />}
    </button>
  )
  return (
    <Drawer title={t('Notifications')}>
      {(weekly || !!drafts?.length) && (
        <section className="notices"><h3>{t('Assistant')}</h3><div className="surface">
          {weekly && row('weekly', 'layers', t('Weekly summary'), dateLabel(weekly.week), isNew(weekly.created_at, seen), () => openDrawer(<WeeklyDrawer />))}
          {!!drafts?.length && row('drafts', 'chat', count(drafts.length, '1 draft to check', '{n} drafts to check'), t('Check and save them'), unreadDrafts(drafts, seen) > 0, () => go(paths.chatDrafts))}
        </div></section>
      )}
      {groups.map(([title, list]) => list.length > 0 && (
        <section key={title} className="notices"><h3>{title}</h3><div className="surface">
          {list.map((n) => row(`${n.kind}:${n.id}`, ICONS[n.kind], n.title, `${n.subtitle} · ${dateLabel(n.date)}`, n.unread,
            () => (n.to ? go(n.to) : openDrawer(<TaskDrawer id={n.id} />)), n))}
        </div></section>
      ))}
      {!all.length && !drafts?.length && !weekly && <EmptyState title={t('Nothing needs attention')} desc={t('Late items and dates in the next 7 days appear here.')} icon="bell" />}
    </Drawer>
  )
}
