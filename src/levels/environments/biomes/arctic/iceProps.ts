import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { placedParts } from '../../shared/paintedParts'
import { scatterNearTrack, settleOnGround, trackExtent, type GroundedProp } from '../../shared/trackScatter'

type ScatterOptions = Pick<Parameters<typeof scatterNearTrack>[0], 'minDist' | 'maxDist' | 'maxSlope' | 'bias'> & Parameters<typeof settleOnGround>[2]

/** `count` props beside the track, settled on the ground: oversampled, as `settleOnGround` drops spots on broken ground. */
export function settleNearTrack({ groundFn, track }: Pick<BiomeDecorationsProps, 'groundFn' | 'track'>, opts: ScatterOptions): GroundedProp[] {
  const points = scatterNearTrack({ ...opts, count: opts.count * 3, track, heightFn: groundFn, maxRadius: trackExtent(track) * 1.5 })
  return settleOnGround(points, groundFn, opts)
}

/** Arctic ice props, heights baked in: instances only get a uniform scale + yaw. */

export interface Shard {
  height: number
  radius: number
  /** Lean (radians) away from the cluster centre, towards `dir`. */
  tilt: number
  dir: number
  offset: number
}

/** Pointed hex prisms from `bury` units below y = 0 (open there: it is always underground). */
export function createClusterGeometry(shards: Shard[], bury: number): THREE.BufferGeometry {
  return placedParts(shards.flatMap(({ height, radius, tilt, dir, offset }) => {
    const tip = radius * 1.6
    const shaft = height - tip + bury
    return [
      new THREE.CylinderGeometry(radius, radius, shaft, 6, 1, true, Math.PI / 2).translate(0, shaft / 2 - bury, 0),
      new THREE.ConeGeometry(radius, tip, 6, 1, true, Math.PI / 2).translate(0, height - tip / 2, 0),
    ].map((geo): Parameters<typeof placedParts>[0][number] => [geo, [Math.cos(dir) * offset, 0, Math.sin(dir) * offset], [0, -dir, -tilt]])
  }))
}

export const CRYSTAL_FOOTPRINT = 10

/** The tallest shard first. */
export const SPIRE_SHARDS: Shard[] = [
  { height: 60, radius: 6, tilt: 0.06, dir: 0.4, offset: 0 },
  { height: 38, radius: 4.5, tilt: 0.42, dir: 0.9, offset: 5 },
  { height: 30, radius: 4, tilt: 0.5, dir: 2.6, offset: 5 },
  { height: 26, radius: 3.5, tilt: 0.38, dir: 4.1, offset: 5.5 },
  { height: 20, radius: 3, tilt: 0.62, dir: 5.3, offset: 6 },
]

/** The tallest shard first. */
export const SPLAY_SHARDS: Shard[] = [
  { height: 24, radius: 3.6, tilt: 0.15, dir: 0, offset: 0 },
  { height: 20, radius: 3.2, tilt: 0.55, dir: 0.5, offset: 4 },
  { height: 17, radius: 3, tilt: 0.7, dir: 1.6, offset: 4.5 },
  { height: 22, radius: 3.4, tilt: 0.45, dir: 2.8, offset: 4 },
  { height: 15, radius: 2.6, tilt: 0.75, dir: 3.9, offset: 5 },
  { height: 18, radius: 3, tilt: 0.6, dir: 5.1, offset: 4.5 },
]

export const DRIFT_HALF_LENGTH = 2.6
export const DRIFT_HEIGHT = 0.45

/** Low half-ellipsoid, long along x, crest sheared downwind (+x) like a wind-swept drift. */
export function createDriftGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) * DRIFT_HEIGHT
    pos.setXYZ(i, pos.getX(i) * DRIFT_HALF_LENGTH + y * 1.1, y - 0.12, pos.getZ(i) * 1.1)
  }
  geo.computeVertexNormals()
  return geo
}
