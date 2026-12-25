import { expect, it } from 'vitest'
import { DAILY_RULES, DARE_RULES, type DailyRule } from '@/levels/dailyRules'
import { nextRule, slotStep } from './ruleSwitch'

it('goes through every rule a level takes, the Daily\'s then the dares, then none', () => {
  const round = (level: string) => {
    const seen: string[] = []
    for (let rule: DailyRule | undefined = nextRule(level, undefined); rule; rule = nextRule(level, rule)) seen.push(rule.id)
    return seen
  }
  expect(round('level1')).toEqual([...DAILY_RULES, ...DARE_RULES].map((r) => r.id))
  expect(round('level7')).toEqual([...DAILY_RULES.filter((r) => !r.levels), ...DARE_RULES].map((r) => r.id))
})

it('steps between a board and its switches, and leaves the rest to the grid', () => {
  expect(slotStep(0, 3, 'ArrowUp')).toBe(1)
  expect(slotStep(1, 3, 'ArrowRight')).toBe(2)
  expect(slotStep(2, 3, 'ArrowLeft')).toBe(1)
  expect(slotStep(2, 3, 'ArrowDown')).toBe(0)
  for (const [at, count, key] of [[0, 3, 'ArrowLeft'], [0, 3, 'ArrowDown'], [0, 1, 'ArrowUp'], [1, 3, 'ArrowLeft'], [2, 3, 'ArrowRight'], [1, 3, 'ArrowUp'], [-1, 0, 'ArrowUp']] as const)
    expect(slotStep(at, count, key), `${at} ${key}`).toBe(-1)
})
