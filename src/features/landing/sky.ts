import { compile } from './glow'

/** The background of the scroll story: the ribbed glass of the hero, lit differently in each chapter. A new chapter rises rib by rib, first
 *  behind the folder and then outwards, and the light travels across while the days go by. `S` is the moment of the story, 0 to 100. */
const FRAGMENT = `precision highp float;
uniform vec2 R,O;uniform float D,T,S;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float ease(float n){n=clamp(n,0.,1.);return n*n*(3.-2.*n);}
float spot(vec2 q,vec2 at,vec2 size){vec2 d=(q-at)/size;return exp(-dot(d,d));}
vec3 night(vec2 q,vec2 sun,float sway){
  vec3 c=mix(vec3(.15,.09,.42),vec3(.27,.17,.69),smoothstep(0.,1.,q.y));
  c=mix(c,vec3(.53,.38,1.),.8*spot(q,sun,vec2(.34,.44)));
  return mix(c,vec3(1.,.66,.62),.72*spot(q,vec2(O.x+sway,1.12),vec2(.42,.24)));
}
vec3 day(vec2 q,vec2 sun,float sway){
  vec3 c=mix(vec3(.965,.95,1.),vec3(.78,.71,1.),smoothstep(.1,1.,q.y));
  c=mix(c,vec3(1.),.85*spot(q,sun,vec2(.3,.36)));
  return mix(c,vec3(1.,.8,.72),.8*spot(q,vec2(O.x-.2+sway,1.1),vec2(.4,.24)));
}
vec3 gold(vec2 q,vec2 sun,float sway){
  vec3 c=mix(vec3(1.,.945,.76),vec3(.985,.8,.36),smoothstep(0.,.95,q.y));
  c=mix(c,vec3(1.,.985,.91),.9*spot(q,sun,vec2(.32,.38)));
  c=mix(c,vec3(.98,.57,.42),.75*spot(q,vec2(O.x+sway,1.13),vec2(.5,.24)));
  return mix(c,vec3(.72,.6,1.),.6*spot(q,vec2(-.02,1.08),vec2(.3,.3)));
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D;
  float rib=R.x/(R.x<700.?11.:26.),n=floor(p.x/rib),f=fract(p.x/rib);
  // A rib works as a lens: it shows a wider strip of the light than its own width.
  vec2 q=vec2((p.x+(f-.5)*rib*2.4)/R.x,p.y/R.y);
  float sway=.05*sin(T*.22)+.03*sin(T*.37+2.);
  vec2 sun=vec2(O.x+sway+mix(-.16,.12,S/100.),.5+.03*sin(T*.3));
  // The first chapter lies on the colour of the page, with only a low light.
  vec4 c=vec4(mix(vec3(.6,.51,.98),vec3(.97,.76,.5),smoothstep(O.x-.1,O.x+.4,q.x+sway)),0.);
  c.a=.62*spot(q,vec2(O.x+sway,1.12),vec2(.5,.36));
  float far=abs((n+.5)*rib/R.x-O.x)/max(O.x,1.-O.x);
  // The top of a rib is round.
  float cap=rib*.5*(1.-sqrt(max(0.,1.-pow(2.*f-1.,2.))));
  for(int i=0;i<3;i++){
    float go=(S-22.-27.*float(i))/7.;
    if(go<=0.)continue;
    float own=far*.42+.05*hash(n+float(i)*31.);
    float front=R.y*(1.-1.22*ease((go-own)/.53))+cap;
    float lead=R.y*(1.-1.22*ease((go-own+.09)/.53))+cap;
    vec3 rim=i==0?vec3(.66,.53,1.):i==1?vec3(1.,.8,.74):vec3(1.,.7,.5);
    vec3 fill=i==0?night(q,sun,sway):i==1?day(q,sun,sway):gold(q,sun,sway);
    fill=mix(fill,mix(rim,vec3(1.),.35),.6*exp(-max(0.,p.y-front)/60.)*step(go,.999));
    c=mix(c,vec4(rim,1.),clamp((p.y-lead)*D,0.,1.)*step(.001,go-own+.09));
    c=mix(c,vec4(fill,1.),clamp((p.y-front)*D,0.,1.)*step(.001,go-own));
  }
  // The glass: a thin light on one edge of the rib and shade on the other, clearer towards the bottom.
  float low=smoothstep(.15,1.,q.y);
  // The shade takes on the colour below it, so yellow turns to amber and not to grey.
  c.rgb=mix(c.rgb,c.rgb*c.rgb,(.03+.13*low)*smoothstep(.2,1.,f));
  c.rgb=mix(c.rgb,vec3(1.),(.04+.2*low)*exp(-f*rib/3.));
  // A little grain keeps the long gradients free of bands.
  c.rgb+=(hash(dot(gl_FragCoord.xy,vec2(.173,.417)))-.5)*.014;
  gl_FragColor=vec4(clamp(c.rgb,0.,1.)*c.a,c.a);
}`

/** Returns null without WebGL; the stage then has plain colours. */
export function drawSky(canvas: HTMLCanvasElement, still: boolean) {
  const made = compile(canvas, FRAGMENT)
  if (!made) return null
  const { gl, at } = made
  const u = { R: at('R'), O: at('O'), D: at('D'), T: at('T'), S: at('S') }
  let moment = 0, frame = 0
  const draw = (now: number) => {
    gl.uniform1f(u.S, moment); gl.uniform1f(u.T, still ? 0 : now / 1000)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const loop = (now: number) => { draw(now); frame = requestAnimationFrame(loop) }
  const size = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas, d = Math.min(devicePixelRatio || 1, 1.5)
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.D, d); gl.uniform2f(u.O, parseFloat(getComputedStyle(canvas).getPropertyValue('--ox')) / 100, 0)
    draw(performance.now())
  })
  const seen = new IntersectionObserver(([entry]) => { cancelAnimationFrame(frame); if (entry!.isIntersecting && !still) frame = requestAnimationFrame(loop) })
  size.observe(canvas); seen.observe(canvas)
  return {
    to(t: number) { moment = t; if (still) draw(0) },
    stop() { cancelAnimationFrame(frame); size.disconnect(); seen.disconnect() },
  }
}
