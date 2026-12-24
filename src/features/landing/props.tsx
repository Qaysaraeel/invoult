import type { ReactNode } from 'react'
import { Drawing, type Art } from './files'

/** The drawn things of the scroll story. Light comes from above everywhere: surfaces run from light to deep and have a bright top edge. */
export type FolderTone = 'violet' | 'green' | 'coral'
/** The front is deep enough for white text, so the back is the lighter side. */
const TONES: Record<FolderTone, { front: [string, string]; back: [string, string] }> = {
  violet: { front: ['#8a71f6', '#5b3cd2'], back: ['#b8a8ff', '#8d76f2'] },
  green: { front: ['#2f9f6e', '#197049'], back: ['#97e6bf', '#55c391'] },
  coral: { front: ['#dd6540', '#b04120'], back: ['#ffc0a8', '#f58f70'] },
}
const Fade = ({ id, from, to }: { id: string; from: string; to: string }) => <linearGradient id={id} x2="0" y2="1"><stop stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>

export function Defs({ id }: { id: string }) {
  return (
    <defs>
      {Object.entries(TONES).map(([name, tone]) => <g key={name}><Fade id={`${id}${name}f`} from={tone.front[0]} to={tone.front[1]} /><Fade id={`${id}${name}b`} from={tone.back[0]} to={tone.back[1]} /></g>)}
      <linearGradient id={`${id}edge`} x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".95" /><stop offset=".4" stopColor="#fff" stopOpacity=".12" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id={`${id}ground`}><stop stopColor="#1a0f4d" stopOpacity=".42" /><stop offset=".6" stopColor="#1a0f4d" stopOpacity=".14" /><stop offset="1" stopColor="#1a0f4d" stopOpacity="0" /></radialGradient>
      <Fade id={`${id}paper`} from="#ffffff" to="#eceaf6" /><Fade id={`${id}ivory`} from="#fffefa" to="#fbf1d6" /><Fade id={`${id}note`} from="#fff0b3" to="#f8d873" />
      <Fade id={`${id}night`} from="#4a30b8" to="#1d1152" /><linearGradient id={`${id}step`} x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".96" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      <radialGradient id={`${id}halo`}><stop stopColor="#fff" stopOpacity=".95" /><stop offset=".45" stopColor="#fffbe8" stopOpacity=".5" /><stop offset="1" stopColor="#fffbe8" stopOpacity="0" /></radialGradient>
      <linearGradient id={`${id}gold`} x2="1" y2="1"><stop stopColor="#ffe596" /><stop offset=".5" stopColor="#eab63a" /><stop offset="1" stopColor="#c98a14" /></linearGradient>
      <linearGradient id={`${id}ray`} x2="0" y2="1"><stop stopColor="#a48fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity=".75" /></linearGradient>
    </defs>
  )
}

/** A soft shadow without a filter, which would be redrawn on every frame. */
const Shadow = ({ x, y, w, h, r }: { x: number; y: number; w: number; h: number; r: number }) => <g fill="#1d1152" fillOpacity=".02">{[1, 3, 5, 7, 9, 11, 13, 15, 17].map((n) => <rect key={n} x={x - n} y={y - n + 9} width={w + n * 2} height={h + n * 2} rx={r + n} />)}</g>
/** A sheet or card with that shadow. */
function Sheet({ x, y, w, h, r = 12, fill, children }: { x: number; y: number; w: number; h: number; r?: number; fill: string; children?: ReactNode }) {
  return <><Shadow x={x} y={y} w={w} h={h} r={r} /><rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />{children}</>
}

