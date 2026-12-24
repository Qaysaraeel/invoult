import { useState, type FormEvent, type ReactNode } from 'react'
import { Drawer } from '../../components/Overlay'
import { EmptyState } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { dateLabel } from '../../lib/format'
import { rupiah, type PlanId } from '../plan/plan'
import type { Change, Day } from './api'
import { NAMES, history, number } from './text'

export type TabKey = 'overview' | 'accounts' | 'plans' | 'history' | 'settings'
export type TabProps = { open: (tab: TabKey) => void; email: string; dark: boolean; setDark: (on: boolean) => void; narrow: boolean; setNarrow: (on: boolean) => void }

const COLORS: Record<PlanId, string> = { free: '', student: 'blue', ambis: 'green' }
export const PlanPill = ({ plan }: { plan: PlanId }) => <span className={`pill ${COLORS[plan]}`}>{NAMES[plan]}</span>
export const Avatar = ({ name }: { name: string | null }) => <div className="avatar" aria-hidden="true">{(name ?? '?').charAt(0).toUpperCase()}</div>

/** What a page or panel shows until its data is there. */
export const Waiting = ({ failed }: { failed: boolean }) => failed
  ? <EmptyState title="Data belum bisa dimuat." desc="Periksa koneksimu, lalu muat ulang halaman ini." />
  : <p className="ws-muted">Memuat…</p>

/** A form in the panel on the right. An error keeps it open. */
export function SideForm({ title, children, save, cancel, saved }: {
  title: string; children: ReactNode; cancel: () => void; saved: () => void
  save: (text: (name: string) => string) => Promise<{ error: string; done?: string }>
}) {
  const { toast } = useUi()
  const [pending, setPending] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (pending) return
    const form = new FormData(e.currentTarget)
    setPending(true)
    const { error, done } = await save((name) => String(form.get(name) ?? '').trim())
    setPending(false)
    if (error) { toast(error); return }
    if (done) toast(done)
    saved()
  }
  return (
    <Drawer title={title} footer={<><button type="button" className="btn" onClick={cancel}>Batal</button><button type="submit" form="adm-form" className="btn primary" disabled={pending}>Simpan</button></>}>
      <form id="adm-form" onSubmit={submit}>{children}</form>
    </Drawer>
  )
}

/** One series, so its title names it. Every bar can be pointed at or focused for its number. */
export function Days({ days, note }: { days: Day[]; note?: string }) {
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(1, ...days.map((d) => d.requests))
  const total = days.reduce((sum, d) => sum + d.requests, 0)
  const shown = at === null ? undefined : days[at]
  return (
    <div className="adm-days">
      <p aria-live="polite"><b>{number(shown ? shown.requests : total)}</b> pesan {shown ? `pada ${dateLabel(shown.day)}` : note ?? `dalam ${days.length} hari`}</p>
      <div className="adm-plot">
        <span aria-hidden="true">{total > 0 && number(top)}</span>
        <ol onPointerLeave={() => setAt(null)}>{days.map((d, i) => (
          <li key={d.day}><button type="button" aria-label={`${dateLabel(d.day)}: ${number(d.requests)} pesan`} className={at === i ? 'on' : ''} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)}>
            <i style={{ height: `${d.requests / top * 100}%` }} /></button></li>
        ))}</ol>
      </div>
      <div className="adm-axis" aria-hidden="true"><span>{dateLabel(days[0]!.day)}</span><span>Hari ini</span></div>
    </div>
  )
}

export function summary(c: Change) {
  if (c.action === 'account') return [c.plan && `Paket ${NAMES[c.plan]}`, c.detail.extra > 0 && `+ ${number(c.detail.extra)} kredit isi ulang`].filter(Boolean).join(', ')
  const { before, after } = c.detail
  return [
    before.price !== after.price && `harga ${rupiah(before.price)} menjadi ${rupiah(after.price)}`,
    before.credits !== after.credits && `kredit ${number(before.credits)} menjadi ${number(after.credits)}`,
    before.history_days !== after.history_days && `riwayat ${history(before.history_days).toLowerCase()} menjadi ${history(after.history_days).toLowerCase()}`,
  ].filter(Boolean).join(', ') || 'Disimpan tanpa perubahan'
}
