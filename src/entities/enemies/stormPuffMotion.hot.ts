/**
 * Level 9's storm puff (#1173, `StormPuff.tsx`): how it drifts, flashes its bolt and shies away from a near miss. Pure,
 * in world units and game seconds, so a pause holds it.
 */

/** The drift between the islands: a slow, wide sway across the wind, a lazier one along it, a bob. */
export const DRIFT = { x: 70, z: 30, y: 6, rateX: 0.35, rateZ: 0.23, rateY: 0.9 } as const

/**
 * The tell: every `period` s its bolt, hanging small under it at `rest`, cracks out to full length for `window` s,
 * flickering (`flickers` times), and the cloud swells by `swell`.
 */
export const FLASH = { period: 2.6, window: 0.5, rest: 0.45, flickers: 2, swell: 0.08 } as const

/**
 * A shot that misses by more than `clear` (its hit radius, `ENEMY_RADII` in enemyRadii.ts, with a margin for the bullet) and less than `near` sends it
 * `distance` sideways, away from the shot's line, over `s` s; it shies again no sooner than `cooldown` s after.
 * Only a miss: a shot on its way to hit it never moves it out of the bullet's path.
 */
export const DODGE = { clear: 70, near: 180, distance: 55, s: 0.35, cooldown: 1 } as const

/** 0 at rest, 1 at the bolt's full crack: the flash window of each period from `phase`, flickering off between strikes. */
export function flashAt(t: number, phase: number): number {
  const into = (((t + phase) % FLASH.period) + FLASH.period) % FLASH.period
  if (into >= FLASH.window) return 0
  const strike = (into / FLASH.window) * FLASH.flickers
  return strike - Math.floor(strike) < 0.7 ? 1 : 0
}

/** The bolt's scale under a flash of `flash` (0..1). */
export function boltScale(flash: number): number {
  return FLASH.rest + (1 - FLASH.rest) * flash
}

/** How far through its dodge it is (0..1, eased out: a quick start, a soft stop), `since` s after it began. */
export function dodgeEase(since: number): number {
  const u = Math.min(1, Math.max(0, since / DODGE.s))
  return 1 - (1 - u) * (1 - u)
}

/** Whether a shot whose line passes `miss` units from the puff's centre is a near miss it shies away from. */
export function nearMiss(miss: number): boolean {
  return miss > DODGE.clear && miss < DODGE.near
}
