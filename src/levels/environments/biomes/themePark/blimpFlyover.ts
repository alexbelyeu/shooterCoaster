/**
 * Level 1's foreshadowing (#1463): the Golden Blimp's distant pass, whose anchor line snags the runaway wheel's top and
 * parts at the snap, and its low pass over the second lift on the way in to the fight (#2466). Timed on ride distance like the roll; the per-frame pose is `blimpFlyover.hot.ts`.
 */
import { Vector3 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import type { HeightFunction } from '@/utils/terrainNoise'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { RUNAWAY, RUNAWAY_WHEEL, STAND_HUB } from './runawayWheel'

export const FLYOVER = {
  /** Level seconds: it comes on and goes while out of the rider's view (`blimpFlyover.test.ts`). */
  appearSeconds: 20,
  catchSeconds: RUNAWAY.snapSeconds - 0.7,
  snapSeconds: RUNAWAY.snapSeconds,
  goneSeconds: 39.9,
  /** Radians from +x toward +z, the way the wheel then rolls; with the speed, it crosses the view at 22–26 s and 34–36 s. */
  heading: (290 * Math.PI) / 180,
  speed: 280,
  /** How far the line's end trails behind its hook and hangs below it. */
  trail: 120,
  drop: 220,
  /** Once parted: seconds to whip back, and the share of the line left hanging. */
  recoilSeconds: 0.6,
  stub: 0.45,
  /** The way in to the fight (#2466): from here it crosses low over the second lift ahead of the car, right to left, its hook over `over` at `overSeconds`; the boss comes back from the left. */
  returnSeconds: 36.2,
  overSeconds: 38.2,
  over: { x: 100, y: 165, z: 520 },
} as const

/** Under the gondola's keel, in the blimp's frame (nose along +x). */
export const FLYOVER_HOOK = { x: BLIMP_LAYOUT.hullX, y: BLIMP_LAYOUT.gondolaY - 40 } as const

export interface Flyover {
  profile: Float64Array
  dirX: number
  dirZ: number
  snag: Vector3
}

export interface FlyoverPose {
  visible: boolean
  yaw: number
  /** The blimp's own origin. */
  at: Vector3
  /** The line's two ends: on the blimp, and loose or caught on the wheel's top. */
  hook: Vector3
  end: Vector3
}

export const newFlyoverPose = (): FlyoverPose => ({ visible: false, yaw: 0, at: new Vector3(), hook: new Vector3(), end: new Vector3() })

export function blimpFlyover(table: ArcTable, speeds: RideSpeeds, groundFn: HeightFunction): Flyover {
  return {
    profile: rideProfile(table, speeds, FLYOVER.goneSeconds),
    dirX: Math.cos(FLYOVER.heading),
    dirZ: Math.sin(FLYOVER.heading),
    snag: new Vector3(
      RUNAWAY_WHEEL.x,
      groundFn(RUNAWAY_WHEEL.x, RUNAWAY_WHEEL.z) + STAND_HUB + RUNAWAY_WHEEL.radius,
      RUNAWAY_WHEEL.z,
    ),
  }
}
