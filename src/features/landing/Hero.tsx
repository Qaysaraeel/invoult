import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Drawing, FileArt, type Art, type File, type Tone } from './files'
import { drawGlow } from './glow'
import { Walker } from './Walker'
import phoneDark from './preview/phone-dark.webp'
import phoneLight from './preview/phone-light.webp'
import wideDark from './preview/wide-dark.webp'
import wideLight from './preview/wide-light.webp'

/** `says` describes the drawn files. */
const FOLDERS: { name: string; desc: string; art: Art; tone: Tone; says: string; files: [File, File, File] }[] = [
  { name: 'PilahPintar', desc: 'Pemilah sampah sekolah', art: 'leaf', tone: { front: '#5fcf9b', back: '#23895d', ink: '#08321f', tint: '#dcf7e8' }, says: 'proposal, tampilan aplikasi, dan jadwal presentasi 14 Februari',
    files: [{ kind: 'cover', title: ['Proposal', 'PilahPintar'] }, { kind: 'app', title: 'PilahPintar' }, { kind: 'date', month: 'Februari', day: 14, event: 'Presentasi' }] },
  { name: 'TaniCerah', desc: 'Prakiraan untuk petani', art: 'field', tone: { front: '#ffd45c', back: '#c98a0a', ink: '#3b2800', tint: '#fff3cf' }, says: 'tampilan aplikasi, piagam 10 besar, dan pitch deck',
    files: [{ kind: 'app', title: 'TaniCerah' }, { kind: 'award', title: '10 besar', event: 'Startup Expo' }, { kind: 'cover', title: ['Pitch deck', 'TaniCerah'] }] },
  { name: 'Kantinku', desc: 'Pesan makan kantin', art: 'bowl', tone: { front: '#a48fff', back: '#6549dd', ink: '#1d1152', tint: '#ebe5ff' }, says: 'proposal, piagam Juara 2, dan tampilan aplikasi',
    files: [{ kind: 'cover', title: ['Proposal', 'Kantinku'] }, { kind: 'award', title: 'Juara 2', event: 'Lomba Aplikasi' }, { kind: 'app', title: 'Kantinku' }] },
  { name: 'RuangAman', desc: 'Lapor perundungan', art: 'shield', tone: { front: '#ff9a7d', back: '#cf5231', ink: '#431404', tint: '#ffe6de' }, says: 'proposal, jadwal kumpul karya 27 Januari, dan tampilan aplikasi',
    files: [{ kind: 'cover', title: ['Proposal', 'RuangAman'] }, { kind: 'date', month: 'Januari', day: 27, event: 'Kumpul karya' }, { kind: 'app', title: 'RuangAman' }] },
  { name: 'BacaBareng', desc: 'Klub buku daring', art: 'book', tone: { front: '#7bb8ff', back: '#2e70c9', ink: '#06264d', tint: '#e0efff' }, says: 'jadwal pendaftaran 3 Maret, tampilan aplikasi, dan catatan ide',
    files: [{ kind: 'date', month: 'Maret', day: 3, event: 'Pendaftaran' }, { kind: 'app', title: 'BacaBareng' }, { kind: 'cover', title: ['Ide awal', 'BacaBareng'] }] },
]
/** The back with its tab, and the front whose edge steps like the layers of the logo. */
const BACK = 'M0 22C0 8 8 0 22 0H82C104 0 104 20 126 20H228C242 20 250 28 250 42V168Q250 190 228 190H22Q0 190 0 168z'
const FRONT = 'M0 38C0 25 8 18 21 18H104C127 18 127 0 150 0H229C242 0 250 8 250 21V116Q250 138 228 138H22Q0 138 0 116z'
const MIDDLE = 2

type Glow = RefObject<ReturnType<typeof drawGlow>>

