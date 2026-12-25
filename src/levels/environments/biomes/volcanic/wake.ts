import * as THREE from 'three'
import { mergePainted, painted } from '../../shared/paintedParts'

/**
 * The slope wakes as level 5 climbs it (#2420): a crack races up the rock beside the rails from the station's tube to the
 * hole in the volcano's flank, its light on the ground, the cone and the dead dragon the car climbs through (`dragon.ts`).
 */

/** The crack's front, world x from the volcano's axis (`wake` in `magmaGlsl.ts`); `Features` ticks it. */
export const WAKE = { value: 0 }

/** `WAKE` at level second `t`: just ahead of the car as it leaves the tube, up the plain ahead of it, at the hole by 13 s. */
export const wakeFront = (t: number) => 2000 * (1 - Math.exp(-0.19 * (t - 1))) - 2700

export const ROCK = '#0c0a0c'

/** Six leaning spikes, the tallest (55 high at scale 1) in the middle, each lower and further out than the last, and two boulders at their feet. */
export function shardGroup(): THREE.BufferGeometry {
  const spikes = Array.from({ length: 6 }, (_, i) => {
    const h = 55 - i * 8
    const a = i * 2.4
    const x = Math.cos(a) * a
    const z = Math.sin(a) * a
    return painted(new THREE.ConeGeometry(7 - i * 0.6, h, 5, 1, true), ROCK, [x, h / 2, z], [z * 0.035 + 0.1, a, -x * 0.035])
  })
  return mergePainted([...spikes, ...[7, 4].map((r) => painted(new THREE.DodecahedronGeometry(r), ROCK, [r * 2, 6, r * 4 - 28]))])
}
