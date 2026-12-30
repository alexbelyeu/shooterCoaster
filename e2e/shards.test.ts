import { describe, expect, it } from 'vitest'
import ciPlanModule from '../scripts/ciPlan.cjs'
import fs from 'node:fs'
import path from 'node:path'
import { getAllLevels } from '@/levels/LevelRegistry'
import { NIGHTLY_PARTS, SHARDS, STEPS, STEP_LEVELS, nightlyOnly, planRun, stepLevelPairs } from './shards.mjs'

type Plan = { steps: Set<string>; levels: string[] | null }
type Pair = [string, string | null]
const root = path.resolve(__dirname, '..')
const levels = getAllLevels().map((l) => l.id)
const budgets = JSON.parse(fs.readFileSync(path.join(root, 'budgets.json'), 'utf8'))
const shardNames = Object.keys(SHARDS)
const key = ([step, level]: Pair) => `${step}@${level ?? '-'}`
const full = (stepLevelPairs(planRun({ mobile: true }) as Plan, levels) as Pair[]).map(key)
const sharded = shardNames.flatMap((s) => stepLevelPairs(planRun({ shard: s }) as Plan, levels) as Pair[]).map(key)
const nightly = (nightlyOnly(levels) as Pair[]).map(key)

/**
 * Seconds of each nightly step on the slowest of the nights of 26–30 Dec 2026, from the parts' logs (#3171). Two were
 * estimated, their logs having no line of their own: `ride` (with tour, shot, results, share and falls) for levels 2–10,
 * a part's total shared out by each ride's frame time, and `mobile`, cut off at the cap on the slow night. A level
 * missing here counts as the average one: add its time from a nightly's `step <id> … <s>s` lines.
 */
const SLOWEST: { setup: number; steps: Record<string, number>; levels: Record<string, Record<string, number>> } = {
  setup: 100, // checkout, npm ci, Chromium, the browser's start, the upload
  steps: {
    title: 97, programs: 36, firstVisit: 144, landing: 10, levelSelect: 162, ending: 89, fair: 35, settings: 172, mobileFirstVisit: 225, mobile: 910,
    daily: 153, bossRush: 212, grandTour: 212, calledRule: 180, race: 187, dare: 114, passGun: 75, together: 66, book: 85,
    quality: 95, seed: 10, pause: 164, countdown: 100, speed: 291, chunkRetry: 85, loadStall: 460, loadingTargets: 43,
  },
  levels: {
    ride: { level1: 685, level2: 518, level3: 602, level4: 643, level5: 867, level6: 854, level7: 1331, level8: 945, level9: 956, level10: 561 },
    pacing: { level1: 484, level2: 588, level3: 627, level4: 595, level5: 566, level6: 955, level7: 1145, level8: 814, level9: 664, level10: 579 },
    boss: { level1: 365, level2: 159, level3: 249, level4: 170, level5: 177, level6: 463, level7: 374, level8: 370, level9: 210, level10: 201 },
    night: { level1: 91, level2: 89, level3: 108, level4: 114, level5: 125, level6: 154, level7: 254, level8: 207, level9: 166, level10: 96 },
    wave: { level2: 70 }, weather: { level2: 132, level4: 179 }, bloom: { level8: 154 },
    pickup: { level1: 42 }, split: { level1: 197 }, switch: { level6: 242 }, audio: { level1: 97 },
  },
}

