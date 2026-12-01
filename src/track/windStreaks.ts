/**
 * Wind streaks on fast sections (#27); radii and lengths are in half screen heights, so any aspect looks the same.
 * Their per-frame opacity and clock rate are in `windStreaks.hot.ts`.
 */
import { createRng } from '@/utils/rng'

export const STREAK_COUNT = 24
/** `RigState.speedNorm` where streaks start to fade in. */
export const STREAK_SPEED_THRESHOLD = 0.7
/** Peak opacity at top speed on the 'full' Screen-shake setting. */
export const STREAK_MAX_OPACITY = 0.8
/** Streaks are born this far from the centre, so the crosshair area stays clear. */
export const STREAK_INNER_RADIUS = 0.4
/** Seconds one streak takes from birth to the screen edge at threshold speed. */
export const STREAK_LIFE_S = 0.55

const LAYOUT_SEED = 0x57a1d

/** Streak opacity deep in a tunnel (#332) at any speed: the walls close in and the streaks thicken. */
export const STREAK_TUNNEL_OPACITY = 0.65
/** Extra streak clock rate deep in a tunnel. */
export const STREAK_TUNNEL_RATE = 0.6

/** 4 floats per streak: angle (evenly spread, jittered), phase, length, rate. */
export function streakLayout(count = STREAK_COUNT): Float32Array {
  const rng = createRng(LAYOUT_SEED)
  const out = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    out[i * 4] = ((i + rng.range(-0.35, 0.35)) / count) * Math.PI * 2
    out[i * 4 + 1] = rng()
    out[i * 4 + 2] = rng.range(0.18, 0.32)
    out[i * 4 + 3] = rng.range(0.8, 1.25) / STREAK_LIFE_S
  }
  return out
}
