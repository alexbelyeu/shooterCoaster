/**
 * Level 1's foreshadowing (#1463): the Golden Blimp's first pass, high and far off, ten seconds before its fight. The
 * anchor line trailing under its gondola snags the runaway wheel's top (`runawayWheel.ts`), holds as the axle gives at
 * the snap, and parts; the blimp carries on south-southeast, out of view before the boss arrives at 40 s. Scenery: no
 * boss events, nothing to shoot. Timed on ride distance like the roll, so it plays the same every run and a pause holds
 * it. The plan is here; the per-frame pose is `blimpFlyover.hot.ts`.
 */
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import type { HeightFunction } from '@/utils/terrainNoise'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { RUNAWAY, RUNAWAY_WHEEL, STAND_HUB } from './runawayWheel'

export const FLYOVER = {
  /**
   * Level seconds at the ride's own pace. It comes on while it is behind the rider (the car turns to face it at 21 s), its
   * line catches the wheel just before the snap, and it is gone once it has passed out of the view's left edge.
   */
  appearSeconds: 20,
  catchSeconds: RUNAWAY.snapSeconds - 0.7,
  /** The line holds until the wheel's axle gives, then parts. */
  snapSeconds: RUNAWAY.snapSeconds,
  goneSeconds: 38,
  /** Its heading in plan (radians from +x toward +z: south-southeast, the way the wheel then rolls) and speed, units a second. */
  heading: (290 * Math.PI) / 180,
  speed: 280,
  /** The line under the gondola: how far its end trails behind the hook and hangs below it. */
  trail: 120,
  drop: 220,
  /** Once it parts at the snap: seconds the line takes to whip back, and the share of it left hanging. */
  recoilSeconds: 0.6,
  stub: 0.45,
} as const

/** The line's hook under the gondola's keel, in the blimp's own frame (its nose along +x). */
export const FLYOVER_HOOK = { x: BLIMP_LAYOUT.hullX, y: BLIMP_LAYOUT.gondolaY - 40 } as const

export interface Flyover {
  /** The ride's distance a tenth of a second, to read level time back from the distance ridden. */
  profile: Float64Array
  /** Its heading in plan, a unit vector. */
  dirX: number
  dirZ: number
  /** The wheel's top on its stand, where the line snags. */
  snag: { x: number; y: number; z: number }
}

/** The pass for this ride's speeds (Day ride, Night Ride and the Daily share the plan; Boss Rush starts past it). */
export function blimpFlyover(table: ArcTable, speeds: RideSpeeds, groundFn: HeightFunction): Flyover {
  return {
    profile: rideProfile(table, speeds, FLYOVER.goneSeconds),
    dirX: Math.cos(FLYOVER.heading),
    dirZ: Math.sin(FLYOVER.heading),
    snag: {
      x: RUNAWAY_WHEEL.x,
      y: groundFn(RUNAWAY_WHEEL.x, RUNAWAY_WHEEL.z) + STAND_HUB + RUNAWAY_WHEEL.radius,
      z: RUNAWAY_WHEEL.z,
    },
  }
}