const BACK = 'M0 22C0 8 8 0 22 0H82C104 0 104 20 126 20H228C242 20 250 28 250 42V168Q250 190 228 190H22Q0 190 0 168z'
const FRONT = 'M0 38C0 25 8 18 21 18H104C127 18 127 0 150 0H229C242 0 250 8 250 21V116Q250 138 228 138H22Q0 138 0 116z'
/** The back of a folder with the sheets inside it. The bottom centre is 0,0. */
export const Back = ({ id, tone }: { id: string; tone: FolderTone }) => (
  <>
    <ellipse cy="2" rx="186" ry="20" fill={`url(#${id}ground)`} />
    <path d={BACK} fill={`url(#${id}${tone}b)`} transform="translate(-150 -228) scale(1.2)" /><path d={BACK} fill="none" stroke={`url(#${id}edge)`} strokeWidth="1.6" strokeOpacity=".6" transform="translate(-149 -227) scale(1.192)" />
    <rect x="-134" y="-192" width="262" height="150" rx="9" fill="#d9d2f7" transform="rotate(-1.200)" /><rect x="-130" y="-184" width="262" height="150" rx="9" fill={`url(#${id}paper)`} transform="rotate(.8)" />
  </>
)
export const Front = ({ id, tone, art }: { id: string; tone: FolderTone; art?: Art }) => (
  <>
    <path d={FRONT} fill="#1d1152" fillOpacity=".16" transform="translate(-150 -170.500) scale(1.2)" />
    <path d={FRONT} fill={`url(#${id}${tone}f)`} transform="translate(-150 -165.6) scale(1.2)" /><path d={FRONT} fill="none" stroke={`url(#${id}edge)`} strokeWidth="2" transform="translate(-148.800 -164.400) scale(1.190)" />
    {art && <><circle cx="106" cy="-116" r="25" fill="#fff" fillOpacity=".2" /><g transform="translate(106 -116) scale(.52)"><Drawing art={art} a="#fff" b={art === 'bowl' ? '#fff' : TONES[tone].front[1]} /></g></>}
  </>
)

/** Leaves of a laurel along one side; the other side is its mirror. */
const LAUREL = [[-23, 13, 40], [-28, 2, 12], [-28, -10, -14], [-23, -21, -40]] as const
export function Award({ id, result, name }: { id: string; result: string; name: string }) {
  const gold = `url(#${id}gold)`
  return (
    <>
      <Sheet x={-128} y={-90} w={256} h={180} r={8} fill={`url(#${id}ivory)`} />
      <rect x="-118" y="-80" width="236" height="160" rx="3" fill="none" stroke={gold} strokeWidth="2.200" /><rect x="-112" y="-74" width="224" height="148" rx="2" fill="none" stroke="#e8cf8d" strokeWidth=".9" />
      {[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => <g key={`${sx}${sy}`} transform={`scale(${sx} ${sy})`}><path d="M-121-83h34c0 19-15 34-34 34z" fill={gold} /><path d="M-121-83h22c0 12-10 22-22 22z" fill="#fff6d8" fillOpacity=".7" /></g>)}
      <g transform="translate(0 -38)">
        {[1, -1].map((side) => <g key={side} transform={`scale(${side} 1)`} fill={gold}>{LAUREL.map(([x, y, turn]) => <path key={y} transform={`translate(${x} ${y}) rotate(${turn})`} d="M0-8C6-3 6 4 0 8-6 4-6-3 0-8z" />)}</g>)}
        <circle r="18" fill={gold} /><circle r="13.500" fill="#ffe9a6" /><path d="M0-9l2.800 5.800 6.300.8-4.600 4.400 1.200 6.300L0 4.200l-5.700 3.100 1.200-6.300-4.600-4.400 6.300-.8z" fill="#b97f0c" />
      </g>
      <text y="22" textAnchor="middle" fontSize="38" fill="#2c2410" className="strong">{result}</text><text y="46" textAnchor="middle" fontSize="15.500" fill="#6d5f39">{name}</text>
      <path d="M-84 66c6-9 9-9 8 0 5-7 8-7 8 0 6-4 9-5 16-2" fill="none" stroke="#4b3aa8" strokeWidth="1.800" strokeLinecap="round" /><path d="M40 66h46" stroke="#d9c79c" strokeWidth="1.500" />
    </>
  )
}

/** The ribbon on the winning certificate. */
export const Rosette = ({ id }: { id: string }) => (
  <g transform="translate(98 62)">
    <path d="M-12 8l-9 40 14-7 8 12 7-42zM12 8l9 40-14-7-8 12-7-42z" fill={`url(#${id}violetf)`} />
    {[0, 30, 60].map((turn) => <rect key={turn} x="-19" y="-19" width="38" height="38" rx="5" fill={`url(#${id}gold)`} transform={`rotate(${turn})`} />)}
    <circle r="16" fill="#fff3c4" /><text y="8" textAnchor="middle" fontSize="23" fill="#8a5d07" className="strong">2</text>
  </g>
)

