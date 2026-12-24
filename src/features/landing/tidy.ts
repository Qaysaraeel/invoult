/** Moves the mascot of Closing.tsx: it walks to every folder on the ground, carries it over its head and stands it in the row on the right.
 *  A press on a standing folder throws it back on the ground. Units are those of the scene; the ground is y = 0 and up is negative. */
type Folder = { el: SVGGElement; x: number; y: number; r: number; slot: number; state: 'down' | 'up' | 'held' | 'flying'; from: number[]; to: number[]; t: number }
type Mode = 'rest' | 'fetch' | 'lift' | 'carry' | 'put' | 'cheer'

const SPEED = 330
const GRAVITY = 900
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const round = (n: number) => Math.round(n * 100) / 100
/** Half the height of a folder (100 by 74) turned by `r` degrees: how high its middle is when it touches the ground. */
const half = (r: number) => 50 * Math.abs(Math.sin(r * Math.PI / 180)) + 37 * Math.abs(Math.cos(r * Math.PI / 180))
const FALLEN = [-84, 176, 97, -171, 82]

export function tidy(svg: SVGSVGElement) {
  const part = (name: string) => svg.querySelector<SVGGElement>(`[data-part="${name}"]`)!
  const figure = part('figure'), body = part('body'), shadow = part('shadow'), row = part('row')
  const legs = [part('leg-0'), part('leg-1')], arms = [part('arm-0'), part('arm-1')], eyes = [part('eye-0'), part('eye-1')]
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const folders: Folder[] = [...row.children].map((el, slot) => ({ el: el as SVGGElement, x: 0, y: 0, r: 0, slot, state: 'up', from: [], to: [], t: 0 }))

  let width = 0, mode: Mode = 'rest', time = 0, clock = 0, frame = 0, last = 0, held: Folder | undefined
  let x = 0, v = 0, z = 0, vz = 0, phase = 0, yaw = 0, lean = 0, low = 0, squash = 0, vsquash = 0, lid = 1, blinkAt = 2, lookX = 0, lookY = 0
  const hands = [{ x: -50, y: -30 }, { x: 50, y: -30 }], feet = [{ x: -12, y: -3.5 }, { x: 12, y: -3.5 }]
  const mouse = { x: 0, y: 0, at: -1e9 }

  const place = (slot: number) => width - 66 - slot * 38
  /** Where folders can lie: left of the row. */
  const spot = (share: number) => 60 + share * Math.max(60, place(4) - 230)
  const go = (next: Mode) => { mode = next; time = 0 }
  const order = () => [...folders].sort((a, b) => a.slot - b.slot).forEach((f) => { if (f !== held) row.append(f.el) })
  const mess = () => {
    folders.forEach((f, i) => { f.state = 'down'; f.r = FALLEN[i]!; f.x = spot([.62, .1, .84, .36, .98][i]!); f.y = -half(f.r) })
    held = undefined; x = width - 150; v = 0; go('rest')
  }
  const measure = () => {
    const before = width
    // The scene keeps its scale and gets wider or narrower.
    width = svg.clientWidth / svg.clientHeight * 250
    svg.setAttribute('viewBox', `0 -242 ${round(width)} 250`)
    if (!before) { if (still) folders.forEach((f) => { f.x = place(f.slot); f.y = -37 }); else mess(); if (still) x = place(4) - 110; return }
    x *= width / before
    for (const f of folders) if (f.state === 'up') f.x = place(f.slot); else if (f.state === 'down') f.x *= width / before; else if (f.state === 'flying') f.to[0]! *= width / before
  }

  function step(dt: number) {
    time += dt; clock += dt
    const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt))
    const loose = folders.filter((f) => f.state === 'down')
    const next = held ?? loose.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]

    let target = x
    if (mode === 'rest' && time > .35 && next && z === 0) go('fetch')
    if (mode === 'fetch') {
      if (!next) go('rest')
      else {
        target = next.x
        if (Math.abs(target - x) < 6) { held = next; next.state = 'held'; go('lift') }
      }
    }
    if (mode === 'lift' && time > .62) go('carry')
    if (mode === 'carry' && held) {
      target = place(held.slot) - 84
      if (Math.abs(target - x) < 6) go('put')
    }
    if (mode === 'put' && held) target = place(held.slot) - 84
    if (mode === 'put' && held && time > .5) {
      held.state = 'up'; held.x = place(held.slot); held.y = -37; held.r = 0; held = undefined; order()
      go(folders.every((f) => f.state === 'up') ? 'cheer' : 'rest')
    }
    if (mode === 'cheer') { if (z === 0 && vz === 0 && time > .15 && time < 1.3) vz = 250; if (time > 2.4 || (loose.length && z === 0)) go('rest') }

    // It rests beside the row, not in front of it.
    if ((mode === 'rest' || mode === 'cheer') && !next && z === 0) target = place(4) - 112
    v = ease(v, clamp((target - x) * 4, -SPEED, SPEED), 8); x += v * dt
    if (z > 0 || vz > 0) { vz -= GRAVITY * dt; z += vz * dt; if (z <= 0) { vsquash += 4; z = 0; vz = 0 } }

    const pace = clamp(Math.abs(v) / 120, 0, 1), dir = v < 0 ? -1 : 1, reach = 9 + 11 * pace
    phase += Math.abs(v) * dt * .3 / reach
    const bend = mode === 'lift' && time < .3 ? .26 : 0
    vsquash += (-260 * (squash - bend) - 19 * vsquash) * dt; squash += vsquash * dt
    const idle = mode === 'rest' && !next && time > .6
    low = ease(low, idle && Math.abs(v) < 20 ? 20 : 0, 7)
    const sitting = low / 20
    yaw = ease(yaw, mode === 'put' ? .7 : pace > .1 ? dir * .85 : 0, 9)
    lean = ease(lean, pace * dir * 6, 8)

    // It looks at its folder. When everything is tidy it looks at the pointer.
    const box = svg.getBoundingClientRect(), unit = 250 / box.height
    const dx = next ? next.x - x : (mouse.x - box.x) * unit - x, dy = next ? next.y + 43 : (mouse.y - box.bottom) * unit + 51, far = Math.max(90, Math.hypot(dx, dy))
    const awake = next || performance.now() - mouse.at < 5000
    lookX = ease(lookX, awake ? dx / far * .3 : Math.sin(clock * .7) * .1, 9); lookY = ease(lookY, awake ? dy / far * 6 : 0, 9)
    if (clock > blinkAt + .13) blinkAt = clock + 2 + Math.random() * 3
    lid = ease(lid, clock > blinkAt ? .08 : 1, 38)

    const cos = Math.cos(yaw), sin = Math.sin(yaw), breath = Math.sin(clock * 2.2)
    const up = low - pace * 3 * Math.cos(phase * Math.PI * 4) - breath * .5
    const overhead = mode === 'carry' || (mode === 'lift' && time > .3) || (mode === 'put' && time < .12)

    for (const f of folders) {
      if (f.state === 'flying') {
        f.t = Math.min(1, f.t + dt / .85)
        const [x0, y0, r0] = f.from as [number, number, number], [x1, , r1] = f.to as [number, number, number]
        f.x = x0 + (x1 - x0) * f.t; f.r = r0 + (r1 - r0) * f.t
        f.y = y0 + (-half(r1) - y0) * f.t - 4 * 115 * f.t * (1 - f.t)
        if (f.t === 1) { f.state = 'down'; f.r = ((r1 + 180) % 360 + 360) % 360 - 180 }
      } else if (f === held && mode !== 'lift' && !overhead) {
        f.x = ease(f.x, place(f.slot), 13); f.y = ease(f.y, -37, 11); f.r = ease(f.r, 0, 13)
      } else if (f === held && overhead) {
        const quick = mode === 'carry' ? 40 : 14
        f.x = ease(f.x, x + lean * 2, quick); f.y = ease(f.y, -137 + up * 1.4, quick); f.r = ease(f.r, lean * .6, 12)
      }
      f.el.setAttribute('transform', `translate(${round(f.x)} ${round(f.y)}) rotate(${round(f.r)})`)
    }

    for (const n of [0, 1]) {
      const side = n ? 1 : -1, hand = hands[n]!, foot = feet[n]!, hipX = side * 13 * (.45 + .55 * cos)
      // Feet: planted for 60% of a step, then swung forward.
      const p = (phase + n / 2) % 1, stance = p < .6, s = (p - .6) / .4, swing = s * s * (3 - 2 * s)
      const w = clamp(pace * 2.5, 0, 1) * (z > 0 ? 0 : 1)
      const footX = hipX + dir * reach * (stance ? 1 - p / .3 : swing * 2 - 1) * w + sitting * side * 16
      const footY = -3.5 - (stance ? 0 : 12 * Math.sin(Math.PI * s)) * w - (z > 0 ? 6 : 0)
      foot.x = ease(foot.x, footX, w > .3 ? 60 : 13); foot.y = ease(foot.y, footY, w > .3 ? 60 : 13)
      const hipY = -21 + up
      legs[n]!.setAttribute('d', `M${round(hipX)} ${round(Math.min(hipY, -6))}Q${round((hipX + foot.x) / 2 + sin * 6 + side * 2)} ${round((hipY + foot.y) / 2)} ${round(foot.x)} ${round(foot.y)}l${round(sin * 7 + side * 6 * cos)} 0`)

      const armX = side * 37 * cos, armSwing = Math.sin(phase * Math.PI * 2 + n * Math.PI) * 15 * pace
      let handX = armX + side * 13 * cos + dir * armSwing, handY = -30 - Math.abs(armSwing) * .25 + breath
      if (overhead) { handX = side * 42; handY = -100 }
      else if (mode === 'lift') { handX = side * 40; handY = -14 }
      else if (mode === 'put') { handX = 54; handY = -44 + side * 9 }
      else if (z > 0) { handX = side * 54; handY = -80 }
      else if (n && idle && (clock % 5) < 1.7) { handX = 52 + Math.sin(clock * 11) * 9; handY = -84 }
      hand.x = ease(hand.x, handX, 15); hand.y = ease(hand.y, handY, 15)
      arms[n]!.setAttribute('d', `M${round(armX)} -52Q${round((armX + hand.x) / 2 + side * 7)} ${round((-52 + hand.y) / 2 + 7)} ${round(hand.x)} ${round(hand.y)}`)
      const at = yaw + lookX + side * .42
      eyes[n]!.setAttribute('transform', `translate(${round(30 * Math.sin(at))} ${round(-43 + lookY)}) scale(${round(Math.max(0, Math.cos(at)) * 1.08)} ${round(lid)})`)
    }
    figure.setAttribute('transform', `translate(${round(x)} ${round(-z)})`)
    body.setAttribute('transform', `translate(0 ${round(up)}) rotate(${round(lean)} 0 -20) translate(0 -20) scale(${round((1 + squash * .7) * (1 - .1 * Math.abs(sin)))} ${round(1 - squash)}) translate(0 20)`)
    shadow.setAttribute('transform', `translate(${round(x)} 0) scale(${round(1 - clamp(z / 160, 0, .6))} 1)`)
  }

  const tick = (now: number) => { step(Math.min(.04, (now - last) / 1000)); last = now; frame = requestAnimationFrame(tick) }
  measure()
  if (still) for (let i = 0; i < 60; i++) step(.03)
  else step(0)

  const off = new AbortController(), on = { signal: off.signal, passive: true }
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.at = performance.now() }, on)
  svg.addEventListener('click', (e) => {
    if (still) return
    if (figure.contains(e.target as Node)) { if (z === 0) vz = 250; return }
    const f = folders.find((one) => one.el.contains(e.target as Node))
    if (f?.state !== 'up') return
    f.state = 'flying'; f.t = 0; f.from = [f.x, f.y, 0]
    f.to = [spot(Math.random()), 0, -360 + FALLEN[Math.floor(Math.random() * 5)]!]
  }, on)
  const resize = new ResizeObserver(() => { measure(); step(0) })
  resize.observe(svg)
  // Every visit to this part of the page starts with a mess.
  const seen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame)
    if (still) return
    if (!entry!.isIntersecting) { mess(); return }
    last = performance.now(); frame = requestAnimationFrame(tick)
  })
  seen.observe(svg)
  return () => { cancelAnimationFrame(frame); off.abort(); resize.disconnect(); seen.disconnect() }
}
