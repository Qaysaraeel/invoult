import { useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { Dialog } from '../../components/Overlay'
import { ActionButton, EmptyState, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import type { CalendarMode, EventKind, Task } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { addDays, dateLabel, localDate, today, toYmd } from '../../lib/format'
import { useStickyState } from '../../lib/sticky-state'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { TaskForm } from '../tasks/TaskForm'
import { chronological, competitionEvents, taskEvents, type CalendarEvent } from './events'
import { count, locale, t, type TextKey } from '../../lib/language'

const TYPES: [EventKind | 'all', TextKey][] = [
  ['all', 'All events'], ['task', 'Tasks'], ['contest', 'Competition deadlines'], ['entry', 'Entry deadlines'], ['milestone', 'Milestones']]
const LEGEND: [EventKind, TextKey][] = [['task', 'Task'], ['contest', 'Competition'], ['entry', 'Entry deadline'], ['milestone', 'Milestone']]
const MODES: [CalendarMode, TextKey][] = [['month', 'Month'], ['week', 'Week'], ['agenda', 'Agenda']]
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

const mondayOf = (date: string) => addDays(date, -((localDate(date).getDay() + 6) % 7))
const monthStart = (date: string, offset = 0) => toYmd(new Date(localDate(date).getFullYear(), localDate(date).getMonth() + offset, 1))
const format = (date: string, options: Intl.DateTimeFormatOptions) => localDate(date).toLocaleDateString(locale(), options)

function rangeTitle(date: string, mode: CalendarMode) {
  if (mode !== 'week') return format(date, { month: 'long', year: 'numeric' })
  const start = mondayOf(date)
  const end = addDays(start, 6)
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${localDate(start).getDate()}–${localDate(end).getDate()} ${format(end, { month: 'short', year: 'numeric' })}`
    : `${format(start, { day: 'numeric', month: 'short' })} – ${format(end, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

function useOpenEvent() {
  const { openDrawer, closeOverlay } = useUi()
  const navigate = useNavigate()
  return (e: CalendarEvent) => {
    if (!e.to) { openDrawer(<TaskDrawer id={e.id} />); return }
    closeOverlay()
    navigate(e.to)
  }
}

export function CalendarPage() {
  const { openDialog } = useUi()
  const { ws } = useWorkspace()
  return (
    <>
      <PageHeading title={t('Calendar')} sub={t('Tasks, deadlines and competition milestones.')}
        actions={<ActionButton label={t('New task')} icon="plus" className="btn primary" onClick={() => openDialog(<TaskForm />)} />} />
      <CalendarPanel tasks={ws.tasks} />
    </>
  )
}

/** `tasksOnly` leaves out competition dates and the type filter. */
export function CalendarPanel({ tasks, tasksOnly }: { tasks: Task[]; tasksOnly?: boolean }) {
  const { ws, prefs, setPrefs } = useWorkspace()
  const [date, setDate] = useStickyState('calendar-date', today())
  const mode = prefs.calendarMode
  const type = tasksOnly ? 'all' : prefs.calendarType
  const events = [...taskEvents(ws, tasks), ...(tasksOnly ? [] : competitionEvents(ws))]
    .filter((e) => type === 'all' || e.kind === type).sort(chronological)
  const undated = tasks.filter((t) => !t.deadline).length
  const move = (step: number) => setDate(mode === 'week' ? addDays(date, step * 7) : monthStart(date, step))
  return (
    <div>
      <div className="tm-calendar-toolbar">
        <div className="tm-calendar-range">
          <h2>{rangeTitle(date, mode)}</h2>
          <div className="tm-nav-group">
            <button type="button" className="iconbtn" aria-label={t('Previous period')} title={t('Previous period')} onClick={() => move(-1)}><Icon name="left" /></button>
            <button type="button" className="btn" onClick={() => setDate(today())}>{t('Today')}</button>
            <button type="button" className="iconbtn" aria-label={t('Next period')} title={t('Next period')} onClick={() => move(1)}><Icon name="right" /></button>
          </div>
        </div>
        <div className="tm-calendar-options">
          {!tasksOnly && (
            <select className="repo-sort" aria-label={t('Calendar event type')} value={type} onChange={(e) => setPrefs({ calendarType: e.target.value as EventKind | 'all' })}>
              {TYPES.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
            </select>
          )}
          <div className="tm-segment">
            {MODES.map(([key, label]) => (
              <button key={key} type="button" className={mode === key ? 'on' : ''} aria-pressed={mode === key} onClick={() => setPrefs({ calendarMode: key })}>{t(label)}</button>
            ))}
          </div>
        </div>
      </div>
      {!tasksOnly && <div className="tm-calendar-legend">{LEGEND.map(([kind, label]) => <span key={kind}><i className={`tm-event-dot ${kind}`} />{t(label)}</span>)}</div>}
      {mode === 'month' ? <Month date={date} events={events} /> : mode === 'week' ? <Week date={date} events={events} /> : <Agenda date={date} events={events} />}
      {undated > 0 && (type === 'all' || type === 'task') && (
        <p className="tm-calendar-foot">{count(undated, '1 task has no deadline and is not shown on the calendar.', '{n} tasks have no deadline and are not shown on the calendar.')}</p>
      )}
    </div>
  )
}

type ViewProps = { date: string; events: CalendarEvent[] }

function Month({ date, events }: ViewProps) {
  const { openDialog } = useUi()
  const start = mondayOf(monthStart(date))
  return (
    <div className="tm-calendar-frame">
      <div className="tm-days-header">{WEEKDAYS.map((d) => <span key={d}>{t(d)}</span>)}</div>
      <div className="tm-month-grid">
        {Array.from({ length: 42 }, (_, i) => {
          const day = addDays(start, i)
          const list = events.filter((e) => e.date === day)
          return (
            <div key={day} className={`tm-day ${day.slice(0, 7) === date.slice(0, 7) ? '' : 'outside'} ${day === today() ? 'today' : ''}`}>
              <DayHead date={day} events={list} />
              <div className="tm-cal-events">
                {list.slice(0, 3).map((e) => <Chip key={e.kind + e.id} event={e} />)}
                {list.length > 3 && (
                  <button type="button" className="tm-more-events" onClick={() => openDialog(<DayDialog date={day} events={list} />)}>{t('+{n} more', { n: list.length - 3 })}</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Week({ date, events }: ViewProps) {
  const start = mondayOf(date)
  return (
    <div className="tm-calendar-frame tm-week-scroll">
      <div className="tm-week-grid">
        {Array.from({ length: 7 }, (_, i) => {
          const day = addDays(start, i)
          const list = events.filter((e) => e.date === day)
          return (
            <div key={day} className={`tm-week-day ${day === today() ? 'today' : ''}`}>
              <div className="tm-week-label">{format(day, { weekday: 'short', month: 'short' })}</div>
              <DayHead date={day} events={list} />
              <div className="tm-cal-events">{list.map((e) => <Chip key={e.kind + e.id} event={e} />)}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Agenda({ date, events }: ViewProps) {
  const { openDialog } = useUi()
  const inMonth = events.filter((e) => e.date.slice(0, 7) === date.slice(0, 7))
  if (!inMonth.length) return <EmptyState title={t('No scheduled items')} desc={t('Nothing is scheduled in this month. Choose another month or add a task.')} icon="calendar" />
  return (
    <div className="tm-calendar-frame">
      {[...new Set(inMonth.map((e) => e.date))].map((day) => (
        <section key={day} className="tm-agenda-group">
          <div className="tm-agenda-title">
            <h3>{format(day, { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
            <ActionButton small label={t('Add task')} icon="plus" onClick={() => openDialog(<TaskForm deadline={day} />)} />
          </div>
          {inMonth.filter((e) => e.date === day).map((e) => <EventRow key={e.kind + e.id} event={e} />)}
        </section>
      ))}
    </div>
  )
}

function DayHead({ date, events }: ViewProps) {
  const { openDialog } = useUi()
  return (
    <div className="tm-day-head">
      <button type="button" className="tm-day-number" aria-label={t('View {date}', { date: dateLabel(date) })}
        onClick={() => openDialog(<DayDialog date={date} events={events} />)}>{localDate(date).getDate()}</button>
      <button type="button" className="tm-day-add" aria-label={t('Add task on {date}', { date: dateLabel(date) })} title={t('Add task')}
        onClick={() => openDialog(<TaskForm deadline={date} />)}><Icon name="plus" /></button>
    </div>
  )
}

function Chip({ event: e }: { event: CalendarEvent }) {
  const open = useOpenEvent()
  return (
    <button type="button" className={`tm-cal-event ${e.kind} ${e.done ? 'done' : ''}`} title={`${e.title} · ${e.subtitle}`} aria-label={e.title} onClick={() => open(e)}>
      <span className={`tm-event-dot ${e.kind}`} /><span>{e.title}</span>
    </button>
  )
}

function EventRow({ event: e }: { event: CalendarEvent }) {
  const open = useOpenEvent()
  return (
    <button type="button" className="tm-agenda-event" onClick={() => open(e)}>
      <span className={`tm-event-dot ${e.kind}`} />
      <div><strong style={e.done ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}>{e.title}</strong><small>{e.subtitle}</small></div>
      <Icon name="right" />
    </button>
  )
}

export function DayDialog({ date, events }: ViewProps) {
  const { closeOverlay, openDialog } = useUi()
  return (
    <Dialog title={format(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} footer={<>
      <button type="button" className="btn" onClick={closeOverlay}>{t('Close')}</button>
      <ActionButton label={t('New task')} icon="plus" className="btn primary" onClick={() => openDialog(<TaskForm deadline={date} />)} />
    </>}>
      {events.length ? <div className="surface">{events.map((e) => <EventRow key={e.kind + e.id} event={e} />)}</div> : <p className="muted">{t('No scheduled items.')}</p>}
    </Dialog>
  )
}
