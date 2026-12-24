import { EmptyState, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { AccountDrawer } from './Accounts'
import { useHistory } from './api'
import { Waiting, summary } from './shared'
import { NAMES, timeOf } from './text'

export function History() {
  const { openDrawer } = useUi()
  const { data, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useHistory()
  const rows = data?.pages.flat()
  return (
    <>
      <PageHeading title="Riwayat" sub="Semua perubahan oleh superadmin. Catatan ini tidak bisa diubah dari aplikasi." />
      {!rows ? <Waiting failed={isError} /> : !rows.length ? <EmptyState title="Belum ada perubahan." desc="Perubahan akun dan paket akan tercatat di sini." icon="list" /> : (
        <div className="surface adm-scroll"><table className="table adm-log">
          <thead><tr><th>Diubah</th><th>Perubahan</th><th>Alasan</th><th>Oleh</th><th>Waktu</th></tr></thead>
          <tbody>{rows.map((c) => {
            const id = c.target_id
            return (
              <tr key={c.id}>
                <td>{c.action === 'plan' ? <b>Paket {NAMES[c.plan]}</b> : id ? <button type="button" title={c.target ?? undefined} onClick={() => openDrawer(<AccountDrawer id={id} />)}>{c.target}</button> : <b>Akun yang sudah dihapus</b>}</td>
                <td data-label="Perubahan">{summary(c)}</td>
                <td data-label="Alasan" className="muted">{c.action === 'account' ? c.detail.reason : 'Tidak ada'}</td>
                <td data-label="Oleh" className="muted" title={c.admin ?? undefined}>{c.admin ?? 'Admin yang sudah dihapus'}</td>
                <td data-label="Waktu" className="muted">{timeOf(c.created_at)}</td>
              </tr>
            )
          })}</tbody>
        </table></div>
      )}
      {hasNextPage && <button type="button" className="btn adm-more" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>Muat lagi</button>}
    </>
  )
}
