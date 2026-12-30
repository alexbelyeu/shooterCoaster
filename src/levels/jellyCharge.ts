import type { EnemyWave } from '@/types/level'
import { SCORE_VALUES } from '@/levels/scoring'

/**
 * Charge the Jelly (#1374, level 3's special mechanic, `LevelConfig.jellyCharge`): a jellyfish takes `hits` shots. Each
 * of the first ones charges it (its bell swells and glows); the last pops it at full charge, at `fullPay` times its base.
 * A charged jelly left `window` seconds without a next hit bursts by itself for `leftPay` of its base (#3070; it used to dive
 * unscored), so a beginner's one shot at it still pops it, and a rider who stays on it gets the big pop.
 * Each charging hit is a link in the combo's chain too (#2073, `registerChainHit`), so three shots a jelly feed the combo
 * as three kills would (one left after a shot feeds it two: the hit, then the pop).
 */
export const JELLY_CHARGE = {
  /** Shots to pop one at once: every hit before the last charges it. */
  hits: 3,
  /** What a pop at full charge pays, times its base. */
  fullPay: 4,
  /** What one left charged pays as it bursts: small, so holding a jelly pays more a shot, and the default player's ride scores as it did (within 5%). */
  leftPay: 0.5,
  /** Game seconds after a hit with no next one before a charged jelly bursts: under a second, so one shot a second pops one jelly each. */
  window: 0.9,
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

/** What a jelly pays as it pops at `charge`: full, or left short of it. */
export function jellyWorth(base: number, charge: number): number {
  return base * (charge >= FULL_CHARGE ? JELLY_CHARGE.fullPay : JELLY_CHARGE.leftPay)
}

/** A hit at game second `time`: 'charged' (it swells, still a target) or 'popped' (the kill, at full charge). */
export function chargeJelly(j: JellyCharge, time: number): 'charged' | 'popped' {
  j.charge = Math.min(FULL_CHARGE, j.charge + 1)
  j.hitAt = time
  return j.charge >= FULL_CHARGE ? 'popped' : 'charged'
}

/** Whether a charged jelly, short of full, has been left `window` s after its last hit at game second `time`: it bursts. */
export function leftCharged(j: JellyCharge, time: number): boolean {
  return j.charge > 0 && j.charge < FULL_CHARGE && time - j.hitAt >= JELLY_CHARGE.window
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
