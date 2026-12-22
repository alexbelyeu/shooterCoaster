import { VOLCANO_SITE } from '../../volcanoGeometry'
import { gradientNoiseGlsl } from '../../shared/noiseGlsl'

/**
 * The volcano's rock lit by its lava (#2325): `plates(p, w)` gives plates about 1 across at `p`, `x` the lava in their seams and
 * `y` the light they catch; `w` is a pixel's width in `p`, taken outside any branch, so far seams fade rather than sparkle.
 */
export const magmaGlsl = `${gradientNoiseGlsl}
const vec3 MAGMA=vec3(1.,.13,.015);
vec3 fromSite(vec3 w){return w-vec3(${VOLCANO_SITE.x}.,0.,${VOLCANO_SITE.z}.);}
vec2 plates(vec2 p,float w){vec2 v=voronoi(p+.4*vec2(gnoise(p*1.7),gnoise(p*1.7+9.)));float e=v.y-v.x;return mix(vec2((1.-smoothstep(.01,.07+w,e)+.3*exp(-6.*e))*smoothstep(0.,.4,gnoise(p*.35)),.35+e),vec2(.08,.7),smoothstep(.2,.7,w));}
`
