import { useEffect, useId, useRef, useState, type FocusEvent } from 'react'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { Mark } from '../../components/Mark'
import { Back, Defs, Front } from '../landing/props'
import { drawSky } from '../landing/sky'
import { play } from './play'
import { useSession } from './use-session'
import './auth.css'

/** Moments of the landing story: the purple chapter is complete at 48, the light one at 57. */
const PURPLE = 48, LIGHT = 57

/** Behind both pages, so the background changes over between them instead of starting again. */
function Scene({ joining, hiding }: { joining: boolean; hiding: boolean }) {
  const id = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  const sky = useRef<ReturnType<typeof drawSky>>(null)
  const drawing = useRef<SVGSVGElement>(null)
  const game = useRef<ReturnType<typeof play>>(null)
  const now = useRef(joining ? PURPLE : 21)
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    sky.current = drawSky(canvas.current!, still)
    game.current = play(drawing.current!, still)
    return () => { sky.current?.stop(); game.current?.stop() }
  }, [])
  useEffect(() => game.current?.hide(hiding), [hiding])
  useEffect(() => {
    const goal = joining ? LIGHT : PURPLE
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sky.current?.to(now.current = goal); return }
    let frame = 0, last = performance.now()
    const step = (time: number) => {
      // Slow while bars rise, fast through the part where nothing changes.
      const move = Math.max(0, time - last) / 1000 * (now.current > 30 && now.current < PURPLE ? 30 : 6.5)
      last = time
      now.current = now.current < goal ? Math.min(goal, now.current + move) : Math.max(goal, now.current - move)
      sky.current?.to(now.current)
      if (now.current !== goal) frame = requestAnimationFrame(step)
    }
    step(last)
    return () => cancelAnimationFrame(frame)
  }, [joining])
  return (
    <div className="auth-scene" aria-hidden="true">
      <canvas ref={canvas} />
      <svg ref={drawing} viewBox="0 0 600 600">
        <Defs id={id} />
        <clipPath id={`${id}m`}><rect width="96" height="96" rx="27" /></clipPath>
        <g data-k="folder" transform="translate(300 474) scale(1.35)">
          <g data-k="press" className="auth-folder">
            <Back id={id} tone="violet" />
            <rect data-k="sheet" x="-122" y="-178" width="240" height="120" rx="9" fill={`url(#${id}paper)`} />
            <Front id={id} tone="violet" />
            <text x="-126" y="-30" fontSize="34" fill="#fff" className="auth-title">Kantinku</text>
          </g>
          <g data-k="mascot" className="auth-mascot">
            <path data-k="leg-0" className="limb" d="M-14-24V6h-8" /><path data-k="leg-1" className="limb" d="M14-24V6h8" />
            <g className="auth-body">
              <g transform="translate(-39 -98) scale(.8125)" clipPath={`url(#${id}m)`}>
                <path fill="#f7e6a9" d="M0 0h96v70H0z" />
                <path fill="#9883ee" transform="translate(0 -6)" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V66H0z" />
                <path fill="currentColor" transform="translate(0 -14)" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V112H0z" />
              </g>
              <g data-k="eyes"><g className="auth-eyes"><ellipse cx="-12" cy="-42" rx="5.8" ry="8.2" /><ellipse cx="12" cy="-42" rx="5.8" ry="8.2" /></g><path className="auth-shut" d="M-18-41q6 6 12 0M6-41q6 6 12 0" /></g>
              <path data-k="arm-0" className="limb" /><path data-k="arm-1" className="limb" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}

/** The frame of the login and registration pages. The mascot does not look while a password is typed. */
export function AuthLayout() {
  const session = useSession()
  const { state, pathname } = useLocation()
  const [params] = useSearchParams()
  const joining = pathname === '/register'
  const [hiding, setHiding] = useState(false)
  // Someone who was signed in all along is not a new account.
  const [visitor, setVisitor] = useState(false)
  if (session === null && !visitor) setVisitor(true)
  if (session) {
    // Set by the price buttons, and empty in the confirmation email of an account that still has to choose.
    const plan = params.get('plan')
    const choose = plan === null ? joining && visitor : plan !== 'free'
    return <Navigate to={choose ? `/start${plan ? `?plan=${encodeURIComponent(plan)}` : ''}` : (state as { from?: string } | null)?.from ?? '/dashboard'} replace />
  }

  const focused = (e: FocusEvent<HTMLElement>) => setHiding(e.type === 'focus' && e.target instanceof HTMLInputElement && e.target.type === 'password')
  return (
    <main className={`auth ${joining ? 'joining' : ''}`}>
      <div className="auth-side" onFocus={focused} onBlur={focused}>
        <a className="auth-brand" href="/"><Mark />invoult.</a>
        <Outlet />
      </div>
      <Scene joining={joining} hiding={hiding} />
    </main>
  )
}
