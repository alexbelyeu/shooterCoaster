import * as THREE from 'three'
import { clamp01, smoothstep } from '@/utils/ease'
import { valueNoise } from '@/utils/valueNoise.hot'

/** By night the ash over the plain catches the lake's light from below, so the Magma Titan stands black against it (#3244). */
export const ASH_GLOW = { x: -1200, y: 0, z: 0, radius: 6000 } as const

/** Level seconds: a dull glow as the lake fills, then full as the Titan rises out of it, a new picture for his fight. */
const COMES = { from: 30, to: 33, dull: 0.4, blazeFrom: 39.8, blazeTo: 41.4 } as const

export function ashGlowLevel(t: number): number {
  const dull = smoothstep(clamp01((t - COMES.from) / (COMES.to - COMES.from)))
  const blaze = smoothstep(clamp01((t - COMES.blazeFrom) / (COMES.blazeTo - COMES.blazeFrom)))
  return COMES.dull * dull + (1 - COMES.dull) * blaze
}

/** In radii: from under the hills to over the top of an upright phone's view. */
const BAND = { foot: -0.1, top: 1.1, columns: 72, rows: 14 } as const
const GLOW = new THREE.Color('#ff4a18')
/** Under the Titan's own cracks. */
const STRENGTH = 0.5
/** Billows across the band's radius. */
const BILLOW = 0.28

/** How lit the ash is at `up` radii over the lake, `x`, `z` on the unit circle: brightest low down, broken into billows. */
export function ashLight(x: number, z: number, up: number): number {
  const billow = smoothstep(valueNoise(x + 3 * up, z - 2 * up, BILLOW, 5))
  return smoothstep((BAND.top - up) / (BAND.top - 0.1)) * (0.25 + 0.75 * billow)
}

/** A ring of radius 1 seen from inside, black at its top edge, for `ADDITIVE` blending with vertex colours. */
export function ashBand(): THREE.BufferGeometry {
  const height = BAND.top - BAND.foot
  const band = new THREE.CylinderGeometry(1, 1, height, BAND.columns, BAND.rows, true).translate(0, BAND.foot + height / 2, 0).scale(-1, 1, 1)
  band.deleteAttribute('uv').deleteAttribute('normal')
  const { position } = band.attributes
  const light = new Float32Array(position.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    c.copy(GLOW).multiplyScalar(STRENGTH * ashLight(position.getX(i), position.getZ(i), position.getY(i))).toArray(light, i * 3)
  }
  return band.setAttribute('color', new THREE.BufferAttribute(light, 3))
}
