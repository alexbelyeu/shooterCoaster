/**
 * The smoke's named steps and the CI shards that split them (#353): the shards are the PR depth, rendering and
 * integration; the rest (`nightlyOnly()`) runs in the nightly production run of the full smoke (#372).
 */

import { BOSS_CHECKS } from './bossChecks.mjs'

export const UI_STEPS = ['title', 'fair', 'firstVisit', 'programs', 'landing', 'levelSelect', 'ending', 'daily', 'bossRush', 'grandTour', 'calledRule', 'race', 'dare', 'passGun', 'together', 'book', 'settings', 'mobileFirstVisit', 'mobile', 'mobileMenus']
/** On the run's first level; `frenzy` happens inside its ride and `seed` compares against that ride's spawns. */
export const FIRST_LEVEL_STEPS = ['frenzy', 'seed', 'quality', 'pause', 'countdown', 'speed', 'chunkRetry', 'loadStall', 'loadingTargets']
/** `tour`, `shot`, `results`, `share` and `falls` check the ride's own page (`tour` before the ride, the others after its combat). */
export const LEVEL_STEPS = ['ride', 'tour', 'shot', 'results', 'share', 'falls', 'wave', 'weather', 'bloom', 'boss', 'pickup', 'split', 'switch', 'dark', 'audio', 'night', 'pacing']
export const STEPS = [...UI_STEPS, ...FIRST_LEVEL_STEPS, ...LEVEL_STEPS]

/** The levels each of these steps runs on: the smoke's checks (WAVE_CHECK…) take their level from here, the boss step from BOSS_CHECKS. */
export const STEP_LEVELS = {
  wave: ['level2'],
  weather: ['level2', 'level4'],
  bloom: ['level8'],
  // Shut the falls (#1416): nightly only, its frozen shots and the sheet drying cost the level8 PR shard ~40 s on CI (#2196).
  falls: ['level8'],
  boss: BOSS_CHECKS.map((c) => c.level),
  pickup: ['level1'],
  split: ['level1'],
  switch: ['level6'],
  dark: ['level6'], // on the `switch` step's run (NEEDS)
  audio: ['level1'],
  night: ['level1', 'level2', 'level3', 'level4', 'level5', 'level6', 'level7', 'level8', 'level9', 'level10'],
}

/**
 * The `night` step (#829, #880): `maxSkyLuma`: the brightest a night's sky band (top 30% of the frame, mean luma 0-255)
 * may be; `lit`: the levels whose turned-over ride turns the lights up instead (#2769), and what it is called;
 * `sunrise`: the one whose sky is brighter than `maxSkyLuma`; `skyless`: the cave, its sky band not checked.
 */
export const NIGHT_CHECK = { levels: STEP_LEVELS.night, maxSkyLuma: 80, lit: { level7: 'Sunrise Ride', level10: 'Day Shift' }, sunrise: 'level7', skyless: 'level10' }

/** What the game calls a level's turned-over ride. */
export const turnedRideName = (level) => NIGHT_CHECK.lit[level] ?? 'Night Ride'

/** Steps that run on another step's page: what they need in the same run. */
const NEEDS = {
  tour: ['ride'],
  shot: ['ride'],
  results: ['ride'],
  share: ['ride', 'results'],
  falls: ['ride'],
  frenzy: ['ride', 'results'],
  seed: ['ride'],
  mobileMenus: ['mobile'],
  // The dark section's shots (#766): taken on the `switch` step's run.
  dark: ['switch'],
}

const PHONE_STEPS = ['mobileFirstVisit', 'mobile', 'mobileMenus']

