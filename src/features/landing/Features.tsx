import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

const files = import.meta.glob<string>('./shots/*.webp', { eager: true, import: 'default' })
/** A page of the demo, taken in a wide and a phone size. */
const Shot = ({ name, alt, hidden = false }: { name: string; alt: string; hidden?: boolean }) => (
  <picture hidden={hidden}>
    <source media="(max-width:760px)" srcSet={files[`./shots/${name}-phone.webp`]} />
    <img src={files[`./shots/${name}-wide.webp`]} alt={alt} loading="lazy" />
  </picture>
)

const PARTS = [
  ['syarat', 'Syarat', 'Syarat lomba Pesta Inovasi Digital, satu dari tiga sudah selesai.'],
  ['tugas', 'Tugas', 'Tugas persiapan lomba beserta status, prioritas, dan tenggatnya.'],
  ['jadwal', 'Jadwal', 'Tanggal penting lomba, dari penutupan pendaftaran sampai final.'],
] as const

const CARDS: { tab: string; short: string; lead: string; count: string; note: string; view: 'parts' | ReactNode }[] = [
  { tab: 'Folder project', short: 'Folder', lead: 'Satu folder untuk setiap karya.', count: '6', note: 'jenis isi: teks, tautan, checklist, tabel, file, dan galeri',
    view: <Shot name="project" alt="Folder project Kantinku berisi penjelasan ide, tautan, dan dokumennya." /> },
  { tab: 'Persiapan lomba', short: 'Lomba', lead: 'Yang belum beres langsung terlihat.', count: '1', note: 'halaman untuk syarat, tugas, dan jadwal tiap lomba', view: 'parts' },
  { tab: 'Asisten AI', short: 'AI', lead: 'Kirim posternya, terima drafnya.', count: '0', note: 'data yang disimpan AI sebelum kamu menyetujuinya',
    view: <Shot name="asisten" alt="Asisten AI membuat draf lomba Gelar Karya Aplikasi dengan empat tanggal dan tiga syarat." /> },
  { tab: 'Pengingat', short: 'Ingat', lead: 'Deadline datang ke Telegram kamu.', count: '8', note: 'pagi WIB, pengingat dikirim sebelum tenggatnya tiba', view: <Telegram /> },
]

function Telegram() {
  return (
    <div className="lp-chat" role="img" aria-label="Contoh chat Telegram: bot Invoult mengingatkan dua tenggat besok, lalu mencatat lomba baru dari pesanmu.">
      <b>Invoult<small>bot</small></b>
      <p>Besok:<br />• Penutupan pendaftaran Pesta Inovasi Digital<br />• Perbarui proyeksi keuangan<small>08.00</small></p>
      <p className="mine">Catat lomba Gelar Karya Aplikasi, daftar sampai 13 Januari<small>08.04</small></p>
      <p>Drafnya siap. Simpan?<small>08.04</small></p>
      <div><span>Simpan</span><span>Buang</span></div>
    </div>
  )
}

/** Folder cards that pile up while the page scrolls, with their tabs side by side like a file drawer. */
export function Features() {
  const list = useRef<HTMLDivElement>(null)
  const [part, setPart] = useState(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const cards = [...list.current!.children] as HTMLElement[]
    let frame = 0
    const draw = () => {
      frame = 0
      cards.forEach((card, i) => {
        const next = cards[i + 1]
        const gap = next ? next.getBoundingClientRect().top - card.getBoundingClientRect().top : Infinity
        card.style.setProperty('--dim', String(Math.max(0, 1 - gap / card.offsetHeight) * .4))
        card.classList.toggle('covered', gap < 1)
      })
    }
    const wake = () => { frame ||= requestAnimationFrame(draw) }
    draw()
    addEventListener('scroll', wake, { passive: true })
    addEventListener('resize', wake)
    // The parts take turns only while their card is on screen, and stop once one is chosen.
    const seen = new IntersectionObserver(([entry]) => setPlaying((was) => (entry!.isIntersecting ? was || !list.current!.dataset.chosen : false)), { threshold: .6 })
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) seen.observe(cards[1]!)
    return () => { cancelAnimationFrame(frame); seen.disconnect(); removeEventListener('scroll', wake); removeEventListener('resize', wake) }
  }, [])
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setPart((part + 1) % PARTS.length), 3500)
    return () => clearTimeout(timer)
  }, [playing, part])

  // A pinned card no longer says where it belongs on the page, so its place is counted from the list.
  const open = (index: number) => {
    const cards = [...list.current!.children] as HTMLElement[]
    const pin = parseFloat(getComputedStyle(cards[0]!).top) || 104
    const gap = parseFloat(getComputedStyle(list.current!).rowGap)
    const top = cards.slice(0, index).reduce((sum, card) => sum + card.offsetHeight + gap, list.current!.getBoundingClientRect().top + scrollY)
    scrollTo({ top: top - pin })
  }

  return (
    <section className="lp-features" id="fitur">
      <h2>Kerjakan karyanya. Invoult yang mengingat sisanya.</h2>
      <div className="lp-folders" ref={list}>
        {CARDS.map(({ tab, short, lead, count, note, view }, i) => (
          <article key={tab} style={{ '--i': i } as CSSProperties}>
            <h3><button type="button" aria-label={tab} onClick={() => open(i)}><span className="long">{tab}</span><span className="short">{short}</span></button></h3>
            <div className="lp-folder">
              <div className="lp-folder-text">
                <p className="lead">{lead}</p>
                {view === 'parts' && (
                  <div className={`lp-parts${playing ? ' playing' : ''}`}>
                    {PARTS.map(([key, label], n) => <button key={key} type="button" aria-pressed={n === part} onClick={() => { list.current!.dataset.chosen = '1'; setPlaying(false); setPart(n) }}>{label}</button>)}
                  </div>
                )}
                <p className="count"><strong>{count}</strong><span>{note}</span></p>
              </div>
              <div className="lp-folder-view">{view === 'parts' ? PARTS.map(([key, , alt], n) => <Shot key={key} name={key} alt={alt} hidden={n !== part} />) : view}</div>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
