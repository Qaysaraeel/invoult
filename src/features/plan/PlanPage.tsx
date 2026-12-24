import { EmptyState, PageHeading } from '../../components/ui'
import { t } from '../../lib/language'
import { Group, Row } from '../settings/parts'
import { dayOf, PLAN_NAMES, rupiah, usePlan, usePlans, usePurchases } from './plan'
import { PlanCards } from './PlanCards'
import { useBuy } from './useBuy'

export function PlanPage() {
  const mine = usePlan()
  const { data: plans, isError } = usePlans()
  const { data: purchases } = usePurchases()
  const buy = useBuy()
  const heading = <PageHeading title={t('Plans & credits')} sub={t('Choose by how often you join competitions.')} />
  if (isError) return <>{heading}<EmptyState title={t('Plans could not be loaded.')} desc={t('Check your connection, then try again.')} /></>
  if (!plans || !mine) return <>{heading}<p className="ws-muted">{t('Loading…')}</p></>
  const topup = plans.find((p) => p.id === 'topup')
  const paid = mine.plan !== 'free'
  return (
    <>
      {heading}
      <section className="surface plan-now" aria-label={t('Your plan')}>
        <div><h2>{t(PLAN_NAMES[mine.plan])}</h2><span>{paid ? t('Active until {date}, then Free', { date: dayOf(mine.period_end) }) : t('Refills on {date}', { date: dayOf(mine.period_end) })}</span></div>
        <div className="plan-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, mine.credits / mine.quota * 100)}%` }} /></div>
        <div><p>{t('{n} of {total} credits left', { n: mine.credits, total: mine.quota })}</p><span>{t('+ {n} top-up credits', { n: mine.extra })}</span></div>
      </section>
      <PlanCards plans={plans} mine={mine} onChoose={buy} />
      <p className="settings-file-help">{t('A question costs 1 credit, and a message with an image 2. Nothing is taken when the AI cannot answer. Everything except AI keeps working without credits.')}</p>
      {topup && (
        <Group title={t('Top-up')}>
          <Row title={t('{n} AI credits', { n: topup.credits })} desc={t('{price}, once. They do not expire and are used after your monthly credits.', { price: rupiah(topup.price) })}>
            <button type="button" className="btn" onClick={() => buy(topup)}>{t('Top up')}</button>
          </Row>
        </Group>
      )}
      {!!purchases?.length && (
        <Group title={t('Purchase history')}>
          {purchases.map((p) => <Row key={p.id} title={t(PLAN_NAMES[p.plan_id])} desc={`${dayOf(p.created_at)} · ${t('{n} AI credits', { n: p.credits })}`}>
            <span className="usage-value">{rupiah(p.price)}{p.is_demo && ` · ${t('Demo')}`}</span></Row>)}
        </Group>
      )}
    </>
  )
}
