import type * as THREE from 'three'
import type { TerrainGlow } from '../../shared/types'
import { patchShader } from '../../shared/patchShader'
import { createTerrainMaterial } from '../../shared/terrainMesh'
import { VOLCANO } from '../../volcanoGeometry'
import { chainLight, magmaGlsl } from './magmaGlsl'
import { OVERFLOW } from './overflow'
import { WAKE } from './wake'

/**
 * The Overflow's lake lighting the rock round it (#2098), in the lava's orange (linear): the ground within 30 units over the
 * full lake (`OVERFLOW.high`) burns brightest and the slopes up to 360 over it catch a softer underlight, on the faces turned
 * to the lake (level ground keeps 0.1 of it), broken into cooled plates and ledges with lava in the seams low down (#2358). So
 * the hills and ridges round the lake read as lit rock walls, not black cut-outs, and the plain stays dark rock. `uLakeLight`,
 * written each frame by the Overflow, brings it up with the lake: 0 is none.
 */
export const LAKE_LIGHT = { value: 0 }

/** The ground's rock plates, world units across. */
const PLATE = 70

/**
 * A hillside never goes black beside the rails (#3206): from the lake's first rise, slopes (`s`) crack in every plate's seam (`v`),
 * not only in the patches `plates` leaves, and their plates and ledges catch light, most seen edge-on (`r`). It holds while the Titan drinks the lake's
 * light down to `LAKE_HEAT.black` of itself, and doesn't swell with his blaze. Level ground stays dark.
 */
const HILLSIDE = `float s=min(uLakeLight*20.,1.)*smoothstep(.98,.88,o.y),v=s*.36*smoothstep(.41+w,.36,q.y),r=v+s*k*(.06+.16*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.));
`

/** The default flat-shaded terrain with its lava `glow`, the lake's light and the volcano's cracked, burning floor (#2325), which lights the undersides of the rock in the cone (#2949); all of it lit by the crack up the climb (`WAKE`, #2420) on the faces turned to it; without `glow`, for the rock shards: the lake lights only the foot. Caller disposes. */
export function createCalderaTerrainMaterial(glow?: TerrainGlow): THREE.MeshPhongMaterial {
  return patchShader(createTerrainMaterial(glow), `lake-magma-${!glow}`, { uLakeLight: LAKE_LIGHT, uWake: WAKE, uFire: chainLight.lit }, {
    common: 'varying vec3 vGround;',
    worldpos_vertex: 'vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvGround=(modelMatrix*q).xyz;',
  }, {
    common: `uniform float uLakeLight;\nvarying vec3 vGround;\n${magmaGlsl}`,
    emissivemap_fragment: `float a=vGround.y-${OVERFLOW.high}.,h=smoothstep(0.,360.,a);vec3 c=fromSite(vGround),o=inverseTransformDirection(normal,viewMatrix);vec2 g=c.xz/${PLATE}.,m=wake(c);float w=length(fwidth(g));vec2 q=plates(g,w);
float k=q.y*mix(mix(.35,1.5,smoothstep(0.,.3,fract(vGround.y/18.+gnoise(g*1.3)))*(.2+smoothstep(-.1,.1,gnoise(g*7.))*.8+gnoise(g*23.)*.6)),1.,smoothstep(.2,.7,w));diffuseColor.rgb*=mix(1.,k*1.5,min(uLakeLight,1.));
${glow ? HILLSIDE : ''}totalEmissiveRadiance+=vec3(1.,.1,.01)*uLakeLight*k*mix(1.,.1,max(o.y,0.))*(.51-${glow ? '.35*smoothstep(0.,30.,a)-.16*h' : '.51*smoothstep(0.,16.,a)'})
+MAGMA*(${glow ? '3.*m.x+' : ''}m.y*(.5-.5*sign(c.z)*o.z)*dot(q,vec2(1.8,.35))+dot(q,length(g)<${VOLCANO.baseRadius / PLATE}?vec2(1.,max(-o.y,.05)*.7):vec2(uLakeLight*(1.-h),0.))${glow ? '+r' : ''});
totalEmissiveRadiance=sulphur(totalEmissiveRadiance,${glow ? 'max(q.x,v)' : 'q.x'},vGround);`,
  })
}
