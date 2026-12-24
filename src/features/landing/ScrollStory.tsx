import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Award, Back, Chat, Defs, Front, Note, Pdf, PosterArt, Rosette, Sheet, Step, Work } from './props'
import { CONFETTI, drawStory, SPARKS, STEPS } from './scenes'
import { drawSky } from './sky'

const PAST = [
  { name: 'PilahPintar', result: 'Peserta', year: 2025, tone: 'green', art: 'leaf' },
  { name: 'TaniCerah', result: 'Finalis', year: 2026, tone: 'coral', art: 'field' },
] as const
const COPY = [
  ['Semuanya tercecer.', 'Info lomba di grup, deadline di catatan, file entah di mana. Kumpulkan dalam satu folder project.'],
  ['Kirim posternya. Jadwalnya terisi.', 'Asisten AI membaca nama lomba, tanggal, dan syaratnya. Kamu cek dulu, baru disimpan.'],
  ['Tiap hari, makin siap.', 'Tugas, syarat, dan dokumen ada di satu halaman, jadi kamu tahu apa yang masih kurang.'],
  ['Setiap lomba punya jejak.', 'Menang atau belum, hasil, piagam, dan evaluasinya tersimpan rapi bersama karyanya.'],
] as const
const DATES = [['13', 'Jan', 'Pendaftaran'], ['27', 'Jan', 'Kumpul karya'], ['14', 'Feb', 'Final']] as const

/** The whole picture. Its pieces carry `data-k`, and scenes.ts places them. */
function Scene() {
  const id = useId()
  return (
    <svg viewBox="0 0 600 600" aria-hidden="true">
      <Defs id={id} />
      <clipPath id={`${id}m`}><rect width="96" height="96" rx="27" /></clipPath>
      <clipPath id={`${id}p`}><rect x="-100" y="-140" width="200" height="280" rx="10" /></clipPath>
      <circle data-k="halo" r="250" fill={`url(#${id}halo)`} />
      {[...PAST.map((p) => p.year), 2027].map((year, i) => <g key={year} data-k={`step-${i}`}><Step id={id} width={STEPS[i]!.width} year={year} best={i === 2} /></g>)}
      {PAST.map((p, i) => (
        <g key={p.name} data-k={`past-${i}`}>
          <Back id={id} tone={p.tone} /><g transform="translate(0 -230)"><Award id={id} result={p.result} name={p.name} /></g><Front id={id} tone={p.tone} art={p.art} />
          <text x="-126" y="-34" fontSize="32" fill="#fff" className="strong">{p.name}</text>
        </g>
      ))}
      <g data-k="main">
        <g data-k="back"><Back id={id} tone="violet" /></g>
        {Array.from({ length: CONFETTI }, (_, i) => <path key={i} data-k={`bit-${i}`} d={['M-8-4H8V4H-8z', 'M0-6a6 6 0 1 1 0 12A6 6 0 0 1 0-6z', 'M-11 0c4-9 7 9 11 0s7 9 11 0v5c-4 9-7-9-11 0s-7-9-11 0z'][i % 3]} fill={['#6549dd', '#fff', '#ef6f4d', '#1f9d63'][i % 4]} />)}
        <g data-k="award"><Award id={id} result="Juara 2" name="Gelar Karya Aplikasi" /><Rosette id={id} /></g>
        {(['proposal', 'app', 'deck'] as const).map((kind, i) => (
          <g key={kind} data-k={`file-${i}`}><Work id={id} kind={kind} />
            <g data-k={`tick-${i}`}><circle r="16" fill="#1f9d63" stroke="#fff" strokeWidth="3.500" /><path d="M-6 0l4 5 8-9" fill="none" stroke="#fff" strokeWidth="3.500" strokeLinecap="round" strokeLinejoin="round" /></g></g>
        ))}
        <g data-k="poster">
          <Sheet x={-100} y={-140} w={200} h={280} r={10} fill="#fff" />
          <g clipPath={`url(#${id}p)`}>
            <rect x="-100" y="-140" width="200" height="280" fill={`url(#${id}ivory)`} /><PosterArt />
            <g fill="#1d1152" fontSize="27" className="strong"><text x="-86" y="-111">Gelar Karya</text><text x="-86" y="-85">Aplikasi</text></g>
            <rect x="-100" y="68" width="200" height="72" fill="#1d1152" />
            {DATES.map(([d, m, what], i) => <g key={what} data-k={`line-${i}`} fontSize="12.500" fill="#fff"><text x="-84" y={88 + i * 19}>{what}</text><text x="84" y={88 + i * 19} textAnchor="end" className="strong">{d} {m}</text></g>)}
            <g data-k="scan"><rect x="-100" y="-90" width="200" height="90" fill={`url(#${id}ray)`} /><rect x="-100" y="-3" width="200" height="5" fill="#fff" /></g>
          </g>
        </g>
        {DATES.map(([d, m, what], i) => (
          <g key={what} data-k={`row-${i}`}><Sheet x={-120} y={-29} w={240} h={58} r={16} fill={`url(#${id}paper)`} /><rect x="-112" y="-21" width="56" height="42" rx="9" fill={['#ddd3ff', '#ffe596', '#ffc9b6'][i]} />
            <text x="-84" y="-1" textAnchor="middle" fontSize="20" fill="#1d1d21" className="strong">{d}</text><text x="-84" y="14" textAnchor="middle" fontSize="12" fill="#1d1d21">{m}</text><text x="-42" y="6" fontSize="18" fill="#1d1d21" className="strong">{what}</text></g>
        ))}
        <g data-k="save"><Sheet x={-120} y={-23} w={240} h={46} r={15} fill={`url(#${id}note)`} /><g textAnchor="middle" fontSize="17" fill="#1d1152" className="strong"><text data-k="unsaved" y="6">Sudah benar, simpan</text><text data-k="saved" y="6">Tersimpan</text></g></g>
        <Loose id={id} />
        <g data-k="front">
          <Front id={id} tone="violet" art="bowl" />
          <text data-k="name" x="-126" y="-30" fontSize="34" fill="#fff" className="strong">Kantinku</text>
          <g data-k="work"><text data-k="done" x="-126" y="-27" fontSize="16.500" fill="#fff" fillOpacity=".86" />
            <g fill="none" stroke="#fff" strokeWidth="4" transform="translate(106 -116) rotate(-90)"><circle r="30" strokeOpacity=".22" /><circle data-k="ring" r="30" pathLength="1" strokeLinecap="round" /></g></g>
        </g>
        <g data-k="mascot" className="lp-story-mascot">
          <ellipse data-k="ground" rx="46" ry="7" fill={`url(#${id}ground)`} /><path data-k="legs" className="limb" /><path data-k="arms" className="limb" />
          <g transform="translate(-39 -98) scale(.8125)" clipPath={`url(#${id}m)`}>
            <path fill="#f7e6a9" d="M0 0h96v70H0z" />
            <path fill="#9883ee" transform="translate(0 -6)" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V66H0z" />
            <path fill="currentColor" transform="translate(0 -14)" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V112H0z" />
          </g>
          <g data-k="eyes"><g className="lp-story-eyes"><ellipse cx="-12" cy="-42" rx="5.8" ry="8.2" /><ellipse cx="12" cy="-42" rx="5.8" ry="8.2" /></g></g>
        </g>
      </g>
      {SPARKS.map((_, i) => <path key={i} data-k={`spark-${i}`} d="M0-16C2-4 4-2 16 0 4 2 2 4 0 16-2 4-4 2-16 0-4-2-2-4 0-16z" fill={i % 2 ? '#fff' : `url(#${id}gold)`} />)}
    </svg>
  )
}

