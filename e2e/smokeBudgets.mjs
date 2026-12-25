/** Judges a level's draw calls, triangles and shader programs against budgets.json. */
import fs from 'node:fs'
import { growthMoments, programGateProblem } from './slowPass.mjs'
import { isPlaceholder, placeholderAfterRun, setBudget } from './placeholderBudget.mjs'
import { BUDGETS, GATE_PROGRAMS } from './smokeConfig.mjs'

const SCENE_BUDGETS = BUDGETS.scene
const BUDGET_KEYS = [
  ['drawCalls', 'draws'],
  ['objects', 'scene objs'],
  ['triangles', 'scene tris'],
  ['trackObjects', 'track objs'],
  ['trackTriangles', 'track tris'],
]

/**
 * A level scaffolded by `npm run new-world` starts on placeholder `scene` / `pacing` ceilings. Called once the run's
 * other problems are known: a clean local run records what it measured, the second sets the ceilings
 * (`placeholderBudget.mjs`); CI fails on a placeholder. Returns the problems to add.
 */
export function fillPlaceholderBudget(section, id, measured, problems) {
  if (process.env.CI) return [`budgets.json ${section}.${id} is a placeholder: run this smoke locally (twice) to set it`]
  const { entry, note } = placeholderAfterRun(section, BUDGETS[section][id], measured, problems)
  if (entry) {
    const file = new URL('../budgets.json', import.meta.url)
    fs.writeFileSync(file, setBudget(fs.readFileSync(file, 'utf8'), section, id, entry))
    BUDGETS[section][id] = entry
  }
  console.log(`     budgets.json ${section}.${id}: ${note}${entry && !isPlaceholder(entry) ? ` ${JSON.stringify(entry)}` : ''}`)
  return []
}

/**
 * Each ride total past its ceiling; a level whose entry names `knownOver` (an open issue) only warns. On a placeholder,
 * `placeholder` holds the measured totals for `fillPlaceholderBudget` once the level's other problems are known.
 */
export function sceneBudgetCheck(id, stats) {
  const budget = SCENE_BUDGETS[id]
  if (!budget) return { over: [`no scene budget for ${id} in budgets.json`], knownOver: null }
  const track = trackTotals(stats.scene)
  const measured = {
    drawCalls: stats.drawCalls,
    objects: stats.scene?.objects,
    triangles: stats.scene?.triangles,
    trackObjects: track?.objects,
    trackTriangles: track?.triangles,
  }
  if (isPlaceholder(budget)) return { over: [], knownOver: null, placeholder: measured }
  const over = BUDGET_KEYS
    .filter(([key]) => measured[key] > budget[key])
    .map(([key, label]) => `${label}=${measured[key]} (budget ${budget[key]})`)
  return { over, knownOver: budget.knownOver ?? null }
}

/**
 * Shader programs compiled after the level's warm-up, over the whole ride (#536): each a shader the warm-up missed,
 * a hitch on a slow GPU driver (Safari compiles on first draw). Failed only under GATE_PROGRAMS.
 */
export function programsAfterWarmup(page) {
  return page.evaluate(() => {
    const s = window.__SC_TEST__
    const moments = s.programGrowth
    return { warmup: s.shaderWarmup?.programs ?? null, added: moments.reduce((n, m) => n + m.added, 0), moments }
  })
}

export function programGrowthSummary(p) {
  if (!p) return ''
  const at = growthMoments(p)
  return ` programs after warm-up: +${p.added}${at ? ` ${at}` : ''}`
}

export function gatePrograms(problems, p) {
  const problem = GATE_PROGRAMS ? programGateProblem(p) : null
  if (problem) problems.push(problem)
}

export function trackTotals(scene) {
  if (!scene) return null
  const total = { objects: 0, triangles: 0 }
  for (const [name, e] of Object.entries(scene.byName)) {
    if (name.startsWith('track')) { total.objects += e.objects; total.triangles += e.triangles }
  }
  return total
}
