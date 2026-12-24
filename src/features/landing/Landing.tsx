import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Icon } from '../../components/Icon'
import { Mark } from '../../components/Mark'
import { Mascot } from '../assistant/Mascot'
import type { Plan } from '../plan/plan'
import { Closing } from './Closing'
import { Faq } from './Faq'
import { Features } from './Features'
import { Hero } from './Hero'
import { Story } from './ScrollStory'
import './landing.css'

const LINKS = [['cara-kerja', 'Cara kerja'], ['fitur', 'Fitur'], ['demo', 'Demo'], ['harga', 'Harga'], ['faq', 'FAQ']] as const
const FOOTER = [
  ['Produk', [['#cara-kerja', 'Cara kerja'], ['#fitur', 'Fitur'], ['#demo', 'Demo'], ['#harga', 'Harga']]],
  ['Bantuan', [['#faq', 'Pertanyaan umum'], ['#faq-data', 'Data dan AI'], ['#faq-kredit', 'Kredit AI']]],
  ['Akun', [['/login', 'Masuk'], ['/register', 'Daftar']]],
] as const

// Indonesian only, so its text is not in the dictionary. Links are plain: the app is a separate download, see main.tsx.
// All projects, organizers and events shown here are made up.
export function Landing() {
  useLayoutEffect(() => {
    document.documentElement.lang = 'id'
    document.title = 'Invoult: rapikan project lombamu'
    // The login and registration pages continue in the language of this page, unless one was chosen before.
    if (!localStorage.getItem('invoult-language')) localStorage.setItem('invoult-language', 'id')
  }, [])

  return (
    <div className="lp">
      <a className="lp-skip" href="#isi">Langsung ke isi</a>
      <header className="lp-nav">
        <a className="lp-brand" href="/"><Mark />invoult.</a>
        <nav className="lp-links" aria-label="Navigasi utama">{LINKS.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
        <a className="lp-login" href="/login">Masuk</a>
        <Menu />
      </header>
      <main id="isi">
        <Hero />
        <Story />
        <Features />
        <Demo />
        <Prices />
        <Faq />
        <Closing />
      </main>
      <footer className="lp-footer">
        <div>
          <a className="lp-brand" href="#isi"><Mark />invoult.</a>
          <p>Satu tempat untuk project, lomba, tugas, dan prestasi mahasiswa serta siswa SMA/SMK.</p>
        </div>
        <nav aria-label="Navigasi bawah">{FOOTER.map(([title, links]) => (
          <div key={title}><h2>{title}</h2><ul>{links.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}</ul></div>
        ))}</nav>
        <div className="lp-legal"><span>© {new Date().getFullYear()} Invoult</span><span>Masih prototipe. Semua project, lomba, dan penyelenggara di halaman ini adalah contoh.</span></div>
      </footer>
    </div>
  )
}

/** The links on small screens. */
function Menu() {
  const menu = useRef<HTMLDetailsElement>(null)
  const close = () => { menu.current!.open = false }
  return (
    <details className="lp-menu" ref={menu} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}
      onKeyDown={(e) => { if (e.key === 'Escape') { close(); menu.current!.querySelector('summary')!.focus() } }}>
      <summary>Menu</summary>
      <nav aria-label="Menu">{LINKS.map(([id, label]) => <a key={id} href={`#${id}`} onClick={close}>{label}</a>)}</nav>
    </details>
  )
}

