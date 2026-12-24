/** Moves the mascot of Walker.tsx along the top edge of the dashboard. Everything is drawn from one pose per frame, and each part eases
 *  towards its place, so no movement starts or stops abruptly. A foot on the ground moves back exactly as fast as the body moves forward,
 *  which keeps it planted. Units are those of the SVG; (0, 0) is the point on the edge below the body and up is negative. */
type Act = 'sit' | 'write' | 'peek' | 'wave' | 'spin'
type Mode = 'walk' | 'rest' | 'react' | 'held' | Act

const ACTS: Act[] = ['write', 'peek', 'sit', 'spin', 'wave']
const SECONDS: Record<Act, number> = { write: 7, peek: 3.2, sit: 5, spin: 1.5, wave: 2.6 }
const SPEED = 46
const GRAVITY = 900
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const round = (n: number) => Math.round(n * 100) / 100

export function stroll(track: HTMLElement) {
  const part = <T extends Element = SVGElement>(name: string) => track.querySelector<T>(`[data-part="${name}"]`)!
  const walker = part<HTMLElement>('walker'), button = part<HTMLElement>('button'), svg = part<SVGSVGElement>('svg')
  const whole = part('whole'), body = part('body'), shadow = part('shadow'), pad = part('pad'), pen = part('pen'), notes = part('notes')
  const legs = [part('leg-0'), part('leg-1')], arms = [part('arm-0'), part('arm-1')], eyes = [part('eye-0'), part('eye-1')]
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches

  let width = 0, size = 1, scale = 1
  let mode: Mode = 'walk', time = 0, clock = 0, turn = 0, trick = 0, jumped = false
  let x = 0, v = 0, target = 0, z = 0, vz = 0, phase = 0
  let yaw = 0, spun = 0, lean = 0, flip = 0, low = 0, squash = 0, vsquash = 0, holding = 0, lid = 1, lookX = 0, lookY = 0, blinkAt = 2
  let hover = false, visible = true, frame = 0, last = 0
  const hands = [{ x: -50, y: -30 }, { x: 50, y: -30 }], feet = [{ x: -12, y: -3.5 }, { x: 12, y: -3.5 }]
  const mouse = { x: 0, y: 0, at: -1e9 }
  let grab: { x: number; y: number; dx: number; dz: number; moved: boolean } | undefined

  const measure = () => {
    const before = width
    width = track.clientWidth; size = walker.offsetWidth; scale = size / 120
    if (before) { x *= width / before; target *= width / before }
  }
  const go = (next: Mode) => { mode = next; time = 0; jumped = false }
  const wander = () => {
    const room = width - size, box = track.getBoundingClientRect()
    const near = mouse.x - box.x - size / 2
    // It is curious: a pointer over the dashboard is where it goes next.
    const curious = performance.now() - mouse.at < 4000 && Math.abs(mouse.y - box.y) < 260 && near > 0 && near < room && Math.abs(near - x) > 60
    target = curious ? near : clamp(x + (x > room / 2 ? -1 : 1) * room * (.25 + Math.random() * .4), 0, room)
    go('walk')
  }

  function step(dt: number) {
    time += dt; clock += dt
    const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt))
    const seated = mode === 'sit' || mode === 'write'
    const wait = hover && mode !== 'held' && mode !== 'react' && z === 0
    if (wait) time -= dt

    // Where it goes.
    if (mode === 'held' && grab) {
      const box = track.getBoundingClientRect()
      const before = x
      x = ease(x, clamp(mouse.x - grab.dx - box.x, 0, width - size), 16)
      z = ease(z, clamp((box.y - mouse.y - grab.dz) / scale, 0, 420), 16)
      v = ease(v, (x - before) / Math.max(dt, .001), 12); vz = 0
    } else {
      const left = target - x
      const wish = mode === 'walk' && !wait && z === 0 ? clamp(left * 1.8, -SPEED, SPEED) : 0
      v = ease(v, wish, z > 0 ? 1 : 5)
      x += v * dt
      if (x < 0 || x > width - size) { x = clamp(x, 0, width - size); v = 0 }
      if (z > 0 || vz > 0) {
        vz -= GRAVITY * dt; z += vz * dt
        if (z <= 0) { vsquash += Math.min(7, -vz * .016); z = 0; vz = 0; flip = 0 }
      }
      if (mode === 'walk' && Math.abs(left) < 4 && z === 0) { v *= .5; go(ACTS[turn++ % ACTS.length]!) }
      else if (mode === 'rest' && time > .5 && z === 0) wander()
      else if (mode in SECONDS && time > SECONDS[mode as Act]) { if (mode === 'spin') { yaw += spun - Math.PI * 2; spun = 0 } go('rest') }
    }

    // A press: crouch, jump, and sometimes a somersault or a full turn on the way.
    if (mode === 'react') {
      if (!jumped && time > .13) { jumped = true; vz = trick === 1 ? 310 : 235 }
      if (trick === 1 && z > 0) flip = clamp((time - .13) / .66, 0, 1) * 360
      if (trick === 2) spun = Math.PI * 2 * (1 - (1 - clamp((time - .13) / .7, 0, 1)) ** 3)
      if (time > 3.6) { spun = 0; go('rest') }
    }
    if (mode === 'spin') spun = Math.PI * 2 * (1 - Math.cos(Math.PI * clamp(time / 1.25, 0, 1))) / 2

    const pace = clamp(Math.abs(v) / SPEED, 0, 1) * (mode === 'walk' || mode === 'rest' ? 1 : 0), dir = v < 0 ? -1 : 1
    const air = clamp(z / 14, 0, 1)
    const reach = 9 + 6 * pace
    phase += (Math.abs(v) / scale) * dt / (reach * 2 / .6) * (pace ? 1 : 0)

    // How it holds itself.
    const crouch = mode === 'react' && !jumped ? .2 : mode === 'peek' ? .07 : 0
    vsquash += (-260 * (squash - crouch) - 19 * vsquash) * dt; squash += vsquash * dt
    low = ease(low, seated && z === 0 ? 20 : 0, 7)
    const sitting = low / 20
    const facing = wait || mode === 'react' || mode === 'held' ? 0 : mode === 'write' ? .3 : pace > .08 ? dir * .85 : mode === 'peek' ? Math.sin(time * 1.9) * .55 : 0
    yaw = ease(yaw, facing, 7)
    lean = ease(lean, mode === 'held' ? clamp(v * .05, -28, 28) : pace * dir * 5 + (mode === 'peek' ? Math.sin(time * 1.9) * 5 : 0) + (seated ? Math.sin(clock * 1.2) * 1.5 : 0), 8)
    holding = ease(holding, mode === 'write' && sitting > .8 ? 1 : 0, 9)

    // Where it looks: at its notes, over the edge, or at the pointer.
    const eye = button.getBoundingClientRect(), dx = mouse.x - eye.x - size / 2, dy = mouse.y - eye.y - size / 2, far = Math.max(90, Math.hypot(dx, dy))
    const watching = performance.now() - mouse.at < 5000
    lookX = ease(lookX, mode === 'write' && !wait ? .06 : watching ? dx / far * .3 : Math.sin(clock * .7) * .1, 9)
    lookY = ease(lookY, mode === 'write' && !wait ? 6 : mode === 'peek' && !wait ? 7 : watching ? dy / far * 6 : 0, 9)
    if (clock > blinkAt + .13) blinkAt = clock + 2 + Math.random() * 3
    lid = ease(lid, clock > blinkAt ? .08 : 1, 38)

    const angle = yaw + spun, cos = Math.cos(angle), sin = Math.sin(angle)
    const breath = Math.sin(clock * 2.2)
    const lift = pace * -2.4 * Math.cos(phase * Math.PI * 4) - breath * .5
    const up = low + lift

    for (const n of [0, 1]) {
      const side = n ? 1 : -1, hand = hands[n]!, foot = feet[n]!, hipX = side * 13 * (.45 + .55 * cos)
      // Feet: planted for 60% of a step, then swung forward.
      const p = (phase + n / 2) % 1, stance = p < .6
      const s = (p - .6) / .4, swing = s * s * (3 - 2 * s)
      const walkX = dir * reach * (stance ? 1 - p / .3 : swing * 2 - 1), walkY = stance ? 0 : -10 * Math.sin(Math.PI * s)
      const w = clamp(pace * 2.5, 0, 1) * (1 - air)
      const swingLeg = Math.sin(clock * 2.6 + n * 1.7)
      const footX = hipX + walkX * w + sitting * (swingLeg * 5) + air * (side * 3 - v * .04)
      const footY = -3.5 + walkY * w + sitting * (27 + Math.cos(clock * 2.6 + n * 1.7) * 2) + (mode === 'held' ? 5 : -air * 7)
      foot.x = ease(foot.x, footX, w > .3 ? 60 : 13); foot.y = ease(foot.y, footY, w > .3 ? 60 : 13)
      const hipY = -21 + up, kneeX = (hipX + foot.x) / 2 + (sin * 6 + side * 2 * cos) * (1 - sitting * .6), kneeY = (hipY + foot.y) / 2
      legs[n]!.setAttribute('d', `M${round(hipX)} ${round(hipY)}Q${round(kneeX)} ${round(kneeY)} ${round(foot.x)} ${round(foot.y)}l${round(sin * 7 + side * 6 * cos)} 0`)

      // Hands, in the space of the body.
      const armX = side * 37 * cos, armSwing = Math.sin(phase * Math.PI * 2 + n * Math.PI) * 13 * pace
      let handX = armX + side * 13 * cos + dir * armSwing, handY = -30 + Math.abs(armSwing) * -.25 + breath
      if (seated) { handX = side * 48; handY = -23 }
      if (mode === 'write' && holding > .3) {
        const line = time * 1.1
        handX = n ? 4 + (line % 1) * 17 : -14; handY = n ? -27 + Math.floor(line) % 3 * 5.5 + Math.sin(time * 26) * 1.6 : -14
      }
      if (mode === 'peek' && n === (sin > 0 ? 1 : 0)) { handX = side * 27; handY = -63 }
      if (n && (wait || mode === 'wave' || (mode === 'react' && z === 0 && jumped))) { handX = 52 + Math.sin(clock * 11) * 9; handY = -84 + Math.abs(Math.sin(clock * 11)) * 3 }
      if (mode === 'held') { handX = side * 50 - v * .04; handY = -84 + Math.sin(clock * 9 + n * 2) * 5 }
      else if (z > 0) { handX = side * 54; handY = -76 }
      hand.x = ease(hand.x, handX, 14); hand.y = ease(hand.y, handY, 14)
      const elbowX = (armX + hand.x) / 2 + side * 7 * Math.sign(cos || 1), elbowY = (-52 + hand.y) / 2 + 7
      arms[n]!.setAttribute('d', `M${round(armX)} -52Q${round(elbowX)} ${round(elbowY)} ${round(hand.x)} ${round(hand.y)}`)
      // The arm on the far side goes behind the body.
      const behind = -side * sin < -.12 && hand.y > -58 && !holding
      if (behind !== (arms[n]!.parentElement!.dataset.part === 'back')) part(behind ? 'back' : 'front').append(arms[n]!)

      const at = angle + lookX + side * .42, open = Math.cos(at)
      eyes[n]!.setAttribute('transform', `translate(${round(30 * Math.sin(at))} ${round(-43 + lookY)}) scale(${round(Math.max(0, open) * 1.08)} ${round(lid)})`)
    }

    const wide = (1 + squash * .7) * (1 - .1 * Math.abs(sin))
    walker.style.transform = `translate3d(${round(x)}px,0,0)`
    walker.style.setProperty('--at', `${round(clamp(x / Math.max(1, width - size), 0, 1))}`)
    whole.setAttribute('transform', `translate(0 ${round(-z)}) rotate(${round(flip)} 0 -55)`)
    body.setAttribute('transform', `translate(0 ${round(up)}) rotate(${round(lean)} 0 -20) translate(0 -20) scale(${round(wide)} ${round(1 - squash)}) translate(0 20)`)
    pad.setAttribute('transform', `translate(3 ${round(-14 + (1 - holding) * 14)}) rotate(-7) scale(${round(holding)})`)
    pen.setAttribute('transform', `translate(${round(hands[1]!.x)} ${round(hands[1]!.y)}) scale(${round(holding)})`)
    if (mode === 'write') notes.setAttribute('d', [0, 1, 2].map((n) => `M-3 ${n * 5.5 - 3}h${round(clamp(time * 1.1 - n, 0, 1) * 16)}`).join(''))
    shadow.setAttribute('transform', `scale(${round(1 - clamp(z / 160, 0, .6))} 1)`)
    shadow.setAttribute('opacity', `${round(1 - clamp(z / 130, 0, .85))}`)
  }

  const tick = (now: number) => { step(Math.min(.04, (now - last) / 1000)); last = now; frame = requestAnimationFrame(tick) }
  const run = () => { cancelAnimationFrame(frame); if (visible && !still) { last = performance.now(); frame = requestAnimationFrame(tick) } }

  measure()
  x = (width - size) * .72; target = (width - size) * .6
  // Without motion it sits on the edge.
  if (still) { mode = 'sit'; const settle = () => { for (let i = 0; i < 80; i++) step(.03); time = 0 }; settle() }

  const off = new AbortController(), on = { signal: off.signal, passive: true }
  addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.at = performance.now()
    if (grab && !still && !grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6) { grab.moved = true; flip = 0; spun = 0; go('held') }
  }, on)
  const drop = () => { if (grab?.moved) go('rest'); else grab = undefined }
  button.addEventListener('pointerdown', (e) => {
    const box = track.getBoundingClientRect()
    mouse.x = e.clientX; mouse.y = e.clientY
    grab = { x: e.clientX, y: e.clientY, dx: e.clientX - box.x - x, dz: box.y - e.clientY - z * scale, moved: false }
    button.setPointerCapture(e.pointerId)
  }, on)
  button.addEventListener('pointerup', drop, on)
  button.addEventListener('pointercancel', drop, on)
  button.addEventListener('pointerenter', (e) => { hover = e.pointerType === 'mouse' }, on)
  button.addEventListener('pointerleave', () => { hover = false }, on)
  button.addEventListener('focus', () => { hover = button.matches(':focus-visible') }, on)
  button.addEventListener('blur', () => { hover = false }, on)
  const resize = new ResizeObserver(() => { measure(); if (still) step(0) })
  resize.observe(track)
  const seen = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; run() })
  seen.observe(svg)

  return {
    /** Starts the next trick. False when the press was the end of a drag. */
    press() {
      const dragged = grab?.moved
      grab = undefined
      if (dragged) return false
      if (!still) { trick = (trick + 1) % 3; spun = 0; flip = 0; go('react') }
      return true
    },
    stop() { cancelAnimationFrame(frame); off.abort(); resize.disconnect(); seen.disconnect() },
  }
}