/** One year on the stairs. The middle of its top edge is 0,0 and it fades into the background below. */
export const Step = ({ id, width: w, year, best }: { id: string; width: number; year: number; best: boolean }) => (
  <>
    <path d={`M${14 - w / 2}-18H${w / 2 - 14}L${w / 2} 0H${-w / 2}z`} fill="#fff" fillOpacity=".7" />
    <path d={`M${-w / 2} 0H${w / 2}V230H${-w / 2}z`} fill={`url(#${id}step)`} /><path d={`M${-w / 2} 1H${w / 2}`} stroke={best ? `url(#${id}gold)` : '#fff'} strokeWidth={best ? 5 : 2.500} />
    <text y={best ? 52 : 42} textAnchor="middle" fontSize={best ? 38 : 25} fill="#6b4c08" className="strong">{year}</text>
  </>
)

/** Three things that come out of the folder, 120 by 160 with 0,0 in the middle. */
export function Work({ id, kind }: { id: string; kind: 'proposal' | 'app' | 'deck' }) {
  if (kind === 'proposal') return (
    <Sheet x={-60} y={-80} w={120} h={160} r={8} fill={`url(#${id}paper)`}>
      <path d="M-60-72a8 8 0 0 1 8-8H52a8 8 0 0 1 8 8V12H-60z" fill={`url(#${id}night)`} /><circle cx="14" cy="-22" r="33" fill="#8a6ff5" /><circle cx="14" cy="-22" r="24" fill="#b9a8ff" />
      <g transform="translate(14 -20) scale(.62)"><Drawing art="bowl" a="#fff" b="#fff" /></g>
      <g fill="#1d1d21" className="strong"><text x="-49" y="33" fontSize="16">Proposal</text></g><path d="M-49 46H40M-49 56H48M-49 66H16" stroke="#cfcbe0" strokeWidth="4" strokeLinecap="round" />
    </Sheet>
  )
  if (kind === 'app') return (
    <Sheet x={-50} y={-84} w={100} h={170} r={19} fill="#17151f">
      <rect x="-45" y="-79" width="90" height="170" rx="14.500" fill="#fff" /><rect x="-15" y="-74" width="30" height="8" rx="4" fill="#17151f" />
      <text x="-37" y="-48" fontSize="13" fill="#17151f" className="strong">Kantinku</text>
      <rect x="-37" y="-40" width="74" height="42" rx="10" fill={`url(#${id}violetf)`} /><g transform="translate(16 -17) scale(.5)"><Drawing art="bowl" a="#fff" b="#fff" /></g><rect x="-30" y="-31" width="25" height="5" rx="2.500" fill="#fff" /><rect x="-30" y="-20" width="20" height="11" rx="5.500" fill="#1d1152" />
      {[['#ffc0a8', 12], ['#97e6bf', 37], ['#ffe596', 62]].map(([color, y]) => <g key={y} transform={`translate(0 ${y})`}><rect x="-37" width="19" height="19" rx="6" fill={String(color)} /><circle cx="-27.500" cy="9.500" r="5" fill="#fff" fillOpacity=".8" /><path d="M-11 5H18M-11 14H6" stroke="#cfcbe0" strokeWidth="4" strokeLinecap="round" /><circle cx="32" cy="9.500" r="5" fill="#8a6ff5" /></g>)}
    </Sheet>
  )
  return (
    <>
      <g transform="translate(8 14) rotate(5)"><Sheet x={-66} y={-46} w={132} h={92} r={8} fill="#ffc0a8" /></g>
      <Sheet x={-66} y={-72} w={132} h={92} r={8} fill={`url(#${id}note)`}>
        <text x="-54" y="-48" fontSize="15" fill="#3d2c05" className="strong">Pitch deck</text>
        {[16, 26, 22, 42].map((h, i) => <rect key={h} x={-52 + i * 18} y={8 - h} width="12" height={h} rx="3.500" fill={i === 3 ? '#5a3fd0' : '#fff'} />)}
        <circle cx="42" cy="-12" r="16" fill="none" stroke="#fff" strokeWidth="8" /><path d="M42-28a16 16 0 0 1 9 29.200" fill="none" stroke="#ef6f4d" strokeWidth="8" strokeLinecap="round" />
      </Sheet>
      <g transform="translate(-3 66)"><rect x="-60" y="-36" width="120" height="60" rx="8" fill={`url(#${id}paper)`} /></g>
    </>
  )
}