const Loose = ({ id }: { id: string }) => (
  <>
    <g data-k="loose-0"><Chat id={id} /></g><g data-k="loose-1"><Note id={id} /></g>
    {['proposal.pdf', 'proposal_final.pdf', 'proposal_final_fix2.pdf'].map((name, i) => <g key={name} data-k={`loose-${i + 2}`}><Pdf id={id} name={name} /></g>)}
  </>
)

/** One screen of the story. With `still` it stays at that moment. */
function Stage({ still }: { still?: number }) {
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const el = stage.current!, scene = drawStory(el), sky = drawSky(canvas.current!, still !== undefined)
    el.classList.toggle('plain', !sky)
    const draw = (t: number) => { scene(t); sky?.to(t) }
    if (still !== undefined) { draw(still); return sky?.stop }
    const track = el.parentElement!
    const wanted = () => (-track.getBoundingClientRect().top / Math.max(1, track.offsetHeight - el.offsetHeight)) * 100
    let now = Math.min(100, Math.max(0, wanted())), frame = 0, last = 0
    // Wheels scroll in jumps, so the picture catches up over a few frames.
    const step = (time: number) => {
      const goal = Math.min(100, Math.max(0, wanted()))
      now += (goal - now) * (1 - Math.exp(-Math.min(50, time - last) / 90))
      last = time
      if (Math.abs(goal - now) < .01) now = goal
      draw(now)
      frame = now === goal ? 0 : requestAnimationFrame(step)
    }
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(step) } }
    draw(now)
    addEventListener('scroll', wake, { passive: true })
    addEventListener('resize', wake)
    return () => { sky?.stop(); cancelAnimationFrame(frame); removeEventListener('scroll', wake); removeEventListener('resize', wake) }
  }, [still])

  const only = still === undefined ? undefined : STILLS.indexOf(still)
  return (
    <div className="lp-stage" ref={stage} data-act="1">
      <canvas ref={canvas} aria-hidden="true" />
      <div className="lp-stage-in">
        <div className="lp-copy">{COPY.map(([title, body], i) => <div key={title} data-k={`copy-${i}`} aria-hidden={only !== undefined && only !== i}><h2>{title}</h2><p>{body}</p></div>)}</div>
        <Scene />
      </div>
      <div className="lp-rail" data-k="rail" aria-hidden="true"><p><b data-k="day" /> <span data-k="stage" /></p></div>
    </div>
  )
}

const STILLS = [10.1, 41.5, 72, 100]

/** Thirty days towards one competition, told by scrolling. Without motion it is four still pictures. */
export function Story() {
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)'), change = () => setStill(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return (
    <section className={`lp-story${still ? ' still' : ''}`} id="cara-kerja" aria-label="Cara kerja">
      {still ? STILLS.map((t) => <Stage key={t} still={t} />) : <Stage />}
    </section>
  )
}
