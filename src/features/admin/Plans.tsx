import { ActionButton, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { rupiah, usePlans, type Plan } from '../plan/plan'
import { useChange, useOverview } from './api'
import { SideForm, Waiting } from './shared'
import { NAMES, history, number } from './text'

export function Plans() {
  const { openDrawer } = useUi()
  const { data, isError } = usePlans()
  const { data: overview } = useOverview()
  return (
    <>
      <PageHeading title="Paket" sub="Harga di landing page dan di aplikasi memakai angka yang sama." />
      {!data ? <Waiting failed={isError} /> : (
        <div className="surface adm-scroll"><table className="table">
          <thead><tr><th>Paket</th><th>Pengguna</th><th>Harga</th><th>Kredit AI</th><th>Riwayat chat</th><th>Telegram</th><th>Ringkasan mingguan</th><th aria-label="Tindakan" /></tr></thead>
          <tbody>{data.map((p) => {
            const topup = p.id === 'topup'
            return (
              <tr key={p.id}>
                <td><b>{NAMES[p.id]}</b></td>
                <td data-label="Pengguna">{p.id === 'topup' ? <span className="muted">Tambahan</span> : overview ? number(overview.plans[p.id]) : ''}</td>
                <td data-label="Harga">{rupiah(p.price)} <span className="muted">{topup ? 'sekali' : 'per 30 hari'}</span></td>
                <td data-label="Kredit AI">{number(p.credits)}</td>
                <td data-label="Riwayat chat">{topup ? 'Ikut paket' : history(p.history_days)}</td>
                <td data-label="Telegram">{topup ? 'Ikut paket' : p.telegram ? 'Ya' : 'Tidak'}</td>
                <td data-label="Ringkasan mingguan">{topup ? 'Ikut paket' : p.weekly ? 'Ya' : 'Tidak'}</td>
                <td className="adm-act"><ActionButton small icon="edit" label={`Ubah ${NAMES[p.id]}`} onClick={() => openDrawer(<PlanForm plan={p} />)} /></td>
              </tr>
            )
          })}</tbody>
        </table></div>
      )}
    </>
  )
}

function PlanForm({ plan }: { plan: Plan }) {
  const change = useChange()
  const { closeOverlay } = useUi()
  const free = plan.id === 'free'
  return (
    <SideForm title={`Ubah ${NAMES[plan.id]}`} cancel={closeOverlay} saved={closeOverlay} save={async (text) => ({
      ...await change('admin_change_plan', { p_plan: plan.id, p_price: free ? 0 : Number(text('price')), p_credits: Number(text('credits')), p_history_days: Number(text('history')) || null }),
      done: 'Paket sudah diperbarui.',
    })}>
      {!free && <label className="field">Harga (rupiah)<input name="price" type="number" min={1} max={10_000_000} step={1} defaultValue={plan.price} required /></label>}
      <label className="field">Kredit AI<input name="credits" type="number" min={1} max={10_000} step={1} defaultValue={plan.credits} required /></label>
      {plan.id !== 'topup' && <label className="field">Riwayat chat (hari)<input name="history" type="number" min={1} max={3650} step={1} defaultValue={plan.history_days ?? ''} placeholder="Kosongkan untuk semua riwayat" /></label>}
      <p className="settings-file-help">Harga baru langsung tampil di landing page. Kredit berlaku mulai periode berikutnya, dan batas riwayat langsung berlaku.</p>
    </SideForm>
  )
}
