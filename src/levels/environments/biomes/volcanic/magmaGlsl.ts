import type { ChainLight } from '../../shared/chainLight.hot'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { gradientNoiseGlsl } from '../../shared/noiseGlsl'

/** A long chain sets blue sulphur fire in the rock's seams: in patches over the plain at first, up the whole cone at 100. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 0.25, 0.5, 0.75, 1] }

/**
 * The volcano's rock lit by its lava (#2325): `plates(p, w)` gives plates about 1 across at `p`, `x` the lava in their seams and
 * `y` the light they catch; `w` is a pixel's width in `p`, taken outside any branch, so far seams fade rather than sparkle.
 * `wake(c)` is the crack up the climb (#2420) at `c` from the volcano's axis: `x` the lava in it, `y` its light on the rock.
 * `sulphur(e, seam, w)` is the rock's glow `e` with the chain's fire in its lava `seam` at `w` in the world, the rest dimmer.
 */
export const magmaGlsl = `${gradientNoiseGlsl}
uniform float uWake,uFire;
const vec3 MAGMA=vec3(1.,.13,.015);
vec3 fromSite(vec3 w){return w-vec3(${VOLCANO_SITE.x}.,0.,${VOLCANO_SITE.z}.);}
vec2 wake(vec3 c){float d=abs(c.z-26.-30.*gnoise(c.xx/70.)),f=uWake-c.x;return smoothstep(0.,40.,f)*smoothstep(-2800.,-2600.,c.x)*(1.+exp(-f/90.))*vec2(smoothstep(5.,1.,d),exp(-d/max(c.x*.16+510.,60.)));}
vec2 plates(vec2 p,float w){vec2 v=voronoi(p+.4*vec2(gnoise(p*1.7),gnoise(p*1.7+9.)));float e=v.y-v.x;return mix(vec2((1.-smoothstep(.01,.07+w,e)+.3*exp(-6.*e))*smoothstep(0.,.4,gnoise(p*.35)),.35+e),vec2(.08,.7),smoothstep(.2,.7,w));}
vec3 sulphur(vec3 e,float seam,vec3 w){return e*(1.-.4*uFire)+vec3(.05,.35,1.8)*seam*smoothstep(0.,.25,uFire*1.3+.15-w.y/${VOLCANO.height}.-.5-gnoise(w.xz/250.));}
`
