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
    expect(planRun({ nightlyPart: 'pacing' }).gatePrograms).toBe(true)
    expect(planRun({ nightlyPart: 'pacing-mid' }).gatePrograms).toBe(true)
    expect(planRun({ nightlyPart: 'pacing-late' }).gatePrograms).toBe(true)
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

  it('splits the rides between `main`, `modes`, `rides` and `rides-late`, a level added later going to `rides-late` (#1046, #1693)', () => {
    const withNew = [...levels, 'level99']
    const ridden = (p: string) => (stepLevelPairs(planRun({ nightlyPart: p }) as Plan, withNew) as Pair[]).filter(([s]) => s === 'ride').map(([, l]) => l)
    expect(ridden('main')).toEqual(['level1'])
    expect(ridden('modes')).toEqual(['level2', 'level3', 'level4'])
    expect(ridden('rides')).toEqual(['level5', 'level6', 'level7'])
    expect([...ridden('main'), ...ridden('modes'), ...ridden('rides'), ...ridden('rides-late')]).toEqual(withNew)
    const steps = (p: string) => [...planRun({ nightlyPart: p }).steps]
    expect(steps('modes')).toEqual(expect.arrayContaining(['daily', 'bossRush', 'grandTour', 'calledRule', 'dare']))
    expect(steps('main')).toEqual(expect.arrayContaining(['title', 'mobile', 'mobileMenus', 'frenzy', 'pause']))
  })

  it('splits the deep checks between `deep` (boss fights) and `deep-late`, each step in one of them (#1203)', () => {
    const steps = (p: string) => [...planRun({ nightlyPart: p }).steps]
    expect(steps('deep')).toEqual(['wave', 'weather', 'bloom', 'boss'])
    expect(steps('deep-late')).toEqual(['pickup', 'split', 'switch', 'dark', 'audio', 'night'])
  })

  it('splits the pacing runs between `pacing`, `pacing-mid` and `pacing-late`, a level added later going to `pacing-late` (#1203, #1693)', () => {
    const withNew = [...levels, 'level99']
    const paced = (p: string) => (stepLevelPairs(planRun({ nightlyPart: p }) as Plan, withNew) as Pair[]).filter(([s]) => s === 'pacing').map(([, l]) => l)
    expect(paced('pacing')).toEqual(['level1', 'level2', 'level3', 'level4'])
    expect(paced('pacing-mid')).toEqual(['level5', 'level6', 'level7'])
    expect([...paced('pacing'), ...paced('pacing-mid'), ...paced('pacing-late')]).toEqual(withNew)
  })

  it('keeps every nightly part to 4 whole runs and 4 rides, so a new world splits it before it nears the 60 min cap (#1203, #1693)', () => {
    // A later level's whole run took up to 895 s and its ride + tour / shot / results / share up to 756 s on a slow
    // runner (5 Dec, 4 Dec): `pacing-late` with 5 runs took 3532 s, `main` with 4 rides and the UI steps hit the cap.
    for (const p of Object.keys(NIGHTLY_PARTS)) {
      const pairs = stepLevelPairs(planRun({ nightlyPart: p }) as Plan, levels) as Pair[]
      const split = `nightly part ${p}: split its levels into another part (e2e/shards.mjs NIGHTLY_PARTS)`
      expect(pairs.filter(([s]) => s === 'pacing').length, split).toBeLessThanOrEqual(4)
      expect(pairs.filter(([s]) => s === 'ride').length, split).toBeLessThanOrEqual(4)
    }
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
