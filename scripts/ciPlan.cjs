// Which CI jobs a run needs (#371), decided by ci.yml's `changes` job: a check the diff can't affect only makes noise.
// Pure: the event and the PR's changed files in, the plan out.

const { isDocsOnly } = require('./studioHealthRules.cjs')

/** What the portal build depends on beyond the game itself (docs/COMMANDS.md `build:portal`). */
const PORTAL_INPUT = /^(vite\.config\.ts|index\.html|public\/|scripts\/portal\/|package(-lock)?\.json|\.github\/workflows\/ci\.yml)/

/** What the service worker depends on (#1004): its source and precache list, the build that bundles it, the headers it is served with, its registration, the check and the job. */
const SW_INPUT = /^(src\/sw\/|scripts\/swPrecache\.mjs$|vite\.config\.ts$|vercel\.json$|src\/app\/serviceWorker\.ts$|e2e\/prod-check\.mjs$|\.github\/workflows\/ci\.yml$)/

/** Each level's biome folder (`src/levels/environments/biomes/<biome>/`); `ciPlan.test.ts` holds it to the registry. */
const BIOME_LEVEL = { themePark: 'level1', desert: 'level2', ocean: 'level3', arctic: 'level4', volcanic: 'level5', gym: 'level6', city: 'level7', jungle: 'level8', sky: 'level9', mine: 'level10' }
/**
 * Code every level's pacing runs through: the ride, the level configs, their spawns, the enemies and bosses (how an enemy
 * moves decides whether the rider can see it: #1023, a crow change failed level2's pacing with no job run), the metric itself,
 * the frames the flicker count reads (`sceneProbe.ts`), and the model player that plays every run (`e2eHook.tsx` `autoFire` / `playerFire`, #1273).
 */
const SHARED_PACING = /^(src\/track\/|src\/levels\/(LevelRegistry|pacing)\.ts$|src\/levels\/configs\/|src\/entities\/|src\/testing\/(lineOfSight\.ts|e2eHook\.tsx|hooks\/sceneProbe\.ts)$|e2e\/pacingMetric\.mjs$|scripts\/flicker\.mjs$)/
const isTest = (f) => /\.test\.[cm]?[jt]sx?$/.test(f)

/** Every PR smoke shard, in ci.yml's order: exactly the keys of SHARDS in e2e/shards.mjs (e2e/shards.test.ts checks it). */
const ALL_SHARDS = ['ui', 'menus', 'level1', 'level1-steps', 'level2', 'level3', 'level4', 'level5', 'level6', 'level7', 'level8', 'level9', 'level10', 'mobile']

/**
 * Files a level-local PR may change beside its biome folders without running every shard: docs (any), tests (run by
 * `unit`), and `budgets.json` (its pacing / challenge entries pick their own jobs; a scene ceiling is checked by the
 * level's own shard).
 */
const LEVEL_NEUTRAL = (f) => isTest(f) || f === 'budgets.json' || isDocsOnly([f])

/**
 * The smoke shards a PR needs (4 Dec: a game PR started ~27 jobs; their 3–6 minutes of work waited ~2.5 h for a
 * runner). A PR whose game changes are all inside levels' biome folders runs `ui` (the page loads) and those levels'
 * shards; anything shared runs every shard, as do main, the nightly and hand-started runs.
 */
function smokeShards(files) {
  const game = files.filter((f) => !LEVEL_NEUTRAL(f))
  const levels = new Set()
  for (const f of game) {
    const biome = /^src\/levels\/environments\/biomes\/([^/]+)\//.exec(f)?.[1]
    if (!biome || !BIOME_LEVEL[biome]) return ALL_SHARDS
    levels.add(BIOME_LEVEL[biome])
  }
  if (!levels.size) return ALL_SHARDS
  return ALL_SHARDS.filter((s) => s === 'ui' || levels.has(s))
}

/**
 * How many of one PR's smoke / pacing jobs run at once (4 Dec): the account's concurrent-job slots are shared with Alex's
 * other repos, whose CI runs by day, so by day one PR takes at most 4 + 2 slots. At night (23:00–06:00 New York, when
 * they're idle) the cap lifts. `hourUtc` is the planning hour.
 */
function parallelism(hourUtc) {
  const ny = (hourUtc + 24 - 5) % 24 // EST; in summer this is an hour early, which is fine
  const night = ny >= 23 || ny < 6
  return night ? { smoke: 14, pacing: 5 } : { smoke: 4, pacing: 2 }
}

/**
 * Seconds one level's `pacing` step takes on a fast CI runner (medians of the PR runs on 7 Dec 2026). Runners vary: on a
 * slow one every level takes ~2.1x as long (level6 552 s vs 1164 s), which is what timed out the 45-minute job playing
 * level5-8 in turn (#1739). A level missing here (a new world) counts as the heaviest.
 */
const PACING_SECONDS = { level1: 265, level2: 325, level3: 360, level4: 335, level5: 290, level6: 600, level7: 530, level8: 440, level9: 345, level10: 300 }
/** One job's levels, in fast-runner seconds: ~32 min on a slow runner with setup, inside ci.yml's 45-minute cap. */
const PACING_JOB_SECONDS = 900
/** A PR's pacing levels spread over at least this many jobs (as many as it has levels, if fewer). */
const MIN_PACING_JOBS = 3

