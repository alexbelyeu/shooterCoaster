import * as THREE from 'three'
import type { Tower } from './cityLayout'

/**
 * The towers' shadows at sunrise (#2769): a map from above of how high the shade stands over each spot, baked once from
 * the towers, so the street and the walls each find their sunlight with one texture read. The sun has to be low and nearly
 * along +x, as `SUNRISE.sunDirection` is. The map's rows are sheared to run along the light, which leaves each shadow a
 * walk down its own row.
 */

/** Texels a side. */
const SIZE = 1024
/** How far out from a wall its sunlight is read: 1.5 texels at least, or the wall reads its own tower's shade. */
export const WALL_CLEAR = 14
/** How much of a tower's height casts: at its whole height, blocks this close would leave the sun only the roofs. */
export const CAST = 0.6
/** World units past the outermost tower. */
const MARGIN = 200

export interface SunShade {
  /** Shade height, 0–255 of `top`, a row per line of light. */
  data: Uint8Array
  /** Half the map's side, world units. */
  span: number
  /** The tallest shade. */
  top: number
  /** How far the light runs across z for each unit along x. */
  slope: number
}

type Footprint = Pick<Tower, 'x' | 'z' | 'w' | 'd' | 'h'>

export function bakeSunShade(towers: readonly Footprint[], [sunX, sunY, sunZ]: readonly [number, number, number]): SunShade {
  const slope = sunZ / sunX
  let span = 0
  let top = 1
  for (const t of towers) {
    span = Math.max(span, Math.abs(t.x) + t.w / 2, Math.abs(t.z - slope * t.x) + t.d / 2)
    top = Math.max(top, t.h * CAST)
  }
  span += MARGIN
  const texel = (2 * span) / SIZE
  const at = (v: number) => Math.min(SIZE - 1, Math.max(0, Math.round((v + span) / texel - 0.5)))
  const heights = new Float32Array(SIZE * SIZE)
  for (const t of towers) {
    for (let i = at(t.x - t.w / 2); i <= at(t.x + t.w / 2); i++) {
      const across = t.z - slope * ((i + 0.5) * texel - span)
      for (let row = at(across - t.d / 2); row <= at(across + t.d / 2); row++) heights[row * SIZE + i] = Math.max(heights[row * SIZE + i], t.h * CAST)
    }
  }
  const drop = (sunY / sunX) * texel
  const data = new Uint8Array(SIZE * SIZE)
  for (let row = 0; row < SIZE; row++) {
    let shade = 0
    for (let i = SIZE - 1; i >= 0; i--) {
      shade = Math.max(heights[row * SIZE + i], shade - drop)
      data[row * SIZE + i] = Math.round((shade / top) * 255)
    }
  }
  return { data, span, top, slope }
}

/** How high the shade stands at (x, z), as `sunlit` reads it, to the nearest texel. */
export function shadeAt({ data, span, top, slope }: SunShade, x: number, z: number): number {
  const texel = (2 * span) / SIZE
  const at = (v: number) => Math.min(SIZE - 1, Math.max(0, Math.floor((v + span) / texel)))
  return (data[at(z - slope * x) * SIZE + at(x)] / 255) * top
}

/** The shade the city's materials read, set by the city that casts it (`Decorations.tsx`); `uShadeFrame`: the map's span, top, slope and ground. */
export const SUN_SHADE = {
  uShade: { value: null as THREE.Texture | null },
  uShadeFrame: { value: new THREE.Vector4(1, 1, 0, 0) },
}

/** Puts the shade in `SUN_SHADE`. Caller disposes the texture. */
export function setSunShade({ data, span, top, slope }: SunShade, ground: number): THREE.DataTexture {
  const map = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  SUN_SHADE.uShade.value = map
  SUN_SHADE.uShadeFrame.value.set(span, top, slope, ground)
  return map
}

/** `sunlit(p, n)`: 1 in the sun, 0 in a tower's shade, at p on a surface facing n; read clear of the wall p is on. */
export const sunlitGlsl = /* glsl */ `
uniform sampler2D uShade;
uniform vec4 uShadeFrame;
float sunlit(vec3 p, vec3 n) {
  vec2 q = p.xz + n.xz * ${WALL_CLEAR.toFixed(1)};
  float shade = texture2D(uShade, vec2(q.x, q.y - uShadeFrame.z * q.x) / (2.0 * uShadeFrame.x) + 0.5).r * uShadeFrame.y;
  return smoothstep(-10.0, 0.0, p.y - uShadeFrame.w - shade);
}
`
