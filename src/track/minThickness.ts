import * as THREE from 'three'
import type { TowerHaze } from '@/levels/environments/shared/types'
import {
  type PixelFloor,
  PIXEL_FLOOR_FADE_END,
  PIXEL_FLOOR_FADE_START,
  TRACK_FOG_REACH,
} from './trackDimensions'

/**
 * Vertex patch mirroring `minThicknessPush` (`trackDimensions.ts`). Geometry carries `aThick` = (unit
 * cross-section direction, real radius); zeros leave a vertex alone. Instances must be unscaled.
 */

/** Drawing-buffer height in pixels; the one value `TrackMesh` updates, on resize or a dpr change. */
export const trackViewportHeight = { value: 720 }

const PARS = /* glsl */ `
attribute vec4 aThick;
uniform vec2 uPixelFloor;
uniform float uViewportHeight;
`

const PUSH = /* glsl */ `
{
  vec4 scView = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  scView = instanceMatrix * scView;
#endif
  scView = modelViewMatrix * scView;
  float scDepth = max(-scView.z, 0.0);
  float scPixels = mix(uPixelFloor.x, uPixelFloor.y, smoothstep(${PIXEL_FLOOR_FADE_START.toFixed(1)}, ${PIXEL_FLOOR_FADE_END.toFixed(1)}, scDepth));
  float scMinRadius = 2.0 * scDepth * scPixels / (projectionMatrix[1][1] * uViewportHeight);
  transformed += aThick.xyz * max(scMinRadius - aThick.w, 0.0);
}
`

/** Adds the thickness floor to `material` (keeps any earlier `onBeforeCompile`); returns the same material. */
export function withMinThickness<T extends THREE.Material>(material: T, floor: PixelFloor): T {
  const prevCompile = material.onBeforeCompile
  const prevKey = material.customProgramCacheKey
  const uPixelFloor = { value: new THREE.Vector2(floor.near, floor.far) }
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer)
    shader.uniforms.uPixelFloor = uPixelFloor
    shader.uniforms.uViewportHeight = trackViewportHeight
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${PUSH}`)
  }
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sc-min-thickness`
  return material
}

/** The scene's linear fog ending at `TRACK_FOG_REACH` of its span, in the sky's aerial tint (`aerialFog.ts`, installed by `GameCanvas`); exponential fog is left as three draws it. */
const TRACK_FOG = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, mix( fogNear, fogFar, ${TRACK_FOG_REACH.toFixed(3)} ), vFogDepth );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, aerialFogColor( fogFactor, vAerial ), fogFactor );
#endif
`

/** Fogs `material` sooner than the scene (`TRACK_FOG_REACH`); returns the same material. */
export function withTrackHaze<T extends THREE.Material>(material: T): T {
  const prevCompile = material.onBeforeCompile
  const prevKey = material.customProgramCacheKey
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', TRACK_FOG)
  }
  material.customProgramCacheKey = () => `${prevKey.call(material)}|sc-track-haze`
  return material
}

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
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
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
