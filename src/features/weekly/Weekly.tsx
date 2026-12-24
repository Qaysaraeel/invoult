import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Icon } from '../../components/Icon'
import { Drawer } from '../../components/Overlay'
import { Section } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import type { WeeklySummary } from '../../data/types'
import { useWorkspace } from '../../data/workspace-context'
import { addDays, dateLabel, toYmd } from '../../lib/format'
import { t } from '../../lib/language'
import { eventsOf } from '../notifications/notices'
import { usePlan } from '../plan/plan'
import { TaskDrawer } from '../tasks/TaskDrawer'
import { summaryOfWeek } from './current'

const PROBLEMS = {
  off: 'Turn on the assistant first.', plan: 'Your plan does not include the weekly summary.', limit: 'You reached today’s limit. Try again tomorrow.', empty: 'Nothing was finished and nothing is due, so there is nothing to summarize yet.',
  exists: 'This summary is already being made.', busy: 'The AI service is busy. Try again in a few minutes.', failed: 'The summary could not be made. Try again.',
} as const

/** Home. Hidden while the list loads, and when it could not be loaded. */
export function WeeklyWidget() {
  const { summaries, repo } = useWorkspace()
  const { openDrawer, toast } = useUi()
  const [pending, setPending] = useState(false)
  const plan = usePlan()
  const navigate = useNavigate()
  if (!summaries) return null
  const current = summaryOfWeek(summaries)
  const make = async () => {
    setPending(true)
    const reply = await repo.summarize()
    setPending(false)
    if ('problem' in reply) toast(reply.problem === 'offline' ? t('Could not reach the server. Check your connection and try again.') : t(PROBLEMS[reply.problem]))
  }
  return (
    <Section title={t('Weekly summary')} action={summaries.length > (current ? 1 : 0)
      && <button type="button" className="link" onClick={() => openDrawer(<WeeklyDrawer />)}>{t('Earlier weeks')}<Icon name="arrow" /></button>}>
      {current ? <Summary summary={current} /> : plan?.weekly === false ? (
        <div className="surface weekly-none">
          <p>{t('On the Ambis plan, AI summarizes your week every Monday.')}</p>
          <button type="button" className="btn" onClick={() => navigate('/plan')}>{t('See plans')}</button>
        </div>
      ) : (
        <div className="surface weekly-none">
          <p>{t('A summary is made every Monday morning. You can also make this week’s now.')}</p>
          <button type="button" className="btn" disabled={pending} onClick={() => void make()}>{pending ? t('Writing…') : t('Make summary')}</button>
        </div>
      )}
    </Section>
  )
}

export function WeeklyDrawer() {
  const { summaries } = useWorkspace()
  return (
    <Drawer title={t('Weekly summary')}>
      {summaries?.map((s) => (
        <section key={s.week} className="notices">
          <h3>{dateLabel(s.week)} – {dateLabel(addDays(s.week, 6))}</h3><Summary summary={s} />
        </section>
      ))}
    </Drawer>
  )
}

function Summary({ summary: { text, facts, created_at } }: { summary: WeeklySummary }) {
  const { ws } = useWorkspace()
  const { openDrawer, closeOverlay } = useUi()
  const navigate = useNavigate()
  const events = eventsOf(ws)
  return (
    <div className="surface weekly">
      <div className="weekly-text">
        <p>{text}</p>
        <dl>{([['Done', facts.done], ['Overdue', facts.late], ['Next 7 days', facts.next]] as const).map(([label, n]) => <div key={label}><dt>{t(label)}</dt><dd>{n}</dd></div>)}</dl>
        <small>{t('Written by AI on {date}. The numbers are counted by Invoult.', { date: dateLabel(toYmd(new Date(created_at))) })}</small>
      </div>
      {facts.focus.map((f) => {
        const event = events.get(`${f.kind}:${f.id}`)
        const body = <><div><strong>{f.name}</strong><small>{f.why}</small></div><span className="tm-due">{dateLabel(f.date)}</span></>
        // Deleted since, or without a date now: there is nothing to open.
        return event ? (
          <button key={`${f.kind}:${f.id}`} type="button" className="dash-compact-row weekly-row" onClick={() => {
            if (!event.to) return openDrawer(<TaskDrawer id={event.id} />)
            closeOverlay()
            navigate(event.to)
          }}>{body}<Icon name="right" /></button>
        ) : <div key={`${f.kind}:${f.id}`} className="dash-compact-row weekly-row">{body}</div>
      })}
    </div>
  )
}
