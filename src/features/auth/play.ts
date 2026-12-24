type Spring = { x: number; v: number }
type Flight = { t: number; time: number; from: [number, number]; push: [number, number]; high: number; spin: number }

/** Where the mascot sits on the folder, in the folder's own units. */
const SEAT = [74, -133] as const
/** One arm as control point and hand; the other arm is its mirror. */
const ARMS = { rest: [-62, -42, -47, -19], hide: [-72, -10, -13, -41], up: [-64, -58, -60, -88] } as const
const limit = (n: number, max: number) => Math.max(-max, Math.min(max, n))
const spring = (s: Spring, goal: number, k: number, damp: number, dt: number) => { s.v += ((goal - s.x) * k - s.v * damp) * dt; s.x += s.v * dt }

/** Makes the drawing playable: the mascot can be pulled off the folder, thrown and poked, the folder can be pressed, and the eyes follow the pointer. */
export function play(svg: SVGSVGElement, still: boolean) {
  const part = <T extends SVGElement = SVGGElement>(name: string) => svg.querySelector<T>(`[data-k="${name}"]`)!
  const root = part('folder'), folder = part('press'), sheet = part('sheet'), mascot = part('mascot'), eyes = part('eyes')
  const legs = [part('leg-0'), part('leg-1')], arms = [part('arm-0'), part('arm-1')], hands = arms.map(() => [...ARMS.rest] as number[])
  const at = { x: 0, y: 0 }, goal = { x: 0, y: 0 }, grab = { x: 0, y: 0 }, down = { x: 0, y: 0 }, speed = { x: 0, y: 0 }, look = { x: 0, y: 0 }
  const lean: Spring = { x: 0, v: 0 }, squash: Spring = { x: 0, v: 0 }, swing: Spring = { x: 0, v: 0 }, press: Spring = { x: 0, v: 0 }, paper: Spring = { x: 0, v: 0 }
  let pointer: { x: number; y: number } | undefined
  let holding: number | undefined, dragged = false, flight: Flight | undefined, hiding = false
  let pokes = 0, waveUntil = 0, happyUntil = 0, frame = 0, last = performance.now()

  const local = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(root.getScreenCTM()!.inverse())
  const jump = (high: number, spin = 0, time = .56) => { flight = { t: 0, time, from: [at.x, at.y], push: [0, 0], high, spin } }

  const draw = (now: number, dt: number) => {
    const before = { x: at.x, y: at.y }
    let spin = 0
    if (holding !== undefined && dragged) {
      const follow = still ? 1 : 1 - Math.exp(-dt * 20)
      at.x += (goal.x - at.x) * follow; at.y += (goal.y - at.y) * follow
    } else if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.time)
      const { t, from, push, high } = flight, u = 1 - t
      // A curve that leaves in the direction of the throw and comes down on the folder from above.
      at.x = u ** 3 * from[0] + 3 * u * u * t * (from[0] + push[0])
      at.y = u ** 3 * from[1] + 3 * u * u * t * (from[1] + push[1] - high) - 3 * u * t * t * high
      spin = flight.spin * t * t * (3 - 2 * t)
      if (t === 1) { flight = undefined; squash.v -= 5; press.v -= 1.5; swing.v += 260 }
    }
    if (dt) {
      const blend = 1 - Math.exp(-dt * 14)
      speed.x += ((at.x - before.x) / dt - speed.x) * blend; speed.y += ((at.y - before.y) / dt - speed.y) * blend
    }
    const loose = (holding !== undefined && dragged) || !!flight, waving = now < waveUntil
    if (pointer) {
      const p = local(pointer.x, pointer.y), dx = p.x - SEAT[0] - at.x, dy = p.y - SEAT[1] - at.y + 68, far = Math.hypot(dx, dy) + 90, ease = still ? 1 : 1 - Math.exp(-dt * 12)
      look.x += (dx / far * 9 - look.x) * ease; look.y += (dy / far * 7 - look.y) * ease
    }
    if (!still) {
      spring(lean, loose ? limit(speed.x * .035, 28) : look.x * .4, 170, 13, dt)
      spring(squash, loose ? limit(Math.abs(speed.y) * .00012, .1) : holding !== undefined ? -.14 : 0, 320, 14, dt)
      spring(swing, loose ? limit(-speed.x * .07, 55) : 0, 90, 6, dt)
      spring(press, 0, 320, 13, dt)
      spring(paper, 0, 150, 11, dt)
    }
    const seat = loose ? 0 : -SEAT[1] * -press.x
    mascot.setAttribute('transform', `translate(${SEAT[0] + at.x} ${SEAT[1] + at.y + seat}) scale(1.6) rotate(${lean.x + spin} 0 -56) translate(0 -20) scale(${1 - squash.x * .7} ${1 + squash.x}) translate(0 20)`)
    folder.setAttribute('transform', `scale(${1 - press.x * .5} ${1 + press.x})`)
    sheet.setAttribute('transform', `translate(0 ${paper.x}) rotate(${paper.x * .07})`)
    eyes.setAttribute('transform', `translate(${look.x} ${look.y}) translate(0 -42) scale(${loose ? 1.18 : 1}) translate(0 42)`)
    mascot.classList.toggle('shut', hiding || now < happyUntil)
    legs.forEach((leg, i) => {
      const idle = still ? 0 : Math.sin(now / (loose ? 70 : 620) + i * 2.4) * (loose ? 14 : 7)
      leg.setAttribute('transform', `rotate(${swing.x + idle} ${i ? 14 : -14} -24)`)
    })
    arms.forEach((arm, i) => {
      const pose = loose || (waving && i) ? ARMS.up : hiding ? ARMS.hide : ARMS.rest
      const flap = still || pose !== ARMS.up ? 0 : Math.sin(now / (waving ? 85 : 60) + i) * (waving ? 13 : 8)
      const hand = hands[i]!
      pose.forEach((n, j) => { hand[j]! += (n + (j === 2 ? flap : 0) - hand[j]!) * (still ? 1 : 1 - Math.exp(-dt * 16)) })
      const side = i ? -1 : 1
      arm.setAttribute('d', `M${-39 * side}-46Q${hand[0]! * side} ${hand[1]} ${hand[2]! * side} ${hand[3]}`)
    })
  }
  const step = (now: number) => {
    const dt = Math.min(1 / 30, Math.max(0, now - last) / 1000)
    last = now
    draw(now, dt)
    frame = requestAnimationFrame(step)
  }
  // Without motion the drawing only changes when something happens.
  const once = () => { if (still) draw(performance.now(), 0) }

  const move = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY }
    if (e.pointerId === holding) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { dragged = true; mascot.classList.add('held') }
      const box = svg.getBoundingClientRect()
      const p = local(Math.max(box.left + 30, Math.min(box.right - 30, e.clientX)), Math.max(box.top + 30, Math.min(box.bottom - 30, e.clientY)))
      goal.x = p.x - grab.x; goal.y = p.y - grab.y
    }
    once()
  }
  const take = (e: PointerEvent) => {
    if (e.button || holding !== undefined) return
    pointer = { x: e.clientX, y: e.clientY }
    if (mascot.contains(e.target as Node)) {
      const p = local(e.clientX, e.clientY)
      holding = e.pointerId; dragged = false; flight = undefined; waveUntil = 0
      down.x = e.clientX; down.y = e.clientY; grab.x = p.x - at.x; grab.y = p.y - at.y; goal.x = at.x; goal.y = at.y
      mascot.setPointerCapture(e.pointerId)
    } else if (folder.contains(e.target as Node) && !still) {
      press.v -= 2.6; paper.v -= 1500
      if (!flight) jump(52, 0, .5)
    }
    once()
  }
  const release = (e: PointerEvent) => {
    if (e.pointerId !== holding) return
    holding = undefined
    mascot.classList.remove('held')
    if (still) { at.x = at.y = 0; once(); return }
    // Caught in the air by a short press: it still has to get back.
    if (dragged || Math.hypot(at.x, at.y) > 4) {
      flight = { t: 0, time: .5 + Math.min(.4, Math.hypot(at.x, at.y) / 900), from: [at.x, at.y], push: [limit(speed.x * .16, 170), limit(speed.y * .16, 130)], high: 70, spin: Math.abs(speed.x) > 700 ? 360 * Math.sign(speed.x) : 0 }
      return
    }
    const trick = pokes++ % 3
    if (trick === 2) waveUntil = performance.now() + 1700
    else { happyUntil = performance.now() + 750; jump(trick ? 78 : 66, trick ? 360 : 0, trick ? .72 : .56) }
  }
  svg.addEventListener('pointerdown', take)
  addEventListener('pointermove', move)
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  if (still) once(); else frame = requestAnimationFrame(step)
  return {
    hide(on: boolean) { hiding = on; once() },
    stop() {
      cancelAnimationFrame(frame)
      svg.removeEventListener('pointerdown', take)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', release)
      removeEventListener('pointercancel', release)
    },
  }
}
