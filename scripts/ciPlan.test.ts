import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import plan from './ciPlan.cjs'

const { ciPlan, BIOME_LEVEL, ALL_SHARDS, pacingGroups, parallelism } = plan
const pr = (...files: string[]) => ciPlan({ event: 'pull_request', files })
/** A plan's pacing levels, in registry order (the jobs group them by time, not order). */
const levelsOf = (p: { pacing: string[] }) => Object.values(BIOME_LEVEL).filter((id) => p.pacing.some((g) => g.split(',').includes(id)))

describe('ciPlan', () => {
  it('a docs-only PR skips the game jobs and portal', () => {
    expect(pr('docs/agents/decisions/inbox/x.md', 'README.md')).toMatchObject({ game: false, unit: false, portal: false })
  })

  it('a docs-only PR touching scripts/ still runs the unit tests', () => {
    expect(pr('docs/x.md', 'scripts/README.md')).toMatchObject({ game: false, unit: true, portal: false })
    // The variety table's check (levelVariety.test.ts) reads it.
    expect(pr('docs/LEVEL-KIT.md')).toMatchObject({ game: false, unit: true })
    expect(pr('docs/RIDE-KIT.md')).toMatchObject({ game: false, unit: false })
  })

  it('code runs the full gate; portal only when one of its inputs changed', () => {
    expect(pr('src/app/App.tsx', 'docs/x.md')).toMatchObject({ game: true, unit: true, portal: false })
    for (const f of ['e2e/smoke.mjs', 'e2e/steps/boss.mjs']) {
      expect(pr(f), f).toMatchObject({ game: true, unit: true, portal: false, smoke: ALL_SHARDS })
    }
    for (const f of ['vite.config.ts', 'index.html', 'public/404.html', 'scripts/portal/rules.mjs', 'package.json', 'package-lock.json', '.github/workflows/ci.yml']) {
      expect(pr(f), f).toMatchObject({ game: true, unit: true, portal: true })
    }
  })

  it('a PR whose changed files could not be read runs every job, and ci.yml plans it that way instead of failing', () => {
    expect(ciPlan({ event: 'pull_request', files: null })).toEqual({ game: true, unit: true, portal: true, offline: true, pacing: Object.values(BIOME_LEVEL) })
    const step = readFileSync('.github/workflows/ci.yml', 'utf8').split(/\n {6}- id: plan\n/)[1]
    expect(step).toMatch(/listFiles[\s\S]*catch \(e\) \{[\s\S]*?return null[\s\S]*const files = pr \? await listFiles\(\)/)
  })

  it('runs the offline check only on a PR touching the service worker\'s inputs', () => {
    for (const f of ['src/sw/sw.ts', 'scripts/swPrecache.mjs', 'vite.config.ts', 'vercel.json', 'src/app/serviceWorker.ts', 'e2e/prod-check.mjs', '.github/workflows/ci.yml']) {
      expect(pr(f).offline, f).toBe(true)
    }
    for (const f of ['src/app/App.tsx', 'scripts/swPrecache.test.ts', 'src/sw/sw.test.ts', 'index.html', 'docs/x.md']) {
      expect(pr(f).offline, f).toBe(false)
    }
    expect(ciPlan({ event: 'push' }).offline).toBe(false)
    expect(ciPlan({ event: 'schedule' }).offline).toBe(true)
  })

  it('verify fails on a planned offline job that did not pass', () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    const verify = ci.split(/\n {2}(?=[a-z]+:\n)/).find((b) => b.startsWith('verify:'))!
    expect(verify).toMatch(/needs: \[[^\]]*\boffline\b/)
    expect(verify).toContain('offline: $plan.offline')
  })

  it('docs/audio/ is read by unit tests and the game, so it is not docs-only', () => {
    expect(pr('docs/audio/SCORE-FORMAT.md').game).toBe(true)
  })

  it('main runs the game jobs on every merge, portal nightly or when started by hand', () => {
    expect(ciPlan({ event: 'push' })).toMatchObject({ game: true, unit: true, portal: false })
    expect(ciPlan({ event: 'workflow_dispatch', merged: '#12 (abc1234)' })).toMatchObject({ game: true, unit: true, portal: false })
    expect(ciPlan({ event: 'workflow_dispatch' })).toMatchObject({ game: true, unit: true, portal: true })
    expect(ciPlan({ event: 'schedule' })).toMatchObject({ game: true, unit: true, portal: true })
  })

  it('ci.yml gates every job but the decider and the verify gate on the plan', () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    for (const [job, output] of [['unit', 'unit'], ['lighthouse', 'game'], ['portal', 'portal'], ['offline', 'offline']]) {
      const block = ci.split(/\n {2}(?=[a-z]+:\n)/).find((b) => b.startsWith(`${job}:`))!
      expect(block, job).toContain(`needs.changes.outputs.${output} == 'true'`)
    }
    const smoke = ci.split(/\n {2}(?=[a-z]+:\n)/).find((b) => b.startsWith('smoke:'))!
    expect(smoke).toContain("needs.changes.outputs.smoke != '[]'")
    expect(smoke).toContain('fromJSON(needs.changes.outputs.smoke')
  })

  it("ci.yml lets main's run finish when another merge lands, so a busy night still tests main", () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    expect(ci).toContain("cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}")
  })

  it('ci.yml closes a red-main issue only from a green run on main\'s current head, and reports to the same issues it closes (#1141)', () => {
    const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    const step = (name: string) => ci.split(/\n {6}- name: /).find((b) => b.startsWith(name))!
    const report = step('Report a red main')
    const close = step('Close a red-main issue on green')
    expect(close).toContain("ref: 'heads/main'")
    expect(close).toMatch(/object\.sha !== context\.sha[\s\S]*return[\s\S]*issues\.update/)
    for (const predicate of ['!/<!-- prod-smoke:\\w+ -->/', '/^CI verify failed on main/']) {
      expect(report, predicate).toContain(predicate)
      expect(close, predicate).toContain(predicate)
    }
  })

  it('runs a level-local PR on `ui` and its levels\' shards, anything shared on every shard', () => {
    expect(pr('src/levels/environments/biomes/gym/Features.tsx', 'docs/levels/level6.md', 'budgets.json').smoke).toEqual(['ui', 'level6'])
    expect(pr('src/levels/environments/biomes/themePark/x.ts', 'src/levels/environments/biomes/mine/y.ts').smoke).toEqual(['ui', 'level1', 'level10'])
    expect(pr('src/levels/environments/biomes/gym/a.ts', 'src/ui/HUD.tsx').smoke).toEqual(ALL_SHARDS)
    expect(pr('src/levels/LevelRegistry.ts').smoke).toEqual(ALL_SHARDS)
    expect(pr('src/levels/configs/level6.ts').smoke).toEqual(ALL_SHARDS)
    expect(pr('src/ui/HUD.test.ts').smoke).toEqual(ALL_SHARDS)
    expect(pr('docs/x.md').smoke).toEqual([])
    expect(ciPlan({ event: 'push' }).smoke).toEqual(ALL_SHARDS)
  })

  it('caps one PR at 4 smoke + 2 pacing jobs at once by day, none at night (New York)', () => {
    expect(parallelism(18)).toEqual({ smoke: 4, pacing: 2 }) // 13:00 New York
    expect(parallelism(5)).toEqual({ smoke: 14, pacing: 5 }) // 00:00
    expect(parallelism(10)).toEqual({ smoke: 14, pacing: 5 }) // 05:00
    expect(parallelism(11)).toEqual({ smoke: 4, pacing: 2 }) // 06:00
    expect(parallelism(4)).toEqual({ smoke: 14, pacing: 5 }) // 23:00
  })

  it('splits the pacing levels into jobs that each fit the 45-minute cap on a slow runner (#1739)', () => {
    const all = Object.values(BIOME_LEVEL)
    // The ten shipped levels' pairing (a world npm run new-world adds after them costs the heaviest until PACING_SECONDS has it).
    expect(pacingGroups(all.slice(0, 10))).toEqual(['level1,level6', 'level2,level3', 'level4,level9', 'level5,level7', 'level8,level10'])
    expect(pacingGroups(['level5', 'level6', 'level7', 'level8'])).toEqual(['level5,level8', 'level6', 'level7'])
    expect(pacingGroups(['level6'])).toEqual(['level6'])
    expect(pacingGroups(['level2', 'level3'])).toEqual(['level2', 'level3'])
    expect(pacingGroups(['level6', 'level11'])).toEqual(['level6', 'level11'])
    expect(pacingGroups([])).toEqual([])
    expect(levelsOf({ pacing: pacingGroups(all) })).toEqual(all)
  })

  it('runs pacing for the levels a PR touches: its biome folder, or every level for shared ride / spawn / enemy code', () => {
    expect(levelsOf(pr('src/levels/environments/biomes/gym/gymTrack.ts', 'src/levels/environments/biomes/gym/gymTrack.test.ts'))).toEqual(['level6'])
    expect(levelsOf(pr('src/levels/environments/biomes/desert/Desert.tsx', 'src/levels/environments/biomes/ocean/x.ts'))).toEqual(['level2', 'level3'])
    expect(levelsOf(pr('src/track/rideV2.ts'))).toEqual(Object.values(BIOME_LEVEL))
    expect(levelsOf(pr('src/levels/LevelRegistry.ts'))).toEqual(Object.values(BIOME_LEVEL))
    expect(levelsOf(pr('src/levels/configs/level6.ts'))).toEqual(Object.values(BIOME_LEVEL))
    expect(levelsOf(pr('src/testing/e2eHook.tsx'))).toEqual(Object.values(BIOME_LEVEL))
    // The flicker spike count the pacing step gates (#2035), and the frames it reads (#3068).
    expect(levelsOf(pr('scripts/flicker.mjs'))).toEqual(Object.values(BIOME_LEVEL))
    expect(levelsOf(pr('src/testing/hooks/sceneProbe.ts'))).toEqual(Object.values(BIOME_LEVEL))
    for (const f of ['src/entities/enemies/FlapBird.tsx', 'src/entities/enemies/ratMotion.hot.ts', 'src/entities/bosses/Kraken.tsx', 'src/entities/spawning/x.ts']) {
      expect(levelsOf(pr(f)), f).toEqual(Object.values(BIOME_LEVEL))
    }
    expect(levelsOf(pr('src/entities/enemies/ratMotion.test.ts'))).toEqual([])
    expect(levelsOf(pr('src/track/rideV2.test.ts', 'src/ui/HUD.tsx'))).toEqual([])
    expect(levelsOf(pr('docs/x.md'))).toEqual([])
    expect(levelsOf(ciPlan({ event: 'push' }))).toEqual([])
  })

  it('runs pacing for a level whose budgets.json pacing or challenge entry changed (#1090)', () => {
    const head = JSON.parse(readFileSync(new URL('../budgets.json', import.meta.url), 'utf8'))
    const edit = (fn: (b: typeof head) => void) => {
      const base = structuredClone(head)
      fn(base)
      return levelsOf(ciPlan({ event: 'pull_request', files: ['budgets.json'], budgets: { base, head } }))
    }
    expect(edit(() => {})).toEqual([])
    expect(edit((b) => { b.pacing._comment = 'older' })).toEqual([])
    expect(edit((b) => { b.challenge._comment = 'older' })).toEqual([])
    expect(edit((b) => { b.pacing.level5.noTargetShare += 0.05 })).toEqual(['level5'])
    expect(edit((b) => { b.challenge.level3 = {} })).toEqual(['level3'])
    expect(edit((b) => { b.challenge._default.bossSecondsMin += 1 })).toEqual(Object.values(BIOME_LEVEL))
    expect(edit((b) => { delete b.pacing.level8 })).toEqual(['level8'])
    // Merged with the levels the code changes, in registry order.
    const both = { base: structuredClone(head), head }
    both.base.pacing.level5.noTargetShare += 0.05
    expect(ciPlan({ event: 'pull_request', files: ['src/levels/environments/biomes/desert/x.ts', 'budgets.json'], budgets: both }).pacing).toEqual(['level2', 'level5'])
    // A budgets.json change it could not read runs every level; a PR not touching it ignores budgets.
    expect(levelsOf(pr('budgets.json'))).toEqual(Object.values(BIOME_LEVEL))
    expect(ciPlan({ event: 'pull_request', files: ['src/ui/HUD.tsx'], budgets: both }).pacing).toEqual([])
  })

  it('maps every level\'s biome folder', async () => {
    const { getAllLevels } = await import('@/levels/LevelRegistry')
    expect(Object.fromEntries(getAllLevels().map((l) => [l.biome, l.id]))).toEqual(BIOME_LEVEL)
  })
})
