/**
 * Level 2's haboob (#1363), pure: a wall of dust on the horizon beyond the Pyramid from the station that rolls in up the
 * lift hill, swallows the Pyramid while the rider is in its passage, and leaves the rest of the run in its dusk. All on
 * game time (`gameClock.ts`, 0 at GO and on every restart), so a restart starts it over.
 *
 * - The wall's front stands `wallDistance(t)` along the ride's frame (+x from the middle of the level toward the Pyramid,
 *   `landmarks.ts` `RIDE_FRAME`), reaching the Pyramid's centre at `INSIDE_AT`, its top `wallHeight(t)` over the sand.
 * - Inside (`insideEnvelope`): the sandstorm's streaks and closed fog (`WEATHER_LOOKS.sandstorm`), rising with the crows'
 *   wave at 14 s, held while the car comes out of the east door (16 s) and gone by ~21.5 s.
 * - After (`duskBlend`): 0 before the storm, 1 from its passing to the end of the run: the low red sun and ochre sky the
 *   desert's `AtmosphereConfig.dusk` holds, blended in under the storm's fog so the swap is never seen.
 */
import { boostStrength } from '../../shared/particlePresets'
import { WEATHER_LOOKS } from '../../shared/weatherPulse'
import { RIDE_FRAME } from './landmarks'

/** Game seconds the rider goes into the dust: the sandstorm wave's (level 2's `Haboob!` V of crows, 14 s). */
export const INSIDE_AT = 14

/** The wall's front at GO (units along the ride's frame) and where it is at `INSIDE_AT`: the Pyramid's centre. */
const WALL_FROM = 8500
const WALL_AT_PYRAMID = RIDE_FRAME.pyramidX
/** Its top over the sand at GO and as it reaches the Pyramid (the Pyramid is 400 tall): it builds as it comes. */
const HEIGHT_FROM = 1500
const HEIGHT_AT_PYRAMID = 2200
/** The wall fades out over these game seconds, while the rider is in the dark passage and can't see it go. */
const WALL_GONE = [14.2, 15.2] as const
/** The dusk blends in over these game seconds, inside the storm's held fog (it fades from 19.5 s). */
const DUSK_IN = [18, 20.4] as const

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
const smooth = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}

/** The wall's front, in units along the ride's frame, at game second `t` (it keeps rolling on after it is gone). */
export function wallDistance(t: number): number {
  return WALL_FROM + ((WALL_AT_PYRAMID - WALL_FROM) * Math.max(t, 0)) / INSIDE_AT
}

/** The wall's top over the sand at game second `t`. */
export function wallHeight(t: number): number {
  return HEIGHT_FROM + (HEIGHT_AT_PYRAMID - HEIGHT_FROM) * clamp01(t / INSIDE_AT)
}

/** How much of the wall is drawn (1 from GO until the rider is inside it, then 0). */
export function wallOpacity(t: number): number {
  return 1 - smooth(WALL_GONE[0], WALL_GONE[1], t)
}

/** The storm's strength around the rider at game second `t`: the sandstorm look's rise, hold and fade (`pulse`) from `INSIDE_AT`. */
export function insideEnvelope(t: number): number {
  return boostStrength(WEATHER_LOOKS.sandstorm.pulse, t - INSIDE_AT)
}

/** The storm's dusk at game second `t`: 0 before it passes, 1 for the rest of the run. */
export function duskBlend(t: number): number {
  return smooth(DUSK_IN[0], DUSK_IN[1], t)
}

/** How much of the sun's flare the storm hides at game second `t`: the wall while it stands, its dust inside, half in the dusk. */
export function sunVeil(t: number): number {
  return Math.max(wallOpacity(t), insideEnvelope(t), 0.5 * duskBlend(t))
}
