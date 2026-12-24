import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Icon } from '../../components/Icon'
import { Mark } from '../../components/Mark'
import { StatusScreen } from '../../components/StatusScreen'
import { useUi } from '../../components/ui-context'
import { UiProvider } from '../../components/UiProvider'
import { supabase } from '../../lib/supabase'
import { useSession } from '../auth/use-session'
import { Accounts } from './Accounts'
import { AdminSettings } from './AdminSettings'
import { useIsAdmin, useMe } from './api'
import { History } from './History'
import { Overview } from './Overview'
import { Plans } from './Plans'
import { Avatar, type TabKey } from './shared'
import './admin.css'

export function AdminPage() {
  const session = useSession()
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }))
  if (session === undefined) return <StatusScreen title="Memuat…" />
  if (!session) return <Navigate to="/login" replace />
  return <QueryClientProvider key={session.user.id} client={client}><UiProvider><Gate email={session.user.email} /></UiProvider></QueryClientProvider>
}

/** Only hides the page: the data itself is guarded by the database. */
function Gate({ email }: { email?: string }) {
  const { data, isError, refetch } = useIsAdmin()
  if (isError) return <StatusScreen title="Halaman ini belum bisa dibuka." desc="Periksa koneksimu, lalu coba lagi." action={{ label: 'Coba lagi', onClick: () => void refetch() }} />
  if (data === undefined) return <StatusScreen title="Memuat…" />
  if (!data) return <StatusScreen title="Halaman tidak ditemukan." action={{ label: 'Ke aplikasi', onClick: () => location.assign('/dashboard') }} />
  return <Admin email={email} />
}

const TABS = {
  overview: ['Ringkasan', 'grid', Overview], accounts: ['Akun', 'users', Accounts], plans: ['Paket', 'layers', Plans],
  history: ['Riwayat', 'list', History], settings: ['Pengaturan', 'settings', AdminSettings],
} as const
const NARROW = 'invoult-admin-narrow'

/** The frame of the workspace, with one sidebar that names its pages. */
function Admin({ email = '' }: { email?: string }) {
  const [params, setParams] = useSearchParams()
  const { toast } = useUi()
  const { data: name } = useMe()
  const [dark, showDark] = useState(() => document.body.classList.contains('dark'))
  const [narrow, showNarrow] = useState(() => localStorage.getItem(NARROW) === 'true')
  const wanted = params.get('tab') ?? ''
  const tab = Object.hasOwn(TABS, wanted) ? wanted as TabKey : 'overview'
  const [label, , Tab] = TABS[tab]
  const open = (key: TabKey) => setParams({ tab: key })
  const setDark = (on: boolean) => { document.body.classList.toggle('dark', on); localStorage.setItem('invoult-dark', String(on)); showDark(on) }
  const setNarrow = (on: boolean) => { localStorage.setItem(NARROW, String(on)); showNarrow(on) }
  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) toast('Belum bisa keluar. Periksa koneksimu, lalu coba lagi.')
  }
  const item = (key: TabKey) => (
    <button key={key} type="button" className={key === tab ? 'on' : ''} title={TABS[key][0]} aria-label={TABS[key][0]} aria-current={key === tab ? 'page' : undefined} onClick={() => open(key)}>
      <Icon name={TABS[key][1]} /><span>{TABS[key][0]}</span>
    </button>
  )
  return (
    <div className={`adm ${narrow ? 'narrow' : ''}`} id="app">
      <aside className="sidebar" id="adminSidebar">
        <div className="brand"><Mark /><div><div className="brand-name">invoult.</div><div className="brand-sub">Superadmin</div></div></div>
        <nav className="adm-nav" aria-label="Bagian superadmin">{(['overview', 'accounts', 'plans', 'history'] as const).map(item)}</nav>
        <div className="adm-nav adm-low">{item('settings')}</div>
        <div className="side-bottom"><div className="profile"><Avatar name={name || email} /><div><strong title={email}>{name || email}</strong><button type="button" className="link" onClick={() => void signOut()}>Keluar</button></div></div></div>
      </aside>
      <main className="main">
        <header className="topbar">
          <button type="button" className="iconbtn" id="topCollapse" title={narrow ? 'Lebarkan sidebar' : 'Ringkas sidebar'} aria-label={narrow ? 'Lebarkan sidebar' : 'Ringkas sidebar'} aria-controls="adminSidebar" aria-expanded={!narrow} onClick={() => setNarrow(!narrow)}><Icon name="panel" /></button>
          <nav className="breadcrumbs" aria-label="Lokasi"><button type="button" onClick={() => open('overview')}>Superadmin</button><Icon name="right" /><b aria-current="page">{label}</b></nav>
          <div className="spacer" />
          <button type="button" className="iconbtn" aria-label="Ganti tampilan terang atau gelap" title="Ganti tampilan" onClick={() => setDark(!dark)}><Icon name={dark ? 'sun' : 'moon'} /></button>
        </header>
        <div className="content" key={tab}><div className="wrap"><Tab {...{ open, email, dark, setDark, narrow, setNarrow }} /></div></div>
      </main>
    </div>
  )
}
