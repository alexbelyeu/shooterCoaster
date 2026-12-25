/** A finished ride's house rule on the level select (#2516), pure. Only the level select imports it: `dailyRules.ts` stays out of the startup JS. */
import { DAILY_RULES, DARE_RULES, ruleAllowed, type DailyRule } from '@/levels/dailyRules'
import type { NavKey } from './levelSelectModel'

/** The rule after `rule`, the Daily's then the dares, among those `level` takes, or none after the last: each press of a board's Rule switch. */
export function nextRule(level: string, rule: DailyRule | undefined): DailyRule | undefined {
  const allowed = [...DAILY_RULES, ...DARE_RULES].filter((r) => ruleAllowed(r, level))
  return allowed[rule ? allowed.indexOf(rule) + 1 : 0]
}

/**
 * Arrow keys between a board (0) and the switches on its top edge (1 up, left to right), so a gamepad reaches them too:
 * where the focus goes from `at` of `count`, or -1 when the key leaves the board for the grid's `navigateCards`.
 */
export function slotStep(at: number, count: number, key: NavKey): number {
  if (at < 0) return -1
  if (at === 0) return key === 'ArrowUp' && count > 1 ? 1 : -1
  if (key === 'ArrowDown') return 0
  const to = key === 'ArrowLeft' ? at - 1 : key === 'ArrowRight' ? at + 1 : 0
  return to > 0 && to < count ? to : -1
}
