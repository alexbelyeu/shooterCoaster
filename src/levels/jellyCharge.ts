import type { EnemyWave } from '@/types/level'
import { SCORE_VALUES } from '@/levels/scoring'

/**
 * Charge the Jelly (#1374, level 3's special mechanic, `LevelConfig.jellyCharge`): a jellyfish takes `hits` shots. Each
 * of the first ones charges it (its bell swells and glows, its worth doubles); the last pops it at its full charge, four
 * times its base. A charged jelly left `window` seconds without a next hit dives (`SEA_DIVE.diveS` long) and takes its
 * charge with it, unscored. So the rider stays on a jelly for the big pop, or leaves it and lets it go.
 * Each charging hit is a link in the combo's chain too (#2073, `registerChainHit`), so three shots a jelly feed the combo
 * as three kills would.
 */
export const JELLY_CHARGE = {
  /** Shots to pop one: every hit before the last charges it. */
  hits: 3,
  /** Its worth is multiplied by this at each charge. */
  step: 2,
  /** Game seconds after a hit with no next one before a charged jelly dives. */
  window: 1,
  /** The bell's scale added per charge. */
  swell: 0.3,
  /** A hit's pulse: the bell's extra scale at the hit, gone after `pulseS`. */
  pulse: 0.35,
  pulseS: 0.25,
} as const

/** The charge at full: the hit that brings it there pops it. */
export const FULL_CHARGE = JELLY_CHARGE.hits

export interface JellyCharge {
  /** 0 untouched, 1 and 2 charged, `FULL_CHARGE` popped. */
  charge: number
  /** Game second of its last hit; -Infinity before the first. */
  hitAt: number
}

export function createJellyCharge(): JellyCharge {
  return { charge: 0, hitAt: -Infinity }
}

/** What a jelly at `charge` is worth: its base doubled for each charge, the pop at the last one's worth (4× base). */
export function jellyWorth(base: number, charge: number): number {
  return base * JELLY_CHARGE.step ** Math.min(charge, FULL_CHARGE - 1)
}

/** A hit at game second `time`: 'charged' (it swells, still a target) or 'popped' (the kill, at `jellyWorth` of its full charge). */
export function chargeJelly(j: JellyCharge, time: number): 'charged' | 'popped' {
  j.charge = Math.min(FULL_CHARGE, j.charge + 1)
  j.hitAt = time
  return j.charge >= FULL_CHARGE ? 'popped' : 'charged'
}

/**
 * How far into its dive a charged jelly is at game second `time`: 0 until `window` s after its last hit, rising through 1
 * as it goes under (1 or more: gone, unscored). An uncharged jelly is left to `seaDive.hot.ts`'s own clock: 0.
 */
export function chargedDive(j: JellyCharge, time: number, diveS: number): number {
  if (j.charge === 0 || j.charge >= FULL_CHARGE) return 0
  return Math.max(0, (time - j.hitAt - JELLY_CHARGE.window) / diveS)
}

/** The bell's scale over its resting size: a size per charge, and a pulse that fades over `pulseS` after each hit. */
export function bellSwell(j: JellyCharge, time: number): number {
  const since = time - j.hitAt
  const pulse = since >= 0 && since < JELLY_CHARGE.pulseS ? JELLY_CHARGE.pulse * (1 - since / JELLY_CHARGE.pulseS) : 0
  return 1 + JELLY_CHARGE.swell * Math.min(j.charge, FULL_CHARGE - 1) + pulse
}

/** What every jellyfish popped at full charge adds to `maxScore` over its base. */
export function jellyChargeBonus(enemies: readonly Pick<EnemyWave, 'type' | 'count'>[]): number {
  const base = SCORE_VALUES.jellyfish
  const extra = jellyWorth(base, FULL_CHARGE) - base
  return enemies.reduce((n, w) => n + (w.type === 'jellyfish' ? w.count * extra : 0), 0)
}
