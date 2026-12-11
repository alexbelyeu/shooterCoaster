/** Ambience design data (#1446), pure; its own module so the lazy arcade engine carries it, not the startup chunk (`sfx.ts` imports `sfxDesign.ts`). */
import type { BiomeType } from '@/types/level'
import { AMBIENCE_LOOP_S, ARCADE_SOUNDS } from './sfxDesign'

/**
 * A world's ambience (#1446): one mono loop of `AMBIENCE_LOOP_S` (recipes in `arcade/ambience.ts`), played by two voices
 * half a loop apart and panned ±`width`, so the bed is wide rather than one mono hum; over it, one of the biome's
 * `AMBIENCE_DETAILS` one-shots every `detailEveryS`, somewhere `detailM` off around the rider (`spatial`).
 * `bedDb` / `detailDb` trim `ARCADE_SOUNDS.ambience` / `'ambience.detail'` per biome.
 */
export interface AmbienceSpec {
  bedDb: number
  width: number
  detailDb: number
  detailEveryS: readonly [number, number]
  detailM: readonly [number, number]
}

export { AMBIENCE_LOOP_S }
/** The loop's equal-power crossfade, folded over its start by the bake. */
export const AMBIENCE_XFADE_S = 1
export const AMBIENCE_DETAILS = 3

export const AMBIENCE: Record<BiomeType, AmbienceSpec> = {
  // The fair's crowd murmur; a cheer off a ride, a far coaster's train rattling over its joints, a bell far off.
  themePark: { bedDb: 0, width: 0.6, detailDb: -2, detailEveryS: [4, 9], detailM: [90, 200] },
  // Wind over sand in gusts; a hawk's cry far up, a sand hiss, a rattlesnake's buzz.
  desert: { bedDb: -2, width: 0.7, detailDb: 0, detailEveryS: [6, 12], detailM: [100, 220] },
  // Surf washing in and out (the two voices half a loop apart: a wave each side); gulls, the rigging's creak.
  ocean: { bedDb: 3, width: 0.8, detailDb: -1, detailEveryS: [4, 9], detailM: [60, 180] },
  // A howling wind; the ice creaking and cracking.
  arctic: { bedDb: 0, width: 0.7, detailDb: 0, detailEveryS: [5, 10], detailM: [50, 160] },
  // Lava rumble and bubbling; a steam hiss, a machine's stomp far off.
  volcanic: { bedDb: 5, width: 0.5, detailDb: 0, detailEveryS: [4, 9], detailM: [60, 180] },
  // The hall's room tone and the murmur of climbers; a boombox far off, a carabiner's clink, a fall onto the mats.
  gym: { bedDb: 0, width: 0.5, detailDb: -2, detailEveryS: [5, 10], detailM: [30, 90] },
  // Rain and traffic far below; a siren, a horn, tyres hissing past.
  city: { bedDb: -5, width: 0.8, detailDb: -4, detailEveryS: [5, 10], detailM: [80, 220] },
  // Insects and the waterfall; birds calling, a frog.
  jungle: { bedDb: -4, width: 0.8, detailDb: -1, detailEveryS: [3, 7], detailM: [40, 140] },
  // Thin high wind; gulls far below, timber creaking, a sail snapping.
  sky: { bedDb: 0, width: 0.8, detailDb: -1, detailEveryS: [5, 10], detailM: [50, 160] },
  // The shaft's low air; a drip, a timber's groan, a cart rattling far off.
  mine: { bedDb: 0, width: 0.5, detailDb: 0, detailEveryS: [3, 7], detailM: [30, 120] },
}

/** Under the FRENZY lift and a boss cue (its arrival or defeat, held `bossHoldS`) the bed steps back; every move takes `fadeS`. */
export const AMBIENCE_DUCK = { frenzyDb: -8, bossDb: -9, bossHoldS: 4, fadeS: 0.8 } as const

export interface AmbienceState {
  /** The run is on screen (its intro, countdown, play or pause, which the pause gate silences); off on results and menus. */
  on: boolean
  /** A level's own silence over the bed (level 10's Blackout, #1411). */
  hushed: boolean
  frenzy: boolean
  /** Audio time the last boss cue's duck ends. */
  bossUntil: number
}

/** The bed's gain on each voice, linear: 0 when off or hushed. */
export function ambienceGain(spec: AmbienceSpec, state: AmbienceState, now: number): number {
  if (!state.on || state.hushed) return 0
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
  const [minS, maxS] = spec.detailEveryS
  const [nearM, farM] = spec.detailM
  out.at = now + minS + rng() * (maxS - minS)
  out.variant = Math.min(AMBIENCE_DETAILS - 1, Math.floor(rng() * AMBIENCE_DETAILS))
  out.rate = 0.92 + rng() * 0.16
  const angle = rng() * Math.PI * 2
  const dist = nearM + rng() * (farM - nearM)
  out.x = Math.sin(angle) * dist
  out.z = -Math.cos(angle) * dist
  return out
}