describe('smoke shards (#353, #372)', () => {
  it('run part of the full smoke, each step once; the full run makes the rest', () => {
    expect(new Set(full).size).toBe(full.length)
    expect(new Set(sharded).size).toBe(sharded.length)
    for (const p of sharded) expect(full).toContain(p)
    expect([...sharded, ...nightly].sort()).toEqual([...full].sort())
  })

  it('ride every level in the registry', () => {
    expect(sharded.filter((k) => k.startsWith('ride@')).sort()).toEqual(levels.map((l) => `ride@${l}`).sort())
  })

  it('keep the title, both first visits, the phone run and the ride level-independent checks on the PR', () => {
    for (const k of ['title@-', 'firstVisit@-', 'programs@-', 'mobileFirstVisit@-', 'mobile@-', 'shot@level1', 'results@level1']) expect(sharded).toContain(k)
  })

  it('leave the deep checks to the nightly run', () => {
    for (const k of ['boss@level2', 'wave@level2', 'pacing@level2', 'frenzy@level1', 'share@level1', 'pause@level1', 'daily@-', 'bossRush@-', 'grandTour@-', 'mobileMenus@-'])
      expect(nightly).toContain(k)
  })

  it('each has a smokeSeconds budget, and every budget a shard', () => {
    const { _comment, ...seconds } = budgets.smokeSeconds
    expect(_comment).toBeTypeOf('string')
    expect(Object.keys(seconds).sort()).toEqual([...shardNames].sort())
    for (const s of Object.values(seconds)) expect(s).toBeGreaterThan(0)
  })

  it('each with a ride has a normal ride ms/frame, and only those (#1148)', () => {
    const { _comment, ...ms } = budgets.smokeRideMsPerFrame
    expect(_comment).toBeTypeOf('string')
    const riding = shardNames.filter((s) => (SHARDS as Record<string, { steps: string[] }>)[s].steps.includes('ride'))
    expect(Object.keys(ms).sort()).toEqual(riding.sort())
    for (const v of Object.values(ms)) expect(v).toBeGreaterThan(0)
  })

  it('are the shards ci.yml can run (scripts/ciPlan.cjs ALL_SHARDS, its smoke matrix)', () => {
    expect([...ciPlanModule.ALL_SHARDS].sort()).toEqual([...shardNames].sort())
  })

  it('the nightly production smoke is the full run, in the parts of its matrix (#570)', () => {
    const pairsOf = (p: string) => (stepLevelPairs(planRun({ nightlyPart: p }) as Plan, levels) as Pair[]).map(key)
    const names = Object.keys(NIGHTLY_PARTS) as (keyof typeof NIGHTLY_PARTS)[]
    const parts = names.filter((p) => !('extra' in NIGHTLY_PARTS[p])).flatMap(pairsOf)
    expect(new Set(parts).size).toBe(parts.length)
    expect([...parts].sort()).toEqual([...full].sort())
    // An extra pass repeats steps of the full run under other conditions (the throttled `slow`, #539).
    for (const p of names.filter((n) => 'extra' in NIGHTLY_PARTS[n])) for (const k of pairsOf(p)) expect(full).toContain(k)
    const wf = fs.readFileSync(path.join(root, '.github/workflows/prod-smoke.yml'), 'utf8')
    const matrix = wf.match(/^\s+part: \[(.*)\]$/m)
    expect(matrix).not.toBeNull()
    expect(matrix![1].split(',').map((s) => s.trim()).sort()).toEqual(Object.keys(NIGHTLY_PARTS).sort())
    const combine = wf.match(/node scripts\/nightlyParts\.cjs \S+ \S+ (\S+)/)
    expect(combine![1].split(',').sort()).toEqual(names.filter((p) => !('phone' in NIGHTLY_PARTS[p])).sort())
    const cmd = wf.match(/node e2e\/smoke\.mjs ([^\n]*)/)
    expect(cmd).not.toBeNull()
    expect(cmd![1]).toContain('--nightly-part "${{ matrix.part }}"')
    expect(cmd![1]).not.toMatch(/--(shard|steps|levels|skip-desktop)\b/)
  })
})