const Tile = ({ x, y, fill, d, shape }: { x: number; y: number; fill: string; shape: string; d: string }) => <g transform={`translate(${x} ${y})`}><rect width="50" height="50" fill={fill} /><path d={d} fill={shape} /></g>
/** The picture on the poster: 200 by 150 units of simple shapes. */
export const PosterArt = () => (
  <g transform="translate(-100 -76)">
    <Tile x={0} y={0} fill="#5a3fd0" shape="#ffe08a" d="M0 0A50 50 0 0 1 50 50H0z" /><Tile x={50} y={0} fill="#ffc0a8" shape="#ef6f4d" d="M25 5a20 20 0 1 1 0 40 20 20 0 0 1 0-40z" /><Tile x={100} y={0} fill="#2c1b7d" shape="#a48fff" d="M0 50A50 50 0 0 1 50 0V50z" /><Tile x={150} y={0} fill="#f8d873" shape="#fff" d="M0 25A25 25 0 0 1 50 25z" />
    <Tile x={0} y={50} fill="#ffe9a6" shape="#ef6f4d" d="M0 50A25 25 0 0 1 50 50z" /><Tile x={50} y={50} fill="#a48fff" shape="#1d1152" d="M0 0H50A50 50 0 0 1 0 50z" /><Tile x={100} y={50} fill="#ef6f4d" shape="#ffe9a6" d="M25 4l6 15 15 6-15 6-6 15-6-15-15-6 15-6z" /><Tile x={150} y={50} fill="#5a3fd0" shape="#c0b0ff" d="M50 0A50 50 0 0 0 0 50H50z" />
    <Tile x={0} y={100} fill="#2c1b7d" shape="#fff" d="M25 10a15 15 0 1 1 0 30 15 15 0 0 1 0-30z" /><Tile x={50} y={100} fill="#f8d873" shape="#5a3fd0" d="M0 50A50 50 0 0 1 50 0V50z" /><Tile x={100} y={100} fill="#c0b0ff" shape="#fff" d="M0 0A50 50 0 0 0 50 50V0z" /><Tile x={150} y={100} fill="#ffc0a8" shape="#2c1b7d" d="M0 0A25 25 0 0 0 50 0z" />
  </g>
)

export const Chat = ({ id }: { id: string }) => (
  <Sheet x={-134} y={-58} w={268} h={110} r={20} fill={`url(#${id}paper)`}>
    <path d="M-112 44v26c10-4 20-12 25-22z" fill="#eceaf6" /><circle cx="-103" cy="-22" r="19" fill={`url(#${id}greenf)`} /><g fill="#fff"><circle cx="-103" cy="-27" r="6" /><path d="M-114-11a11 9 0 0 1 22 0z" /></g>
    <text x="-74" y="-28" fontSize="16" fill="#1d7a50" className="strong">Grup Lomba Kelas</text><g fill="#252528" fontSize="16"><text x="-74" y="-2">Guys, lomba kemarin</text><text x="-74" y="20">daftarnya terakhir kapan?</text></g><text x="118" y="42" textAnchor="end" fontSize="12" fill="#77758a">21.47</text>
    <circle cx="124" cy="-52" r="15" fill="#ef6f4d" /><text x="124" y="-47" textAnchor="middle" fontSize="14" fill="#fff" className="strong">48</text>
  </Sheet>
)
export const Note = ({ id }: { id: string }) => (
  <>
    <Shadow x={-68} y={-64} w={132} h={126} r={4} /><path d="M-72-68H72V44L46 70H-72z" fill={`url(#${id}note)`} /><path d="M72 44H54a8 8 0 0 0-8 8V70z" fill="#d9ad3b" />
    <rect x="-30" y="-80" width="60" height="22" rx="2" fill="#a48fff" fillOpacity=".62" transform="rotate(-3)" />
    <g fill="#3d2c05" fontSize="21"><text x="-54" y="-26">kumpul</text><text x="-54" y="2" className="strong">tgl 27!!</text><text x="-54" y="30">(atau 26?)</text></g><path d="M-54 9c20-4 44-3 66-1" fill="none" stroke="#ef6f4d" strokeWidth="3" strokeLinecap="round" />
  </>
)
export function Pdf({ id, name }: { id: string; name: string }) {
  const w = 96 + name.length * 8.200, x = -w / 2
  return (
    <Sheet x={x} y={-32} w={w} h={64} r={16} fill={`url(#${id}paper)`}>
      <g transform={`translate(${x + 14} -21)`}><path d="M0 6a6 6 0 0 1 6-6H22L34 12V36a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6z" fill={`url(#${id}coralf)`} /><path d="M22 0V8a4 4 0 0 0 4 4h8z" fill="#ffc0a8" /><text x="17" y="31" textAnchor="middle" fontSize="11.500" fill="#fff" className="strong">PDF</text></g>
      <text x={x + 60} y="6" fontSize="16.500" fill="#252528">{name}</text>
    </Sheet>
  )
}
export { Sheet }
