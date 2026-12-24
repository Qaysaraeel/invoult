import { useEffect, useId, useRef } from 'react'

const Limbs = ({ running }: { running?: boolean }) => (
  <>
    <path className="ai-step" d={running ? 'M57 88V105Q57 110 66 110' : 'M57 88V105Q57 110 48 110'} />
    <path className="ai-step right" d="M83 88V105Q83 110 92 110" />
    <g className="ai-bob">
      <path className="ai-wave" d="M36 62C26 60 19 52 17 39" />
      <path className="ai-swing" d="M104 66C114 68 120 74 123 84" />
    </g>
  </>
)

/** The Invoult logo as a small stick figure: the folders of `Mark` with eyes, arms and legs. The eyes follow the pointer; app.css moves the rest. `running` turns both feet the same way. */
export function Mascot({ running }: { running?: boolean }) {
  const clip = useId()
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return
    const look = (e: PointerEvent) => {
      const el = svg.current
      const box = el?.getBoundingClientRect()
      if (!el || !box?.width) return
      const x = e.clientX - box.x - box.width / 2
      const y = e.clientY - box.y - box.height / 2
      const reach = Math.max(60, Math.hypot(x, y))
      el.style.setProperty('--look-x', `${(x / reach) * 9}px`)
      el.style.setProperty('--look-y', `${(y / reach) * 6}px`)
    }
    window.addEventListener('pointermove', look, { passive: true })
    return () => window.removeEventListener('pointermove', look)
  }, [])

  return (
    <svg className="ai-mascot" viewBox="0 0 120 120" aria-hidden="true" ref={svg}>
      <clipPath id={clip}><rect width="96" height="96" rx="27" /></clipPath>
      <g transform="translate(-10 2)">
        {/* An outline in the page colour keeps the figure readable on top of text. */}
        <g className="ai-limbs" stroke="var(--panel)" strokeWidth="15"><Limbs running={running} /></g>
        <rect className="ai-bob" x="27" y="10" width="86" height="86" rx="26" fill="var(--panel)" />
        <g className="ai-limbs" stroke="currentColor" strokeWidth="7"><Limbs running={running} /></g>
        <g className="ai-bob"><g transform="translate(31 14) scale(.8125)" clipPath={`url(#${clip})`}>
          <path fill="#f7e6a9" d="M0 0h96v70H0z" />
          <path fill="#9883ee" transform="translate(0 -6)" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V66H0z" />
          <path fill="currentColor" transform="translate(0 -14)" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V112H0z" />
          <g className="ai-look"><g className="ai-blink" fill="var(--panel)"><ellipse cx="33" cy="68" rx="7" ry="10" /><ellipse cx="63" cy="68" rx="7" ry="10" /></g></g>
        </g></g>
      </g>
    </svg>
  )
}
