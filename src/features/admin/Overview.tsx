import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { PageHeading, Section } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { dayOf, rupiah } from '../plan/plan'
import { AccountDrawer } from './Accounts'
import { useAccounts, useAttention, useOverview, type Account, type Day } from './api'
import { Avatar, Days, PlanPill, Waiting, type TabProps } from './shared'
import { NAMES, PLANS, number } from './text'

const sum = (days: Day[]) => days.reduce((total, d) => total + d.requests, 0)
/** The last days against as many days before them. */
function compared(days: Day[], length: number) {
  const now = sum(days.slice(-length)), before = sum(days.slice(-2 * length, -length))
  if (!before) return `dalam ${length} hari`
  const change = Math.round((now - before) / before * 100)
  return `dalam ${length} hari, ${change === 0 ? 'sama dengan' : `${change > 0 ? 'naik' : 'turun'} ${number(Math.abs(change))}% dari`} ${length} hari sebelumnya`
}

function reason(a: Account) {
  const left = a.credits + a.extra
  if (!left) return 'Kredit habis'
  if (left <= a.quota / 10) return `Sisa ${number(left)} kredit`
  return a.period_end ? `Paket ${NAMES[a.plan]} berakhir ${dayOf(a.period_end)}` : ''
}

export function Overview({ open }: TabProps) {
  const { data, isError } = useOverview()
  const { data: attention, isError: attentionFailed } = useAttention()
  const { data: newest, isError: newestFailed } = useAccounts('')
  const [length, setLength] = useState(30)
  if (!data) return <><PageHeading title="Ringkasan" /><Waiting failed={isError} /></>
  const share = (n: number) => `${number(Math.round(n / Math.max(1, data.accounts) * 100))}%`
  const figures = [
    ['Pengguna', 'users', number(data.accounts), `${number(data.new_accounts)} baru dalam 7 hari`],
    ['Memakai AI', 'chat', number(data.ai_accounts), `${share(data.ai_accounts)} pengguna, 7 hari terakhir`],
    ['Terhubung Telegram', 'link', number(data.telegram), `${share(data.telegram)} pengguna`],
    ['Pembelian demo', 'layers', rupiah(data.purchase_value), `${number(data.purchases)} kali dalam 30 hari`],
  ] as const
  return (
    <>
      <PageHeading title="Ringkasan" sub="Pemakaian Invoult oleh semua pengguna, tanpa akun superadmin." />
      <div className="stats">{figures.map(([label, icon, value, note]) => (
        <div key={label} className="stat"><div className="stat-top"><span>{label}</span><Icon name={icon} /></div><div className="stat-num">{value}</div><small>{note}</small></div>
      ))}</div>
      <div className="adm-split">
        <Section title="Pesan AI" action={<div className="tm-segment" role="group" aria-label="Rentang waktu">{[7, 30].map((n) => (
          <button key={n} type="button" className={n === length ? 'on' : ''} aria-pressed={n === length} onClick={() => setLength(n)}>{n} hari</button>
        ))}</div>}>
          <div className="surface adm-panel"><Days key={length} days={data.days.slice(-length)} note={compared(data.days, length)} /></div>
        </Section>
        <Section title="Paket pengguna" action={<button type="button" className="link" onClick={() => open('plans')}>Atur paket<Icon name="arrow" /></button>}>
          <div className="surface adm-panel"><ul className="adm-shares">{PLANS.map((id) => (
            <li key={id}><span>{NAMES[id]}</span><span><b>{number(data.plans[id])}</b> {share(data.plans[id])}</span><i aria-hidden="true"><em style={{ width: `${data.plans[id] / Math.max(1, data.accounts) * 100}%` }} /></i></li>
          ))}</ul></div>
        </Section>
      </div>
      <div className="adm-split even">
        <Section title="Perlu perhatian">
          <People rows={attention} failed={attentionFailed} empty="Tidak ada kredit yang hampir habis atau paket yang segera berakhir." note={(a) => <span className="pill amber">{reason(a)}</span>} />
        </Section>
        <Section title="Pengguna terbaru" action={<button type="button" className="link" onClick={() => open('accounts')}>Semua akun<Icon name="arrow" /></button>}>
          <People rows={newest?.pages[0]?.rows.slice(0, 5)} failed={newestFailed} empty="Belum ada pengguna." note={(a) => <PlanPill plan={a.plan} />} />
        </Section>
      </div>
    </>
  )
}

function People({ rows, failed, empty, note }: { rows?: Account[]; failed: boolean; empty: string; note: (a: Account) => React.ReactNode }) {
  const { openDrawer } = useUi()
  if (!rows?.length) return <div className="surface adm-panel adm-none">{failed ? 'Data belum bisa dimuat.' : rows ? empty : 'Memuat…'}</div>
  return (
    <div className="surface">{rows.map((a) => (
      <button key={a.id} type="button" className="dash-compact-row" onClick={() => openDrawer(<AccountDrawer id={a.id} />)}>
        <Avatar name={a.name ?? a.email} /><div><strong>{a.name ?? a.email}</strong><small>{a.name ? a.email : 'Belum pernah masuk'}</small></div>{note(a)}<Icon name="right" />
      </button>
    ))}</div>
  )
}
