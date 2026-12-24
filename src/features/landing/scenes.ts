/** Draws the scroll story at one moment. `t` runs from 0 to 100 over the whole story; every position follows from it, so scrolling back plays it backwards. */

const clamp = (n: number) => Math.min(1, Math.max(0, n))
/** How far `t` is between two moments, 0 to 1. */
const at = (t: number, from: number, to: number) => clamp((t - from) / (to - from))
const ease = (n: number) => n * n * (3 - 2 * n)
const mix = (a: number, b: number, n: number) => a + (b - a) * n
/** Goes a little past 1 before it settles. */
const pop = (n: number) => (n <= 0 ? 0 : n >= 1 ? 1 : 1 + 2.7 * (n - 1) ** 3 + 1.7 * (n - 1) ** 2)
const hop = (n: number) => Math.sin(Math.PI * clamp(n))

/** When the background, drawn by sky.ts, starts to change to the next chapter. */
const CHAPTERS = [22, 49, 76]
const SHOWN = [[-9, -8, 20, 23], [26, 29, 47, 50], [53, 56, 74, 77], [80, 83, 101, 102]] as const
/** Where the loose pieces start: centre and turn. */
const LOOSE = [[165, 90, -8], [455, 105, 9], [120, 235, 6], [330, 205, -5], [466, 268, 4]] as const
/** The poster's date lines, and the calendar rows they become. */
const ROWS = [[222, 84], [246, 150], [270, 216]] as const
const FILES = [[-88, -8], [0, 1], [88, 8]] as const
export const CONFETTI = 18
/** The stairs at the end, one step per year: middle, top edge, width, and the size of the folder on it. */
export const STEPS = [{ x: 78, y: 512, width: 172, size: .5 }, { x: 256, y: 456, width: 172, size: .52 }, { x: 478, y: 392, width: 260, size: .82 }] as const
export const SPARKS = [[352, 196, 1.1], [606, 150, .8], [340, 92, .6], [612, 290, 1]] as const