/** The real app on example data, in a drawn browser window. The mascot runs until DemoApp says that it is there. */
function Demo() {
  const [visit, setVisit] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'late'>('loading')
  const frame = useRef<HTMLIFrameElement>(null)
  const timer = useRef<number>(undefined)
  useEffect(() => {
    const ready = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.data !== 'invoult-demo-ready') return
      clearTimeout(timer.current)
      setState('ready')
    }
    window.addEventListener('message', ready)
    return () => { window.removeEventListener('message', ready); clearTimeout(timer.current) }
  }, [])
  const reload = () => { clearTimeout(timer.current); setState('loading'); setVisit(visit + 1) }
  // The page itself is small; the app comes after it.
  const waitForApp = () => { timer.current = window.setTimeout(() => setState((s) => (s === 'loading' ? 'late' : s)), 15_000) }
  return (
    <section className="lp-demo" id="demo">
      <div className="lp-demo-head">
        <h2>Lihat langsung, tanpa daftar.</h2>
        <p>Jelajahi folder, lomba, jadwal, dan prestasinya. Ini aplikasi aslinya dengan data contoh.</p>
      </div>
      <div className="lp-window">
        <div className="lp-window-strip" aria-hidden="true"><i /><i /><i /><span><Mark />Dashboard</span></div>
        <div className="lp-window-bar">
          <button type="button" aria-label="Muat ulang demo" title="Muat ulang demo" onClick={reload}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.300 6.300M20 4.500V11h-6.500" /></svg>
          </button>
          <p><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 10.500h12V20H6z" /><path d="M8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3" /></svg>invoult/dashboard</p>
          <small>Data contoh</small>
        </div>
        <div className="lp-window-view">
          <iframe key={visit} ref={frame} src="/demo" title="Dashboard Invoult dengan data contoh" loading="lazy" onLoad={waitForApp} />
          <div className={`lp-run ${state}`} role="status">
            {state !== 'ready' && <><div aria-hidden="true"><Mascot running={state === 'loading'} /></div>
              <p>{state === 'loading' ? 'Menyiapkan dashboard...' : 'Demo belum terbuka. Coba tekan tombol muat ulang di atas.'}</p></>}
          </div>
        </div>
      </div>
    </section>
  )
}

const PLANS: Record<Plan['id'], { name: string; desc: string }> = {
  free: { name: 'Gratis', desc: 'Untuk mulai merapikan project.' }, student: { name: 'Pelajar', desc: 'Untuk yang rutin ikut lomba.' },
  ambis: { name: 'Ambis', desc: 'Untuk yang ikut banyak lomba sekaligus.' }, topup: { name: 'Isi ulang', desc: '' },
}
const rupiah = (price: number) => `Rp${price.toLocaleString('id-ID')}`

/** Read from `plans`, the only place with prices, and fetched directly, so they do not download supabase-js. */
async function loadPlans() {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/plans?select=*&order=position`, { signal: AbortSignal.timeout(10_000), headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string } })
  if (!response.ok) throw new Error(`Plans: ${response.status}`)
  const plans = await response.json() as Plan[]
  if (!plans.length) throw new Error('Plans: empty')
  return plans
}

function Prices() {
  const [plans, setPlans] = useState<Plan[] | 'loading' | 'failed'>('loading')
  const load = useCallback(() => { loadPlans().then(setPlans, () => setPlans('failed')) }, [])
  useEffect(load, [load])
  const topup = Array.isArray(plans) && plans.find((p) => p.id === 'topup')
  return (
    <section className="lp-prices" id="harga">
      <h2>Mulai gratis. Tambah saat makin sering lomba.</h2>
      {plans === 'loading' ? <p role="status">Memuat harga…</p>
        : plans === 'failed' ? <p role="status">Harga belum bisa dimuat. <button type="button" onClick={() => { setPlans('loading'); load() }}>Coba lagi</button></p>
          : <div className="lp-plans">{plans.filter((p) => p.id !== 'topup').map((p) => (
            <article key={p.id}>
              <span className="lp-sheets" aria-hidden="true"><i /><i /><i /></span>
              <div className="lp-plan">
                <h3>{PLANS[p.id].name}</h3><p>{PLANS[p.id].desc}</p>
                <p className="lp-price"><b>{rupiah(p.price)}</b>/bulan</p>
                <p className="lp-credit" style={{ '--part': p.credits / Math.max(...plans.map((q) => q.credits)) } as CSSProperties}><b>{p.credits}</b> kredit AI</p>
                <ul>{[
                  'Semua fitur ruang kerja', p.history_days ? `Riwayat chat ${p.history_days} hari` : 'Riwayat chat lengkap',
                  ...(p.telegram ? ['Pengingat dan catat lomba lewat Telegram'] : []), ...(p.weekly ? ['Ringkasan mingguan dari AI'] : []),
                ].map((text) => <li key={text}><Icon name="check" />{text}</li>)}</ul>
                <a className="lp-choose" href={`/register?plan=${p.id}`}>{p.price ? `Langganan ${PLANS[p.id].name}` : 'Mulai gratis'}</a>
              </div>
            </article>
          ))}</div>}
      {topup && <p>Kredit habis? Isi ulang {topup.credits} kredit seharga {rupiah(topup.price)}, tanpa masa berlaku.</p>}
      <p>Pembayarannya masih simulasi, jadi tidak ada uang yang ditarik.</p>
    </section>
  )
}