/** The folders of the real app, captured from /demo/innovations at 1240x590 and 390x530, twice the size. Capture them again when that page changes. */
function Preview() {
  const theme = document.body.classList.contains('dark') ? { wide: wideDark, phone: phoneDark } : { wide: wideLight, phone: phoneLight }
  return (
    <a className="lp-preview" href="#demo" aria-label="Coba demo Invoult">
      <picture>
        <source media="(max-width:680px)" srcSet={theme.phone} width="780" height="1060" />
        <img src={theme.wide} width="2480" height="1180" fetchPriority="high" alt="Halaman folder project di Invoult: Bisnis Digital, AI & Software, dan UI/UX Design." />
      </picture>
    </a>
  )
}

function Fan({ glow }: { glow: Glow }) {
  const [open, setOpen] = useState(() => (matchMedia('(prefers-reduced-motion: reduce)').matches ? MIDDLE : -1))
  useEffect(() => {
    // The folders spread first, then the middle one opens, unless the visitor already chose one.
    const timer = setTimeout(() => setOpen((now) => (now < 0 ? MIDDLE : now)), 950)
    return () => clearTimeout(timer)
  }, [])
  return (
    <ul className="lp-fan" aria-label="Contoh folder project">
      {FOLDERS.map((folder, i) => (
        <li key={folder.name} className={open === i ? 'open' : ''}
          style={{ '--i': i - MIDDLE, '--arc': (i - MIDDLE) ** 2, '--push': open < 0 ? 0 : Math.sign(i - open), color: folder.tone.ink, zIndex: open === i ? 9 : i } as CSSProperties}>
          <button type="button" aria-expanded={open === i} aria-label={`${folder.name}, ${folder.desc}. Berisi ${folder.says}.`}
            onClick={(e) => { setOpen(open === i ? -2 : i); glow.current?.press(e.currentTarget) }}>
            <svg className="lp-fan-back" viewBox="0 0 250 190"><path d={BACK} fill={folder.tone.back} /></svg>
            {folder.files.map((file, n) => <span key={n} className={`lp-sheet ${file.kind === 'app' ? 'phone' : ''}`}><FileArt file={file} art={folder.art} tone={folder.tone} /></span>)}
            <span className="lp-fan-face">
              <svg viewBox="0 0 250 138">
                <linearGradient id={`folder-${i}`} x1="0" y1="0" x2=".35" y2="1"><stop stopColor={folder.tone.tint} /><stop offset=".42" stopColor={folder.tone.front} /><stop offset="1" stopColor={`color-mix(in srgb, ${folder.tone.front} 78%, ${folder.tone.back})`} /></linearGradient>
                <path d={FRONT} fill={`url(#folder-${i})`} /><path d={FRONT} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" clipPath="inset(0 0 50% 0)" />
              </svg>
              <svg className="lp-fan-emblem" viewBox="-34 -34 68 68"><Drawing art={folder.art} a={folder.tone.ink} b={folder.tone.back} /></svg>
              <b>{folder.name}</b><small>{folder.desc}</small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

// shortcut: both visuals stay until one is chosen; /?hero=folder shows the folders. Remove the other one then.
const withFolders = new URLSearchParams(location.search).get('hero') === 'folder'

export function Hero() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const glow: Glow = useRef(null)
  useEffect(() => {
    glow.current = drawGlow(canvas.current!, band.current!)
    return () => glow.current?.stop()
  }, [])

  const text = <>
    <p className="lp-lead">Dokumen, deadline, dan tugas lomba tersimpan di satu folder project.</p>
    <a className="lp-button" href="#harga">Lihat paket dan harga</a>
  </>
  return (
    <section className={`lp-hero ${withFolders ? '' : 'with-preview'}`}>
      <canvas ref={canvas} aria-hidden="true" />
      <p className="lp-badge">Teman lomba pelajar dan mahasiswa</p>
      <h1>Semua project lombamu <span>rapi sampai juara.</span></h1>
      {!withFolders && text}
      <div className="lp-visual"><div className="lp-band" ref={band} />{withFolders ? <Fan glow={glow} /> : <><Preview /><Walker onPress={(el) => glow.current?.press(el)} /></>}</div>
      {withFolders && text}
    </section>
  )
}
