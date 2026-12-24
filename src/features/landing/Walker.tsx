import { useEffect, useId, useRef, useState } from 'react'
import { stroll } from './stroll'

const SAYS = [
  'Halo! Aku asisten AI di Invoult.',
  'Kirim poster lomba, nanti aku buatkan drafnya.',
  'Tanya aku, lomba mana yang paling dekat?',
  'Aku baru menyimpan setelah kamu setuju.',
]

/** The assistant lives on the top edge of the dashboard: it walks, sits, takes notes and looks down. It can be pressed, or picked up and dropped. */
export function Walker({ onPress }: { onPress: (el: Element) => void }) {
  const clip = useId()
  const track = useRef<HTMLDivElement>(null)
  const motion = useRef<ReturnType<typeof stroll>>(null)
  const [said, setSaid] = useState(0)
  const [talking, setTalking] = useState(false)
  useEffect(() => {
    motion.current = stroll(track.current!)
    return () => motion.current?.stop()
  }, [])
  useEffect(() => {
    if (!talking) return
    const timer = setTimeout(() => setTalking(false), 3600)
    return () => clearTimeout(timer)
  }, [talking, said])

  return (
    <div className="lp-walk" ref={track}>
      <div className="lp-walker" data-part="walker">
        <button type="button" data-part="button" aria-label="Sapa asisten AI Invoult"
          onClick={(e) => { if (motion.current?.press()) { setSaid(said + 1); setTalking(true); onPress(e.currentTarget) } }}>
          <svg data-part="svg" viewBox="-60 -112 120 112" aria-hidden="true">
            <clipPath id={clip}><rect width="96" height="96" rx="27" /></clipPath>
            <ellipse data-part="shadow" className="lp-walker-shadow" cy="3" rx="42" ry="5" />
            <g data-part="whole">
              <path className="limb" data-part="leg-0" /><path className="limb" data-part="leg-1" />
              <g data-part="body">
                <g data-part="back"><path className="limb" data-part="arm-0" /><path className="limb" data-part="arm-1" /></g>
                <g transform="translate(-39 -98) scale(.8125)" clipPath={`url(#${clip})`}>
                  <path fill="#f7e6a9" d="M0 0h96v70H0z" />
                  <path fill="#9883ee" transform="translate(0 -6)" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V66H0z" />
                  <path fill="currentColor" transform="translate(0 -14)" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V112H0z" />
                </g>
                <g fill="var(--panel)"><ellipse data-part="eye-0" rx="5.8" ry="8.200" /><ellipse data-part="eye-1" rx="5.8" ry="8.200" /></g>
                <g data-part="pad">
                  <rect x="-17" y="-14" width="36" height="28" rx="4" fill="#f7e6a9" /><path d="M-17-10a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v2h-36z" fill="#9883ee" />
                  <path data-part="notes" fill="none" stroke="#5b4a1c" strokeWidth="2" strokeLinecap="round" />
                </g>
                <g data-part="front" />
                <g data-part="pen"><path d="M-1 6 11-5" stroke="#ef8d72" strokeWidth="4.500" strokeLinecap="round" /><path d="M-2.500 7.500-1 6" stroke="#2b2440" strokeWidth="3" strokeLinecap="round" /></g>
              </g>
            </g>
          </svg>
        </button>
        <p role="status">{talking && <span key={said}>{SAYS[(said - 1) % SAYS.length]}</span>}</p>
      </div>
    </div>
  )
}