describe('the throttled nightly pass (#539)', () => {
  it('rides level1 and a boss level under cpu 4x, and gates programs after warm-up there and in pacing, long frames there only', () => {
    const slow = planRun({ nightlyPart: 'slow' })
    expect(slow.cpuThrottle).toBe(4)
    expect(slow.gatePrograms).toBe(true)
    expect(slow.gateLongFrames).toBe(true)
    expect(stepLevelPairs(slow as Plan, levels).map(key).sort()).toEqual(['results@level1', 'results@level3', 'ride@level1', 'ride@level3'])
    for (const p of ['pacing', 'pacing-short', 'pacing-mid', 'pacing-late']) expect(planRun({ nightlyPart: p }).gatePrograms).toBe(true)
    expect(planRun({ nightlyPart: 'main' })).toMatchObject({ cpuThrottle: 1, gatePrograms: false, gateLongFrames: false })
    expect(planRun({ nightlyPart: 'pacing' }).gateLongFrames).toBe(false)
  })

  it('rides every level once more at the phone size, a report that gates nothing (#2288)', () => {
    const withNew = [...levels, 'level99']
    const plans = ['phone', 'phone-mid', 'phone-late'].map((p) => planRun({ nightlyPart: p }))
    expect(plans.flatMap((p) => stepLevelPairs(p as Plan, withNew) as Pair[]).map(key)).toEqual(withNew.map((l) => `pacing@${l}`))
    for (const p of plans) expect(p).toMatchObject({ phone: true, gatePrograms: false, gateLongFrames: false })
    expect(planRun({ nightlyPart: 'pacing' }).phone).toBe(false)
    expect(planRun({ steps: 'pacing', phone: true }).phone).toBe(true)
    expect(() => planRun({ steps: 'ride', phone: true })).toThrow('--phone')
  })

  it('sends a level added later to the `-late` parts and the phone\'s, every step of it once (#1046, #1693)', () => {
    const withNew = [...levels, 'level99']
    const makes = (step: string, gated: boolean) => Object.keys(NIGHTLY_PARTS)
      .filter((p) => gated !== 'extra' in NIGHTLY_PARTS[p as keyof typeof NIGHTLY_PARTS])
      .filter((p) => (stepLevelPairs(planRun({ nightlyPart: p }) as Plan, withNew) as Pair[]).some(([s, l]) => s === step && l === 'level99'))
    expect(makes('ride', true)).toEqual(['rides-late'])
    expect(makes('pacing', true)).toEqual(['pacing-late'])
    expect(makes('pacing', false)).toEqual(['phone-late'])
  })

  it('keeps every nightly part to 40 of its 60 minutes with every step at its slowest (#3171)', () => {
    // The `phone` parts' runs are faster than the seconds below (23 min at most) and the verdict leaves them out.
    for (const p of Object.keys(NIGHTLY_PARTS).filter((n) => !n.startsWith('phone'))) {
      const { steps, levels: ran } = SLOWEST
      const seconds = (stepLevelPairs(planRun({ nightlyPart: p }) as Plan, levels) as Pair[]).reduce((sum, [step, level]) => {
        if (step in steps) return sum + steps[step]
        if (!(step in ran)) return sum
        const known = Object.values(ran[step])
        return sum + (ran[step][level!] ?? known.reduce((a, b) => a + b) / known.length)
      }, SLOWEST.setup)
      expect(seconds / 60, `nightly part ${p}: move steps or levels to a lighter or a new part (e2e/shards.mjs NIGHTLY_PARTS)`).toBeLessThanOrEqual(40)
    }
  })

  it('has a slowest time for every step of the full run, or knows whose time it is in', () => {
    const inside = ['tour', 'shot', 'results', 'share', 'falls', 'frenzy', 'dark', 'mobileMenus']
    expect([...Object.keys(SLOWEST.steps), ...Object.keys(SLOWEST.levels), ...inside].sort()).toEqual([...STEPS].sort())
  })

  it('leaves the PR shards ungated and unthrottled', () => {
    for (const s of shardNames) {
      const plan = planRun({ shard: s })
      expect(plan).not.toHaveProperty('gatePrograms')
      expect(plan).not.toHaveProperty('gateLongFrames')
      expect(plan).not.toHaveProperty('cpuThrottle')
    }
  })
})

describe('planRun', () => {
  it('runs every desktop step by default, the phone run with --mobile', () => {
    expect([...planRun().steps]).toEqual(STEPS.filter((s: string) => !s.startsWith('mobile')))
    expect(planRun({ mobile: true }).steps.has('mobileMenus')).toBe(true)
    expect([...planRun({ mobile: true, skipDesktop: true }).steps].sort()).toEqual(['mobile', 'mobileFirstVisit', 'mobileMenus', 'title'])
    expect([...planRun({ skipDesktop: true }).steps]).toEqual(['title'])
  })

  it('runs `dark` on the levels of the `switch` step whose page it shares', () => {
    expect(STEP_LEVELS.dark).toEqual(STEP_LEVELS.switch)
  })

  it('takes --steps and --levels', () => {
    const plan = planRun({ steps: 'ride,boss', levels: 'level2,level3' })
    expect([...plan.steps]).toEqual(['ride', 'boss'])
    expect(plan.levels).toEqual(['level2', 'level3'])
  })

  it('rejects unknown names and steps without the page they run on', () => {
    expect(() => planRun({ shard: 'nope' })).toThrow(/unknown shard/)
    expect(() => planRun({ steps: 'ride,bogus' })).toThrow(/unknown step/)
    expect(() => planRun({ steps: 'seed' })).toThrow(/needs "ride"/)
    expect(() => planRun({ steps: 'ride,share' })).toThrow(/needs "results"/)
    expect(() => planRun({ steps: 'ride,frenzy' })).toThrow(/needs "results"/)
    expect(() => planRun({ steps: 'mobileMenus' })).toThrow(/needs "mobile"/)
    expect(() => planRun({ shard: 'level2', levels: 'level3' })).toThrow(/drop --steps/)
    expect(() => planRun({ nightlyPart: 'nope' })).toThrow(/unknown nightly part/)
    expect(() => planRun({ nightlyPart: 'deep', levels: 'level1' })).toThrow(/drop --shard/)
  })
})
