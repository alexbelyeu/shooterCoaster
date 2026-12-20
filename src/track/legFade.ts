import type * as THREE from 'three'
import type { TowerHaze } from '@/levels/environments/shared/types'

/** Fades a non-instanced `material` into the fog colour and a screen-door dissolve (opaque, so no sorting) from `haze.y + haze.fade` down to `haze.y`; returns it. */
export function withLegFade<T extends THREE.Material>(material: T, haze: TowerHaze): T {
  const prevCompile = material.onBeforeCompile
  const prevKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vScLegY;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvScLegY = (modelMatrix * vec4(transformed, 1.0)).y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vScLegY;')
      .replace('#include <dithering_fragment>', /* glsl */ `#include <dithering_fragment>
{
  float scHaze = 1.0 - smoothstep(${haze.y.toFixed(1)}, ${(haze.y + haze.fade).toFixed(1)}, vScLegY);
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialFogColor(1.0, vAerial), scHaze);
#endif
  // Interleaved gradient noise: a fixed threshold per pixel, so the dissolve doesn't crawl
  if (scHaze * scHaze > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
}`)
  }
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sc-leg-fade`
  return material
}
