/** The ambience bed's levels, ducking and detail schedule (#1446), pure; each world's own levels are on its drawing. */
import { ARCADE_SOUNDS } from './sfxDesign'

/**
 * A world's ambience levels and schedule (#1446), on its drawing (`WorldAmbience.spec`,
 * `biomes/<biome>/ambience.ts`): one mono loop of `AMBIENCE_LOOP_S` (recipes in `arcade/ambience.ts`), played by two
 * voices half a loop apart and panned ±`width`, so the bed is wide rather than one mono hum; over it, one of the
 * world's `AMBIENCE_DETAILS` one-shots every `detailEveryS`, somewhere `detailM` off around the rider (`spatial`).
 * `bedDb` / `detailDb` trim `ARCADE_SOUNDS.ambience` / `'ambience.detail'` per biome (`detailDb` 0 when left out; the schedule `DETAIL_EVERY_S` / `DETAIL_M`).
 */
export interface AmbienceSpec {
  bedDb: number
  width: number
  detailDb?: number
  detailEveryS?: readonly [number, number]
  detailM?: readonly [number, number]
}

/** A detail every 4–9 s, 60–180 m off: the schedule of a world that leaves `detailEveryS` / `detailM` out. */
export const DETAIL_EVERY_S = [4, 9] as const
export const DETAIL_M = [60, 180] as const

/** The bed's loop, seconds. */
export const AMBIENCE_LOOP_S = 6
/** The loop's equal-power crossfade, folded over its start by the bake. */
export const AMBIENCE_XFADE_S = 1
export const AMBIENCE_DETAILS = 3

/** Under the FRENZY lift and a boss cue (its arrival or defeat, held `bossHoldS`) the bed steps back; every move takes `fadeS`. */
export const AMBIENCE_DUCK = { frenzyDb: -8, bossDb: -9, bossHoldS: 4, fadeS: 0.8 } as const

export interface AmbienceState {
  /** The run is on screen (its intro, countdown, play or pause, which the pause gate silences); off on results and menus. */
  on: boolean
  frenzy: boolean
  /** Audio time the last boss cue's duck ends. */
  bossUntil: number
}

/** The bed's gain on each voice, linear: 0 when off. */
export function ambienceGain(spec: AmbienceSpec, state: AmbienceState, now: number): number {
  if (!state.on) return 0
  const duck = (state.frenzy ? AMBIENCE_DUCK.frenzyDb : 0) + (now < state.bossUntil ? AMBIENCE_DUCK.bossDb : 0)
  return Math.pow(10, (ARCADE_SOUNDS.ambience.db + spec.bedDb + duck) / 20)
}

/** The next detail: when, which variant at what rate, and where around the rider in camera space (x, z; z < 0 ahead). */
export interface AmbienceDetail {
  at: number
  variant: number
  rate: number
  x: number
  z: number
}

export function nextAmbienceDetail(spec: AmbienceSpec, now: number, rng: () => number, out: AmbienceDetail): AmbienceDetail {
  const [minS, maxS] = spec.detailEveryS ?? DETAIL_EVERY_S
  const [nearM, farM] = spec.detailM ?? DETAIL_M
  out.at = now + minS + rng() * (maxS - minS)
  out.variant = Math.min(AMBIENCE_DETAILS - 1, Math.floor(rng() * AMBIENCE_DETAILS))
  out.rate = 0.92 + rng() * 0.16
  const angle = rng() * Math.PI * 2
  const dist = nearM + rng() * (farM - nearM)
  out.x = Math.sin(angle) * dist
  out.z = -Math.cos(angle) * dist
  return out
}
