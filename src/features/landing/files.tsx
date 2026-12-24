/** The drawn files inside the hero folders. All are 120 by 160 units, so their text scales with the folder. */
export type Art = 'bowl' | 'leaf' | 'field' | 'shield' | 'book'
export type Tone = { front: string; back: string; ink: string; tint: string }

/** One small picture per project, 60 units wide around 0,0. `a` is the main colour and `b` the detail. */
export function Drawing({ art, a, b }: { art: Art; a: string; b: string }) {
  const line = { fill: 'none', stroke: b, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (art) {
    case 'bowl': return <><path d="M-10-14c-6-6 6-9 0-16M8-14c-6-6 6-9 0-16" {...line} /><path d="M-30-4H30C30 14 19 26 8 28H-8C-19 26-30 14-30-4z" fill={a} /><path d="M-19 5c2 7 6 11 11 13" {...line} /></>
    case 'leaf': return <><path d="M-26 22C-34-12-6-30 28-28 32 6 12 32-18 24z" fill={a} /><path d="M-28 30C-18 10-4-4 12-13M-9 5l-2-14M-1-2l14 2" {...line} /></>
    case 'field': return <><circle cx="9" cy="-12" r="15" fill={b} /><path d="M-32 12C-14-6 12-2 32 8V28H-32z" fill={a} /><path d="M-22 25C-14 15-4 11 8 10M-2 26C4 20 14 17 26 17" {...line} /></>
    case 'shield': return <><path d="M0-30C9-23 18-20 27-20V-1C27 14 15 25 0 31-15 25-27 14-27-1V-20C-18-20-9-23 0-30z" fill={a} /><path d="M0 14C-9 7-13 2-13-4c0-8 10-9 13-2 3-7 13-6 13 2C13 2 9 7 0 14z" fill={b} /></>
    case 'book': return <><path d="M0-15C-9-23-20-25-32-23V20C-20 18-9 20 0 28 9 20 20 18 32 20V-23C20-25 9-23 0-15z" fill={a} /><path d="M0-13V24M-23-10c6 0 10 1 14 4M-23 2c6 0 10 1 14 4M23-10C17-10 13-9 9-6" {...line} strokeWidth={3} /></>
  }
}

const bold = { fontWeight: 650, letterSpacing: '-.03em' } as const

export type File =
  | { kind: 'cover'; title: [string, string] }
  | { kind: 'app'; title: string }
  | { kind: 'award'; title: string; event: string }
  | { kind: 'date'; month: string; day: number; event: string }

export function FileArt({ file, art, tone }: { file: File; art: Art; tone: Tone }) {
  const { front, back, ink, tint } = tone
  switch (file.kind) {
    case 'cover': return (
      <svg viewBox="0 0 120 160">
        <rect width="120" height="160" fill={ink} /><circle cx="78" cy="98" r="58" fill={back} />
        <g fill="#fff" fontSize="17" style={bold}><text x="12" y="27">{file.title[0]}</text><text x="12" y="45">{file.title[1]}</text></g>
        <g transform="translate(72 88)"><Drawing art={art} a={tint} b={front} /></g>
      </svg>
    )
    case 'app': return (
      <svg viewBox="0 0 120 160">
        <rect width="120" height="160" fill="#16161a" /><rect x="5" y="5" width="110" height="165" rx="13" fill="#fff" /><rect x="44" y="10" width="32" height="7" rx="3.5" fill="#16161a" />
        <text x="14" y="35" fontSize="13" fill="#16161a" style={bold}>{file.title}</text>
        <rect x="13" y="43" width="94" height="46" rx="9" fill={front} />
        <g transform="translate(84 67) scale(.62)"><Drawing art={art} a={ink} b={tint} /></g>
        <rect x="21" y="54" width="34" height="6" rx="3" fill={ink} /><rect x="21" y="65" width="24" height="13" rx="6.5" fill="#fff" />
        {[98, 122, 146].map((y) => <g key={y}><rect x="13" y={y} width="18" height="18" rx="6" fill={tint} /><rect x="38" y={y + 3} width="44" height="5" rx="2.5" fill="#b9b9c2" /><rect x="38" y={y + 12} width="28" height="4" rx="2" fill="#e2e2e8" /><circle cx="101" cy={y + 9} r="5" fill={back} /></g>)}
      </svg>
    )
    case 'award': return (
      <svg viewBox="0 0 120 160">
        <rect width="120" height="160" fill="#fffaf0" /><rect x="6" y="6" width="108" height="148" rx="4" fill="none" stroke="#d8a937" strokeWidth="1.6" /><rect x="10" y="10" width="100" height="140" rx="2" fill="none" stroke="#ecd296" />
        <path d="M49 46l-9 25 10-3 5 9 7-22zM71 46l9 25-10-3-5 9-7-22z" fill={back} />
        <circle cx="60" cy="38" r="20" fill="#efbd45" /><circle cx="60" cy="38" r="14.5" fill="#ffdc7d" /><path d="M60 28.500l2.900 6.100 6.700.8-4.900 4.600 1.300 6.600-6-3.300-6 3.300 1.300-6.600-4.900-4.600 6.700-.8z" fill="#b97f0c" />
        <g textAnchor="middle" fill="#2c2410"><text x="60" y="97" fontSize="20" style={bold}>{file.title}</text><text x="60" y="111" fontSize="10">{file.event}</text></g>
        <path d="M24 134h28M68 134h28" stroke="#d9c79c" strokeWidth="1.500" />
      </svg>
    )
    case 'date': return (
      <svg viewBox="0 0 120 160">
        <rect width="120" height="160" fill="#fff" /><rect width="120" height="38" fill={back} /><circle cx="34" cy="11" r="4" fill={ink} /><circle cx="86" cy="11" r="4" fill={ink} />
        <g textAnchor="middle" fill="#1d1d21"><text x="60" y="30" fontSize="13" fill="#fff" style={bold}>{file.month}</text><text x="60" y="88" fontSize="54" style={{ fontWeight: 650, letterSpacing: '-.06em' }}>{file.day}</text><text x="60" y="106" fontSize="12" fontWeight="500">{file.event}</text></g>
        <path d="M14 120h92" stroke="#e4e4ea" strokeWidth="1.500" strokeDasharray="3 4" />
      </svg>
    )
  }
}