/**
 * The nightly production run of the full smoke, split into parallel jobs (prod-smoke.yml's `nightly-part` matrix, #570):
 * one run outgrew the job's 60 min cap once level 6 joined every deep step. Together the parts not marked `extra` make
 * every step of the full run once. `gatePrograms` fails a level whose run compiled a shader after its warm-up (#539).
 * `main` rides `MAIN_LEVELS` with the UI, first-level and phone steps, `modes` the daily, Boss Rush, Grand Tour, dare and passed gun with
 * `MODES_LEVELS`' rides, `rides` `RIDES_LEVELS` and `rides-late` every later level, new ones included (`exceptLevels`).
 * `pacing` plays `PACING_LEVELS` whole, `pacing-mid` `PACING_MID_LEVELS` and `pacing-late` every later level.
 * The same build's parts take 1.2–1.9× longer on one night's runner than another's (#1693: `rides` 1158 s / 1917 s,
 * `pacing` 1311 s / 2410 s), so each part is sized to keep a third of its cap free on the slow one: `main` with levels 1–4
 * took 36 min one night and stopped at the cap the next, and `pacing-late` with levels 6–10 took 3532 s (#1693); before
 * that, one part with 8 levels' rides stopped at the cap on level 8 (#1046), `rides` with levels 5–10 did (3 Dec), and
 * `pacing` with levels 1–7 did (#1203).
 * `phone`, `phone-mid` and `phone-late` (#2288) are extra passes of the `pacing` parts' levels at an upright phone's size: they
 * print the figures and gate none, and prod-smoke.yml leaves them out of the nightly's verdict.
 * `slow` is an extra pass (#539): level1 and level3's ride under `--cpu-throttle 4`, for the long-frame trend (throttle.json);
 * `gateLongFrames` fails a level whose longest frame is over its budgets.json `throttle` ceiling (#848).
 */
const MAIN_LEVELS = ['level1']
const MODES_LEVELS = ['level2', 'level3', 'level4']
const RIDES_LEVELS = ['level5', 'level6', 'level7']
const PACING_LEVELS = ['level1', 'level2', 'level3', 'level4']
const PACING_MID_LEVELS = ['level5', 'level6', 'level7']
const RIDE_STEPS = ['ride', 'tour', 'shot', 'results', 'share', 'falls']
const MODE_STEPS = ['daily', 'bossRush', 'grandTour', 'calledRule', 'race', 'dare', 'passGun', 'together', 'book']
export const NIGHTLY_PARTS = {
  main: { steps: [...UI_STEPS.filter((s) => !MODE_STEPS.includes(s)), ...FIRST_LEVEL_STEPS, ...RIDE_STEPS], levels: MAIN_LEVELS },
  modes: { steps: [...MODE_STEPS, ...RIDE_STEPS], levels: MODES_LEVELS },
  rides: { steps: RIDE_STEPS, levels: RIDES_LEVELS },
  'rides-late': { steps: RIDE_STEPS, exceptLevels: [...MAIN_LEVELS, ...MODES_LEVELS, ...RIDES_LEVELS] },
  // One `deep` part hit its 60 min cap in `night` (20 Dec, 3542 s in on a slow runner; 3500 s on 18 Dec): the boss
  // fights stay here (up to 2520 s), the rest moved to `deep-late` (up to ~2200 s on that runner).
  deep: { steps: ['wave', 'weather', 'bloom', 'boss'] },
  'deep-late': { steps: ['pickup', 'split', 'switch', 'dark', 'audio', 'night'] },
  pacing: { steps: ['pacing'], levels: PACING_LEVELS, gatePrograms: true },
  'pacing-mid': { steps: ['pacing'], levels: PACING_MID_LEVELS, gatePrograms: true },
  'pacing-late': { steps: ['pacing'], exceptLevels: [...PACING_LEVELS, ...PACING_MID_LEVELS], gatePrograms: true },
  phone: { steps: ['pacing'], levels: PACING_LEVELS, phone: true, extra: true },
  'phone-mid': { steps: ['pacing'], levels: PACING_MID_LEVELS, phone: true, extra: true },
  'phone-late': { steps: ['pacing'], exceptLevels: [...PACING_LEVELS, ...PACING_MID_LEVELS], phone: true, extra: true },
  slow: { steps: ['ride', 'results'], levels: ['level1', 'level3'], cpuThrottle: 4, gatePrograms: true, gateLongFrames: true, extra: true },
}

/**
 * One `smoke (<name>)` CI job each (ci.yml matrix, budgets.json `smokeSeconds`); `shot` and `results` don't depend on the level.
 * The first visits (#2236) and `programs` (#2578) ride level 1 whatever the shard: they sit where there was room, which `ui`, `menus` and `mobile` lacked.
 */
export const SHARDS = {
  ui: { steps: ['title', 'landing', 'ending'] },
  menus: { steps: ['levelSelect', 'settings'] },
  level1: { levels: ['level1'], steps: ['firstVisit', 'ride', 'shot', 'results'] },
  'level1-steps': { levels: ['level1'], steps: ['quality', 'speed', 'chunkRetry'] },
  level2: { levels: ['level2'], steps: ['ride', 'mobileFirstVisit'] },
  level3: { levels: ['level3'], steps: ['ride', 'programs'] },
  level4: { levels: ['level4'], steps: ['ride'] },
  level5: { levels: ['level5'], steps: ['ride'] },
  level6: { levels: ['level6'], steps: ['ride', 'switch'] },
  level7: { levels: ['level7'], steps: ['ride'] },
  level8: { levels: ['level8'], steps: ['ride'] },
  level9: { levels: ['level9'], steps: ['ride'] },
  level10: { levels: ['level10'], steps: ['ride'] }, // the ride step's roost check: level10-roost.png, a near miss wakes it (#1994)
  mobile: { steps: ['mobile'] },
}

