/**
 * A desert level's haboob (`mechanics.haboob`, #1363: level 2's), pure: a wall of dust on the horizon beyond the Pyramid
 * from the station that rolls in up the lift hill, swallows the Pyramid while the rider is in its passage, and leaves the
 * rest of the run in its dusk. Every function takes `insideAt`, the level second the rider goes into the dust (the level's
 * sandstorm wave's start, `Haboob.tsx`), and `t`, the level second now (`levelTime()`: a Boss Rush stage
 * starts past the storm, in its dusk with no wall). Called every frame, so nothing here allocates.
 *
 * - The wall's front stands `wallDistance` along the ride's frame (+x from the middle of the level toward the Pyramid,
 *   `landmarks.ts` `RIDE_FRAME`), reaching the Pyramid's centre at `insideAt`, its top `wallHeight` over the sand.
 * - Inside (`insideEnvelope`): the sandstorm's streaks and closed fog (`WEATHER_LOOKS.sandstorm`, which its wave's
 *   `weather` starts in `shared/Weather.tsx`), held while the car comes out of the east door and gone ~7.5 s later.
 * - After (`duskBlend`): 0 before the storm, 1 from its passing to the end of the run: the low red sun and ochre sky the
 *   desert's `AtmosphereConfig.dusk` holds, blended in under the storm's fog so the swap is never seen.
 */
import { clamp01, smoothstep } from '@/utils/ease'
import { boostStrength } from '../../shared/particlePresets'
import { WEATHER_LOOKS } from '../../shared/weatherPulse'
import { RIDE_FRAME } from './landmarks'

/** The wall's front at GO (units along the ride's frame) and where it is at `insideAt`: the Pyramid's centre. */
const WALL_FROM = 8500
const WALL_AT_PYRAMID = RIDE_FRAME.pyramidX
/** Its top over the sand at GO and as it reaches the Pyramid (the Pyramid is 400 tall): it builds as it comes. */
const HEIGHT_FROM = 1500
const HEIGHT_AT_PYRAMID = 2200
/** The wall fades out over these seconds after `insideAt`, while the rider is in the dark passage and can't see it go. */
const WALL_GONE = [0.2, 1.2] as const
/** The dusk blends in over these seconds after `insideAt`, inside the storm's held fog (it fades from 5.5 s). */
const DUSK_IN = [4, 6.4] as const

/**
 * Sheet lightning in the dust as it goes off over the old town, by night (#3180), where an upright phone had one picture for
 * five seconds: where it lights the sky, and its seconds after `insideAt`, a slow swell up and down, never a blink.
 */
export const LIGHTNING = { x: 0, y: 900, z: 2700, radius: 4000, from: 5.6, life: 2.8, rise: 0.6, fall: 0.8 } as const

const smooth = (a: number, b: number, x: number) => smoothstep((x - a) / (b - a))

/** The wall's front, in units along the ride's frame, at level second `t` (it keeps rolling on after it is gone). */
export function wallDistance(insideAt: number, t: number): number {
  return WALL_FROM + ((WALL_AT_PYRAMID - WALL_FROM) * Math.max(t, 0)) / insideAt
}

/** The wall's top over the sand at level second `t`. */
export function wallHeight(insideAt: number, t: number): number {
  return HEIGHT_FROM + (HEIGHT_AT_PYRAMID - HEIGHT_FROM) * Math.min(Math.max(t / insideAt, 0), 1)
}

/** How much of the wall is drawn (1 from GO until the rider is inside it, then 0). */
export function wallOpacity(insideAt: number, t: number): number {
  return 1 - smooth(insideAt + WALL_GONE[0], insideAt + WALL_GONE[1], t)
}

/** The storm's strength around the rider at level second `t`: the sandstorm look's rise, hold and fade (`pulse`) from `insideAt`. */
export function insideEnvelope(insideAt: number, t: number): number {
  return boostStrength(WEATHER_LOOKS.sandstorm.pulse, t - insideAt)
}

/** The storm's dusk at level second `t`: 0 before it passes, 1 for the rest of the run. */
export function duskBlend(insideAt: number, t: number): number {
  return smooth(insideAt + DUSK_IN[0], insideAt + DUSK_IN[1], t)
}

/** The sheet lightning's level at level second `t`, 0 to 1. */
export function lightningLevel(insideAt: number, t: number): number {
  const age = t - insideAt - LIGHTNING.from
  return clamp01(Math.min(age / LIGHTNING.rise, (LIGHTNING.life - age) / LIGHTNING.fall))
}

/** How much of the sun's flare the storm hides at level second `t`: the wall while it stands, its dust inside, half in the dusk. */
export function sunVeil(insideAt: number, t: number): number {
  return Math.max(wallOpacity(insideAt, t), insideEnvelope(insideAt, t), 0.5 * duskBlend(insideAt, t))
}

/** The run's haboob: its `insideAt` while `Haboob` is mounted (NaN with none), for the sun flare's veil in Desert's Features. */
export const HABOOB = { insideAt: NaN }

/** How much of the sun the run's haboob (`HABOOB`) hides at level second `t`: none on a run without one. */
export function haboobVeil(t: number): number {
  return Number.isNaN(HABOOB.insideAt) ? 0 : sunVeil(HABOOB.insideAt, t)
}
