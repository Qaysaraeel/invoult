import { useDeferredValue, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Drawer } from '../../components/Overlay'
import { EmptyState, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { formatBytes } from '../../lib/format'
import { dayOf, rupiah, type PlanId } from '../plan/plan'
import { useAccount, useAccounts, useChange, useHistory, type Account } from './api'
import { Avatar, Days, PlanPill, SideForm, Waiting, summary } from './shared'
import { NAMES, PLANS, number, timeOf } from './text'

export function Accounts() {
  const { openDrawer } = useUi()
  const [search, setSearch] = useState('')
  const [plan, setPlan] = useState<PlanId | ''>('')
  const { data, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useAccounts(useDeferredValue(search.trim()), plan)
  const rows = data?.pages.flatMap((p) => p.rows)
  return (
    <>
      <PageHeading title="Akun" sub="Klik sebuah akun untuk melihat rinciannya. Isi project, file, dan chat tidak bisa dilihat dari sini." />
      <div className="adm-tools">
        <span className="muted">{rows && `${number(rows.length)} dari ${number(data!.pages.at(-1)!.total)} akun`}</span>
        <label className="repo-search"><Icon name="search" /><input type="search" placeholder="Cari nama atau email" aria-label="Cari akun" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <select className="repo-sort" aria-label="Saring paket" value={plan} onChange={(e) => setPlan(e.target.value as PlanId | '')}><option value="">Semua paket</option>{PLANS.map((id) => <option key={id} value={id}>{NAMES[id]}</option>)}</select>
      </div>
      {!rows ? <Waiting failed={isError} /> : !rows.length ? <EmptyState title="Tidak ada akun yang cocok." desc="Coba kata lain atau pilih semua paket." icon="search" /> : (
        <div className="surface adm-scroll"><table className="table">
          <thead><tr><th>Akun</th><th>Paket</th><th>Sisa kredit</th><th>Pesan AI, 30 hari</th><th>Terdaftar</th><th>Terakhir masuk</th></tr></thead>
          <tbody>{rows.map((a) => (
            // The name is the button for the keyboard; the whole row is only a larger target.
            <tr key={a.id} className="adm-row" onClick={() => openDrawer(<AccountDrawer id={a.id} />)}>
              <td><div className="adm-who"><Avatar name={a.name ?? a.email} /><div><button type="button">{a.name ?? 'Belum pernah masuk'}</button><small>{a.email}</small></div></div></td>
              <td data-label="Paket"><PlanPill plan={a.plan} /></td>
              <td data-label="Sisa kredit">{number(a.credits)} <span className="muted">dari {number(a.quota)}{a.extra > 0 && `, + ${number(a.extra)} isi ulang`}</span></td>
              <td data-label="Pesan AI, 30 hari">{number(a.requests)}</td>
              <td data-label="Terdaftar" className="muted">{dayOf(a.created_at)}</td>
              <td data-label="Terakhir masuk" className="muted">{a.last_sign_in_at ? dayOf(a.last_sign_in_at) : 'Belum pernah'}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {hasNextPage && <button type="button" className="btn adm-more" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Muat lagi</button>}
    </>
  )
}

/** One account, in the panel on the right. */
export function AccountDrawer({ id }: { id: string }) {
  const { data: a, isError } = useAccount(id)
  const { data: log } = useHistory(id)
  const [editing, setEditing] = useState(false)
  if (!a) return <Drawer title="Detail akun">{a === null ? <EmptyState title="Akun ini sudah tidak ada." desc="Mungkin baru saja dihapus." icon="users" /> : <Waiting failed={isError} />}</Drawer>
  if (editing) return <AccountForm account={a} close={() => setEditing(false)} />
  const changes = log?.pages.flat().slice(0, 5)
  const facts: [string, string][] = [
    ['Paket berlaku sampai', a.plan !== 'free' && a.period_end ? dayOf(a.period_end) : 'Tanpa batas'],
    ['Kredit isi ulang', number(a.extra)],
    ['Terdaftar', dayOf(a.created_at)],
    ['Terakhir masuk', a.last_sign_in_at ? timeOf(a.last_sign_in_at) : 'Belum pernah'],
    ['Telegram', a.telegram ? 'Terhubung' : 'Belum terhubung'],
    ['Penyimpanan', formatBytes(a.storage)],
    ['Inovasi', number(a.innovations)],
    ['Lomba', number(a.competitions)],
  ]
  return (
    <Drawer title="Detail akun" footer={<button type="button" className="btn primary" onClick={() => setEditing(true)}><Icon name="edit" />Atur paket dan kredit</button>}>
      <div className="adm-profile"><Avatar name={a.name ?? a.email} /><div><strong>{a.name ?? 'Belum pernah masuk'}</strong><small>{a.email}</small></div><PlanPill plan={a.plan} /></div>
      <div className="adm-credit">
        <p><span>Sisa kredit AI</span><span><b>{number(a.credits)}</b> dari {number(a.quota)}</span></p>
        <i aria-hidden="true"><em style={{ width: `${Math.min(100, a.credits / a.quota * 100)}%` }} /></i>
      </div>
      <dl className="adm-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <h3>Pesan AI</h3>
      <Days days={a.days} />
      <h3>Pembelian demo</h3>
      {a.purchases.length ? <ul className="adm-lines">{a.purchases.map((p) => <li key={p.id}><b>{NAMES[p.plan]}</b><span>{rupiah(p.price)}</span><small>{timeOf(p.created_at)}</small></li>)}</ul> : <p className="adm-none">Belum pernah membeli.</p>}
      <h3>Perubahan oleh superadmin</h3>
      {changes?.length ? <ul className="adm-lines">{changes.map((c) => <li key={c.id}><b>{summary(c)}</b><small>{timeOf(c.created_at)}</small>{c.action === 'account' && <p>{c.detail.reason}</p>}</li>)}</ul> : <p className="adm-none">{changes ? 'Belum ada perubahan.' : 'Memuat…'}</p>}
    </Drawer>
  )
}

function AccountForm({ account, close }: { account: Account; close: () => void }) {
  const change = useChange()
  return (
    <SideForm title="Atur paket dan kredit" cancel={close} saved={close} save={async (text) => {
      const plan = text('plan') || null, extra = Number(text('extra'))
      if (!plan && !extra) return { error: 'Pilih paket atau isi jumlah kredit dulu.' }
      return { ...await change('admin_change_account', { p_account: account.id, p_plan: plan, p_extra: extra, p_reason: text('reason') }), done: 'Akun sudah diperbarui.' }
    }}>
      <div className="adm-profile"><Avatar name={account.name ?? account.email} /><div><strong>{account.name ?? 'Belum pernah masuk'}</strong><small>{account.email}</small></div></div>
      <label className="field">Paket
        <select name="plan" defaultValue="" autoFocus><option value="">Tetap {NAMES[account.plan]}{account.plan !== 'free' && account.period_end && `, sampai ${dayOf(account.period_end)}`}</option>{PLANS.map((id) => <option key={id} value={id}>{id === account.plan ? `${NAMES[id]}, mulai ulang 30 hari` : NAMES[id]}</option>)}</select>
      </label>
      <p className="settings-file-help">Paket yang dipilih mulai hari ini untuk 30 hari, dan sisa kredit bulanannya diganti.</p>
      <label className="field">Tambah kredit isi ulang<input name="extra" type="number" min={0} max={1000} step={1} defaultValue={0} required /></label>
      <label className="field">Alasan<input name="reason" maxLength={200} pattern=".*\S.*" placeholder="Misalnya: akun untuk juri" required /></label>
    </SideForm>
  )
}
