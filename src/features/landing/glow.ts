/** The background of the hero: round-topped bars of ribbed glass, purple on the left and yellow on the right, that step down from both sides
 *  towards the dashboard and leave the text free. They rise once when the page opens, then breathe a little, stand up near the pointer, and
 *  pass on a wave when something is pressed. Returns null without WebGL; the page then has a plain background. */
const FRAGMENT = `precision highp float;
uniform vec2 R,M,O;uniform float D,T,P,HEAD,G,DARK;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float ease(float n){n=clamp(n,0.,1.);return 1.-pow(1.-n,3.);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D;
  bool phone=R.x<700.;
  float rib=R.x/(phone?11.:26.),n=floor(p.x/rib),f=fract(p.x/rib),x=(n+.5)*rib;
  float side=abs(x/R.x-.5)*2.;
  // How far a bar stands above the edge of the dashboard. In the middle it stays hidden behind it.
  float climb=smoothstep(phone?.1:R.x<1000.?.58:.42,1.,side);
  float rise=climb*(phone?165.:min(HEAD-90.,400.))+(hash(n+3.)-.5)*56.*climb-34.;
  rise+=7.*sin(T*.5+n*1.7)*climb;
  vec2 m=(vec2(x,p.y)-M)/vec2(110.,320.);rise+=34.*exp(-dot(m,m))*climb;
  if(P>=0.)rise+=60.*climb*exp(-pow((abs(x-O.x)-P*900.)/90.,2.))*max(0.,1.-P*.75);
  // The top of a bar is round.
  float cap=rib*.5*(1.-sqrt(max(0.,1.-pow(2.*f-1.,2.))));
  float base=HEAD+(phone?74.:84.),go=G*1.5-(1.-side)*.35;
  float lead=mix(R.y+20.,base-rise,ease(go))+cap;
  float front=mix(R.y+20.,base-rise+(phone?70.:125.)+46.*hash(n+17.),ease(go-.14))+cap;
  // Each bar has one hue. They change over behind the dashboard.
  float t=smoothstep(.3,.7,x/R.x),deep=smoothstep(0.,1.,(p.y-front)/max(1.,R.y-front));
  vec3 rim=mix(mix(vec3(.74,.65,1.),vec3(1.,.86,.5),t),mix(vec3(.6,.47,1.),vec3(1.,.84,.48),t),DARK);
  vec3 fill=mix(mix(vec3(.56,.43,.97),vec3(.99,.79,.34),t),mix(vec3(.33,.22,.74),vec3(.85,.61,.2),t),DARK);
  vec3 low=mix(mix(vec3(.7,.55,1.),vec3(1.,.82,.45),t),mix(vec3(.5,.36,.98),vec3(.98,.78,.36),t),DARK);
  fill=mix(fill,low,deep);
  fill=mix(fill,mix(rim,vec3(1.),.25),.6*exp(-max(0.,p.y-front)/55.));
  float foot=1.-smoothstep(.84,1.,p.y/R.y);
  float back=clamp((p.y-lead)*D,0.,1.);
  vec3 c=mix(rim,fill,clamp((p.y-front)*D,0.,1.));
  // The glass: a thin light on one edge of the bar and shade in its own colour on the other.
  c=mix(c,c*c,.16*smoothstep(.2,1.,f));
  c=mix(c,vec3(1.),.24*exp(-f*rib/3.));
  // Above the bars the ribs stay just visible, fainter behind the text.
  float veil=(.05*exp(-f*rib/1.3)+.014*(1.-f))*mix(.4,1.,side);
  c=mix(mix(vec3(.72,.65,1.),vec3(1.,.88,.58),t),c,back);
  float a=mix(veil,1.,back)*foot;
  // A little grain keeps the long gradients free of bands.
  c+=(hash(dot(gl_FragCoord.xy,vec2(.173,.417)))-.5)*.014;
  gl_FragColor=vec4(clamp(c,0.,1.)*a,a);
}`

/** Prepares a canvas that is filled by one fragment shader. Null without WebGL. */
export function compile(canvas: HTMLCanvasElement, fragment: string) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'a'); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return { gl, at: (name: string) => gl.getUniformLocation(program, name) }
}

export function drawGlow(canvas: HTMLCanvasElement, band: HTMLElement) {
  const made = compile(canvas, FRAGMENT)
  if (!made) return null
  const { gl, at } = made
  const u = { R: at('R'), M: at('M'), O: at('O'), D: at('D'), T: at('T'), P: at('P'), HEAD: at('HEAD'), G: at('G'), DARK: at('DARK') }

  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const mouse = { x: -999, y: -999, toX: -999, toY: -999 }
  const start = performance.now()
  let pressedAt = -1, frame = 0, visible = true

  const draw = (now: number) => {
    const ripple = pressedAt < 0 ? -1 : (now - pressedAt) / 1200
    if (ripple > 1.35) pressedAt = -1
    mouse.x += (mouse.toX - mouse.x) * .09; mouse.y += (mouse.toY - mouse.y) * .09
    gl.uniform2f(u.M, mouse.x, mouse.y)
    gl.uniform1f(u.P, ripple); gl.uniform1f(u.T, still.matches ? 8 : now / 1000)
    gl.uniform1f(u.G, still.matches ? 1 : Math.min(1, Math.max(0, now - start) / 1700)); gl.uniform1f(u.DARK, Number(document.body.classList.contains('dark')))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const loop = (now: number) => { frame = 0; draw(now); play() }
  const play = () => { if (!frame && visible && !still.matches) frame = requestAnimationFrame(loop) }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas, d = Math.min(devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.D, d)
    gl.uniform1f(u.HEAD, band.getBoundingClientRect().top - canvas.getBoundingClientRect().top)
    draw(performance.now())
  }
  const move = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    mouse.toX = e.clientX - box.left; mouse.toY = e.clientY - box.top
    if (mouse.x < -900) { mouse.x = mouse.toX; mouse.y = mouse.toY }
  }
  const motion = () => { draw(performance.now()); play() }
  const seen = new IntersectionObserver(([entry]) => { visible = entry!.isIntersecting; play() })
  const size = new ResizeObserver(resize)
  addEventListener('pointermove', move, { passive: true }); still.addEventListener('change', motion)
  seen.observe(canvas); size.observe(canvas)

  return {
    /** Sends a wave through the bars, from the pressed element outwards. */
    press(from: Element) {
      if (still.matches) return
      const box = canvas.getBoundingClientRect(), item = from.getBoundingClientRect()
      gl.uniform2f(u.O, item.left + item.width / 2 - box.left, item.top + item.height / 2 - box.top)
      pressedAt = performance.now()
    },
    stop() {
      cancelAnimationFrame(frame); frame = -1
      removeEventListener('pointermove', move); still.removeEventListener('change', motion); seen.disconnect(); size.disconnect()
    },
  }
}
