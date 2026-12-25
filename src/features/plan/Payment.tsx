import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { errorMessage } from '../../data/repository'
import { t, type TextKey } from '../../lib/language'
import { supabase } from '../../lib/supabase'
import { dayOf, PLAN_NAMES, rupiah, usePlan, usePurchases, type Plan } from './plan'

type Method = 'qris' | 'va' | 'wallet'
const METHODS: [Method, TextKey, TextKey][] = [
  ['qris', 'QRIS', 'Scan with any bank or e-wallet app'], ['va', 'Bank transfer', 'Virtual account number'], ['wallet', 'E-wallet', 'Approve in the app on your phone'],
]

/** A simulated payment: how to pay, paying, and the receipt. There is never a field for payment details, and the method is not stored. */
export function Payment({ item, back, backLabel, done, doneLabel, onPaid }: {
  item: Plan; back: () => void; backLabel: string; done: () => void; doneLabel: string; onPaid?: () => void
}) {
  const client = useQueryClient()
  const mine = usePlan()
  const [opened] = useState(() => Date.now())
  const bought = usePurchases().data?.find((p) => p.plan_id === item.id && opened - Date.parse(p.created_at) < 30 * 86_400_000)
  const [method, setMethod] = useState<Method>('qris')
  const [step, setStep] = useState<'method' | 'pay' | 'checking' | 'done'>('method')
  const [error, setError] = useState('')
  const topup = item.id === 'topup'
  const name = topup ? t('{n} AI credits', { n: item.credits }) : t('{name} plan', { name: t(PLAN_NAMES[item.id]) })
  const methodName = t(METHODS.find(([id]) => id === method)![1])

  const pay = async () => {
    setStep('checking')
    setError('')
    // As long as a real check would feel.
    const [{ error }] = await Promise.all([supabase.rpc('buy_demo', { p_item: item.id }), new Promise((done) => setTimeout(done, 1200))])
    if (error) { setError(errorMessage(error)); setStep('pay'); return }
    onPaid?.()
    await Promise.all(['plan', 'purchases', 'chats'].map((key) => client.invalidateQueries({ queryKey: [key] })))
    setStep('done')
  }

  if (step === 'done') return (
    <div className="pay" role="status">
      <div className="pay-done"><span><Icon name="check" /></span><h3>{t('Payment successful')}</h3><p>{topup ? t('{n} credits added.', { n: item.credits }) : t('{name} is active.', { name: t(PLAN_NAMES[item.id]) })}</p></div>
      <dl className="pay-order">
        <div><dt>{name}</dt><dd>{rupiah(item.price)}</dd></div>
        <div><dt>{t('Paid with')}</dt><dd>{methodName}</dd></div>
        {!topup && mine && <div><dt>{t('Active until')}</dt><dd>{dayOf(mine.period_end)}</dd></div>}
      </dl>
      <p className="pay-note">{t('Demo mode: no money is charged.')}</p>
      <div className="pay-actions"><button type="button" className="btn primary" onClick={done}>{doneLabel}</button></div>
    </div>
  )
  // The server refuses it too.
  if (bought && step === 'method') return (
    <div className="pay">
      <p>{t('You chose this on {date}. In this demo, each plan and top-up can be chosen once per 30 days.', { date: dayOf(bought.created_at) })}</p>
      <div className="pay-actions"><button type="button" className="btn" onClick={back}>{backLabel}</button></div>
    </div>
  )
  return (
    <div className="pay">
      <dl className="pay-order">
        <div><dt>{name}<small>{topup ? t('Paid once. The credits do not expire.') : t('30 days with {n} AI credits. It does not renew by itself.', { n: item.credits })}{!topup && mine && mine.plan !== 'free' && ` ${t('It replaces the monthly credits you have left.')}`}</small></dt><dd>{rupiah(item.price)}</dd></div>
        <div className="pay-total"><dt>{t('Total')}</dt><dd>{rupiah(item.price)}</dd></div>
      </dl>
      {step === 'method' ? (
        <fieldset className="pay-methods"><legend>{t('Payment method')}</legend>
          {METHODS.map(([id, label, desc]) => (
            <label key={id}><input type="radio" name="method" checked={method === id} onChange={() => setMethod(id)} /><span><b>{t(label)}</b>{t(desc)}</span></label>
          ))}
        </fieldset>
      ) : (
        <div className="pay-how">
          <h3>{methodName}</h3>
          {method === 'qris' ? <ExampleCode /> : method === 'va' ? <p className="pay-number">0000 0000 0000 0000</p> : <p>{t('A request would now appear in your e-wallet app.')}</p>}
          <p>{t('This is an example. Do not send money; press the button to continue as if you had paid.')}</p>
        </div>
      )}
      <p className="pay-note">{t('Demo mode: no money is charged.')}</p>
      <p className="gate-error" role="alert">{error}</p>
      <div className="pay-actions">
        <button type="button" className="btn" disabled={step === 'checking'} onClick={step === 'method' ? back : () => setStep('method')}>{step === 'method' ? backLabel : t('Change method')}</button>
        {step === 'method'
          ? <button type="button" className="btn primary" onClick={() => setStep('pay')}>{t('Pay {price}', { price: rupiah(item.price) })}</button>
          : <button type="button" className="btn primary" disabled={step === 'checking'} onClick={() => void pay()}>{step === 'checking' ? t('Checking the payment…') : t('I have paid')}</button>}
      </div>
    </div>
  )
}

/** Looks like a QR code, but holds nothing. */
function ExampleCode() {
  const size = 25, corner = (x: number, y: number) => (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16)
  const cells = Array.from({ length: size * size }, (_, i) => [i % size, Math.floor(i / size)] as const)
    .filter(([x, y]) => !corner(x, y) && !(y > 9 && y < 15 && x > 3 && x < 21) && (x * 7 + y * 13 + x * y * 3 + (x ^ y)) % 5 < 2)
  return (
    <svg className="pay-code" viewBox="-2 -2 29 29" role="img" aria-label={t('Example code')}>
      <rect x="-2" y="-2" width="29" height="29" rx="2" fill="#fff" />
      <path fill="#19191b" d={cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')} />
      {[[0, 0], [18, 0], [0, 18]].map(([x, y]) => <g key={`${x}-${y}`} transform={`translate(${x} ${y})`} fill="none" stroke="#19191b"><path d="M.5 .5h6v6h-6z" /><path fill="#19191b" stroke="none" d="M2 2h3v3H2z" /></g>)}
      <text x="12.500" y="13.700" textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#5a3fd0">{t('EXAMPLE')}</text>
    </svg>
  )
}