/**
 * The pacing levels split into jobs (`'level1,level6'`, ...), each job playing its levels in turn: the fewest jobs (at
 * least MIN_PACING_JOBS) whose every job fits PACING_JOB_SECONDS, the heaviest level first into the lightest job. Each
 * group and the groups keep the order `levels` came in.
 */
function pacingGroups(levels) {
  const heaviest = Math.max(...Object.values(PACING_SECONDS))
  const cost = (id) => PACING_SECONDS[id] ?? heaviest
  const byCost = [...levels].sort((a, b) => cost(b) - cost(a))
  for (let n = Math.min(MIN_PACING_JOBS, levels.length); n <= levels.length; n++) {
    const jobs = Array.from({ length: n }, () => ({ ids: new Set(), seconds: 0 }))
    for (const id of byCost) {
      const job = jobs.reduce((a, b) => (b.seconds < a.seconds ? b : a))
      job.ids.add(id)
      job.seconds += cost(id)
    }
    if (n < levels.length && jobs.some((j) => j.seconds > PACING_JOB_SECONDS)) continue
    return jobs
      .map((j) => levels.filter((id) => j.ids.has(id)))
      .sort((a, b) => levels.indexOf(a[0]) - levels.indexOf(b[0]))
      .map((g) => g.join(','))
  }
  return []
}

/**
 * The levels whose time with nothing to shoot a PR can change (#761): a level's own biome folder, or code they all
 * share (then every level). Each gets a `pacing (<level>)` job, the smoke's `pacing` step against `budgets.json`.
 */
function pacingLevels(files) {
  const code = files.filter((f) => !isTest(f))
  if (code.some((f) => SHARED_PACING.test(f))) return Object.values(BIOME_LEVEL)
  const levels = new Set()
  for (const f of code) {
    const biome = /^src\/levels\/environments\/biomes\/([^/]+)\//.exec(f)?.[1]
    if (biome && BIOME_LEVEL[biome]) levels.add(BIOME_LEVEL[biome])
  }
  return [...levels].sort()
}

/**
 * The levels whose budgets.json `pacing` or `challenge` gate a PR changes (#1090): a lowered ceiling is first checked by
 * the PR's own pacing job, not the nightly on main. `budgets` is the file at the PR's base and head, parsed; a level's
 * challenge is its own entry over `_default`, so a `_default` change counts for every level it reaches. `_comment` counts
 * for none. Without the contents (a read failed) every level runs.
 */
function budgetPacingLevels(budgets) {
  const levels = Object.values(BIOME_LEVEL)
  if (!budgets?.base || !budgets?.head) return levels
  const gates = (b, id) => JSON.stringify([b.pacing?.[id], { ...b.challenge?._default, ...b.challenge?.[id] }])
  return levels.filter((id) => gates(budgets.base, id) !== gates(budgets.head, id))
}

/** Every level the PR's code or its budgets.json gates can change, in registry order. */
function pacing(files, budgets) {
  const levels = new Set(pacingLevels(files))
  if (files.includes('budgets.json')) for (const id of budgetPacingLevels(budgets)) levels.add(id)
  return Object.values(BIOME_LEVEL).filter((id) => levels.has(id))
}

/**
 * `game`: unit + build, Lighthouse and the smoke shards; `pacing`: the levels to run the pacing step on (off only on a docs-only PR; a docs-only PR touching
 * `scripts/` or `docs/LEVEL-KIT.md` (its variety table, `levelVariety.test.ts`) still runs `unit`). `portal`: on a PR touching its inputs, nightly, or a hand-started run. `offline`: prod-check's
 * `assets`, `routes` and `offline` checks on the local build (the only PR job that registers the service worker), when the same holds for its inputs.
 * Pushes to main and the post-merge runs (`merged` set) run the game jobs, not portal or offline. `budgets`: budgets.json at
 * the PR's base and head (`budgetPacingLevels`), read by ci.yml only when the PR changes it. `files` null: the PR's file list
 * couldn't be read (a GitHub API 500 failed the job on #1474), so a PR runs every job rather than failing or guessing.
 */
function ciPlan({ event, files = [], merged = '', budgets }) {
  if (event !== 'pull_request') {
    // main's pacing is the nightly's (prod-smoke.yml); a PR checks the levels it touches.
    const nightlyOrByHand = event === 'schedule' || (event === 'workflow_dispatch' && !merged)
    return { game: true, unit: true, portal: nightlyOrByHand, offline: nightlyOrByHand, pacing: [], smoke: ALL_SHARDS }
  }
  if (files === null) return { game: true, unit: true, portal: true, offline: true, pacing: Object.values(BIOME_LEVEL) }
  const game = !isDocsOnly(files)
  return {
    game,
    unit: game || files.some((f) => f.startsWith('scripts/') || f === 'docs/LEVEL-KIT.md'),
    portal: files.some((f) => PORTAL_INPUT.test(f)),
    offline: files.some((f) => SW_INPUT.test(f) && !isTest(f)),
    pacing: game ? pacingGroups(pacing(files, budgets)) : [],
    smoke: game ? smokeShards(files) : [],
  }
}

module.exports = { ciPlan, BIOME_LEVEL, ALL_SHARDS, pacingGroups, smokeShards, parallelism }