export function drawStory(root: HTMLElement) {
  const parts = new Map([...root.querySelectorAll<HTMLElement | SVGElement>('[data-k]')].map((el) => [el.dataset.k!, el]))
  const get = (key: string) => parts.get(key)!
  const put = (key: string, x: number, y: number, scale = 1, turn = 0, shown = 1) => {
    const el = get(key)
    el.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(2)}) scale(${Math.max(.001, scale).toFixed(4)})`)
    el.style.opacity = String(shown)
  }
  const show = (key: string, shown: number) => { get(key).style.opacity = String(shown) }
  const text = (key: string, value: string) => { const el = get(key); if (el.textContent !== value) el.textContent = value }

  return (t: number) => {
    root.dataset.act = String(CHAPTERS.filter((from) => t > from + 1.500).length + 1)
    SHOWN.forEach(([a, b, c, d], i) => {
      const come = ease(at(t, a, b)), go = ease(at(t, c, d))
      const el = get(`copy-${i}`)
      el.style.opacity = String(come * (1 - go))
      el.style.translate = `0 ${mix(34, 0, come) - go * 34}px`
    })

    const left = t < 40 ? 30 : t < 56 ? mix(30, 27, at(t, 40, 48)) : mix(27, 0, at(t, 56, 78))
    const whole = Math.ceil(left), turn = ease(at(whole - left, .82, 1))
    const day = turn > .5 ? whole - 1 : whole
    get('rail').style.setProperty('--p', String(1 - left / 30))
    text('day', day ? `H-${day}` : 'Hari H')
    // The work is due 18 days before the final.
    text('stage', day === 30 ? 'mulai' : day > 18 ? 'menuju kumpul karya' : day === 18 ? 'kumpul karya' : day ? 'menuju final' : 'final')

    // The drop on the folder, each piece going in, and the opening at the end all press it a little.
    const catches = [5.5, 13, 14.8, 16.6, 18.4, 20.2, 47, 48.5]
    const press = catches.reduce((sum, moment) => sum + hop(at(t, moment, moment + 2)), 0) * .045
    const away = ease(at(t, 90, 97))
    const open = ease(at(t, 82, 85)) * (1 - ease(at(t, 89, 92)))
    // While the files come together the folder has the whole picture to itself, so it grows.
    const grow = mix(ease(at(t, 53, 58)), .4, ease(at(t, 75, 80)))
    put('main', mix(300 - 50 * grow, STEPS[2].x, away), mix(560, STEPS[2].y - 6, away), mix(1 + .42 * grow, STEPS[2].size, away))
    get('back').setAttribute('transform', `scale(${1 + press * .5} ${1 - press})`)
    get('front').setAttribute('transform', `scale(${1 + press * .5 + open * .05} ${1 - press - open * .2})`)

    // 1. Loose pieces go in.
    LOOSE.forEach(([x, y, turn], i) => {
      const go = at(t, 10.200 + i * 1.800, 13.800 + i * 1.800), n = go * go
      const drift = Math.sin(t * .55 + i * 1.9) * 9 * (1 - go)
      put(`loose-${i}`, mix(x, 300, ease(go)) - 300, mix(y, 480, n) - hop(go) * 50 + drift - 560, mix(1, .32, n), mix(turn + drift * .4, 0, go), go < 1 ? 1 : 0)
    })

    // 2. The poster is read, its dates become the schedule, and the schedule is saved.
    const poster = ease(at(t, 27, 31)), stored = at(t, 44.500, 48)
    put('poster', mix(150, 300, ease(stored)) - 300, mix(mix(-190, 165, poster), 480, stored ** 2) - 560, mix(1, .36, stored), mix(-14, -4, poster) * (1 - stored), stored < 1 && poster > 0 ? 1 : 0)
    const scan = at(t, 31.500, 36.500)
    get('scan').setAttribute('transform', `translate(0 ${mix(-150, 150, ease(scan))})`)
    show('scan', scan > 0 && scan < 1 ? 1 : 0)
    ROWS.forEach(([from, to], i) => {
      const come = at(t, 34 + i * 1.300, 37.500 + i * 1.300), go = at(t, 45 + i * .5, 48 + i * .5)
      put(`row-${i}`, mix(mix(140, 455, ease(come)), 300, ease(go)) - 300, mix(mix(from, to, ease(come)), 480, go ** 2) - hop(come) * 26 - hop(go) * 30 - 560, mix(mix(.5, 1, pop(come)), .4, go), 0, come > 0 && go < 1 ? clamp(come * 4) : 0)
      show(`line-${i}`, come > 0 ? .5 : 1)
    })
    const ask = pop(at(t, 40, 42)), yes = at(t, 43, 43.800)
    put('save', 155, -278, ask * (1 - hop(yes) * .08), 0, ask > 0 ? 1 - at(t, 45, 46.500) : 0)
    show('saved', yes > .5 ? 1 : 0); show('unsaved', yes > .5 ? 0 : 1)

    // 3. The days go by while the files come together.
    FILES.forEach(([x, lean], i) => {
      const out = pop(at(t, 57 + i * 4, 60.500 + i * 4)), back = ease(at(t, 75, 79)), up = out * (1 - back)
      put(`file-${i}`, x * up, mix(-90, -236, up), .92, lean * up, out > 0 && back < 1 ? 1 : 0)
      const tick = `tick-${i}`
      get(tick).setAttribute('transform', `translate(0 -80) scale(${Math.max(.001, pop(at(t, 61.500 + i * 4, 63 + i * 4)))})`)
    })
    const done = t < 56 ? 2 : Math.min(7, 2 + Math.floor(at(t, 58, 73) * 5 + .001))
    text('done', t < 82 ? `${done} dari 7 tugas` : 'Final 14 Februari')
    const work = ease(at(t, 53, 56))
    get('ring').setAttribute('stroke-dasharray', `${mix(2 / 7, 1, at(t, 58, 73)).toFixed(3)} 2`)
    show('work', work)
    // The name makes room for the line below it.
    get('name').setAttribute('transform', `translate(0 ${(-25 * work).toFixed(1)})`)

    // 4. The certificate comes out, and the folder joins the others on the shelf.
    const rise = pop(at(t, 83, 87))
    put('award', 0, mix(mix(-80, -350, rise), -262, away), mix(.5, 1, clamp(rise)), mix(0, -3, rise) * (1 - away), t > 82.500 ? 1 : 0)
    for (let i = 0; i < CONFETTI; i++) {
      const n = at(t, 84.500 + (i % 3) * .4, 91), way = (i / (CONFETTI - 1) - .5) * 2
      put(`bit-${i}`, way * 270 * (1 - (1 - n) ** 2), -240 - (150 + (i * 53) % 110) * n * 2.400 + 470 * n * n, 1, i * 40 + n * 420, n > 0 && n < 1 ? Math.min(1, (1 - n) * 4) : 0)
    }
    // The steps come up from left to right, each with its folder.
    STEPS.forEach(({ x, y, size }, i) => {
      const n = at(t, 89.500 + i * 1.500, 95 + i * 1.500), sink = (1 - ease(n)) * 120
      put(`step-${i}`, x, y + sink, 1, 0, clamp(n * 1.500))
      if (i < 2) put(`past-${i}`, x, y - 6 + sink, size, 0, clamp(n * 1.500))
    })
    put('halo', STEPS[2].x, 230, 1, 0, away)
    SPARKS.forEach(([x, y, size], i) => { const n = pop(at(t, 95.500 + i * .8, 97.500 + i * .8)); put(`spark-${i}`, x, y, size * n, (1 - n) * 90, n > 0 ? 1 : 0) })

    // The mascot drops in on the folder, hops down beside it, and ends on top of the certificate.
    const fall = at(t, 1.500, 5.500), down = at(t, 7, 10), climb = at(t, 91.500, 97)
    const cheer = at(t, 83, 90)
    const bounce = Math.abs(Math.sin(cheer * Math.PI * 3)) * (cheer < 1 ? 46 : 0)
    const steps = [47, 48.5, 61.5, 65.5, 69.500].reduce((sum, moment) => sum + hop(at(t, moment, moment + 1.600)), 0) * 16
    const x = mix(mix(48, 212, ease(down)), 0, ease(climb))
    const y = mix(mix(mix(-590, -222, fall ** 2), 0, down ** 2), -349, ease(climb)) - hop(down) * 60 - hop(climb) * 90 - bounce - steps
    put('mascot', x, y, mix(1, 1.080, climb), hop(down) * 10 - hop(climb) * 12, clamp(fall * 4))
    const air = Math.max(fall < 1 ? 1 : 0, hop(down), hop(climb), bounce / 46, steps / 16)
    const reading = ease(at(t, 30, 33)) * (1 - ease(at(t, 42, 45)))
    const lift = Math.max(air, ease(at(t, 96, 98)), 0)
    const [a, b] = [mix(0, 1, Math.max(lift, reading * .75)), lift]
    get('arms').setAttribute('d', `M-36-50Q-52-48-56 ${mix(-26, -84, a).toFixed(1)}M36-50Q52-48 56 ${mix(-26, -84, b).toFixed(1)}`)
    show('ground', (1 - air) * (1 - climb))
    get('legs').setAttribute('d', `M-13-24V${(-4 - air * 5).toFixed(1)}q0 3-9 3M13-24V${(-4 - air * 9).toFixed(1)}q0 3 9 3`)
    // It looks at whatever is moving.
    get('eyes').setAttribute('transform', `translate(${mix(mix(-4, -5, reading), 0, climb)} ${mix(-3, 0, climb)})`)
  }
}
