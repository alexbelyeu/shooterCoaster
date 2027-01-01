/** Combo tiers and the slow-mo rules (the 5× frenzy, the last kill); pure, so keep React / three / store imports out. */

export interface ComboTier {
  minCount: number
  multiplier: number
  /** Game-time seconds (`core/gameClock.ts`) after a kill in which the next one keeps the chain. */
  windowS: number
}

export const COMBO_TIERS: readonly ComboTier[] = [
  { minCount: 1, multiplier: 1, windowS: 2.0 },
  { minCount: 4, multiplier: 2, windowS: 1.8 },
  { minCount: 8, multiplier: 3, windowS: 1.6 },
  { minCount: 15, multiplier: 5, windowS: 1.4 },
]

export const TOP_TIER = COMBO_TIERS.length - 1

export function comboTierIndex(count: number): number {
  for (let i = TOP_TIER; i > 0; i--) if (count >= COMBO_TIERS[i].minCount) return i
  return 0
}

export function comboMultiplier(count: number): number {
  return COMBO_TIERS[comboTierIndex(count)].multiplier
}

export function comboWindowS(count: number): number {
  return COMBO_TIERS[comboTierIndex(count)].windowS
}

export function comboExpired(count: number, lastKillTime: number, now: number): boolean {
  return count > 0 && now - lastKillTime >= comboWindowS(count)
}

/**
 * The chain's last-link time after a hit that keeps it alive without a link (an open boss weak point, #2170; a set piece, #2255): `now` while
 * the chain is live, else as it was, so a lapsed chain is never revived.
 */
export function keptAliveAt(count: number, lastKillTime: number, now: number): number {
  return count > 0 && !comboExpired(count, lastKillTime, now) ? now : lastKillTime
}

/** Slow-mo on entering the top tier. Seconds are real (playing) time at the ride's pace (`tickSlowMo`), not game time. */
export const FRENZY = {
  durationS: 1.5,
  timeScale: 0.35,
  easeS: 0.3,
  /** From one frenzy's start to the earliest next one. */
  cooldownS: 10,
} as const

const smoothstep = (x: number): number => x * x * (3 - 2 * x)

export function frenzyTimeScale(t: number): number {
  const durationS = FRENZY.durationS
  const timeScale = FRENZY.timeScale
  const easeS = FRENZY.easeS
  if (!(t > 0) || t >= durationS) return 1
  const depth = smoothstep(Math.min(1, t / easeS, (durationS - t) / easeS))
  return 1 - (1 - timeScale) * depth
}

/** The FRENZY flash fades out over the envelope's ease back to 1. */
export type FrenzyStage = 'off' | 'on' | 'out'

export function frenzyStage(t: number): FrenzyStage {
  if (!(t >= 0) || t >= FRENZY.durationS) return 'off'
  return t > FRENZY.durationS - FRENZY.easeS ? 'out' : 'on'
}

/** Slow-mo on the level's last enemy going down. Seconds are the frenzy's. */
export const LAST_KILL = {
  durationS: 1.5,
  timeScale: 0.1,
} as const

/** An override (debug freeze, e2e `setTimeScale`) wins outright, else the slowest running envelope (t = Infinity: not running). */
export function slowMoScale(override: number | null, frenzyT: number, lastKillT: number): number {
  if (override !== null) return override
  const frenzy = frenzyTimeScale(frenzyT)
  return lastKillT >= 0 && lastKillT < LAST_KILL.durationS ? Math.min(frenzy, LAST_KILL.timeScale) : frenzy
}
