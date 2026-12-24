import { useNavigate } from 'react-router'
import { t } from '../../lib/language'
import { dayOf, usePlan, usePlans } from './plan'
import { useBuy } from './useBuy'

/** Under the message field: what is left, or what this message costs. */
export function Credits({ image }: { image: boolean }) {
  const navigate = useNavigate()
  const mine = usePlan()
  if (!mine) return null
  const left = mine.credits + mine.extra
  return (
    <p className={`ai-credits ${left <= 5 ? 'low' : ''}`}>
      {left === 1 ? t('1 credit left') : t('{n} credits left', { n: left })}{image && ` · ${t('This message uses 2 credits')}`}
      {left <= 5 && <button type="button" className="link" onClick={() => navigate('/plan')}>{t('See plans')}</button>}
    </p>
  )
}

/** Instead of an answer. The message is still in the field. */
export function OutOfCredits() {
  const navigate = useNavigate()
  const mine = usePlan()
  const { data: plans } = usePlans()
  const buy = useBuy()
  const topup = plans?.find((p) => p.id === 'topup')
  return (
    <div className="ai-out">
      <p>{t('Not enough credits for this message. It has not been sent.')}{mine?.plan === 'free' && ` ${t('Refills on {date}', { date: dayOf(mine.period_end) })}.`}</p>
      {topup && <button type="button" className="btn" onClick={() => buy(topup)}>{t('Top up')}</button>}
      <button type="button" className="btn" onClick={() => navigate('/plan')}>{t('See plans')}</button>
    </div>
  )
}
