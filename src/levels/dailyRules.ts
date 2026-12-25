/** The Daily Run's house rules (#2417): one twist a day on the day's ride, the same for everyone; after the ending, any finished ride's too (#2516, `ui/screens/ruleSwitch.ts`). The run carries its rule in its `RunMode`. */
import type { SharedGunId } from '@/combat/weapons/weaponTypes'
import type { RideVariant, RunMode } from '@/types/game'
import { hashString } from '@/utils/rng'
import { DAY_MS, dailyKey, dailyLevel } from './daily'

export interface DailyRule {
  id: 'showstopper' | SharedGunId | 'night' | 'oneChain' | 'smallGame' | 'mirror' | 'fullSteam'
  /** Finishes "House rule: …" on the ticket, at the start and on the results. */
  line: string
  /** The gun held from GO to the end; the ride's prize rings stay away. */
  gun?: SharedGunId
  /** Links between Showstoppers after the first. */
  showstopperEvery?: number
  variant?: RideVariant
  /** Losing a ×2 or longer chain ends the ride (`comboRuntime.hot.ts` `breakCombo`). */
  oneChain?: true
  /** Every enemy is drawn and hit at `scale` of its size and pays `pay` times its points (`EnemyBase`); bosses, bystanders and bonus targets are as ever. */
  smallGame?: { scale: number; pay: number }
  /** The picture is flipped left for right, and the aim with it (`combat/mirror.ts`). */
  mirror?: true
  /** Level time and game time both run this many times as fast (`GameTimer`, `slowMo.hot.ts`); the intro, the countdown and the music don't. */
  pace?: number
  /** The only levels it falls on; every level when absent. */
  levels?: readonly string[]
}

/** The first day with a rule: the day the rotation goes round all ten worlds. */
export const RULES_FROM = '2027-01-01'

/**
 * Past days must keep their rule, and each day's pick depends on the day before's: never edit this list or a rule's
 * `levels` once `RULES_FROM` has passed. A change needs its own list from a later day, as `DAILY_ROTATIONS` does.
 */
export const DAILY_RULES: readonly DailyRule[] = [
  { id: 'showstopper', line: 'a Showstopper every 25 in a row', showstopperEvery: 25 },
  { id: 'spread', line: 'the Spread gun all the way', gun: 'spread' },
  { id: 'rapid', line: 'the Rapid gun all the way', gun: 'rapid' },
  { id: 'piercing', line: 'the Piercing gun all the way', gun: 'piercing' },
  {
    id: 'night', line: 'the whole ride by night', variant: 'night',
    levels: ['level1', 'level2', 'level3', 'level4', 'level5', 'level6', 'level8', 'level9'],
  },
]

/** The dares (#2566): only a rider who has seen the ending calls them, on any finished ride; no day draws one. */
export const DARE_RULES: readonly DailyRule[] = [
  { id: 'oneChain', line: 'one chain, drop it and you’re off', oneChain: true },
  { id: 'smallGame', line: 'small game, and it pays double', smallGame: { scale: 0.6, pay: 2 } },
  { id: 'mirror', line: 'the Mirror Ride, left for right', mirror: true },
  { id: 'fullSteam', line: 'full steam, a third faster', pace: 4 / 3 },
]

/** Whether `rule` may be ridden under on `level`. */
export const ruleAllowed = (rule: DailyRule, level: string) => rule.levels?.includes(level) ?? true

/** The rule of a UTC day key, or undefined before `RULES_FROM`: drawn from its date among those its level takes, less the day before's. */
export function dailyRule(key: string): DailyRule | undefined {
  let rule: DailyRule | undefined
  for (let t = Date.parse(RULES_FROM); t <= Date.parse(key); t += DAY_MS) {
    const day = dailyKey(new Date(t))
    const level = dailyLevel(day)
    const allowed = DAILY_RULES.filter((r) => r !== rule && ruleAllowed(r, level))
    rule = allowed[hashString(`house-rule-${day}`) % allowed.length]
  }
  return rule
}

/** The mode a Daily Run of `dateKey` starts in, its rule with it. */
export function dailyMode(dateKey: string): Extract<RunMode, { mode: 'daily' }> {
  return { mode: 'daily', dateKey, rule: dailyRule(dateKey) }
}