/**
 * Steps + levels (null = all) from the smoke's flags, plus a nightly part's `cpuThrottle`, `gatePrograms`, `gateLongFrames` and `phone` (`--phone` with `--steps pacing`); the default is every desktop step, plus the phone run with --mobile.
 */
export function planRun({ shard, nightlyPart, steps, levels, mobile, skipDesktop, phone } = {}) {
  if (phone && steps !== 'pacing') throw new Error('--phone is the pacing step at a phone size: use it with --steps pacing')
  if (nightlyPart !== undefined) {
    const spec = NIGHTLY_PARTS[nightlyPart]
    if (!spec) throw new Error(`unknown nightly part "${nightlyPart}" (parts: ${Object.keys(NIGHTLY_PARTS).join(', ')})`)
    if (shard !== undefined || steps !== undefined || levels !== undefined) throw new Error('--nightly-part sets the steps; drop --shard / --steps / --levels')
    return {
      ...checked(new Set(spec.steps), spec.levels ?? null),
      exceptLevels: spec.exceptLevels ?? [],
      cpuThrottle: spec.cpuThrottle ?? 1,
      gatePrograms: !!spec.gatePrograms,
      gateLongFrames: !!spec.gateLongFrames,
      phone: !!spec.phone,
    }
  }
  if (shard !== undefined) {
    const spec = SHARDS[shard]
    if (!spec) throw new Error(`unknown shard "${shard}" (shards: ${Object.keys(SHARDS).join(', ')})`)
    if (steps !== undefined || levels !== undefined) throw new Error('--shard sets the steps and levels; drop --steps / --levels')
    return checked(new Set(spec.steps), spec.levels ?? null)
  }
  const wantedLevels = levels === undefined ? null : levels.split(',')
  if (steps !== undefined) return { ...checked(new Set(steps.split(',')), wantedLevels), phone: !!phone }
  if (skipDesktop) return checked(new Set(mobile ? ['title', ...PHONE_STEPS] : ['title']), wantedLevels)
  return checked(new Set(STEPS.filter((s) => !PHONE_STEPS.includes(s) || mobile)), wantedLevels)
}

function checked(steps, levels) {
  const unknown = [...steps].filter((s) => !STEPS.includes(s))
  if (unknown.length) throw new Error(`unknown step(s) ${unknown.join(', ')} (steps: ${STEPS.join(', ')})`)
  for (const [s, needs] of Object.entries(NEEDS)) {
    const missing = needs.filter((n) => !steps.has(n))
    if (steps.has(s) && missing.length) throw new Error(`step "${s}" needs "${missing.join('", "')}" in the same run`)
  }
  return { steps, levels }
}

/** The level ids a plan runs, in the registry's order: its `levels` (null = all) less a nightly part's `exceptLevels`. */
export function planLevels(plan, allLevels) {
  return (plan.levels ?? allLevels).filter((id) => !plan.exceptLevels?.includes(id))
}

/** [step, level] pairs a plan runs (level null for UI steps). */
export function stepLevelPairs(plan, allLevels) {
  const wanted = planLevels(plan, allLevels)
  const pairs = []
  for (const s of plan.steps) {
    if (UI_STEPS.includes(s)) pairs.push([s, null])
    else if (FIRST_LEVEL_STEPS.includes(s)) { if (wanted.length) pairs.push([s, wanted[0]]) }
    else for (const id of wanted) if (!STEP_LEVELS[s] || STEP_LEVELS[s].includes(id)) pairs.push([s, id])
  }
  return pairs
}

/** [step, level] pairs only the full run (`--mobile`: the nightly) makes: no PR shard has them. */
export function nightlyOnly(allLevels) {
  const key = ([s, l]) => `${s}@${l ?? '-'}`
  const sharded = new Set(Object.keys(SHARDS).flatMap((name) => stepLevelPairs(planRun({ shard: name }), allLevels)).map(key))
  return stepLevelPairs(planRun({ mobile: true }), allLevels).filter((p) => !sharded.has(key(p)))
}
