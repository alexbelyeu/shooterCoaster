import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { YawPlacement } from '../../shared/yawScaleMatrix'
import { mergePainted, painted } from '../../shared/paintedParts'
import { VOLCANO_SITE } from '../../volcanoGeometry'

/**
 * The slope wakes as level 5 climbs it (#2420): a crack races up the rock beside the rails from the station's tube to the
 * hole in the volcano's flank, its light on the ground, the cone and the fangs of rock the car climbs between.
 */

/** The crack's front, world x from the volcano's axis (`wake` in `magmaGlsl.ts`); `Features` ticks it. */
export const WAKE = { value: 0 }

/** `WAKE` at level second `t`: just ahead of the car as it leaves the tube, up the plain ahead of it, at the hole by 13 s. */
export const wakeFront = (t: number) => 2000 * (1 - Math.exp(-0.19 * (t - 1))) - 2700

const ROCK = '#0c0a0c'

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

/** Shard groups either side of the climb by turns, one every second and a half, each as tall as the track is there and leaning in over it. */
export function fangs(groundFn: HeightFunction): Required<YawPlacement>[] {
  return Array.from({ length: 8 }, (_, i) => {
    const x = i * 150 - 60
    const side = i % 2 ? 1 : -1
    const rails = Math.max(40, x * 0.376 - 22)
    const scale = (rails + 45 - groundFn(x, VOLCANO_SITE.z + side * 45)) / 50
    const z = VOLCANO_SITE.z + side * (18 + 6 * scale)
    return { x, y: groundFn(x, z) - 5 * scale, z, yaw: i % 2 ? Math.PI : 0, scale }
  })
}
