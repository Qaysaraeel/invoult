import { Icon } from '../../components/Icon'
import { t } from '../../lib/language'
import { dayOf, PLAN_NAMES, rupiah, type Mine, type Plan } from './plan'

const contents = ({ credits, history_days, telegram, weekly }: Plan) => [
  t('{n} AI credits', { n: credits }),
  history_days ? t('Chat history of {n} days', { n: history_days }) : t('Full chat history'),
  ...(telegram ? [t('Reminders and recording through Telegram')] : []),
  ...(weekly ? [t('Weekly summary by AI')] : []),
  t('All workspace features'),
]

/** `onFree` is for a new account, which confirms the plan it already has. */
export function PlanCards({ plans, mine, onChoose, onFree }: { plans: Plan[]; mine: Mine; onChoose: (plan: Plan) => void; onFree?: () => void }) {
  const offers = plans.filter((p) => p.id !== 'topup')
  const next = offers[offers.findIndex((p) => p.id === mine.plan) + 1]
  return (
    <div className="plan-cards">
      {offers.map((p) => (
        <section key={p.id} className="surface plan-card" aria-labelledby={`plan-${p.id}`}>
          <h2 id={`plan-${p.id}`}>{t(PLAN_NAMES[p.id])}</h2>
          <p className="plan-price"><b>{rupiah(p.price)}</b> {t('per 30 days')}</p>
          <ul>{contents(p).map((text) => <li key={text}><Icon name="check" />{text}</li>)}</ul>
          {p.id === 'free' && p.id === mine.plan && onFree ? <button type="button" className="btn" onClick={onFree}>{t('Start for free')}</button>
            : p.id === mine.plan ? <p className="plan-mine">{t('Your plan')}</p>
              : p.id === 'free' ? <p className="plan-mine">{t('Returns by itself on {date}', { date: dayOf(mine.period_end) })}</p>
                : <button type="button" className={`btn ${p === next ? 'primary' : ''}`} onClick={() => onChoose(p)}>{t('Choose {name}', { name: t(PLAN_NAMES[p.id]) })}</button>}
        </section>
      ))}
    </div>
  )
}
