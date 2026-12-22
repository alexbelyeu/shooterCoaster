import type * as THREE from 'three'
import type { TerrainGlow } from '../../shared/types'
import { createTerrainMaterial } from '../../shared/terrainMesh'
import { VOLCANO } from '../../volcanoGeometry'
import { magmaGlsl } from './magmaGlsl'
import { OVERFLOW } from './overflow'

/**
 * The Overflow's lake lighting the rock round it (#2098), in the lava's orange (linear): the ground within 30 units over the
 * full lake (`OVERFLOW.high`) burns brightest and the slopes up to 360 over it catch a softer underlight, on the faces turned
 * to the lake (level ground keeps 0.1 of it). So the hills and ridges round the lake read as lit walls, not black cut-outs,
 * and the plain stays dark rock. `uLakeLight`, written each frame by the Overflow, brings it up with the lake: 0 is none.
 */
export const LAKE_LIGHT = { value: 0 }

/** The rock plates of the volcano's floor, world units across. */
const PLATE = 70

/** The default flat-shaded terrain with its lava `glow`, the lake's light and the volcano's cracked, burning floor (#2325). Caller disposes. */
export function createCalderaTerrainMaterial(glow: TerrainGlow): THREE.MeshPhongMaterial {
  const material = createTerrainMaterial(glow)
  const terrainGlow = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    terrainGlow(shader, renderer)
    shader.uniforms.uLakeLight = LAKE_LIGHT
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGround=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uLakeLight;\nvarying vec3 vGround;\n${magmaGlsl}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float a=vGround.y-${OVERFLOW.high}.;totalEmissiveRadiance+=vec3(1.,.1,.01)*uLakeLight*mix(1.,.1,max(dot(normal,normalize(viewMatrix[1].xyz)),0.))*(.51-.35*smoothstep(0.,30.,a)-.16*smoothstep(0.,360.,a));
vec2 g=fromSite(vGround).xz;float w=length(fwidth(g))/${PLATE}.;if(length(g)<${VOLCANO.baseRadius}.)totalEmissiveRadiance+=MAGMA*dot(plates(g/${PLATE}.,w),vec2(1.4,.2));`,
      )
  }
  material.customProgramCacheKey = () => 'terrain-glow-lake-magma'
  return material
}
