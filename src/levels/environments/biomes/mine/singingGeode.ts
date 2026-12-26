import { ringRadius, type EchoReach } from '@/combat/echo'
import { clamp01 } from '@/utils/ease'
import type { RideBeat } from '@/types/level'
import type { Crystal } from './mineLayout'

/**
 * Level 10's Singing Geode (#1413, brief `docs/levels/level10.md`): the tall crystal in the geode's notch at the spire's
 * foot hums while the ride's straight points at it. Shot there, it sings: one wide echo from it shows every bat in the
 * cavern for `GEODE_ECHO.revealSeconds` (an "Echo!" each) and stalls them, the cavern's crystals ring and glow outward in
 * a wave, and the note calls the boss in (`BOSS_CALL`). Missed, nothing happens and the boss comes at its own second.
 * Pure: `singingGeode.test.ts` pins it; `SingingGeode.tsx` draws it.
 */

/** The geode's echo: wide (every bat, not only an echo wave's), across the whole cavern, a longer reveal and a stall. */
export const GEODE_ECHO: EchoReach = { maxRadius: 2600, ringSeconds: 2.2, revealSeconds: 3, flinchSeconds: 1.2, wide: true }

export const GEODE_SONG = {
  /** The ride's beats (`STORYBOARD.geode`, `.helix`, `mineTrack.ts`) between which the crystal is a target: the straight. */
  fromSecond: 34,
  toSecond: 38,
  /** The shot's point: this share of the crystal's height up its axis; and its reach round it. */
  hitShare: 0.55,
  hitRadius: 60,
  /** The crystals' wave: the width of its bright front, in world units, and how long the cavern glows after it. */
  waveWidth: 140,
  glowSeconds: 3,
  /**
   * The hum before it is shot: a pulse this many times a second, rising as the car comes within `humReach`: from across
   * the lake, so the crystal is marked out among the spire's while the crossing points at it (#2030).
   */
  humRate: 1.3,
  humReach: 2600,
} as const

/** Where the crystal is shot: `hitShare` of the way up its axis from its foot. */
export function geodeHitPoint(c: Crystal): { x: number; y: number; z: number } {
  const k = c.height * GEODE_SONG.hitShare
  return { x: c.at[0] + c.dir[0] * k, y: c.at[1] + c.dir[1] * k, z: c.at[2] + c.dir[2] * k }
}

/** The track fractions of the geode straight, from the ride's beats; throws when a ride lacks either. */
export function geodeWindow(beats: readonly RideBeat[]): { from: number; to: number } {
  const from = beats.find((b) => b.second === GEODE_SONG.fromSecond)
  const to = beats.find((b) => b.second === GEODE_SONG.toSecond)
  if (!from || !to || to.at <= from.at) throw new Error(`singing geode: no beats at ${GEODE_SONG.fromSecond} and ${GEODE_SONG.toSecond} s`)
  return { from: from.at, to: to.at }
}

/** The song's state, written each frame by `geodeSong` into an object its caller owns. */
export interface GeodeSong {
  /** The crystals' wave front's radius from the geode (world units); -1 before it sings. */
  front: number
  /** How brightly the cavern behind the front still glows, 1 as it sings down to 0 at `glowSeconds`. */
  glow: number
}

/** The song `age` game seconds after the hit (negative: not sung). The front runs with the echo's ring. */
export function geodeSong(age: number, out: GeodeSong): GeodeSong {
  out.front = age < 0 ? -1 : ringRadius(age, GEODE_ECHO)
  out.glow = age < 0 ? 0 : Math.max(0, 1 - age / GEODE_SONG.glowSeconds)
  return out
}

/** The crystal's hum, 0..1, with the car `distance` away at game time `time`: a slow pulse, nothing past `humReach`. */
export function geodeHum(distance: number, time: number): number {
  const near = clamp01(1 - distance / GEODE_SONG.humReach)
  const pulse = 0.5 + 0.5 * Math.sin(time * GEODE_SONG.humRate * 2 * Math.PI)
  return near * (0.4 + 0.6 * pulse * pulse)
}
