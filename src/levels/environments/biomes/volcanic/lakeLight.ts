import type * as THREE from 'three'
import type { TerrainGlow } from '../../shared/types'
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

/** The default flat-shaded terrain with its lava `glow`, the lake's light and the volcano's cracked, burning floor (#2325); all of it lit by the crack up the climb (`WAKE`, #2420) on the faces turned to it; without `glow`, for the rock shards: the lake lights only the foot. Caller disposes. */
export function createCalderaTerrainMaterial(glow?: TerrainGlow): THREE.MeshPhongMaterial {
  const material = createTerrainMaterial(glow)
  const terrainGlow = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    terrainGlow(shader, renderer)
    shader.uniforms.uLakeLight = LAKE_LIGHT
    shader.uniforms.uWake = WAKE
    shader.uniforms.uFire = chainLight.lit
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvGround=(modelMatrix*q).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uLakeLight;\nvarying vec3 vGround;\n${magmaGlsl}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float a=vGround.y-${OVERFLOW.high}.,h=smoothstep(0.,360.,a);vec3 c=fromSite(vGround);vec2 g=c.xz/${PLATE}.,m=wake(c);float w=length(fwidth(g));vec2 q=plates(g,w);
float k=q.y*mix(mix(.35,1.5,smoothstep(0.,.3,fract(vGround.y/18.+gnoise(g*1.3)))*(.2+smoothstep(-.1,.1,gnoise(g*7.))*.8+gnoise(g*23.)*.6)),1.,smoothstep(.2,.7,w));diffuseColor.rgb*=mix(1.,k*1.5,min(uLakeLight,1.));
totalEmissiveRadiance+=vec3(1.,.1,.01)*uLakeLight*k*mix(1.,.1,max(dot(normal,normalize(viewMatrix[1].xyz)),0.))*(.51-${glow ? '.35*smoothstep(0.,30.,a)-.16*h' : '.51*smoothstep(0.,16.,a)'})
+MAGMA*(${glow ? '3.*m.x+' : ''}m.y*(.5-.5*sign(c.z)*inverseTransformDirection(normal,viewMatrix).z)*dot(q,vec2(1.8,.35))+dot(q,length(g)<${VOLCANO.baseRadius / PLATE}?vec2(1.4,.2):vec2(uLakeLight*(1.-h),0.)));
totalEmissiveRadiance=sulphur(totalEmissiveRadiance,q.x,vGround);`,
      )
  }
  material.customProgramCacheKey = () => `lake-magma-${!glow}`
  return material
}
