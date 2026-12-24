import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Mark } from '../../components/Mark'
import { t } from '../../lib/language'
import { Payment } from './Payment'
import { PLAN_NAMES, usePlan, usePlans } from './plan'
import { PlanCards } from './PlanCards'

/** After registering: choose a plan and pay. `?plan=` is the plan chosen on the landing page. */
export function StartPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [paid, setPaid] = useState(false)
  const mine = usePlan()
  const { data: plans, isError } = usePlans()
  const enter = () => navigate('/dashboard', { replace: true })
  const wanted = plans?.find((p) => p.id === params.get('plan') && p.price && p.id !== 'topup')
  // Someone who already has this plan sees the choice instead. The receipt stays.
  const item = mine && wanted && (paid || wanted.id !== mine.plan) ? wanted : undefined
  return (
    <main className="start">
      <p className="start-brand"><Mark />invoult.</p>
      {!plans || !mine ? (
        <div className="start-pay"><p role="status">{isError ? t('Plans could not be loaded.') : t('Loading…')}</p></div>
      ) : item ? (
        <div className="start-pay">
          {!paid && <h1>{t('Pay for {name}', { name: t(PLAN_NAMES[item.id]) })}</h1>}
          <div className="surface">
            <Payment key={item.id} item={item} onPaid={() => setPaid(true)} back={() => setParams({})} backLabel={t('Change plan')} done={enter} doneLabel={t('Open workspace')} />
          </div>
        </div>
      ) : (
        <div className="start-choose">
          <h1>{t('Choose your plan')}</h1>
          <p>{t('You can start for free and change it at any time.')}</p>
          <PlanCards plans={plans} mine={mine} onChoose={(p) => setParams({ plan: p.id })} onFree={enter} />
        </div>
      )}
      {!paid && <button type="button" className="link" onClick={enter}>{t('Skip and open the workspace')}</button>}
    </main>
  )
}
