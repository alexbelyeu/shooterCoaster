#!/usr/bin/env node
/**
 * ShooterCoaster smoke test / headless playtest.
 *
 * Boots the built game (vite preview) in headless Chromium, checks the title
 * screen renders, then loads EVERY registered level via the ?e2e=1 test hook and
 * verifies: no uncaught errors, the render loop advances, and the frame is not
 * blank. Then it plays: autoFire for a few seconds, killNearest(5) (screenshot
 * <id>-combat.png, with the muzzle flash + gold hitmarker held on the kill frame),
 * and endLevel() (screenshot <id>-results.png). A level fails if nothing was
 * killed, autofire never fired at on-screen enemies, the killNearest hits never
 * produced a kill event, the camera translated off the track pose at all (kill
 * feedback is rotation-only), the kill trauma exceeded 1° or did not decay to 0,
 * the coaster camera's bank / pitch / speed FOV went past their caps (#123),
 * the first-person weapon is missing / off screen / covering the centre / not
 * pointing along the shot's tracer (> 25° on screen; also after an un-held aim jump, #79), the
 * camera aspect doesn't match the canvas, or the results screen never finishes its
 * reveal, lacks a stats row or button, or shows NaN / a score or kills that disagree with stats(),
 * or its Share line (shareText()) or "Copied!" click is wrong (#87).
 * Every level and the phone run (portrait, and after rotating) also run audioBurst():
 * fails on a late note that throws or a sound dropped by an audio error (#115), or a kill
 * that never reached the SFX engine (#109).
 * Bullets (#165): no drawn bullet may exceed 2% of the canvas height on screen (every
 * level and the phone run), and one real shot with time + bullets frozen must be drawn
 * next to the muzzle tip; <id>-shot.png shows it two 40 ms steps into its flight.
 * Saves screenshots + stats to e2e-results/.
 *
 * Spawns use a fixed --seed (default 1337); the seed check reloads the first level
 * and requires the same spawnDigest() for that seed and a different one for another.
 * The daily check starts today's Daily Run from its level-select card on two fresh pages
 * (today's seed, the same spawns) and checks its results, saves and Replay (#184).
 * The hidden-pause check fakes a tab hide on the first level: it must pause, drop a
 * held trigger, keep the timer still (and a primed combo intact), wait for Resume, then
 * neither reset nor jump it, nor bring back killed enemies. On the first level the killNearest kills enter the 5× combo
 * tier: <id>-combat.png must show the "×5 FRENZY" flash during its slow-mo.
 * `?e2e=1` skips the loading screen, intro and Ready / Set / GO; the countdown check loads the first level
 * with `&countdown=1`: the loading screen (loading.png) until the warm-up is done, the intro for its fixed
 * length, then the countdown must show (countdown.png), ignore a press (also once held on into play), hold the
 * timer and reach playing on GO; a replay goes straight to the countdown, where a tap after the 1 s mark must
 * skip to playing, and a tap skips the intro (countdownCheck).
 * Perf gate (#188): a level fails past its `scene` ceilings in budgets.json; see sceneBudgetCheck().
 * The speed check holds the first level (or `--speed-level <id>`) at top speed on its most banked sampled point:
 * the wind streaks must show and the camera bank ≥ 1° (speed.png).
 * The boss checks summon each finale and shoot it down in phase order: level1's Golden Blimp
 * (level1-boss.png, level1-boss-gondola.png, level1-boss-down.png), level2's Giant Scorpion
 * (level2-boss.png, level2-boss-stinger.png, level2-boss-down.png), level3's Kraken
 * (level3-boss.png, level3-boss-head.png, level3-boss-down.png), level4's Yeti
 * (level4-boss.png, level4-boss-chest.png, level4-boss-down.png) and level5's Magma Titan
 * (level5-boss.png, level5-boss-crown.png, level5-boss-down.png); see bossCheck().
 * The pickup check shoots level1's first weapon pickup with a real bullet: the spread gun's badge,
 * a 3-bullet fan with the tinted tracer (level1-pickup.png), pause-safe expiry, reset on restart; see pickupCheck().
 * The audio check plays level1's sound from the title to its results: the score engine (#214, #416) and the arcade SFX (#217); see audioCheck().
 *
 * All waits are deadline-polled on the hook's frame counter, because software
 * rendering in CI / cloud sessions can run at ~1 fps. The title waits --seconds and each level
 * rides to --seconds of level time (capped per frame, `timerStepMax`; ridden at --ride-rate), both until --min-frames
 * frames have rendered, and fail as a stalled render loop only if those frames haven't arrived by 4× --seconds.
 *
 * Usage:
 *   npm run build && node e2e/smoke.mjs                 # all levels
 *   node e2e/smoke.mjs --levels level1,level5 --seconds 12 --combat-seconds 6
 *   node e2e/smoke.mjs --url https://example.com        # test a deployed site
 *   node e2e/smoke.mjs --mobile                         # + touch playtest on a phone viewport
 *   node e2e/smoke.mjs --mobile --skip-desktop          # only the touch playtest
 *   node e2e/smoke.mjs --dist dist-portal --base /nested/path/ --steps title,ride,shot,results --levels level1   # the portal zip under a sub-path
 *   node e2e/smoke.mjs --shard level3                   # one CI shard (e2e/shards.mjs), with its smokeSeconds budget
 *   node e2e/smoke.mjs --steps ride,boss --levels level2   # just those steps (names in e2e/shards.mjs)
 *   node e2e/smoke.mjs --steps pacing --levels level2 --phone   # the same at an upright phone's size: figures only, no ceiling (#2288)
 *   node e2e/smoke.mjs --steps pacing --levels level2   # time with nothing to shoot over a whole run (pacing.json)
 *   node e2e/smoke.mjs --nightly-part deep --url <site>   # one of the nightly's parallel parts (e2e/shards.mjs NIGHTLY_PARTS)
 *   node e2e/smoke.mjs --nightly-part slow              # level1 + level3 ride and results under cpu 4x, programs after warm-up gated (throttle.json, #539)
 *
 * Without --shard / --steps / --nightly-part this is the full run (the nightly's depth, run nightly as five parallel parts
 * plus the throttled `slow` pass); CI's PR shards run part of it (#372).
 *
 * --dist / --base: preview that build folder under that sub-path (`npm run smoke:portal`),
 * proving its relative asset URLs. Every local run fails on a request to another origin,
 * and the title fails unless Lobster and Big Shoulders (self-hosted, global.css) loaded.
 *
 * --mobile: iPhone 13-like context (390x844, touch, mobile UA) that taps PLAY,
 * taps level 1, then in portrait and again after rotating to 844x390 landscape
 * taps the canvas 10x at on-screen enemies, each tap offset 15-30 px from the
 * enemy (game time frozen while tapping), and requires the taps to fire and
 * kill through touch aim assist. Checks the camera aspect matches the canvas
 * (±0.01) in portrait, landscape and after rotating back (also on desktop for
 * every level), that HUD elements are inside the viewport and don't overlap in
 * both orientations, then taps Pause. The real PLAY tap unlocks audio, so it
 * also checks the SFX node count stays flat across the taps (no nodes per
 * shot / kill) and the music low-pass ducks while time is frozen and opens at
 * timeScale 1. Saves mobile-level1.png and mobile-level1-landscape.png.
 *
 * Browser: uses Playwright's bundled Chromium if installed; otherwise set
 * SC_CHROME=/path/to/chromium (see scripts/ensure-browser.sh for cloud sessions).
 */
import { devices } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { arg, launchBrowser, startPreview, stopPreview } from '../scripts/headless.mjs'
import { TITLE_UI, getFrames, ignored, imageStats, looksBlank, tapCentre, waitDrawsSettled, waitFrames, waitVisible } from './pageChecks.mjs'
import { planLevels, planRun, STEP_LEVELS } from './shards.mjs'
import { growthMoments, programGateProblem, throttleGateProblem, throttleReport } from './slowPass.mjs'
import { judgeShardTime, runnerMeasure, watchdogSeconds } from './shardTime.mjs'
import { normalProbeMsPerFrame, probeRunner } from './runnerProbe.mjs'
import { PHONE_SIZE, bossAimSample, figuresTable } from './rideFigures.mjs'
import { BOSS_FIGHT_SECONDS, PLAYER_HITS_PER_SECOND, bossAim, bossChainGate, bossChainProblems, bossFraming, bossFramingProblems, bossStandingProblems, bossTail, bossTrace, chainLosses, challengeBudget, challengeGate, challengeMetrics, challengeSummary, pacingBudgetProblems, pacingFingerprint, pacingGate, pacingMetrics, pacingSummary, pacingTimeline, samplingCutShort } from './pacingMetric.mjs'
import { installSettledStepper } from './settledSteps.mjs'
import { FLICKER_PROBE, flickerGate, flickerProblems, flickerSummary, sceneFlicker } from '../scripts/flicker.mjs'
import { isPlaceholder, placeholderAfterRun, setBudget } from './placeholderBudget.mjs'
import { buildFingerprint, INCONCLUSIVE_EXIT, redeployVerdict } from './buildFingerprint.mjs'
import { BOSS_CHECKS } from './bossChecks.mjs'
import { boxesTouch, hudCallProblems, showstopperHudProblems } from './showstopperHud.mjs'
import { copyProblems, watchAnswer } from './shareAnswer.mjs'
import { runStep } from './runStep.mjs'
import { loadStallCheck } from './loadStall.mjs'
import { gotoPage } from './gotoPage.mjs'
import { createRideDeadline } from './rideDeadline.mjs'
import { createRevealWait } from './revealWait.mjs'
import { firstRideProgramProblems, firstVisitParts, firstVisitProblems, firstVisitSummary } from './firstVisit.mjs'

const SECONDS = Number(arg('seconds', 10))
const OUT = path.resolve(arg('out', 'e2e-results'))
const MIN_FRAMES = Number(arg('min-frames', 10))
// 2-core SwiftShader can drop under 1 fps: a loop is stalled only if MIN_FRAMES miss this deadline.
const FRAME_DEADLINE_MS = SECONDS * 4000
// SwiftShader on a shared 2-core box can take >30s (Playwright's default) to produce
// a frame for the heavier biomes; a slow screenshot is not a game bug.
const SHOT_TIMEOUT = Number(arg('shot-timeout', 120000))
const COMBAT_SECONDS = Number(arg('combat-seconds', 4))
const COMBAT_MIN_FRAMES = Number(arg('combat-min-frames', 4))
// The ride reaches SECONDS of level time in MIN_FRAMES settled steps (`settledSteps.mjs`, #471), the same moment of a
// level on any runner; combat caps level time per frame (`timerStepMax`, #305) at 0.25 s, so it never runs on into a boss
// (level3's Kraken is due at 40 s). Faster frames pass through unchanged.
const RIDE_STEP = SECONDS / MIN_FRAMES
const COMBAT_STEP_MAX = 0.25
// Seconds of ride per second of level time during the ride (`rideRate`). The game rides at most 3/60 s a frame, so on
// software GL the ride depended on the frame count; 0.14 is CI's (~2.8 fps × 0.05 s), where the budgets were calibrated.
const RIDE_RATE = Number(arg('ride-rate', 0.14))
// Fixed run seed (enemy spawns) so screenshots are comparable run to run.
const SEED = Number(arg('seed', 1337))
// --level-chunk-delay <ms>: every page gets the lazy level chunk (and the medals chunk, #1201) this late, the slow runner of #464; every step must pass with it.
const LEVEL_CHUNK_DELAY_MS = Number(arg('level-chunk-delay', 0))
const DIST = arg('dist', 'dist')
// --daily-date <YYYY-MM-DD>: every page's clock reads that UTC day (at the same time of day, still running), so the Daily
// card and step play that day's world: `--daily-date 2027-01-10 --steps levelSelect,daily` is the last world's daily (#2125).
const DAILY_DATE = arg('daily-date')
const DATE_SHIFT_MS = DAILY_DATE ? Date.parse(`${DAILY_DATE}T00:00:00Z`) - Math.floor(Date.now() / 86_400_000) * 86_400_000 : 0
if (Number.isNaN(DATE_SHIFT_MS)) throw new Error(`--daily-date ${DAILY_DATE}: expected YYYY-MM-DD`)

/** `Date` read `shift` ms later, in the page: `new Date()` and `Date.now()` move, timers and `performance.now()` don't. */
function shiftPageDate(shift) {
  const RealDate = Date
  class ShiftedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(RealDate.now() + shift)
      else super(...args)
    }
    static now() {
      return RealDate.now() + shift
    }
  }
  globalThis.Date = ShiftedDate
}
// Level the speed check rides (default: the first level in the run), e.g. a water level for the streaks over the sea.
const SPEED_LEVEL = arg('speed-level')
// Path the build is served under: '/' for the site, a sub-path for the portal zip.
const BASE_PATH = `/${arg('base', '/').replace(/^\/+|\/+$/g, '')}`.replace(/\/$/, '')
let preview // module scope so the top-level catch can kill it
const results = [] // module scope so the time-budget watchdog can write what ran
let buildAtStart = null // a --url run's deployed build (#822), fetched again when the run fails
let PLAN
try {
  PLAN = planRun({ shard: arg('shard'), nightlyPart: arg('nightly-part'), steps: arg('steps'), levels: arg('levels'), mobile: arg('mobile') !== undefined, skipDesktop: arg('skip-desktop') !== undefined, phone: arg('phone') !== undefined })
} catch (e) {
  console.error(`smoke: ${e.message}`)
  process.exit(2)
}
const has = (step) => PLAN.steps.has(step)
const PLAN_SIZE = PLAN.phone ? PHONE_SIZE : '1280x720'
const [PLAN_WIDTH, PLAN_HEIGHT] = PLAN_SIZE.split('x').map(Number)
const PLAN_VIEWPORT = { width: PLAN_WIDTH, height: PLAN_HEIGHT }
// --cpu-throttle <rate> (or the nightly `slow` part): the ride step on a slow machine (#536), CDP's CPU throttling for the ride (the boss step runs whole under it, #2241);
// records its longest frame and its frames of 100 ms or more per level, from the end of the warm-up (#541), into throttle.json (#539).
const CPU_THROTTLE = Number(arg('cpu-throttle', PLAN.cpuThrottle ?? 1))
// --gate-programs (or a nightly part with `gatePrograms`: `slow`, `pacing`, #539): a level whose run compiled a shader
// after its warm-up fails (`programGateProblem`). Otherwise the count is reported only.
const GATE_PROGRAMS = arg('gate-programs') !== undefined || !!PLAN.gatePrograms
// The nightly `slow` part (`gateLongFrames`, #848): a level whose throttled ride is over its budgets.json `throttle`
// ceiling on its longest frame fails (`throttleGateProblem`). Anywhere else the numbers are reported only.
const GATE_LONG_FRAMES = !!PLAN.gateLongFrames
fs.mkdirSync(OUT, { recursive: true })


/** Portals forbid requests to other origins (#88); a deployed --url isn't held to it. */
function collectErrors(page, errors) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error' && !ignored(m.text())) errors.push(`console: ${m.text()}`)
  })
  if (arg('url')) return
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (/^(https?|wss?):$/.test(url.protocol) && url.hostname !== 'localhost') errors.push(`other-origin request: ${r.url()}`)
  })
}

async function fontProblems(page) {
  const faces = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status }))
  })
  return ['Lobster', 'Big Shoulders']
    .filter((family) => !faces.some((f) => f.family === family && f.status === 'loaded'))
    .map((family) => `${family} font not loaded (${JSON.stringify(faces.filter((f) => f.family === family))})`)
}


/** Re-shoots the title into `file` until its 3D scene has drawn (a cold start can show it black) or `maxMs` runs out. */
async function captureTitleScene(page, file, maxMs) {
  const until = Date.now() + maxMs
  for (;;) {
    const scene = await imageStats(page, await page.screenshot({ path: file, timeout: SHOT_TIMEOUT }), TITLE_UI)
    if (!looksBlank(scene) || Date.now() >= until) return scene
    await page.waitForTimeout(1000)
  }
}

/** Px an enemy must reach to count as readable (MIN_ENEMY_PX in enemyReadability.ts). */
const READABLE_PX = 12
const MIN_READABLE = 2

const BUDGETS = JSON.parse(fs.readFileSync(new URL('../budgets.json', import.meta.url), 'utf8'))
const SCENE_BUDGETS = BUDGETS.scene
const PERF_GATE = !arg('no-perf-gate')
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
function fillPlaceholderBudget(section, id, measured, problems) {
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
function sceneBudgetCheck(id, stats) {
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
 * Readability probe: freeze game time, list on-screen enemies, and save a 4x
 * close-up of the largest one as `<id>-enemy.png` (for eyeballing rim light and
 * contrast). The level loop fails a ride with no enemy on screen, or fewer readable ones than min(MIN_READABLE, on screen).
 */
async function captureEnemyCloseup(page, id, ridePng) {
  try {
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
    const f = await page.evaluate(() => window.__SC_TEST__.frames)
    await page.waitForFunction((f0) => window.__SC_TEST__.frames >= f0 + 2, f, { timeout: SHOT_TIMEOUT })
    const list = await page.evaluate(() => window.__SC_TEST__.enemies())
    const summary = {
      onScreen: list.length,
      largestPx: list[0] ? Math.round(list[0].px) : 0,
      readable: list.filter((e) => e.px >= READABLE_PX).length,
      closeup: null,
    }
    // Skip enemies under the HUD (score top-left, timer top-right, mute bottom-right).
    const target = list.find((e) => e.x > 40 && e.x < 1240 && e.y > 100 && e.y < 650)
    if (target) {
      const half = Math.round(Math.min(120, Math.max(40, target.px * 1.5)))
      const x = Math.max(0, Math.min(1280 - 2 * half, Math.round(target.x - half)))
      const y = Math.max(0, Math.min(720 - 2 * half, Math.round(target.y - half)))
      const file = `${id}-enemy.png`
      // Crop the ride screenshot (the same frozen moment; another screenshot costs ~20 s on CI) and upscale it 4x (nearest).
      const big = await page.evaluate(async ([b64, x, y, size]) => {
        const img = new Image()
        img.src = `data:image/png;base64,${b64}`
        await img.decode()
        const c = document.createElement('canvas')
        c.width = size * 4
        c.height = size * 4
        const ctx = c.getContext('2d')
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(img, x, y, size, size, 0, 0, c.width, c.height)
        return c.toDataURL('image/png').split(',')[1]
      }, [ridePng.toString('base64'), x, y, 2 * half])
      fs.writeFileSync(path.join(OUT, file), Buffer.from(big, 'base64'))
      summary.closeup = { file, type: target.type, px: Math.round(target.px), distance: Math.round(target.distance) }
    }
    return summary
  } catch (e) {
    return { error: String(e?.message ?? e).split('\n')[0] }
  } finally {
    // Always resume time, or the combat phase that follows would run frozen.
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(1)).catch(() => {})
  }
}

const getStats = (page) => page.evaluate(() => window.__SC_TEST__.stats())

async function delayLevelChunk(page) {
  await page.route(/\/(LevelScene|world-\w+|medals)-[^/]*\.js$/, async (route) => {
    await new Promise((r) => setTimeout(r, LEVEL_CHUNK_DELAY_MS))
    await route.continue()
  })
}

/** `?e2e=1` starts a run in `playing` before its lazy scene is there: on a slow runner steps measured the composer alone (#464). */
const LEVEL_READY_MS = 60000
const levelReady = (page) =>
  page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: LEVEL_READY_MS, polling: 100 }).then(() => true, () => false)

/** `levelMedalIds`, `medalsWon` and `longestComboMedal` throw until the hook's lazy medals chunk has loaded (#1201). */
const medalsReady = (page) => page.waitForFunction(() => window.__SC_TEST__.medalsReady(), null, { timeout: 30000, polling: 100 })

async function startLevelReady(page, id) {
  await page.evaluate(([lid, seed]) => window.__SC_TEST__.startLevel(lid, seed), [id, SEED])
  return levelReady(page)
}
const NOT_LOADED = (id) => `the ${id} scene never loaded (levelReady)`


/**
 * Start level `id` and ride it (game time running, `rideRate` RIDE_RATE) in settled steps of RIDE_STEP level seconds
 * (`settledSteps.mjs`, #471) until the level timer reaches `seconds` and `minFrames` have rendered (FRAME_DEADLINE_MS
 * with no progress stops it whatever it waits on, `rideDeadline.mjs`, even a level that never registers waves: `levelTime`
 * is then undefined; stopped short of `seconds`, the ride's `stuck` says so), then freeze
 * game time and hand the ride back to the frame time in that same JS turn.
 * `stopAtLevelTime` stops the level timer, game clock and ride exactly at `seconds` (#487), and the settled steps make
 * it the same moment of the level on any runner: the same track point with the same enemies flown in.
 * `started`: the level is already started with game time frozen at its start (`tourShots`), so it isn't mounted twice.
 * `variant`: the run's `RideVariant` (`night`: the Night Ride, #829).
 */
async function rideToLevelTime(page, id, seconds, minFrames, { started = false, variant = 'day' } = {}) {
  const start = Date.now()
  await page.evaluate(([lid, seed, step, rate, target, minFrames, started, variant]) => {
    const s = window.__SC_TEST__
    // Caps a frame's level time once the ride hands it back (the shots and probe that follow).
    s.timerStepMax = step
    s.rideRate = rate
    s.stopAtLevelTime = target
    const f0 = s.frames
    s.rideRun = window.__SC_STEP_SETTLED__(step, (run) => {
      // To the frame, not in whole seconds: level 4's blizzard is shot at 24.7 s (#1203).
      const levelTime = s.rideLevelTime()
      run.frames = s.frames - f0
      // No step until the level's waves are registered (the scene, its timer and ride mount together), but only until the deadline (#535).
      if (levelTime == null && !run.overdue) return 'hold'
      run.levelTime = levelTime
      if (!run.overdue && (levelTime < target || run.frames < minFrames)) return
      run.stopFrame = s.frames
      s.setTimeScale(0)
      s.rideRate = null
      s.stopAtLevelTime = null
      return false
    })
    // Nobody shoots in the ride, so pests would whip every climber off its wall before the bystander check (belay duty, #1391).
    s.belayHunting = false
    if (!started) s.startLevel(lid, seed, variant)
    s.setTimeScale(1)
  }, [id, SEED, RIDE_STEP, RIDE_RATE, seconds, minFrames, started, variant])
  const deadline = createRideDeadline({ target: seconds, deadlineMs: FRAME_DEADLINE_MS, loadMs: LEVEL_READY_MS, now: start })
  let late = false
  for (;;) {
    await page.waitForTimeout(250)
    const r = await page.evaluate((overdue) => {
      const s = window.__SC_TEST__
      const run = s.rideRun
      run.overdue ||= overdue
      // The hook reads a frame's draw calls and triangles on the frame after it (#1014): the stopped frame's are in
      // once one more frame has run; read before that, the ride stats were the frame before the stop's, which a wave
      // mounted on the last held frame isn't in, so the same build sampled 77 or 95 draws in level 8 by the poll's timing.
      return { ...run, sampled: overdue || s.frames > run.stopFrame }
    }, late)
    if (r.done && r.sampled) {
      const ride = { frames: r.frames ?? 0, ms: Date.now() - start, levelTime: r.levelTime }
      // Stopped by the deadline short of `seconds`: what follows would probe the wrong moment of the level.
      if (late && r.levelTime != null && r.levelTime < seconds) ride.stuck = `ride stuck at ${r.levelTime.toFixed(1)} of ${seconds} s of level time: no progress in ${(FRAME_DEADLINE_MS / 1000).toFixed(0)} s`
      return ride
    }
    late ||= deadline.overdue(r, Date.now())
  }
}

/**
 * The level's intro tour (#675), pinned by `introAt` at its four marks with the level held at its start: at each, the
 * camera must be on the tour and over the ground, and at the landmark mark look at it. With `shots` (the nightly `tour`
 * step) each mark is also shot, `<id>-tour-{reveal,landmark,track,landing}.png`, and must not be blank: a full frame
 * capture costs ~15 s on a software renderer, which the PR's level shards can't carry (level 6 went 5.9 -> 10.3 min).
 * Starts the level held at its start from its first frame (the level timer, game clock and ride at 0: a `setTimeScale`
 * set before `startLevel` would not survive the run's mount), so the seat the tour lands on is the track's start;
 * the ride then goes on from that start (`rideToLevelTime`'s `started`).
 */
async function tourShots(page, id, { shots: shoot = false } = {}) {
  await page.evaluate(([lid, seed]) => {
    const t = window.__SC_TEST__
    t.timerStep = 0
    t.rideRate = 0
    t.startLevel(lid, seed)
  }, [id, SEED])
  if (!(await levelReady(page))) return { problems: [NOT_LOADED(id)], shots: null }
  const marks = await page.evaluate(() => {
    const t = window.__SC_TEST__
    t.setTimeScale(0)
    return t.intro.marks
  })
  if (!marks) return { problems: ['the intro tour reported no marks'], shots: null }
  const problems = []
  const shots = {}
  for (const name of ['reveal', 'landmark', 'track', 'landing']) {
    await page.evaluate((p) => { window.__SC_TEST__.introAt = p }, marks[name])
    await waitFrames(page, 1, { maxMs: 30000 })
    const at = await page.evaluate(() => ({ ...window.__SC_TEST__.intro }))
    const img = shoot ? await imageStats(page, await page.screenshot({ path: path.join(OUT, `${id}-tour-${name}.png`), timeout: SHOT_TIMEOUT })) : null
    shots[name] = { progress: marks[name], height: at.height, clearance: at.clearance, anchorAngle: at.anchorAngle }
    if (at.mode !== 'tour') problems.push(`tour ${name}: introAt did not pin the tour (camera "${at.mode}")`)
    else if (at.clearance < 0) problems.push(`tour ${name}: the camera is ${(-at.clearance).toFixed(1)} units under the ground`)
    if (img && looksBlank(img)) problems.push(`tour ${name}: the frame looks blank`)
  }
  if (shots.landmark.anchorAngle > 25) problems.push(`tour landmark: the view is ${shots.landmark.anchorAngle.toFixed(1)}° off the landmark`)
  await page.evaluate(() => { window.__SC_TEST__.introAt = null })
  return { problems, shots }
}

/** Poll `check()` until true; give up once `ms` passed *and* `frames` rendered, or at `ms` + FRAME_DEADLINE_MS. */
async function pollUntil(page, check, { ms, frames = MIN_FRAMES, pollMs = 500 }) {
  const start = Date.now()
  const f0 = await getFrames(page)
  for (;;) {
    if (await check()) return true
    const elapsed = Date.now() - start
    if (elapsed >= ms + FRAME_DEADLINE_MS) return false
    if (elapsed >= ms && (await getFrames(page)) - f0 >= frames) return false
    await page.waitForTimeout(pollMs)
  }
}

/**
 * Why a click at the centre fired nothing (#933): the phase, the level and run, the element under the centre, the
 * bullets, and the hook's `runLog` changes (what started each run). Two CI failures on level 5 ended in a level-1 run
 * (a golden-balloon kill, fireworks), so the page had left the run under test.
 */
async function runReport(page, id, vp) {
  return page.evaluate(([id, x, y]) => {
    const t = window.__SC_TEST__
    const el = document.elementFromPoint(x, y)
    const at = el ? `<${el.tagName.toLowerCase()}${el.className ? ` class="${el.className}"` : ''}>` : 'nothing'
    const log = t.runLog.slice(-6).map((e) => `${e.ms} ms f${e.frame} ${e.phase} ${e.level ?? '-'} from ${e.from}`).join(' | ')
    const screens = ['.hud-score', '.title-logo', '.level-select-header', '.loading-screen', '.pause-screen', '.results-screen']
      .filter((sel) => document.querySelector(sel)).join(' ') || 'none'
    return `expected ${id}; phase ${t.phase()}, level ${t.stats().currentLevel ?? '-'}, screens ${screens}, at centre ${at}, bullets ${JSON.stringify(t.bullets())}; run log: ${log}`
  }, [id, vp.width / 2, vp.height / 2])
}

/**
 * Play: autofire for a few seconds, then killNearest(5) and screenshot the
 * explosions; then force results and screenshot.
 *
 * Autofire runs first so it has on-screen targets (some levels only have ~4 in
 * view, which killNearest(5) would wipe out). The kills come last because
 * explosions/popups fade after ~1-1.5 s of real time, which at ~1 fps is one or
 * two frames, so they are captured on the very next rendered frame.
 * With `frenzy` (the first level) the kills enter the 5× combo tier: <id>-combat.png
 * must show the "×5 FRENZY" flash during its slow-mo, and on a level with fireworks
 * (Theme Park) the 15+ streak's firework burst, held on screen. The kill's death effect
 * (its enemy type's style, not the default fireball) must be live in the shot.
 * `shot`, `results` and `share` run the steps of those names on this page (#372).
 */
async function playLevel(page, id, { frenzy = false, leaderboard = false, online = null, shot: freshShot = false, results: resultsScreen = false, share = false, falls: fallsStep = false } = {}) {
  const problems = []
  // Hold the level timer for every check below (the game clock still runs): however long they take on a slow runner,
  // the run can't time out and no wave or boss comes due under them. Released in the turn that ends the level.
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })
  problems.push(...(await bystanderProblems(page, id)))
  // Desktop mouse: one real click at the screen centre must fire through pointer input.
  const beforeClick = await getStats(page)
  const vp = page.viewportSize()
  if (beforeClick.phase !== 'playing' || beforeClick.currentLevel !== id) problems.push(`the page left the ${id} run before combat (${await runReport(page, id, vp)})`)
  await page.mouse.move(vp.width / 2, vp.height / 2)
  await page.mouse.down()
  await page.mouse.up()
  await waitFrames(page, 1, { maxMs: 4000, pollMs: 40 })
  const atStart = await getStats(page)
  const mouseShots = atStart.shotsFired - beforeClick.shotsFired
  if (mouseShots === 0) problems.push(`mouse click fired no shot (${await runReport(page, id, vp)})`)
  await page.evaluate(() => window.__SC_TEST__.autoFire(true))
  const fire = await waitFrames(page, COMBAT_MIN_FRAMES, { minMs: COMBAT_SECONDS * 1000, maxMs: COMBAT_SECONDS * 6000 })
  const afterFire = await getStats(page)
  // Hit feedback: stop autofire (so its kicks don't mask the settle check), hold
  // the muzzle flash / hitmarker, then killNearest fires one real shot and
  // resolves the hits. enemy:killed (gold hitmarker, explosion) follows the
  // ~80 ms kill pop, so wait for the kill event before the screenshot.
  const killsBefore = await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.autoFire(false)
    s.holdFeedback = true
    return s.combat.kills
  })
  // With `frenzy`, a 14-kill chain is primed (in the same JS turn) so the first kill enters 5× and its slow-mo.
  const nearestKilled = await page.evaluate((primed) => {
    const s = window.__SC_TEST__
    if (primed) s.primeCombo(primed)
    return s.killNearest(5)
  }, frenzy ? FRENZY_PRIME : 0)
  let killEvents = killsBefore
  let killCheckSkipped = null
  if (nearestKilled > 0) {
    const deadline = Date.now() + 20000
    while (Date.now() < deadline && killEvents <= killsBefore) {
      await page.waitForTimeout(30)
      const c = await page.evaluate(() => ({ kills: window.__SC_TEST__.combat.kills, phase: window.__SC_TEST__.phase() }))
      killEvents = c.kills
      // An ended level never finishes the kill pop, so it can't be judged then
      // (with COMBAT_STEP_MAX capping level time this needs a stalled page).
      if (c.phase !== 'playing') { killCheckSkipped = c.phase; break }
    }
  } else {
    await waitFrames(page, 1, { maxMs: 5000, pollMs: 30 })
  }
  let frenzyShown = null
  if (frenzy && nearestKilled > 0 && !killCheckSkipped) {
    frenzyShown = await page
      .waitForFunction(() => {
        const el = document.querySelector('.hud-frenzy')
        return el && Number(getComputedStyle(el).opacity) > 0.98 && window.__SC_TEST__.stats().timeScale < 0.5
      }, null, { timeout: 20000, polling: 100 })
      .then(() => true, () => false)
  }
  // Theme Park: the primed streak passes 15, so a pair of fireworks goes up (#182); hold a burst in frame.
  let fireworks = await page.evaluate(() => window.__SC_TEST__.fireworks())
  if (fireworks.mounted && frenzy && nearestKilled > 0 && !killCheckSkipped) {
    const burstShown = await page
      .waitForFunction(() => {
        const f = window.__SC_TEST__.fireworks()
        return f.burstsLive > 0 && f.lastBurst?.onScreen
      }, null, { timeout: 30000, polling: 100 })
      .then(() => true, () => false)
    fireworks = await page.evaluate(() => window.__SC_TEST__.fireworks())
    if (!burstShown) problems.push(`no firework burst on screen after a 15+ streak (launched ${fireworks.launched}, bursts ${fireworks.bursts}, live ${fireworks.burstsLive})`)
  }
  // The kill's death effect (#29): its type's style, held mid-spread by holdFeedback.
  let deaths = await page.evaluate(() => window.__SC_TEST__.deaths())
  if (nearestKilled > 0 && !killCheckSkipped && killEvents > killsBefore) {
    const live = await page
      .waitForFunction(() => window.__SC_TEST__.deaths().live > 0, null, { timeout: 20000, polling: 100 })
      .then(() => true, () => false)
    deaths = await page.evaluate(() => window.__SC_TEST__.deaths())
    if (!live) problems.push(`no death effect live on the kill frame (spawned ${deaths.spawned})`)
    // killStyle, not lastStyle: an ambient burst after the kill (level 7's repair drone welding off-screen) is not the kill's (#1905).
    else if (deaths.killStyle === 'bossPart' || deaths.killStyle === 'custom') problems.push(`kill used the ${deaths.killStyle} death effect, not its enemy type's`)
  }
  await page.screenshot({ path: path.join(OUT, `${id}-combat.png`), timeout: SHOT_TIMEOUT })
  const combat = await getStats(page)
  if (frenzyShown === false) {
    problems.push(`a kill entering 5× showed no FRENZY flash + slow-mo (combo ${combat.combo}, ×${combat.multiplier}, timeScale ${combat.timeScale.toFixed(2)})`)
  }
  // The gun's aim is checked on the frozen fresh shot (freshShotProblems): here the
  // target and the recoil depend on frame timing (#158).
  const weapon = await weaponProblems(page, 'desktop', { aim: false })
  problems.push(...weapon.problems)
  // That box depends on which enemy the last shot hit and how wide the meter was then (#1079): the HUD
  // check proper is the sweep's fixed aims, game time frozen, under the widest live meter (5x, two digits).
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  problems.push(...(await weaponAimSweepProblems(page, 'desktop', COMBO_WIDEST_PRIME)))
  if (id === 'level1') problems.push(...(await showstopperHudProblems(page, 'desktop', [[960, 540], [1280, 720]], { stamp: true })).problems)
  if (id === 'level1') problems.push(...(await hudCallProblems(page, 'desktop', [[960, 540], [1440, 900]])).problems)
  // 4:3 (#1083): the row between the meter and the mute button is too short for the full-size gun.
  const desktopViewport = page.viewportSize()
  await page.setViewportSize({ width: 1024, height: 768 })
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  problems.push(...(await weaponAimSweepProblems(page, 'desktop 1024x768', COMBO_WIDEST_PRIME)))
  await page.screenshot({ path: path.join(OUT, `${id}-weapon-4x3.png`), timeout: SHOT_TIMEOUT })
  await page.setViewportSize(desktopViewport)
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  // Release the hold and let the trauma decay; it must return exactly to 0.
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })
  const settleStart = await getFrames(page)
  const settleDeadline = Date.now() + 30000
  const readShake = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    return { frames: s.frames, ...s.cameraTranslation, trauma: s.cameraTrauma.current, traumaMax: s.cameraTrauma.max, weight: s.cameraWeight }
  })
  let shake = await readShake()
  while (Date.now() < settleDeadline) {
    await page.waitForTimeout(250)
    const now = await readShake()
    shake = now
    if (now.frames - settleStart >= 5 && now.current === 0 && now.trauma === 0) break
  }
  const counts = await page.evaluate(() => window.__SC_TEST__.combat)
  const audio = await audioBurstProblems(page, 'desktop')
  problems.push(...audio.problems)
  const shot = await freshShotProblems(page, id, { fresh: freshShot })
  problems.push(...shot.problems)
  const pad = freshShot && id === 'level1' ? await gamepadProblems(page, id) : null
  if (pad) problems.push(...pad.problems)
  const ghost = freshShot && id === 'level1' ? await ghostProblems(page, id) : null
  if (ghost) problems.push(...ghost.problems)
  // These checks are about the level's waves: its boss (slams, weak points, its own death style) is the boss step's.
  const played = await page.evaluate(() => ({ levelTime: window.__SC_TEST__.nextWave()?.levelTime ?? null, boss: window.__SC_TEST__.boss().stage }))
  if (played.boss !== 'none' && played.boss !== 'waiting') problems.push(`the boss arrived during play (stage ${played.boss} at ${played.levelTime?.toFixed(1)} s of level time)`)

  const photo = await ridePhotoProblems(page, id)
  problems.push(...photo.problems)
  if (fallsStep) problems.push(...(await fallsShot(page, id)).problems)
  // The kill below needs an enemy still in play: level 1's balloons slip away (#1059), so wait for one if none is up.
  if (resultsScreen && (await page.evaluate(() => window.__SC_TEST__.enemyScreenPoints(1).length === 0))) {
    await frozenEnemyTarget(page)
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  }
  if (resultsScreen) await medalsReady(page)
  // With `leaderboard`, seed nine entries so this run places 4th, in the same turn as the end so the score can't move.
  const seeding = await page.evaluate(
    ([lid, seed, endpoint, medal]) => {
      const t = window.__SC_TEST__
      t.holdLevelTime = false
      const phase = t.phase()
      if (phase !== 'playing') return { frames: t.frames, phase, rank: null }
      // #879: the results board needs a score to show (one kill) and a medal: the world's set piece sends its word (#2463).
      let noKill = false
      let golden = null
      if (medal) {
        t.primeWorldMedal()
        noKill = t.killNearest(1) === 0
        // #1304: the world's hidden golden target is out, and hitting it wins its Hidden Gold (the board shows and saves it below).
        // A stray bullet of the shot steps (the pad's RT stream flies on past its balloon) may have won it already: then it is gone.
        golden = t.medalsWon().includes('hiddenGold')
          ? { earlier: true, won: true }
          : { out: t.sight().goldenTarget !== null, hit: t.hitGoldenTarget(), won: t.medalsWon().includes('hiddenGold') }
      }
      const score = Math.round(t.stats().score)
      const seeded = seed && score > 0
      const above = [3000, 2000, 1000].map((d) => score + d)
      if (seeded) {
        if (endpoint) t.onlineBoard(endpoint)
        const below = [0.6, 0.5, 0.4, 0.3, 0.2, 0.1].map((f) => Math.max(1, Math.floor(score * f)))
        const row = (s, i) => ({ initials: 'CPU', score: s, stars: 1, date: i + 1 })
        t.setLeaderboards({ [lid]: [...above, ...below].map(row) }, 'AAA')
      }
      t.endLevel()
      return { frames: t.frames, phase, rank: seeded ? above.length : null, noKill, golden }
    },
    [id, leaderboard, online ? ONLINE_ENDPOINT : null, resultsScreen],
  )
  // With the level timer held this can't happen; if it does, say so instead of failing the board checks on it.
  if (seeding.phase !== 'playing') problems.push(`level left play (${seeding.phase}) before the results checks, with the level timer held`)
  if (seeding.noKill) problems.push('no enemy left to score on (killNearest found none)')
  if (seeding.golden && !seeding.golden.earlier && !(seeding.golden.out && seeding.golden.hit && seeding.golden.won))
    problems.push(`hidden golden target ${JSON.stringify(seeding.golden)}, expected out, hit and its Hidden Gold won`)
  const seededRank = seeding.rank
  // App uses AnimatePresence mode="wait": the HUD fades out, the results fade in, then the reveal plays
  // (its 3.5 s of stages timed from its start, so slow frames don't add to every stage: #2054).
  // Waited on in frames as well as seconds (`revealWait.mjs`, #1203).
  const revealFrom = Date.now()
  const framesFrom = seeding.frames
  const wait = createRevealWait({ frames: framesFrom, now: revealFrom })
  let reveal
  for (;;) {
    reveal = await page.evaluate((resultsScreen) => {
      const { frames, phase } = window.__SC_TEST__
      if (!resultsScreen) return { frames, done: phase() === 'results', state: '' }
      const el = document.querySelector('.results-screen')
      if (!el) return { frames, done: false, state: 'no .results-screen' }
      let opacity = 1
      for (let n = el; n; n = n.parentElement) opacity = Math.min(opacity, Number(getComputedStyle(n).opacity))
      const sequence = el.getAttribute('data-sequence')
      // Which part never came, so a red run says whether the screen, its reveal or its fade-in is the slow one.
      return { frames, done: sequence === 'done' && opacity >= 0.98, state: `sequence ${sequence}, opacity ${opacity.toFixed(2)}` }
    }, resultsScreen)
    if (reveal.done || wait.over(reveal.frames, Date.now())) break
    await page.waitForTimeout(250)
  }
  const resultsShown = reveal.done
  const revealMs = Date.now() - revealFrom
  const revealFrames = reveal.frames - framesFrom
  if (resultsScreen && photo.result?.taken) {
    const developed = await ridePhotoDeveloped(page)
    problems.push(...developed.problems)
    Object.assign(photo.result, developed.photo)
  }
  if (resultsScreen) {
    // Let the buttons' fade-in settle (a frame can take ~1 s headless) before the screenshot.
    await page.waitForTimeout(1500)
    await page.screenshot({ path: path.join(OUT, `${id}-results.png`), timeout: SHOT_TIMEOUT })
  }
  const end = await getStats(page)
  const results = resultsScreen ? await resultsScreenProblems(page, id, end, { share }) : { problems: [], screen: null }
  problems.push(...results.problems)
  // The board is the same on every level: once is enough.
  if (resultsScreen && resultsShown && id === 'level1') problems.push(...(await entryRowProblems(page)))
  if (results.screen && resultsShown) Object.assign(results.screen, { revealMs, revealFrames })
  if (seededRank !== null) {
    const entry = await leaderboardEntryProblems(page, id, seededRank, online, Math.round(end.score))
    problems.push(...entry.problems)
    results.screen.entry = entry.result
  }
  if (frenzy) problems.push(...(await resultsEnterProblems(page, results.screen)))

  if (combat.kills === 0) problems.push('no kills (enemies missing or unhittable?)')
  // Only meaningful when something was on screen to aim at.
  if (atStart.onScreenEnemies > 0 && afterFire.shotsFired - atStart.shotsFired === 0) problems.push('autofire never fired at on-screen enemies')
  if (end.phase !== 'results' || !resultsShown)
    problems.push(`results screen not shown (phase "${end.phase}"${resultsShown || !reveal.state ? '' : `, ${reveal.state} after ${(revealMs / 1000).toFixed(1)} s, ${revealFrames} frames`})`)
  if (nearestKilled > 0 && killEvents <= killsBefore && !killCheckSkipped) problems.push('killNearest hits did not produce an enemy:killed event')
  // Kill feedback is rotation-only (#65): the camera never leaves the track pose.
  if (shake.max > 1e-6) problems.push(`camera translated ${shake.max.toFixed(3)} units off the track pose`)
  if (shake.current !== 0) problems.push(`camera not back on the track pose (${shake.current})`)
  if (shake.traumaMax > 1 + 1e-6) problems.push(`kill trauma ${shake.traumaMax.toFixed(2)}° > 1°`)
  if (shake.trauma !== 0) problems.push(`kill trauma did not decay to 0 (${shake.trauma}°)`)
  const w = shake.weight
  problems.push(...cameraWeightProblems(w))
  return {
    problems,
    combat: {
      nearestKilled,
      autofireKills: afterFire.kills - atStart.kills,
      shotsFired: afterFire.shotsFired - atStart.shotsFired,
      mouseShots,
      autofireFrames: fire.frames,
      autofireSeconds: fire.ms / 1000,
      liveEnemies: combat.liveEnemies,
      onScreenAtStart: atStart.onScreenEnemies,
      onScreenBeforeKills: afterFire.onScreenEnemies,
      combo: combat.combo,
      multiplier: combat.multiplier,
      frenzy: frenzyShown === null ? null : { shown: frenzyShown, timeScale: combat.timeScale },
      fireworks: fireworks.mounted ? fireworks : null,
      deaths,
      translationMax: shake.max,
      translationIdle: shake.current,
      traumaMaxDeg: shake.traumaMax,
      cameraWeight: w,
      weapon: weapon.box,
      events: counts,
      // Set (to the phase) when the level timed out before the kill event could land.
      killCheckSkipped,
      audioBurst: audio.burst,
      freshShot: shot.result,
      gamepad: pad?.result ?? null,
      ghost: ghost?.result ?? null,
      ridePhoto: photo.result,
      endLevelTime: played.levelTime,
    },
    kills: combat.kills,
    score: combat.score,
    results: results.screen,
  }
}

/** Track fraction short of the photo marker the ride is put at: it must then ride past it (#701). */
const PHOTO_APPROACH = 0.03
/** Frames the ride is held frozen after the jump, so the jumped-to place has drawn before it moves on. */
const PHOTO_SETTLE_FRAMES = 5
/**
 * Most ride seconds a frame rides past the marker, whatever the runner's frame time (#1725): on the frame time a ~1.5 s
 * CI frame rode ~0.04 of the track, near the 0.05 step `passedPhoto` reads as a jump, never a pass.
 */
const PHOTO_RIDE_STEP = 0.2
/**
 * The ride after the jump stops waiting once the car is this far past the marker (the photo was missed) or after
 * PHOTO_RIDE_FRAMES frames. A frame count alone failed level 9 (7 Dec, #1760): its ride is slow at the marker, and 30
 * frames at the 0.2 s step covered 0.026 of the 0.03 approach.
 */
const PHOTO_PAST_MARKER = 0.01
/** Most frames ridden after the jump: enough for the slowest ride to cover the approach at the step, several times. */
const PHOTO_RIDE_FRAMES = 150
/** No frame drawn in this long is a stalled page, not a slow runner: the photo step stops waiting. */
const PHOTO_STALL_MS = 60000
/**
 * Most ms writing the photo's moment may take on the marker's frame (#701: the camera, the level time and the enemy
 * parts in view, written in place). The ride renders nothing for the photo; it is developed behind the results.
 */
const PHOTO_POSE_MAX_MS = 8

/** Polls `read` (in the page: `{ done, frames }`) until done or `frames` more frames are drawn; the last read, with `drawn`. */
async function waitPhotoFrames(page, read, frames) {
  let last = await page.evaluate(read)
  const f0 = last.frames
  let drawnAt = Date.now()
  while (!last.done && last.frames - f0 < frames && Date.now() - drawnAt <= PHOTO_STALL_MS) {
    await page.waitForTimeout(100)
    const now = await page.evaluate(read)
    if (now.frames !== last.frames) drawnAt = Date.now()
    last = now
  }
  return { ...last, drawn: last.frames - f0 }
}

/**
 * The on-ride photo's moment (#701): unless the ride already passed the level's marker, put it just short and let it
 * ride past. The flash must show and writing the moment stay under `PHOTO_POSE_MAX_MS`; the photo itself is the results
 * screen's (`ridePhotoDeveloped`).
 */
async function ridePhotoProblems(page, id) {
  // Jumped frozen, so `RidePhoto` sees the car short of the marker before it passes: one frame doing both reads as a jump.
  const start = await page.evaluate((approach) => {
    const s = window.__SC_TEST__
    if (s.ridePhoto.at == null) return null
    const taken = s.ridePhoto.taken
    if (!taken) {
      s.ridePhoto.flashed = false
      s.setTimeScale(0)
      s.rideTo = Math.max(0, s.ridePhoto.at - approach)
    }
    return { taken, rideRate: s.rideRate, timerStepMax: s.timerStepMax }
  }, PHOTO_APPROACH)
  if (!start) return { problems: ['on-ride photo: no marker (RidePhoto not mounted)'], result: null }
  let jumpedTo = null
  let ride = null
  if (!start.taken) {
    await waitPhotoFrames(page, () => ({ done: false, frames: window.__SC_TEST__.frames }), PHOTO_SETTLE_FRAMES)
    jumpedTo = await page.evaluate((step) => {
      const s = window.__SC_TEST__
      s.rideRate = 1
      s.timerStepMax = step
      s.setTimeScale(1)
      return s.rideProgress
    }, PHOTO_RIDE_STEP)
    ride = await waitPhotoFrames(
      page,
      new Function(`const s = window.__SC_TEST__; return { done: s.ridePhoto.taken || s.rideProgress > s.ridePhoto.at + ${PHOTO_PAST_MARKER}, frames: s.frames }`),
      PHOTO_RIDE_FRAMES,
    )
    await page.evaluate(({ rideRate, timerStepMax }) => {
      window.__SC_TEST__.rideRate = rideRate
      window.__SC_TEST__.timerStepMax = timerStepMax
    }, start)
  }
  const flashed = start.taken
    ? null
    : (await waitPhotoFrames(page, () => ({ done: window.__SC_TEST__.ridePhoto.flashed, frames: window.__SC_TEST__.frames }), PHOTO_SETTLE_FRAMES)).done
  const result = await page.evaluate(() => ({ ...window.__SC_TEST__.ridePhoto, avgFrameMs: window.__SC_TEST__.avgFrameMs }))
  const problems = []
  if (!result.taken) {
    const now = await page.evaluate(() => window.__SC_TEST__.rideProgress)
    problems.push(`on-ride photo not taken (marker at track ${result.at?.toFixed(4)}, ride at ${now.toFixed(4)}; jumped to ${jumpedTo?.toFixed(4)}, ${ride?.drawn} frames ridden)`)
  } else {
    if (flashed === false) problems.push('on-ride photo: no flash on screen')
    if (result.poseMs > PHOTO_POSE_MAX_MS) problems.push(`on-ride photo: writing its moment took ${result.poseMs.toFixed(1)} ms, over ${PHOTO_POSE_MAX_MS} (${result.parts} enemy parts)`)
  }
  return { problems, result: { ...result, flash: flashed, id } }
}

/** Where `<id>-falls*.png` look from: the car behind the curtain's chord, the shrine's back wall ahead (#1416). */
const FALLS_SHOT_AT = 0.476
/** Where the car is held while the gate's glyph is shot: inside its window (`sluice.ts` `GATE_WINDOW`). */
const FALLS_GATE_AT = 0.3

/**
 * Shut the falls (#1416), on a level with a sluice gate: from behind the curtain with the gate open, the sheet must
 * still run (`<id>-falls-open.png`); shot shut, it must run dry and the shrine's masks wake on screen (`<id>-falls.png`).
 */
async function fallsShot(page, id) {
  if (!(await page.evaluate(() => window.__SC_TEST__.sluice()))) return { problems: [], result: null }
  const problems = []
  const freezeAt = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.setTimeScale(0); window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 4, { maxMs: 20000, pollMs: 100 })
  }
  const shoot = async (name) => imageStats(page, await page.screenshot({ path: path.join(OUT, `${id}-${name}.png`), timeout: SHOT_TIMEOUT }))
  await freezeAt(FALLS_SHOT_AT)
  const open = { ...(await page.evaluate(() => window.__SC_TEST__.sluice())), image: await shoot('falls-open') }
  if (open.shutAt !== null || open.dryFront > 0) problems.push(`falls: the sheet is not running with the gate open (${JSON.stringify(open)})`)
  if (looksBlank(open.image)) problems.push('falls: the open shot looks blank')
  await freezeAt(FALLS_GATE_AT)
  const shut = await page.evaluate(() => window.__SC_TEST__.shutFalls())
  if (!shut) problems.push(`falls: the gate didn't shut at track ${FALLS_GATE_AT}`)
  // The sheet dries over level time (`DRY_S`): release the held timer, stopped exactly at `dryAt` (the masks' wake), then
  // go behind it. Waiting on the sheet's front instead held the timer wherever the poll caught it: on a slow runner
  // that was the first frame past front 1, short of `dryAt` (#1700). The shrine publishes `dryAt` on its next frame.
  await page.waitForFunction(() => window.__SC_TEST__.sluice().dryAt !== null, null, { timeout: 20000, polling: 100 }).catch(() => {})
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.stopAtLevelTime = s.sluice().dryAt
    s.holdLevelTime = false
    s.setTimeScale(1)
  })
  await page.waitForFunction(() => { const f = window.__SC_TEST__.sluice(); return f.dryAt !== null && f.levelTime >= f.dryAt }, null, { timeout: 30000, polling: 100 }).catch(() => {})
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true; window.__SC_TEST__.stopAtLevelTime = null })
  await freezeAt(FALLS_SHOT_AT)
  const dry = { ...(await page.evaluate(() => window.__SC_TEST__.sluice())), image: await shoot('falls') }
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  if (dry.dryFront < 1) problems.push(`falls: the sheet didn't run dry (front ${dry.dryFront.toFixed(2)})`)
  if (!dry.masksLive || dry.masksOnScreen < 4) problems.push(`falls: the shrine's masks aren't up behind the dry falls (live ${dry.masksLive}, ${dry.masksOnScreen} on screen)`)
  if (looksBlank(dry.image)) problems.push('falls: the dry shot looks blank')
  return { problems, result: { open, dry } }
}

/** The run's photo, developed behind the results (#701): its JPEG must arrive, at most 1280 px on its longer side. */
async function ridePhotoDeveloped(page) {
  const developed = await page
    .waitForFunction(() => window.__SC_TEST__.ridePhoto.bytes != null, null, { timeout: 30000, polling: 100 })
    .then(() => true, () => false)
  const p = await page.evaluate(() => window.__SC_TEST__.ridePhoto)
  const photo = { width: p.width, height: p.height, bytes: p.bytes }
  if (!developed) return { problems: [`on-ride photo not developed behind the results (moment taken: ${p.taken})`], photo }
  if (Math.max(p.width, p.height) > 1280 || p.bytes < 5000) return { problems: [`on-ride photo is ${p.width}x${p.height}, ${p.bytes} bytes`], photo }
  return { problems: [], photo }
}

/**
 * Shader programs compiled after the level's warm-up, over the whole ride (#536): each a shader the warm-up missed,
 * a hitch on a slow GPU driver (Safari compiles on first draw). Failed only under GATE_PROGRAMS.
 */
function programsAfterWarmup(page) {
  return page.evaluate(() => {
    const s = window.__SC_TEST__
    const moments = s.programGrowth
    return { warmup: s.shaderWarmup?.programs ?? null, added: moments.reduce((n, m) => n + m.added, 0), moments }
  })
}

function throttleSummary(t) {
  return t ? ` cpu ${t.rate}x: longest frame ${t.maxMs.toFixed(0)} ms, frames of 100 ms or more: ${t.count}` : ''
}

function programGrowthSummary(p) {
  if (!p) return ''
  const at = growthMoments(p)
  return ` programs after warm-up: +${p.added}${at ? ` ${at}` : ''}`
}

function gatePrograms(problems, p) {
  const problem = GATE_PROGRAMS ? programGateProblem(p) : null
  if (problem) problems.push(problem)
}

/** Largest screen radius a drawn bullet may have, as a fraction of the canvas height (#165). */
const BULLET_SCREEN_CAP = 0.02

/** Bullets under the cap since load (#165); with `fresh` (the `shot` step) one frozen real shot drawn at the muzzle tip, then <id>-shot.png mid-flight. */
async function freshShotProblems(page, id, { fresh }) {
  const problems = []
  const read = () => page.evaluate(() => ({ bullets: window.__SC_TEST__.bullets(), weapon: window.__SC_TEST__.weapon }))
  const capProblem = (frac, what) => {
    if (frac > BULLET_SCREEN_CAP) problems.push(`${what} covered ${(frac * 100).toFixed(1)}% of the canvas height (cap ${BULLET_SCREEN_CAP * 100}%)`)
  }
  capProblem((await read()).bullets.maxScreenFrac, 'a bullet')
  if (!fresh) return { problems, result: null }
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') return { problems, result: { skipped: true } }

  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.setTimeScale(0)
    s.bulletStep = 0
    s.holdFeedback = true
  })
  await page.waitForTimeout(100) // past the pool's 60 ms fire delay
  const fired = await page.evaluate(() => window.__SC_TEST__.fireShot(0.25, 0.15))
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  const atMuzzle = await read()
  // Two 40 ms steps of flight, then freeze again for the screenshot.
  await page.evaluate(() => { window.__SC_TEST__.bulletStep = 0.04 })
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  await page.evaluate(() => { window.__SC_TEST__.bulletStep = 0 })
  await waitFrames(page, 1, { maxMs: 8000, pollMs: 40 })
  await page.screenshot({ path: path.join(OUT, `${id}-shot.png`), timeout: SHOT_TIMEOUT })
  const inFlight = await read()
  const jump = await aimJumpCheck(page, read)
  problems.push(...jump.problems)
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.bulletStep = null
    s.holdFeedback = false
    s.setTimeScale(1)
  })

  const { bullets, weapon } = atMuzzle
  const result = {
    fired, muzzleFrac: bullets.screenFrac, flightFrac: inFlight.bullets.screenFrac, maxScreenFrac: inFlight.bullets.maxScreenFrac,
    tipDistPx: null, aimErrorDeg: null, aimJump: jump.result,
  }
  // Gun aim (#65) on this shot: fixed aim point, time frozen, recoil held at its peak, so the angle is repeatable (#158).
  if (fired && weapon) {
    const p = weaponAimProblem(weapon, 'desktop')
    if (p) problems.push(p)
    result.aimErrorDeg = weapon.aimErrorDeg
  }
  if (!fired) problems.push('fresh shot: fireShot() fired nothing')
  else if (!bullets.newest) problems.push('fresh shot: no bullet drawn in front of the camera')
  else if (weapon) {
    result.tipDistPx = Math.hypot(bullets.newest.x - weapon.tipX, bullets.newest.y - weapon.tipY)
    const maxPx = 0.08 * Math.min(weapon.width, weapon.height)
    if (result.tipDistPx > maxPx) problems.push(`fresh shot drawn ${result.tipDistPx.toFixed(0)} px from the muzzle tip (> ${maxPx.toFixed(0)})`)
  }
  capProblem(bullets.screenFrac, 'the fresh shot at the muzzle')
  capProblem(inFlight.bullets.maxScreenFrac, 'a bullet in flight')
  return { problems, result }
}

/** Right of the centre and a little high: clear of the player's reticle, which the smoke leaves mid-screen. */
const GHOST_AT = { x: 0.62, y: 0.45 }

/** A ghost aiming at `at` for 60 s, in src/combat/ghost.ts's format: `1;stepMs;base64`, three bytes a sample (x 10 bits, y 10, flags 2). */
function ghostAimingAt(at) {
  const x = Math.round(at.x * 1023)
  const y = Math.round(at.y * 1023)
  return `1;50;${btoa(String.fromCharCode(x & 255, (x >> 8) | ((y & 63) << 2), y >> 6).repeat(1200))}`
}

/** Where the ghost crosshair is, 0..1 of the view, and its opacity. */
const readGhost = (page) => page.evaluate(() => {
  const el = document.querySelector('.ghost-crosshair')
  const r = el?.getBoundingClientRect()
  return {
    shown: !!el && !el.hidden,
    x: r ? r.left / window.innerWidth : null,
    y: r ? r.top / window.innerHeight : null,
    opacity: el ? Number(getComputedStyle(el).opacity) : null,
  }
})

/** What's wrong with a ghost crosshair `seen` that should be drawn at `GHOST_AT`, translucent. */
function ghostSeenProblems(seen, what) {
  if (!seen.shown) return [`ghost: ${what} drew no ghost crosshair`]
  const problems = []
  if (Math.abs(seen.x - GHOST_AT.x) > 0.01 || Math.abs(seen.y - GHOST_AT.y) > 0.01) {
    problems.push(`ghost: drawn at (${seen.x.toFixed(2)}, ${seen.y.toFixed(2)}) of the view, not its recorded aim (${GHOST_AT.x}, ${GHOST_AT.y})`)
  }
  if (!(seen.opacity > 0.2 && seen.opacity < 0.9)) problems.push(`ghost: opacity ${seen.opacity}, not translucent`)
  return problems
}

/**
 * Ghost replay (#844): a ghost stored for the level as a best run's would be, aiming at `GHOST_AT` throughout, then a
 * pause and back (the ghost loads as play starts), game time frozen. Its ring must show there, translucent;
 * `<id>-ghost.png` is it beside the player's reticle. The ghost is removed after, so the run's end must store its own
 * (`resultsScreenProblems`).
 */
async function ghostProblems(page, id) {
  const problems = []
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') return { problems, result: { skipped: true } }
  await page.evaluate(([lid, ghost]) => {
    localStorage.setItem(`shootercoaster-ghost:${lid}`, ghost)
    const s = window.__SC_TEST__
    s.setTimeScale(0)
    s.setPhase('paused')
  }, [id, ghostAimingAt(GHOST_AT)])
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  await waitFrames(page, 3, { maxMs: 8000, pollMs: 40 })
  const seen = await readGhost(page)
  await page.screenshot({ path: path.join(OUT, `${id}-ghost.png`), timeout: SHOT_TIMEOUT })
  await page.evaluate((lid) => {
    localStorage.removeItem(`shootercoaster-ghost:${lid}`)
    window.__SC_TEST__.setTimeScale(1)
  }, id)
  problems.push(...ghostSeenProblems(seen, 'a seeded ghost'))
  return { problems, result: seen }
}

/** Game seconds `frozenEnemyTarget` plays on, whatever the wall clock says, before it reports no enemy. */
const SEARCH_GAME_S = 8

/**
 * The nearest on-screen enemy with game time frozen, or null. A slow runner (#919: 21 frames in 8.6 s) can freeze
 * the ride between waves with nothing on screen, so game time runs until an enemy shows (up to 20 s wall clock),
 * then freezes and reads it again once the frozen frame has rendered. The combat checks hold the level timer, so no
 * wave comes due: when they have shot every enemy in view, the search lets the level timer run too (#1028: on a slow
 * runner it found nothing for 20 s at a held 11 s of level1), and holds it again as it returns. Level 1's balloons slip
 * away a few game seconds after they are seen (#1059), so on a slow runner the screen can be empty until the next wave:
 * past 20 s the search goes on (up to 90 s) while that wave is not yet in and a few seconds old.
 * `shootable`: only an enemy the rider can shoot (`shootablePoints`: not tiny, not behind the world), with its `hitPx`.
 */
async function frozenEnemyTarget(page, { shootable = false } = {}) {
  const start = Date.now()
  const held = await page.evaluate(() => window.__SC_TEST__.holdLevelTime)
  let waitFor = null
  let firstLevelTime = null
  try {
    for (;;) {
      await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
      await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
      const [target] = await page.evaluate((s) => (s ? window.__SC_TEST__.shootablePoints(1) : window.__SC_TEST__.enemyScreenPoints(1)), shootable)
      if (target || (await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') return target ?? null
      const wave = await page.evaluate(() => window.__SC_TEST__.nextWave())
      waitFor ??= wave?.due ?? null
      const waveDue = waitFor !== null && wave !== null && wave.levelTime < waitFor + 4
      firstLevelTime ??= wave?.levelTime ?? null
      // Wall time alone gives up too soon on a loaded runner (#1912: 44 frames in 25 s, the first 10 s of level 1 never
      // showed a shootable balloon): the search also needs `SEARCH_GAME_S` of game time to have passed.
      const playedS = firstLevelTime !== null && wave !== null ? wave.levelTime - firstLevelTime : Infinity
      if (Date.now() - start > (waveDue ? 90000 : 20000) && (playedS >= SEARCH_GAME_S || Date.now() - start > 90000)) return null
      await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = false; window.__SC_TEST__.setTimeScale(1) })
      await waitFrames(page, 2, { minMs: 250, maxMs: 4000, pollMs: 40 })
    }
  } finally {
    await page.evaluate((h) => { window.__SC_TEST__.holdLevelTime = h }, held)
  }
}

/** The longest step a bullet takes in a frame (`MAX_BULLET_STEP_SEC`), and the frames of it that make up its 5 s life. */
const FLIGHT_STEP_S = 0.5
const FLIGHT_FRAMES = 10

/**
 * Gamepad (#819): a stubbed standard-mapping pad (`navigator.getGamepads`) steers the crosshair onto an enemy with
 * the right stick and holds RT, game time frozen. The aim must reach the enemy, RT must fire and a bullet must hit;
 * `<id>-gamepad.png` is the crosshair on the target with the trigger held.
 */
async function gamepadProblems(page, id) {
  const problems = []
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') return { problems, result: { skipped: true } }
  await page.evaluate(() => {
    const pad = {
      id: 'smoke stub', index: 0, connected: true, mapping: 'standard', timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    }
    window.__scPad = pad
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] })
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  // The nearest shootable enemy, not just the nearest on screen: that one can be a far balloon a few px across whose hit
  // radius is under the stick's 4 px aim error, so every bullet passed it (#1847: 275 shots, 0 hits, aim 4 px).
  const target = await frozenEnemyTarget(page, { shootable: true })
  const from = await page.evaluate(() => window.__SC_TEST__.aimPoint())
  const result = { target: target ?? null, from, aimErrorPx: null, aimFrames: 0, shots: 0, hits: 0 }
  if (!target) {
    problems.push('gamepad: no enemy on screen to aim at')
  } else {
    // Steer like a player: deflection eases off as the crosshair closes in, in rAF frames (the pad's poll rate), until the
    // crosshair is well inside the enemy's hit radius.
    Object.assign(result, await page.evaluate(async (t) => {
      const close = Math.min(4, Math.max(1, t.hitPx / 2))
      const api = window.__SC_TEST__
      const pad = window.__scPad
      let frames = 0
      let err = Infinity
      while (frames < 600) {
        const a = api.aimPoint()
        const dx = t.x - a.x
        const dy = t.y - a.y
        err = Math.hypot(dx, dy)
        if (err < close) break
        const d = 0.15 + 0.85 * Math.sqrt(Math.min(1, err / 400))
        pad.axes[2] = (dx / err) * d
        pad.axes[3] = (dy / err) * d
        frames++
        await new Promise(requestAnimationFrame)
      }
      pad.axes[2] = 0
      pad.axes[3] = 0
      return { aimErrorPx: err, aimFrames: frames }
    }, target))
    if (!(result.aimErrorPx < target.hitPx)) problems.push(`gamepad: the right stick left the crosshair ${result.aimErrorPx.toFixed(1)} px off the enemy (hit radius ${target.hitPx.toFixed(1)} px) after ${result.aimFrames} frames`)
    const before = await getStats(page)
    const hitsBefore = await page.evaluate(() => window.__SC_TEST__.combat.hits)
    // Bullets step a fixed 0.05 s a frame while RT is held, which also turns off their 5 s wall-clock lifetime: the trigger fires on a timer
    // while a slow runner's screenshot stalls frames for seconds, so the stream could expire or be clamped short before it
    // reached the enemy (#1812: 269-466 shots, no hit).
    await page.evaluate(() => {
      window.__SC_TEST__.bulletStep = 0.05
      window.__scPad.buttons[7] = { pressed: true, touched: true, value: 1 }
    })
    await waitFrames(page, 3, { minMs: 250, maxMs: 8000, pollMs: 40 })
    await page.screenshot({ path: path.join(OUT, `${id}-gamepad.png`), timeout: SHOT_TIMEOUT })
    await page.evaluate(() => { window.__scPad.buttons[7] = { pressed: false, touched: false, value: 0 } })
    await waitFrames(page, 1, { maxMs: 8000, pollMs: 40 })
    result.shots = (await getStats(page)).shotsFired - before.shotsFired
    // Then they fly out their life, counted in frames: a balloon 2,000 units off is 48 frames away at 0.05 s, more than
    // a slow runner draws in any fixed wait (#2429: 350 bullets in flight, none there yet after 15 s).
    await page.evaluate((step) => { window.__SC_TEST__.bulletStep = step }, FLIGHT_STEP_S)
    for (let flown = 0; flown < FLIGHT_FRAMES && result.hits === 0;) {
      const { frames } = await waitFrames(page, 1, { maxMs: 8000, pollMs: 60 })
      if (frames === 0) {
        problems.push(`gamepad: the page drew no frame in 8 s with the bullets ${flown} frames into their flight`)
        break
      }
      flown += frames
      result.hits = (await page.evaluate(() => window.__SC_TEST__.combat.hits)) - hitsBefore
    }
    if (result.shots === 0) problems.push('gamepad: holding RT fired no shots')
    else if (result.hits === 0) {
      const inFlight = await page.evaluate(() => window.__SC_TEST__.bullets().drawn)
      problems.push(`gamepad: ${result.shots} RT shots at the enemy under the crosshair hit nothing (${inFlight} bullets in flight, target ${target.x.toFixed(0)},${target.y.toFixed(0)}, hit radius ${target.hitPx.toFixed(1)} px)`)
    }
  }
  await page.evaluate(() => {
    window.__scPad.connected = false
    window.dispatchEvent(new Event('gamepaddisconnected'))
    delete navigator.getGamepads
    delete window.__scPad
    window.__SC_TEST__.bulletStep = null
    window.__SC_TEST__.setTimeScale(1)
  })
  if (await page.evaluate(() => window.__SC_TEST__.triggerHeld())) problems.push('gamepad: the trigger is still held after RT was let go')
  return { problems, result }
}

/** Far side of the screen from the fixed-point shot (0.25, 0.15): above the muzzle, so the aim check applies. */
const AIM_JUMP_SHOT = { x: -0.6, y: 0.55 }

/** A far-side shot without `holdFeedback` (#79); game time stays frozen, so only the shot-frame snap can turn the gun. */
async function aimJumpCheck(page, read) {
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })
  await waitFrames(page, 1, { maxMs: 8000, pollMs: 40 })
  const before = (await read()).weapon
  await page.waitForTimeout(300) // past every gun's fire interval
  const fired = await page.evaluate(({ x, y }) => window.__SC_TEST__.fireShot(x, y), AIM_JUMP_SHOT)
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  const after = (await read()).weapon
  const problems = []
  const result = { fired, jumpDeg: null, aimErrorDeg: null }
  if (!fired) problems.push('aim jump: fireShot() fired nothing')
  else if (before && after) {
    const barrel = (w) => Math.atan2(w.tipY - w.pivotY, w.tipX - w.pivotX)
    const turn = Math.abs(((barrel(after) - barrel(before) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
    result.jumpDeg = turn * (180 / Math.PI)
    const p = weaponAimProblem(after, 'aim jump (no holdFeedback)')
    if (p) problems.push(p)
    result.aimErrorDeg = after.aimErrorDeg
  }
  return { problems, result }
}

async function resultsScreenProblems(page, id, stats, { share }) {
  const screen = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    if (!el) return null
    const rows = Object.fromEntries(
      [...el.querySelectorAll('.results-stat')].map((r) => [r.dataset.stat, r.textContent]),
    )
    const buttons = [...el.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-menu') && b.getBoundingClientRect().width > 0)
      .map((b) => b.textContent)
    const stars = el.querySelectorAll('.results-stars .earned').length
    const b = el.querySelector('.results-board')
    const r = b?.getBoundingClientRect()
    const board = b && {
      rows: b.querySelectorAll('li').length,
      rank: b.dataset.rank ?? null,
      editing: b.dataset.editing === 'true',
      inView: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    }
    const s = window.__SC_TEST__
    const all = s.levels()
    const level = all.find((l) => l.id === s.stats().currentLevel)
    const next = all.find((l) => l.id === level?.nextLevel)
    return {
      rows, buttons, stars, board, levelName: level?.name ?? null, shareText: s.shareText(),
      nextLevel: next ? { id: next.id, unlocked: next.unlocked } : null,
      keys: el.querySelector('.results-keys')?.textContent ?? '', nextStar: el.querySelector('.results-next')?.textContent ?? '',
      score: el.querySelector('.results-score-value')?.textContent ?? '', text: el.textContent,
      photo: (() => {
        const img = el.querySelector('.results-photo img')
        if (!img) return null
        const p = img.getBoundingClientRect()
        return { loaded: img.complete && img.naturalWidth > 0, inView: p.width > 0 && p.left >= 0 && p.top >= 0 && p.right <= window.innerWidth && p.bottom <= window.innerHeight }
      })(),
      medals: [...el.querySelectorAll('.results-medal')].map((m) => m.dataset.medal), medalsWon: s.medalsWon(),
      killCam: el.querySelector('.results-killcam') !== null,
      moment: (() => {
        const m = el.querySelector('.results-moment')
        if (!m) return null
        const boxes = [...m.children].map((c) => c.getBoundingClientRect())
        const inView = boxes.length > 0 && boxes.every((r) => r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight)
        return { kind: m.dataset.moment, prize: m.querySelector('.prize-hook')?.dataset.prize ?? null, inView }
      })(),
      saved: Object.keys(JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state?.savedMedals ?? {}),
    }
  })
  const problems = []
  if (!screen) return { problems: ['results screen missing'], screen }
  const { text, ...shown } = screen
  problems.push(...(await resultsActionsProblems(page, 'desktop')))
  // #1309: this run never met its boss, so no kill-cam card (and no empty frame for one).
  if (screen.killCam) problems.push('the results show a kill-cam card for a run that never beat its boss')
  // #2206: under three stars the results say how far the next one is; with all three, a bow.
  const nextLine = screen.stars < 3 ? /^[\d,]+ more for the (first|second|third) star$/ : /^All three stars/
  if (!nextLine.test(screen.nextStar)) problems.push(`results next-star line "${screen.nextStar}" doesn't fit ${screen.stars} star(s)`)
  // #2250: the fresh save's first ride leads with its first star (or first three) and the prize that star won; without a star, nothing.
  const [kind, prize] = screen.stars >= 3 ? ['firstThree', 'plush'] : screen.stars > 0 ? ['firstStar', 'pennant'] : []
  if (kind ? screen.moment?.kind !== kind || screen.moment.prize !== prize || !screen.moment.inView : screen.moment)
    problems.push(`results moment ${JSON.stringify(screen.moment)}, expected ${kind ? `${kind} with its ${prize} in view` : 'none'} on ${screen.stars} star(s)`)
  // #844: the run's best, kept on the level, leaves a ghost for its next ride.
  if (stats.score > 0 && !(await page.evaluate((lid) => localStorage.getItem(`shootercoaster-ghost:${lid}`), id))) problems.push(`no ghost stored for ${id}'s best run`)
  if (share) {
    // #87: the shared line can't drift from the run (score, stars, level) or lose its campaign link.
    const shareRe = /^I scored ([\d,]+) ([★☆]{3}) on (.+) in ShooterCoaster 🎢 — beat me: (\S+)$/u
    const line = shareRe.exec(screen.shareText ?? '')
    if (!line) problems.push(`share text ${JSON.stringify(screen.shareText)} is not in the share format`)
    else {
      if (line[1] !== screen.score) problems.push(`share score ${line[1]} != results score ${screen.score}`)
      if ((line[2].match(/★/g) ?? []).length !== screen.stars) problems.push(`share stars ${line[2]} != ${screen.stars} earned`)
      if (line[3] !== screen.levelName) problems.push(`share level "${line[3]}" != "${screen.levelName}"`)
      const link = `${SHARE_URL}&dare=${id}.${stats.score}.${stats.runSeed}`
      if (line[4] !== link) problems.push(`share link ${line[4]} != ${link}`)
    }
    // #271: desktop Share opens our menu (headless Chromium has no share sheet anyway); Copy link fills the clipboard.
    const menu = await shareMenuProblems(page, 'desktop', { shot: `${id}-share.png`, expectClipboard: screen.shareText, download: `shootercoaster-${id}-${stats.score}.png` })
    problems.push(...menu.problems)
    shown.shareMenu = menu.targets
    const cards = await scoreCardProblems(page, id, `shootercoaster-${id}-${stats.score}.png`, { photo: true })
    problems.push(...cards.problems)
    shown.scoreCards = cards.sizes
  }
  // #701: the run's on-ride photo as a print beside the score.
  if (!screen.photo) problems.push('results screen shows no on-ride photo')
  else if (!screen.photo.loaded || !screen.photo.inView) problems.push(`results on-ride photo ${screen.photo.loaded ? 'not inside the viewport' : 'not loaded'}`)
  if (/NaN|undefined|Infinity/.test(text)) problems.push(`results screen shows NaN/undefined: "${text}"`)
  // #879: the board shows the medals the run won (the run primed its world medal, so at least one) and saves them.
  if (screen.medals.length === 0) problems.push(`results board shows no medal (the run won ${JSON.stringify(screen.medalsWon)})`)
  if (JSON.stringify(screen.medals) !== JSON.stringify(screen.medalsWon)) problems.push(`results medals ${JSON.stringify(screen.medals)} != won ${JSON.stringify(screen.medalsWon)}`)
  if (screen.medals.length > 0 && !screen.saved.includes(id)) problems.push(`${id}'s medals ${JSON.stringify(screen.medals)} weren't saved`)
  for (const stat of ['hits', 'accuracy', 'combo', 'time']) {
    if (!(stat in screen.rows)) problems.push(`results screen has no "${stat}" line`)
  }
  if (screen.rows.hits && screen.rows.hits !== `${stats.targetsHit} of ${stats.totalEnemies} hit`) problems.push(`results hits "${screen.rows.hits}" != ${stats.targetsHit} of ${stats.totalEnemies}`)
  // #1745: never more hit than the level had.
  if (stats.targetsHit > stats.totalEnemies) problems.push(`results hits ${stats.targetsHit} over the ${stats.totalEnemies} targets`)
  if (stats.shotsFired > 0 && !/^\d+% /.test(screen.rows.accuracy ?? '')) problems.push(`results accuracy "${screen.rows.accuracy}" with ${stats.shotsFired} shots`)
  for (const label of ['Levels', 'Replay', 'Share']) {
    // #254: the portal zip (--base) has no Share, whose scoaster.com link would take its players off the portal.
    if (label === 'Share' && arg('base')) {
      if (screen.buttons.includes(label)) problems.push(`portal build: results buttons ${JSON.stringify(screen.buttons)} offer Share`)
    } else if (!screen.buttons.includes(label)) problems.push(`results buttons ${JSON.stringify(screen.buttons)} lack ${label}`)
  }
  // #162: Next Level only when the unlock rule opens it (a 0★ run on a fresh save leaves it locked); Enter replays instead.
  const nextOffered = screen.buttons.includes('Next Level')
  const nextOpen = screen.nextLevel?.unlocked === true
  if (nextOffered !== nextOpen)
    problems.push(`results ${nextOffered ? 'offer' : 'hide'} Next Level with ${screen.nextLevel?.id ?? 'no next level'} ${nextOpen ? 'unlocked' : 'locked'}`)
  // While the initials entry is open the hint is the entry's own.
  if (screen.nextLevel && !nextOpen && !screen.board?.editing && !/Enter or R rides again/.test(screen.keys)) problems.push(`locked next level, but the keys hint reads "${screen.keys}"`)
  if (screen.score.replace(/,/g, '') !== String(stats.score)) problems.push(`results score "${screen.score}" != ${stats.score}`)
  if (!screen.board) problems.push('results screen has no leaderboard')
  else {
    if (stats.score > 0 && screen.board.rows === 0) problems.push('leaderboard empty after a scoring run')
    if (!screen.board.inView) problems.push('leaderboard not fully inside 1280x720')
  }
  return { problems, screen: shown }
}

// R is the replay key and S the mute key outside the entry: both must stay letters in it.
const INITIALS_KEYS = ['ArrowUp', 'r', 'e', 's']

const ONLINE_ENDPOINT = '/api/leaderboard'
const ONLINE_TOP = Array.from({ length: 10 }, (_, i) => ({ initials: 'WEB', score: 90000 - i * 1000, at: '2026-11-05T12:00:00.000Z' }))

/**
 * The online board's API (#365), stubbed: the smoke never calls the real one. GET answers ONLINE_TOP; POST records the
 * run and places it 2nd; `down` answers everything 503, as before the daily board's migration (#854). A Daily Run's
 * ghost request (`?ghost=1`, #1042) answers `ghost` (none by default) and is counted apart, in `ghostGets`.
 * The results screen uses it only while `__SC_TEST__.onlineBoard(ONLINE_ENDPOINT)` is set.
 */
async function stubOnlineBoard(page, { down = false, ghost = null } = {}) {
  const posts = []
  const gets = []
  const ghostGets = []
  await page.route((url) => url.pathname === ONLINE_ENDPOINT, (route) => {
    const req = route.request()
    const q = new URL(req.url()).searchParams
    if (req.method() === 'POST') posts.push(req.postDataJSON())
    else if (q.get('ghost') === '1') ghostGets.push(q.get('daily'))
    else gets.push(q.get('level') ?? `daily=${q.get('daily')}`)
    if (down) return route.fulfill({ status: 503, json: { error: 'unavailable' } })
    if (q.get('ghost') === '1') return route.fulfill({ json: { ghost } })
    if (req.method() !== 'POST') return route.fulfill({ json: { top: ONLINE_TOP } })
    const run = posts.at(-1)
    const mine = { initials: run.initials, score: run.score, at: new Date().toISOString() }
    return route.fulfill({ json: { rank: 2, top: [ONLINE_TOP[0], mine, ...ONLINE_TOP.slice(1, 9)] } })
  })
  return { posts, gets, ghostGets }
}

const readBoard = (page) => page.evaluate(() => {
  const b = document.querySelector('.results-board')
  return {
    source: b?.dataset.source ?? null,
    label: b?.querySelector('.results-board-source')?.textContent ?? null,
    rank: b?.dataset.rank ?? null,
    rows: b?.querySelectorAll('li').length ?? 0,
    mine: b?.querySelector('li.is-new .results-board-initials')?.textContent ?? null,
  }
})

/** After the entry closes the run goes online once, and the board turns to the World top 10 with it 2nd (the stub's rank). */
async function onlineSubmitProblems(page, id, online, score) {
  const problems = []
  const world = await page
    .waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'world', null, { timeout: 8000, polling: 50 })
    .then(() => true, () => false)
  const board = await readBoard(page)
  await page.screenshot({ path: path.join(OUT, `${id}-results-world.png`), timeout: SHOT_TIMEOUT })
  await page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const [run, ...extra] = online.posts
  if (!run) return { problems: ['online board: the placing run was never submitted'], result: { board } }
  if (extra.length) problems.push(`online board: ${online.posts.length} submissions, expected 1`)
  if (run.level !== id || run.initials !== 'RES' || run.score !== score) problems.push(`online board: submitted ${JSON.stringify(run)}, expected ${id} RES ${score}`)
  if (!(run.kills > 0) || !(run.accuracy >= 0 && run.accuracy <= 1) || !Number.isInteger(run.seed) || typeof run.version !== 'string')
    problems.push(`online board: submission fields ${JSON.stringify(run)}`)
  if (online.gets.length) problems.push(`online board: a placing run fetched the board (${online.gets.length}×) instead of only submitting`)
  if (!world) problems.push('online board: never switched to the World board after the submission')
  else if (board.label !== "The world's top 10" || board.rank !== '1' || board.mine !== 'RES' || board.rows !== 10)
    problems.push(`online board: shows ${JSON.stringify(board)}, expected World with RES 2nd of 10`)
  else problems.push(...(await worldShareProblems(page, id, 1)))
  return { problems, result: { submitted: run, board } }
}

/**
 * Clicks the middle of `selector` once it is the element there (#1937): a check on the page's state, where Playwright's
 * own click waits for the element to be stable and scrolled into view, both counted in animation frames, which a slow
 * runner's long frames (~540 ms, some over 5 s) ran past the click's timeout. Returns the problem, or null.
 */
async function clickWhenHit(page, selector, label, timeout, press = ({ x, y }) => page.mouse.click(x, y)) {
  const at = await page
    .waitForFunction((sel) => {
      const el = document.querySelector(sel)
      const r = el?.getBoundingClientRect()
      if (!r || r.width === 0) return null
      const x = r.x + r.width / 2
      const y = r.y + r.height / 2
      return document.elementFromPoint(x, y)?.closest(sel) === el && { x, y }
    }, selector, { timeout, polling: 100 })
    .then((h) => h.jsonValue(), () => null)
  if (!at) return `${label}: ${selector} never came up under its own middle in ${timeout / 1000} s`
  return press(at).then(() => null, (e) => `${label}: ${e.message}`)
}

/** #445: once the World board places the run, Copy link copies the rank line and Save image saves the card with its ribbon (`<id>-card-world.png`). */
async function worldShareProblems(page, id, rank) {
  const problems = []
  const want = await page.evaluate((r) => window.__SC_TEST__.shareText(r), rank)
  if (!want?.startsWith(`I'm #${rank + 1} in the world on `)) problems.push(`world share: shareText(${rank}) is ${JSON.stringify(want)}, not the rank line`)
  const share = await clickWhenHit(page, '.results-share', 'world share: click Share', 30000)
  if (share) return [...problems, share]
  const linkAnswer = await watchAnswer(page, 'copy')
  // Only once the menu is placed (`data-side`).
  const copy = await clickWhenHit(page, '.share-menu[data-side] .share-copy', 'world share: click Copy link', 10000)
  if (copy) problems.push(copy)
  const answer = await linkAnswer(10000)
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
  problems.push(...copyProblems('world share: Copy link', answer, 10000, clip, want))
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
    clickWhenHit(page, '.share-menu [data-target="image_download"]', 'world share: click Save image', 10000).then((p) => p && problems.push(p)),
  ])
  if (!file) problems.push('world share: Save image started no download')
  else await file.saveAs(path.join(OUT, `${id}-card-world.png`))
  return problems
}

/** Wide, short and narrow screens the row being signed must fit on (#2362). */
const ENTRY_VIEWPORTS = [[1280, 720], [1920, 1080], [844, 390], [390, 844], [360, 740]]

/** The row being signed (#2362): its rank, letters, stars and a five-figure score never touch, and stay inside the row. */
async function entryRowProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  for (const [width, height] of ENTRY_VIEWPORTS) {
    await page.setViewportSize({ width, height })
    const boxes = await page.evaluate(() => {
      const row = document.querySelector('.results-board[data-editing] li.is-new')
      const text = row?.querySelector('.results-board-score')?.firstChild
      if (!text) return null
      const score = text.data
      text.data = '88,888'
      const box = (el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const r = range.getBoundingClientRect()
        return { name: el.className, x: r.left, y: r.top, w: r.width, h: r.height }
      }
      const r = row.getBoundingClientRect()
      const parts = [...row.children].map(box).filter((b) => b.w > 0)
      text.data = score
      return { left: r.left, right: r.right, parts }
    })
    if (!boxes) {
      problems.push(`${width}x${height}: no row to sign on the leaderboard`)
      continue
    }
    boxes.parts.forEach((a, i) => {
      if (a.x < boxes.left || a.x + a.w > boxes.right) problems.push(`${width}x${height}: ${a.name} runs out of the row being signed`)
      for (const b of boxes.parts.slice(i + 1)) if (boxesTouch(a, b)) problems.push(`${width}x${height}: ${a.name} overlaps ${b.name} in the row being signed`)
    })
  }
  await page.setViewportSize(viewport)
  return problems
}

/** Local leaderboard (#40): a run seeded to place at `rank` takes initials by keyboard (R and S are letters there) and persists them. */
async function leaderboardEntryProblems(page, id, rank, online, score) {
  const problems = []
  const read = () => page.evaluate((lid) => {
    const b = document.querySelector('.results-board')
    return {
      rank: b?.dataset.rank ?? null,
      editing: b?.dataset.editing === 'true',
      rows: b?.querySelectorAll('li').length ?? 0,
      initials: b?.querySelector('li.is-new .results-board-initials')?.textContent ?? null,
      phase: window.__SC_TEST__.phase(),
      stored: window.__SC_TEST__.leaderboards().boards[lid] ?? [],
      lastInitials: window.__SC_TEST__.leaderboards().lastInitials,
      persisted: localStorage.getItem('shootercoaster-scores') ?? '',
      muted: document.querySelector('.mute-button')?.getAttribute('aria-label') ?? null,
      shareOpen: document.querySelector('.share-menu') !== null,
    }
  }, id)
  const initialsShown = (text) => page
    .waitForFunction((t) => document.querySelector('.results-board li.is-new .results-board-initials')?.textContent === t, text, { timeout: 5000, polling: 50 })
    .then(() => true, () => false)

  // #357: the entry owns its keys even with a results button focused (Share, as after its menu closes): Enter must confirm, not click it.
  const shareFocused = await page.evaluate(() => {
    const share = document.querySelector('.results-share')
    share?.focus()
    return share !== null && document.activeElement === share
  })
  if (!shareFocused) problems.push('no Share button on the results screen to focus during the initials entry')
  const opened = await read()
  const openedBoard = await readBoard(page)
  if (openedBoard.source !== 'device' || openedBoard.label !== "This device's top 10") problems.push(`leaderboard during the entry: ${openedBoard.source} "${openedBoard.label}", expected this device's`)
  if (opened.rank !== String(rank)) problems.push(`leaderboard: run ranked ${opened.rank}, expected ${rank}`)
  if (opened.rows !== 10) problems.push(`leaderboard shows ${opened.rows} rows, expected 10`)
  if (!opened.editing) problems.push('leaderboard: no initials entry on a placing run')
  if (opened.initials !== 'AAA') problems.push(`initials entry starts at "${opened.initials}", expected the last used (AAA)`)
  await page.keyboard.press(INITIALS_KEYS[0])
  const cycled = await initialsShown('BAA')
  if (!cycled) problems.push('ArrowUp did not cycle the first letter')
  for (const key of INITIALS_KEYS.slice(1)) await page.keyboard.press(key)
  const typed = await initialsShown('RES')
  const afterTyping = await read()
  if (!typed) problems.push(`typing r, e, s gave "${afterTyping.initials}", expected RES`)
  if (opened.muted === null) problems.push('no mute button on the results screen to check S against')
  else if (afterTyping.muted !== opened.muted) problems.push('typing S in the initials toggled mute')
  if (afterTyping.phase !== 'results') problems.push(`typing initials left the results screen (${afterTyping.phase})`)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.results-board[data-editing]'), null, { timeout: 5000, polling: 50 }).catch(() => {})
  const confirmed = await read()
  if (confirmed.editing) problems.push('Enter did not close the initials entry')
  if (confirmed.phase !== 'results') problems.push(`Enter on the entry left the results screen (${confirmed.phase})`)
  if (confirmed.shareOpen) problems.push('Enter on the entry with Share focused opened the share menu')
  if (confirmed.stored[rank]?.initials !== 'RES' || confirmed.lastInitials !== 'RES')
    problems.push(`stored entry ${JSON.stringify(confirmed.stored[rank])}, last initials ${confirmed.lastInitials}`)
  if (!confirmed.persisted.includes('"RES"')) problems.push('leaderboard entry not persisted to localStorage')
  const result = { rank, cycled, initials: confirmed.initials, editing: confirmed.editing, phase: confirmed.phase }
  if (online) {
    const sent = await onlineSubmitProblems(page, id, online, score)
    problems.push(...sent.problems)
    result.online = sent.result
  }
  return { problems, result }
}

/** #162: Enter with focus on a button outside the results (the mute toggle) still plays on: the next level if open, else a replay. */
async function resultsEnterProblems(page, screen) {
  if (!screen) return []
  const current = await page.evaluate(() => window.__SC_TEST__.stats().currentLevel)
  const target = screen.nextLevel?.unlocked ? screen.nextLevel.id : screen.nextLevel ? current : null
  await page.focus('.mute-button')
  await page.keyboard.press('Enter')
  const after = await page
    .waitForFunction(() => window.__SC_TEST__.phase() !== 'results', null, { timeout: 10000, polling: 100 })
    .then(() => page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), level: window.__SC_TEST__.stats().currentLevel })), () => null)
  if (!after) return ['Enter with the mute button focused left the results screen up']
  const expected = target ? ['playing', target] : ['levelSelect', current]
  if (after.phase !== expected[0] || (target && after.level !== target))
    return [`Enter on the results went to ${after.phase} ${after.level}, expected ${expected.join(' ')}`]
  return []
}

/** Why a results reveal didn't finish (#367): every mounted results screen and its state, so a CI-only stall says what it was. */
async function revealStall(page) {
  return page.evaluate(() => {
    const s = window.__SC_TEST__
    const screens = [...document.querySelectorAll('.results-screen')].map((e) => `${e.getAttribute('data-sequence')}/${e.getAttribute('data-mode')}`)
    const board = document.querySelector('.results-board') ? 'shown' : 'none'
    return `phase ${s.phase()}, level ${s.stats().currentLevel}, results screens [${screens.join(', ') || 'none'}], board ${board}, page ${document.visibilityState}`
  }).catch((e) => `state unreadable: ${e.message}`)
}

/** The level timer running out mid-FRENZY (#195): holdFeedback keeps the slow-mo deep while one huge timerStep ends the run. */
async function frenzyEndProblems(page, id, online) {
  // A full board out of reach (#317): this run must miss it and open no initials entry. It shows the (stubbed) World board.
  await page.evaluate(([lid, seed, endpoint]) => {
    const s = window.__SC_TEST__
    if (endpoint) s.onlineBoard(endpoint)
    s.setLeaderboards({ [lid]: Array.from({ length: 10 }, (_, i) => ({ initials: 'TOP', score: 1e9 - i, stars: 3, date: i })) })
    s.startLevel(lid, seed)
  }, [id, SEED, online ? ONLINE_ENDPOINT : null])
  await waitFrames(page, 2, { maxMs: 20000 })
  await page.evaluate((count) => {
    const s = window.__SC_TEST__
    s.holdFeedback = true
    s.primeCombo(count)
  }, FRENZY_PRIME + 1)
  const slowed = await page
    .waitForFunction(() => window.__SC_TEST__.stats().timeScale < 0.5, null, { timeout: 20000, polling: 50 })
    .then(() => true, () => false)
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1e4 })
  const ended = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'results', null, { timeout: 20000, polling: 50 })
    .then(() => true, () => false)
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.timerStep = null
    s.holdFeedback = false
  })
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  const after = await page.evaluate(() => ({ timeScale: window.__SC_TEST__.stats().timeScale, ducked: window.__SC_TEST__.audio().musicDucked }))
  // The results fade in behind AnimatePresence and reveal on timers (~3.5 s): 90 s only fails a stalled screen (#367).
  const revealed = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 90000, polling: 100 })
    .then(() => true, () => false)
  if (online) await page.waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'world', null, { timeout: 8000, polling: 50 }).catch(() => {})
  const board = await page.evaluate(() => {
    const b = document.querySelector('.results-board')
    return { shown: !!b, rank: b?.dataset.rank ?? null, editing: !!b?.dataset.editing, source: b?.dataset.source ?? null, top: b?.querySelector('li .results-board-initials')?.textContent ?? null }
  })
  if (online) await page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const result = { slowed, ended, ...after, board }
  if (!slowed) return { result, problems: ['frenzy end: a primed 5× chain never slowed time'] }
  if (!ended) return { result, problems: ['frenzy end: the level timer never ended the run'] }
  const problems = []
  if (after.timeScale !== 1) problems.push(`frenzy end: results screen at timeScale ${after.timeScale.toFixed(2)}, not 1`)
  if (after.ducked) problems.push('frenzy end: music still ducked on the results screen')
  if (!revealed) {
    problems.push(`frenzy end: the results screen never finished its reveal (90 s; ${await revealStall(page)})`)
    await page.screenshot({ path: path.join(OUT, `${id}-frenzy-end.png`), timeout: SHOT_TIMEOUT }).catch(() => {})
  } else if (!board.shown) problems.push('frenzy end: no leaderboard on the results screen')
  if (board.rank !== null || board.editing) problems.push(`a run that misses the board ranked ${board.rank} with initials entry ${board.editing ? 'open' : 'closed'}`)
  if (online && (board.source !== 'world' || board.top !== 'WEB' || online.gets.at(-1) !== id || online.posts.length !== 1))
    problems.push(`frenzy end: a run off the local board should show the World board (${board.source}, top ${board.top}, fetched ${online.gets.join(',') || 'nothing'}) and submit nothing (${online.posts.length} submissions in all)`)
  return { result, problems }
}

/** The results-screen share link (#87, src/ui/share.ts), before its dare (#2559). */
const SHARE_URL = 'https://scoaster.com/go/share?utm_source=share&utm_medium=organic&utm_campaign=share_copy'
/** Menu items in order (#271; the image ones #272). Copy image needs ClipboardItem, which headless Chromium has. */
const SHARE_TARGETS = ['image_download', 'image_copy', 'copy', 'x', 'reddit', 'bluesky', 'threads', 'whatsapp', 'facebook', 'linkedin', 'email']
const SHARE_BUTTONS = new Set(['image_download', 'image_copy', 'copy'])

/** #272: the share image at both sizes, drawn through the hook as the menu draws it; saved as `<prefix>-card.png` / `<prefix>-card-story.png`. */
const CARD_SIZES = { feed: { width: 1200, height: 630, shot: 'card' }, story: { width: 1080, height: 1920, shot: 'card-story' } }
// A blank or text-only card compresses to a few KB; the art alone is far more.
const CARD_MIN_BYTES = 20000

/** `photo`: the run took its on-ride photo, so the cards must carry it (#701). */
async function scoreCardProblems(page, prefix, fileName, { photo = false } = {}) {
  const problems = []
  const sizes = {}
  for (const [size, want] of Object.entries(CARD_SIZES)) {
    const card = await page.evaluate((s) => window.__SC_TEST__.scoreCard(s), size).catch((e) => ({ error: e.message }))
    if (!card?.png) {
      problems.push(`score card ${size}: ${card?.error ?? 'none drawn'}`)
      continue
    }
    const png = Buffer.from(card.png.replace(/^data:image\/png;base64,/, ''), 'base64')
    fs.writeFileSync(path.join(OUT, `${prefix}-${want.shot}.png`), png)
    // The IHDR chunk: width and height right after the 8-byte signature and the chunk header.
    const dims = png.toString('ascii', 1, 4) === 'PNG' ? [png.readUInt32BE(16), png.readUInt32BE(20)] : null
    if (!dims || dims[0] !== want.width || dims[1] !== want.height || card.width !== want.width || card.height !== want.height)
      problems.push(`score card ${size} is ${dims?.join('x') ?? 'not a PNG'} (bitmap ${card.width}x${card.height}), expected ${want.width}x${want.height}`)
    if (png.length < CARD_MIN_BYTES) problems.push(`score card ${size} is only ${png.length} bytes: blank?`)
    if (card.fileName !== fileName) problems.push(`score card ${size} file name ${card.fileName}, expected ${fileName}`)
    if (photo && !card.photo) problems.push(`score card ${size} has the postcard, not the run's on-ride photo`)
    sizes[size] = { bytes: png.length }
  }
  return { problems, sizes }
}

/** #271: the share menu (every target, in the viewport, off the other buttons, keyboard); never clicks a network link,
 *  since a local run fails on other-origin requests. Pass `expectClipboard` only where clipboard-read is granted (it also
 *  checks Copy image), `download` (the expected file name) to click Save image. */
async function shareMenuProblems(page, label, { shot, expectClipboard, download }) {
  const problems = []
  // Clicks on page state, not Playwright's frame-counted actionability waits (#1937): a slow runner's long frames let a
  // results-screen Copy link click land without "Copied!" (nightly level7, 18 Dec).
  const share = await clickWhenHit(page, '.results-share', `${label}: click Share`, 30000)
  if (share) return { problems: [...problems, share], targets: null }
  const opened = await page
    .waitForFunction(() => document.querySelector('.share-menu')?.getAttribute('data-side'), null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  if (!opened) return { problems: [...problems, `${label}: clicking Share did not open the share menu`], targets: null }
  const m = await page.evaluate(() => {
    const menu = document.querySelector('.share-menu')
    const r = menu.getBoundingClientRect()
    const others = [...document.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-anchor') && b.getBoundingClientRect().width > 0)
      .map((b) => ({ name: b.textContent, r: b.getBoundingClientRect().toJSON() }))
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      box: r.toJSON(),
      others,
      side: menu.getAttribute('data-side'),
      focused: document.activeElement?.getAttribute('data-target') ?? null,
      items: [...menu.querySelectorAll('[role="menuitem"]')].map((i) => ({
        target: i.getAttribute('data-target'),
        href: i.getAttribute('href'),
        tall: i.getBoundingClientRect().height,
      })),
    }
  })
  const targets = m.items.map((i) => i.target)
  if (JSON.stringify(targets) !== JSON.stringify(SHARE_TARGETS)) problems.push(`${label}: share menu lists ${JSON.stringify(targets)}, expected ${JSON.stringify(SHARE_TARGETS)}`)
  if (m.focused !== SHARE_TARGETS[0]) problems.push(`${label}: opening the share menu focused ${m.focused}, not ${SHARE_TARGETS[0]}`)
  const b = m.box
  if (b.left < 0 || b.top < 0 || b.right > m.vw || b.bottom > m.vh) problems.push(`${label}: share menu ${JSON.stringify(b)} leaves the ${m.vw}x${m.vh} viewport`)
  for (const o of m.others) {
    if (b.left < o.r.right && o.r.left < b.right && b.top < o.r.bottom && o.r.top < b.bottom) problems.push(`${label}: share menu covers ${o.name}`)
  }
  for (const i of m.items) {
    if (i.tall < 44) problems.push(`${label}: share item ${i.target} under the 44 px touch target`)
    if (SHARE_BUTTONS.has(i.target)) continue
    if (!i.href || !i.href.includes(encodeURIComponent(`utm_campaign=share_${i.target}`))) problems.push(`${label}: ${i.target} link ${i.href} lacks utm_campaign=share_${i.target}`)
  }
  if (shot) await page.screenshot({ path: path.join(OUT, shot), timeout: SHOT_TIMEOUT })
  if (expectClipboard !== undefined) {
    const imageAnswer = await watchAnswer(page, 'image_copy')
    const imageClick = await clickWhenHit(page, '.share-menu[data-side] [data-target="image_copy"]', `${label}: click Copy image`, 10000)
    if (imageClick) problems.push(imageClick)
    const imageShown = await imageAnswer(20000)
    const image = await page.evaluate(async () => {
      const item = (await navigator.clipboard.read()).find((i) => i.types.includes('image/png'))
      if (!item) return null
      const bitmap = await createImageBitmap(await item.getType('image/png'))
      return `${bitmap.width}x${bitmap.height}`
    }).catch((e) => `error ${e.message}`)
    const imageProblems = copyProblems(`${label}: Copy image`, imageShown, 20000)
    if (imageProblems.length) problems.push(...imageProblems)
    else if (image !== '1200x630') problems.push(`${label}: Copy image put ${image} on the clipboard, not the 1200x630 card`)
    const linkAnswer = await watchAnswer(page, 'copy')
    const linkClick = await clickWhenHit(page, '.share-menu[data-side] .share-copy', `${label}: click Copy link`, 10000)
    if (linkClick) problems.push(linkClick)
    const linkShown = await linkAnswer(10000)
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
    problems.push(...copyProblems(`${label}: Copy link`, linkShown, 10000, clip, expectClipboard))
  }
  // The copy clicks leave focus on Copy link.
  const from = await page.evaluate(() => document.activeElement?.getAttribute('data-target'))
  const expected = SHARE_TARGETS[SHARE_TARGETS.indexOf(from) + 1]
  await page.keyboard.press('ArrowDown')
  const moved = await page.evaluate(() => document.activeElement?.getAttribute('data-target'))
  if (moved !== expected) problems.push(`${label}: ArrowDown in the share menu moved focus from ${from} to ${moved}, not ${expected}`)
  await page.keyboard.press('Escape')
  const closed = await page.evaluate(() => ({
    open: !!document.querySelector('.share-menu'),
    focusOnShare: document.activeElement?.classList.contains('results-share') ?? false,
    phase: window.__SC_TEST__.phase(),
  }))
  if (closed.open) problems.push(`${label}: Esc left the share menu open`)
  if (!closed.focusOnShare) problems.push(`${label}: Esc did not return focus to Share`)
  if (closed.phase !== 'results') problems.push(`${label}: the share menu keys left the results screen (${closed.phase})`)
  if (download) {
    const reopen = await clickWhenHit(page, '.results-share', `${label}: reopen Share`, 30000)
    if (reopen) problems.push(reopen)
    const [file] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
      clickWhenHit(page, '.share-menu[data-side] [data-target="image_download"]', `${label}: click Save image`, 10000).then((p) => p && problems.push(p)),
    ])
    if (!file) problems.push(`${label}: Save image started no download`)
    else if (file.suggestedFilename() !== download) problems.push(`${label}: Save image saved ${file.suggestedFilename()}, not ${download}`)
    const after = await page.waitForFunction(() => !document.querySelector('.share-menu'), null, { timeout: 5000, polling: 100 }).then(() => true, () => false)
    if (!after) problems.push(`${label}: the share menu stayed open after Save image`)
  }
  return { problems, targets: { side: m.side, box: m.box, targets } }
}

/** Results buttons inside the viewport, none overlapping another, each at least the 44 px touch target. */
async function resultsActionsProblems(page, label) {
  const r = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-menu'))
      .map((b) => ({ name: b.textContent, r: b.getBoundingClientRect() }))
      .filter((b) => b.r.width > 0)
    const screen = document.querySelector('.results-screen')
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      hScroll: screen ? screen.scrollWidth > screen.clientWidth : true,
      boxes: boxes.map((b) => ({ name: b.name, left: b.r.left, top: b.r.top, right: b.r.right, bottom: b.r.bottom })),
    }
  })
  const problems = []
  if (r.hScroll) problems.push(`${label}: the results screen scrolls sideways`)
  for (const [i, a] of r.boxes.entries()) {
    if (a.left < 0 || a.top < 0 || a.right > r.vw || a.bottom > r.vh)
      problems.push(`${label}: results button ${a.name} leaves the ${r.vw}x${r.vh} viewport`)
    if (a.bottom - a.top < 44) problems.push(`${label}: results button ${a.name} under the 44 px touch target`)
    for (const b of r.boxes.slice(i + 1)) {
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
        problems.push(`${label}: results buttons ${a.name} and ${b.name} overlap`)
    }
  }
  return problems
}

const MOBILE_LEVEL = 'level1'
// Full-screen 390x844 portrait (the descriptor's 664 px viewport assumes Safari's toolbars); DPR 2 instead of 3 keeps
// software rendering tolerable.
const { defaultBrowserType: _unused, ...IPHONE } = devices['iPhone 13']
const PHONE = { ...IPHONE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }
/** HUD the first-person weapon must stay clear of (#65). */
const WEAPON_HUD_SELECTORS = '.hud-panel, .hud-combo, .hud-pause-button, .mute-button'
/** Max angle between the barrel and the tracer on screen (#65). */
const WEAPON_MAX_AIM_DEG = 25
/** Camera weight maxima past the caps the game publishes from its source constants (cameraRig.hot.ts, cameraFov.hot.ts). */
function cameraWeightProblems(w) {
  const caps = w.caps
  if (!caps) return ['cameraWeight.caps missing from the test hook']
  const problems = []
  if (w.maxRoll > caps.roll + 1e-6) problems.push(`camera bank ${w.maxRoll.toFixed(2)}° > ${caps.roll}°`)
  if (w.maxPitch > caps.pitch + 1e-6) problems.push(`camera pitch ${w.maxPitch.toFixed(2)}° > ${caps.pitch}°`)
  if (w.maxFovKick > caps.fovKick + 1e-6) problems.push(`FOV kick ${w.maxFovKick.toFixed(2)}° > ${caps.fovKick}°`)
  return problems
}
/** Chain primed before the first level's kills, so the next kill enters the 5× tier (src/combat/comboTiers.ts). */
const FRENZY_PRIME = 14
const HUD_SELECTORS = ['.hud-score', '.hud-kills', '.hud-timer', '.hud-combo', '.hud-pause-button', '.mute-button']

/** Wait until `selector` exists, has a size, and it and its ancestors are fully faded in. */

/**
 * First-person weapon (#65): must be on screen, its muzzle tip inside the
 * viewport, anchored in the lower-right, never covering the screen centre
 * (where the crosshair usually is), and (unless `aim` is false) pointing along
 * the last shot's tracer.
 */
async function weaponProblems(page, label, { aim = true } = {}) {
  const { box, hud } = await page.evaluate((sels) => {
    const w = window.__SC_TEST__.weapon
    const hud = []
    for (const el of document.querySelectorAll(sels)) {
      if (Number(getComputedStyle(el).opacity) < 0.05) continue // e.g. hidden combo meter
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) hud.push({ sel: el.className, x: r.left, y: r.top, w: r.width, h: r.height })
    }
    return { box: w ? { ...w } : null, hud }
  }, WEAPON_HUD_SELECTORS)
  const problems = []
  if (!box) return { problems: [`${label}: weapon view-model not reported`], box }
  const { width: vw, height: vh } = box
  if (!box.visible) problems.push(`${label}: weapon hidden`)
  if (box.maxX < 0 || box.minX > vw || box.maxY < 0 || box.minY > vh) problems.push(`${label}: weapon off screen`)
  if (box.tipX < 0 || box.tipX > vw || box.tipY < 0 || box.tipY > vh)
    problems.push(`${label}: muzzle tip off screen (${box.tipX.toFixed(0)},${box.tipY.toFixed(0)})`)
  if (box.minX < vw / 2 && box.maxX > vw / 2 && box.minY < vh / 2 && box.maxY > vh / 2)
    problems.push(`${label}: weapon covers the screen centre`)
  if ((box.minX + box.maxX) / 2 < vw / 2 || (box.minY + box.maxY) / 2 < vh / 2)
    problems.push(`${label}: weapon not in the lower-right quadrant`)
  if (aim) {
    const p = weaponAimProblem(box, label)
    if (p) problems.push(p)
  }
  // The projected bounding box is conservative (larger than the silhouette).
  for (const r of hud)
    if (box.minX < r.x + r.w && r.x < box.maxX && box.minY < r.y + r.h && r.y < box.maxY)
      problems.push(`${label}: weapon overlaps HUD .${String(r.sel).split(' ')[0]}`)
  box.hudOverlaps = problems.filter((p) => p.includes('overlaps HUD')).length
  return { problems, box }
}

/** Shot points (NDC) that swing the gun furthest: the screen's left edge high, mid and low, and the top right. */
const WEAPON_SWEEP_AIMS = [[-0.95, 0.9], [-0.95, 0], [-0.95, -0.85], [0.95, 0.9]]

/** A chain in the top tier with a two-digit count: the widest live combo meter (src/combat/comboTiers.ts). */
const COMBO_WIDEST_PRIME = 20

/** The gun's box depends on its aim (#223): weapon checks at each sweep aim, combo meter showing (leaves a live chain of `combo`). */
async function weaponAimSweepProblems(page, label, combo = 3) {
  await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), combo)
  if (!(await waitVisible(page, '.hud-combo', 15000))) return [`${label}: combo meter never showed for the aim sweep`]
  const problems = []
  for (const [x, y] of WEAPON_SWEEP_AIMS) {
    await page.waitForTimeout(100) // past the trigger interval
    if (!(await page.evaluate(([x, y]) => window.__SC_TEST__.fireShot(x, y), [x, y]))) {
      problems.push(`${label}: aim sweep shot at (${x}, ${y}) did not fire`)
      continue
    }
    await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
    problems.push(...(await weaponProblems(page, `${label} aiming at (${x}, ${y})`)).problems)
  }
  return problems
}

/**
 * The shot must read as leaving the barrel: on a held frame, the tracer
 * (tip → last shot) runs within WEAPON_MAX_AIM_DEG of the barrel (pivot → tip)
 * for any aim point above the muzzle and not right on top of it. Sets
 * `box.aimErrorDeg`. Only meaningful when nothing moved between the shot and the
 * read (game time frozen, feedback held), or the angle is frame-timing noise (#158).
 */
function weaponAimProblem(box, label) {
  const barrel = Math.atan2(box.tipY - box.pivotY, box.tipX - box.pivotX)
  const shot = Math.atan2(box.shotY - box.tipY, box.shotX - box.tipX)
  box.aimErrorDeg = Math.abs(((shot - barrel + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * (180 / Math.PI)
  const shotFar = Math.hypot(box.shotX - box.tipX, box.shotY - box.tipY) > 0.1 * Math.min(box.width, box.height)
  if (box.shotY < box.tipY && shotFar && box.aimErrorDeg > WEAPON_MAX_AIM_DEG)
    return `${label}: tracer leaves the barrel ${box.aimErrorDeg.toFixed(0)}° off its direction (> ${WEAPON_MAX_AIM_DEG}°)`
  return null
}

/** HUD layout problems: elements missing, outside the viewport, or overlapping each other. */
async function hudLayoutProblems(page, label, selectors = HUD_SELECTORS) {
  const { rects, vw, vh } = await page.evaluate((sels) => {
    const rects = sels.map((sel) => {
      const el = document.querySelector(sel)
      if (!el) return { sel, missing: true }
      // Text extent, not the block box (a block div spans its whole row).
      let r
      if (el.matches('button')) r = el.getBoundingClientRect()
      else {
        const range = document.createRange()
        range.selectNodeContents(el)
        r = range.getBoundingClientRect()
      }
      return { sel, x: r.left, y: r.top, w: r.width, h: r.height }
    })
    return { rects, vw: window.innerWidth, vh: window.innerHeight }
  }, selectors)
  const problems = []
  for (const r of rects) {
    if (r.missing) {
      problems.push(`${label}: ${r.sel} missing`)
      continue
    }
    if (r.x < 0 || r.y < 0 || r.x + r.w > vw + 0.5 || r.y + r.h > vh + 0.5)
      problems.push(`${label}: ${r.sel} outside viewport (${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)})`)
  }
  const placed = rects.filter((r) => !r.missing)
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]
      const b = placed[j]
      if (boxesTouch(a, b))
        problems.push(`${label}: ${a.sel} overlaps ${b.sel}`)
    }
  return { problems, rects }
}

/**
 * A long chain on an upright phone (#2362): 138 with its rosette and each of the meter's longest words (written in, no boss
 * needs to fall) stays clear of pause and of the sound button at its widest, with its key hint. Game time must be frozen.
 */
async function longChainProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  const { combo } = await getStats(page)
  await page.evaluate(() => window.__SC_TEST__.primeCombo(138))
  const shown = await page.waitForFunction(() => {
    const meter = document.querySelector('.hud-combo.is-dressed')
    return meter?.querySelector('.hud-combo-count').textContent === '138' && meter.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')
  }, null, { timeout: 15000, polling: 100 }).then(() => true, () => false)
  if (!shown) problems.push('phone: the combo meter never showed a chain of 138')
  else for (const [width, height] of [[390, 844], [360, 740]]) {
    await page.setViewportSize({ width, height })
    const { meter, buttons } = await page.evaluate(() => {
      const box = (sel) => {
        const r = document.querySelector(sel).getBoundingClientRect()
        return { name: sel, x: r.left, y: r.top, w: r.width, h: r.height }
      }
      const word = document.querySelector('.hud-combo-word').firstChild
      const hint = document.querySelector('.mute-key-hint')
      const was = word.data
      hint.style.display = 'inline'
      const meter = ['in the bag', 'combo lost'].flatMap((w) => {
        word.data = w
        return ['.hud-combo-rosette', '.hud-combo-label'].map((sel) => ({ ...box(sel), word: w }))
      })
      const buttons = ['.hud-pause-button', '.mute-button'].map(box)
      word.data = was
      hint.style.display = ''
      return { meter, buttons }
    })
    for (const m of meter) for (const b of buttons) if (boxesTouch(m, b)) problems.push(`phone ${width}x${height}: ${m.name} ("${m.word}", 138) overlaps ${b.name}`)
  }
  await page.setViewportSize(viewport)
  await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), combo)
  return problems
}

// ── Camera aspect + offset touch taps (issue #66) ──

/** Camera aspect must match the canvas on screen (±0.01), or the world is squashed. */
async function aspectProblems(page, label) {
  const view = await page.evaluate(() => window.__SC_TEST__.view?.() ?? null)
  if (!view || view.cameraAspect == null) return { view, problems: [`${label}: camera view unavailable`] }
  const off = Math.abs(view.cameraAspect - view.canvasAspect)
  return {
    view,
    problems: off > 0.01
      ? [`${label}: camera aspect ${view.cameraAspect.toFixed(3)} != canvas ${view.canvasAspect.toFixed(3)} (world squashed)`]
      : [],
  }
}

const TAP_COUNT = 10
const TAP_MAX_OFFSET = 30

/**
 * Tap TAP_COUNT times near the nearest on-screen enemy, each tap deliberately
 * offset 15-30 px from its centre (a fingertip is not a crosshair), and require
 * kills. Game time is frozen while tapping so the check measures aim + touch
 * assist rather than how far a target moves during one ~1 fps software frame;
 * bullets still fly (they run on real time). Time is resumed afterwards so the
 * kill pops finish. Leaves time running (scale 1).
 */
async function offsetTapKills(page, label) {
  const freezeAndSettle = async () => {
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
    await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  }
  await freezeAndSettle()
  const vp = page.viewportSize()
  const before = await getStats(page)
  const hitsBefore = await page.evaluate(() => window.__SC_TEST__.combat.hits)
  let tapsOnEnemies = 0
  let maxOffset = 0
  for (let i = 0; i < TAP_COUNT; i++) {
    const [pt] = await page.evaluate(() => window.__SC_TEST__.enemyScreenPoints(1))
    let x = vp.width / 2
    let y = vp.height / 2
    if (pt) {
      tapsOnEnemies++
      const r = TAP_MAX_OFFSET * (0.5 + 0.25 * (i % 3)) // 15, 22.5, 30 px
      const a = i * 2.39996 // golden angle: offsets all around the target
      x = pt.x + r * Math.cos(a)
      y = pt.y + r * Math.sin(a)
      maxOffset = Math.max(maxOffset, r)
    }
    // Keep taps on the canvas, off the HUD buttons in the bottom corners.
    x = Math.min(Math.max(x, 8), vp.width - 8)
    y = Math.min(Math.max(y, 8), vp.height - 80)
    await page.touchscreen.tap(x, y)
    await waitFrames(page, 1, { minMs: 80, maxMs: 4000, pollMs: 40 })
  }
  const afterTaps = await getStats(page)
  // The freeze must hold through the taps: a slow-mo writer that undid it would let targets move off the bullets (#500).
  const frozenTimeScale = afterTaps.timeScale
  // Bullets need a few frames to reach the (frozen) targets.
  const hitDeadline = Date.now() + 15000
  let hits = hitsBefore
  while (Date.now() < hitDeadline) {
    await waitFrames(page, 1, { maxMs: 4000, pollMs: 60 })
    hits = await page.evaluate(() => window.__SC_TEST__.combat.hits)
    if (hits - hitsBefore >= Math.min(3, tapsOnEnemies)) break
  }
  // Resume time so the hit enemies finish their kill pop (enemy:killed).
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  const killDeadline = Date.now() + 15000
  let s = await getStats(page)
  while (Date.now() < killDeadline && hits > hitsBefore && s.kills === before.kills && s.phase === 'playing') {
    await waitFrames(page, 1, { maxMs: 4000, pollMs: 60 })
    s = await getStats(page)
  }
  const result = {
    taps: TAP_COUNT,
    tapsOnEnemies,
    maxOffsetPx: maxOffset,
    tapShots: afterTaps.shotsFired - before.shotsFired,
    tapHits: hits - hitsBefore,
    tapKills: s.kills - before.kills,
    frozenTimeScale,
  }
  const problems = []
  if (frozenTimeScale !== 0) problems.push(`${label}: game time not frozen during the taps (timeScale ${frozenTimeScale})`)
  if (result.tapShots === 0) problems.push(`${label}: ${TAP_COUNT} taps fired no shots (touch input broken?)`)
  else if (tapsOnEnemies > 0 && result.tapKills === 0)
    problems.push(`${label}: ${TAP_COUNT} taps up to ${TAP_MAX_OFFSET} px off enemies got no kills (${result.tapHits} hits)`)
  return { result, problems }
}

/** audioBurst(shots, kills) of every level and the phone run. */
const BURST = [20, 10]

/** SFX stress (#115) + every kill reaching the SFX engine (#109); page errors are counted by the caller. */
async function audioBurstProblems(page, label) {
  const burst = await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), BURST)
  const problems = []
  if (burst.ready && burst.killsPlayed !== BURST[1])
    problems.push(`${label}: ${burst.killsPlayed}/${BURST[1]} audioBurst kills reached the SFX engine (throttled or dropped)`)
  if (burst.dropped > 0)
    problems.push(`${label}: ${burst.dropped} sound(s) dropped by an audio error (${burst.lastDrop?.split('\n')[0]})`)
  return { burst, problems }
}

/** The hook's spawnDigest() once it is set and differs from `prev` (null on timeout). */
async function nextSpawnDigest(page, prev) {
  return page
    .waitForFunction((p) => {
      const d = window.__SC_TEST__.spawnDigest()
      return d !== null && d !== p ? d : null
    }, prev, { timeout: 60000, polling: 250 })
    .then((h) => h.jsonValue())
    .catch(() => null)
}

/** Restart `level.id` on a fresh page with SEED, SEED + 1, then SEED again. */
async function seedCheck(page, level) {
  const start = (seed) => page.evaluate(([lid, s]) => window.__SC_TEST__.startLevel(lid, s), [level.id, seed])
  await start(SEED)
  const reloaded = await nextSpawnDigest(page, null)
  await start(SEED + 1)
  const other = await nextSpawnDigest(page, reloaded)
  await start(SEED)
  const again = await nextSpawnDigest(page, other)
  const problems = []
  if (reloaded !== level.spawnDigest) problems.push(`seed ${SEED} spawned differently after a reload (${reloaded} vs ${level.spawnDigest})`)
  if (!other) problems.push(`seed ${SEED + 1} gave the same spawns as seed ${SEED}`)
  if (again !== level.spawnDigest) problems.push(`restarting with seed ${SEED} gave ${again}, not ${level.spawnDigest}`)
  return {
    id: 'seed-check',
    ok: problems.length === 0,
    problems,
    seedCheck: { level: level.id, digest: level.spawnDigest, reloaded, other, again },
  }
}

/** Fake a tab hide / show (headless Chromium can't); returns stats read in the same JS turn, so no frame lands in between. */
const setHidden = (page, hidden, primeCombo = 0) => page.evaluate(([h, prime]) => {
  if (prime) window.__SC_TEST__.primeCombo(prime)
  const stats = window.__SC_TEST__.stats()
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  document.dispatchEvent(new Event('visibilitychange'))
  return stats
}, [hidden, primeCombo])

const waveAnnounces = (page) => page.evaluate(() => window.__SC_TEST__.waveEvents.filter((e) => e.kind === 'announce').length)

/** The frozen-world probe the pause checks compare: ride position, live enemies, the wave schedule, the pause mix. */
const frozenState = (page) => page.evaluate(() => {
  const t = window.__SC_TEST__
  return {
    phase: t.phase(),
    ride: t.rideProgress,
    live: t.stats().liveEnemies,
    wave: t.nextWave(),
    pauseMix: t.audio().pauseMix,
    counting: !!document.querySelector('.countdown-step'),
  }
})

/** Forward track distance from a to b as a fraction (the ride wraps at 1). */
const rideAdvance = (a, b) => (((b - a) % 1) + 1) % 1

/**
 * Leaving the tab pauses the run and drops the trigger; nothing drains or resets the timer (#118), the kills or the enemies (#198).
 * The world is frozen while paused (#133): the ride, the live enemies and the next wave's due time hold over 5 s and through
 * the Resume countdown; then the ride goes on from the same spot and the next wave comes at its original level time (#152).
 */
async function hiddenPauseCheck(page, levelId) {
  if (!(await startLevelReady(page, levelId))) return { id: 'hidden-pause', problems: [NOT_LOADED(levelId)] }
  await waitFrames(page, 3, { minMs: 3000, maxMs: 30000 })
  await page.evaluate(() => window.__SC_TEST__.killNearest(2))
  await waitFrames(page, 2, { maxMs: 20000 })
  const announcesBefore = await waveAnnounces(page)
  const vp = page.viewportSize()
  await page.mouse.move(vp.width / 2, vp.height / 2)
  await page.mouse.down()
  const heldBefore = await page.evaluate(() => window.__SC_TEST__.triggerHeld())
  // Primed in the hide's own JS turn (#464): one frame between them longer than the 2 s combo window broke the chain.
  const before = await setHidden(page, true, 3)
  // An enemy whose fly-in ended (or wave arrived) on the last frame before the hide registers as a target a commit later
  // (#1938): the frozen world is the one after that commit, else a slow runner's late commit reads as enemies appearing.
  await page.evaluate(() => window.__SC_TEST__.settle())
  const frozenAt = await frozenState(page)
  const heldAfter = await page.evaluate(() => window.__SC_TEST__.triggerHeld())
  await page.mouse.up()
  const hiddenPhase = await page.evaluate(() => window.__SC_TEST__.phase())
  await waitFrames(page, 3, { minMs: 5000, maxMs: 30000 })
  const whileHidden = await getStats(page)
  const frozenAfter = await frozenState(page)
  await setHidden(page, false)
  await waitFrames(page, 2, { maxMs: 10000 })
  const shownPhase = await page.evaluate(() => window.__SC_TEST__.phase())
  const pausedStats = await getStats(page)
  const resumedAt = Date.now()
  await page.evaluate(() => { window.__SC_TEST__.maxFrameMs = 0 })
  const resumeClicked = await page
    .getByRole('button', { name: 'Resume' })
    .click({ timeout: 30000 })
    .then(() => true, () => false)
  // Through the Resume countdown the run stays paused and frozen; GO hands it back to `playing`.
  const countdownSamples = []
  for (let i = 0; i < 100; i++) {
    const f = await frozenState(page)
    if (f.phase !== 'paused') break
    countdownSamples.push(f)
    await page.waitForTimeout(100)
  }
  // The next wave after the pause must arrive at its own level time: on the first ticks after Resume if it was
  // already told when the run paused, else at its due time ('ended' if the level ran out first).
  const due = frozenAt.wave?.due ?? null
  const waveArrival = due === null
    ? null
    : await page
      .waitForFunction(
        (d) => {
          const w = window.__SC_TEST__.nextWave()
          if (w && w.due !== d) return { levelTime: w.levelTime }
          return window.__SC_TEST__.phase() === 'results' ? 'ended' : null
        },
        due,
        { timeout: 90000, polling: 100 },
      )
      .then((h) => h.jsonValue(), () => null)
  const resumedMaxFrameMs = await page.evaluate(() => window.__SC_TEST__.maxFrameMs)
  await waitFrames(page, 3, { minMs: 3000, maxMs: 30000 })
  const resumed = await getStats(page)
  const resumedFrozen = await frozenState(page)
  const resumedSeconds = (Date.now() - resumedAt) / 1000
  // Not every wave is announced (level1's second lift ring has no label, #1938): one arrived if the next due one did.
  const waveArrived = (await waveAnnounces(page)) > announcesBefore || typeof waveArrival?.levelTime === 'number'
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  const blurPhase = await page.evaluate(() => window.__SC_TEST__.phase())

  const problems = []
  if (before.phase !== 'playing') problems.push(`level not playing before hiding ("${before.phase}")`)
  if (!heldBefore) problems.push('mouse down did not hold the trigger')
  if (heldAfter) problems.push('trigger still held after the tab was hidden')
  if (hiddenPhase !== 'paused') problems.push(`hiding the tab left the phase "${hiddenPhase}", not paused`)
  if (whileHidden.timeRemaining !== before.timeRemaining)
    problems.push(`timer moved while hidden (${before.timeRemaining.toFixed(2)} -> ${whileHidden.timeRemaining.toFixed(2)})`)
  if (frozenAfter.ride !== frozenAt.ride) problems.push(`the ride moved while paused (track ${frozenAt.ride.toFixed(4)} -> ${frozenAfter.ride.toFixed(4)})`)
  if (frozenAfter.live !== frozenAt.live) problems.push(`live enemies changed while paused (${frozenAt.live} -> ${frozenAfter.live})`)
  if (JSON.stringify(frozenAfter.wave) !== JSON.stringify(frozenAt.wave))
    problems.push(`the wave schedule moved while paused (${JSON.stringify(frozenAt.wave)} -> ${JSON.stringify(frozenAfter.wave)})`)
  if (!frozenAt.pauseMix || !frozenAfter.pauseMix) problems.push('the pause mix (music down, SFX silent) was off while paused')
  if (shownPhase !== 'paused') problems.push(`showing the tab again auto-resumed (phase "${shownPhase}")`)
  // The combo window runs on game time: a pause, however long, never breaks the chain.
  if (before.combo < 3 || whileHidden.combo !== before.combo || pausedStats.combo !== before.combo)
    problems.push(`the pause changed the combo (${before.combo} -> ${whileHidden.combo} hidden -> ${pausedStats.combo} shown)`)
  if (!resumeClicked) problems.push('Resume button not clickable')
  if (!countdownSamples.some((f) => f.counting)) problems.push('Resume showed no Ready / GO countdown')
  const movedInCountdown = countdownSamples.find((f) => f.ride !== frozenAt.ride)
  if (movedInCountdown) problems.push(`the ride moved during the Resume countdown (track ${frozenAt.ride.toFixed(4)} -> ${movedInCountdown.ride.toFixed(4)})`)
  const changedInCountdown = countdownSamples.find((f) => f.live !== frozenAt.live)
  if (changedInCountdown) problems.push(`live enemies changed during the Resume countdown (${frozenAt.live} -> ${changedInCountdown.live})`)
  if (resumed.phase !== 'playing') problems.push(`Resume left the phase "${resumed.phase}"`)
  if (resumedFrozen.pauseMix) problems.push('the pause mix stayed on after Resume')
  const advance = rideAdvance(frozenAt.ride, resumedFrozen.ride)
  if (!(advance > 0 && advance < 0.5))
    problems.push(`the ride did not go on from where it paused (track ${frozenAt.ride.toFixed(4)} -> ${resumedFrozen.ride.toFixed(4)})`)
  if (resumed.timeRemaining > before.timeRemaining)
    problems.push(`timer reset on resume (${before.timeRemaining.toFixed(2)} -> ${resumed.timeRemaining.toFixed(2)})`)
  // timeRemaining is only stored on whole-second crossings, hence the 1 s slack.
  if (resumed.timeRemaining < before.timeRemaining - resumedSeconds - 1)
    problems.push(`timer jumped by the paused time (${before.timeRemaining.toFixed(2)} -> ${resumed.timeRemaining.toFixed(2)} after ${resumedSeconds.toFixed(1)} s of play)`)
  if (resumed.kills < before.kills) problems.push(`kills reset across the pause (${before.kills} -> ${resumed.kills})`)
  if (!waveArrived && resumed.liveEnemies > frozenAt.live)
    problems.push(`enemies came back across the pause (${frozenAt.live} -> ${resumed.liveEnemies} live)`)
  if (due === null) problems.push('no wave still due when the tab was hidden (nextWave)')
  else if (!waveArrival) problems.push(`the wave due at ${due} s of level time never arrived after Resume`)
  else if (waveArrival !== 'ended') {
    // The spawner reads level time as stored on whole-second crossings (1 s), and may read it a frame late: the crossing
    // frame plus that one, at the longest frame since Resume. A schedule on wall time would be late by the whole pause (≥ 6 s).
    const latest = Math.max(due, frozenAt.wave.levelTime) + 1 + (2 * resumedMaxFrameMs) / 1000
    if (!(waveArrival.levelTime >= due && waveArrival.levelTime <= latest))
      problems.push(`the wave due at ${due} s of level time (paused at ${frozenAt.wave.levelTime.toFixed(2)} s) arrived at ${waveArrival.levelTime.toFixed(2)} s (latest ${latest.toFixed(2)} s, longest frame ${resumedMaxFrameMs.toFixed(0)} ms)`)
  }
  if (blurPhase !== 'paused') problems.push(`window blur left the phase "${blurPhase}", not paused`)
  return {
    id: 'hidden-pause',
    ok: problems.length === 0,
    problems,
    hiddenPause: {
      level: levelId,
      before: before.timeRemaining,
      whileHidden: whileHidden.timeRemaining,
      resumed: resumed.timeRemaining,
      resumedSeconds,
      resumedMaxFrameMs,
      kills: [before.kills, resumed.kills],
      liveEnemies: [before.liveEnemies, frozenAt.live, resumed.liveEnemies],
      combo: [before.combo, whileHidden.combo, pausedStats.combo],
      ride: [frozenAt.ride, frozenAfter.ride, resumedFrozen.ride],
      wave: { due, pausedAt: frozenAt.wave?.levelTime ?? null, arrivedAt: waveArrival?.levelTime ?? waveArrival },
      heldBefore,
      heldAfter,
    },
  }
}

/** The pause card must sit inside the viewport with no sideways scroll, and hold every button, each 44 px tall; also returns its title and the focused button. */
async function pauseCardLayout(page) {
  const r = await page.evaluate(() => {
    const card = document.querySelector('.pause-card')
    const root = document.querySelector('.pause-menu')
    const b = card?.getBoundingClientRect()
    const buttons = [...document.querySelectorAll('.pause-actions button')].map((el) => el.getBoundingClientRect())
    const active = document.activeElement
    return {
      rect: b ? { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null,
      vw: window.innerWidth,
      vh: window.innerHeight,
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      buttons: buttons.length,
      smallButtons: buttons.filter((x) => x.height < 44).length,
      outside: b
        ? [...document.querySelectorAll('.pause-actions button')].flatMap((el) => {
            const x = el.getBoundingClientRect()
            return x.left < b.left || x.top < b.top || x.right > b.right || x.bottom > b.bottom ? [el.textContent.trim()] : []
          })
        : [],
      title: card?.querySelector('h2')?.textContent ?? null,
      focused: active?.closest('.pause-actions') ? active.textContent.trim() : null,
    }
  })
  const problems = []
  if (!r.rect) problems.push('no pause card')
  else if (r.rect.left < 0 || r.rect.top < 0 || r.rect.right > r.vw || r.rect.bottom > r.vh)
    problems.push(`the pause card (${r.rect.left},${r.rect.top})-(${r.rect.right},${r.rect.bottom}) leaves the ${r.vw}x${r.vh} viewport`)
  if (r.hScroll) problems.push('the pause menu scrolls sideways')
  if (r.buttons !== 5) problems.push(`${r.buttons} pause buttons, expected Resume / Restart / Photo / Settings / Quit`)
  if (r.smallButtons) problems.push(`${r.smallButtons} pause button(s) under the 44 px touch target`)
  if (r.outside.length) problems.push(`${r.outside.join(', ')} off the pause card's edge`)
  return { ...r, problems }
}

/** The landscape pause card at its widest: a five-digit score and the longest level name, on two phone sizes (#2582). */
async function widestPauseCard(page) {
  const problems = []
  const was = await page.evaluate(() => {
    const hook = window.__SC_TEST__
    const title = document.querySelector('.pause-card h2')
    const before = { score: hook.stats().score, title: title.textContent }
    title.textContent = hook.levels().map((l) => l.name).reduce((a, b) => (b.length > a.length ? b : a))
    hook.setScore(88888)
    return before
  })
  for (const [width, height] of [[667, 375], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await waitFrames(page, 1, { minMs: 200, maxMs: 8000 })
    const card = await pauseCardLayout(page)
    problems.push(...card.problems.map((p) => `phone landscape ${width}x${height}, "${card.title}" at 88,888: ${p}`))
  }
  await page.screenshot({ path: path.join(OUT, 'mobile-pause-landscape-widest.png'), timeout: SHOT_TIMEOUT })
  await page.evaluate(({ score, title }) => {
    window.__SC_TEST__.setScore(score)
    document.querySelector('.pause-card h2').textContent = title
  }, was)
  return problems
}

/**
 * Photo mode (#828), from the open pause card: Photo hides the card and every HUD element, a mouse drag and the wheel
 * orbit and zoom the camera (`photo` in the hook), Save downloads a non-blank PNG (`<level>-photo-save.png`), the
 * orbited frame is `<level>-photo.png`, and Back brings the pause card back with the ride camera exactly where it was.
 */
async function photoModeProblems(page, levelId) {
  const problems = []
  const before = await page.evaluate(() => window.__SC_TEST__.cameraPose())
  const clickError = await page.getByRole('button', { name: 'Photo', exact: true }).click({ timeout: 30000 }).then(() => null, (e) => e.message.split('\n')[0])
  if (clickError) return { problems: [`photo: click Photo: ${clickError}`], summary: null }
  if (!(await waitVisible(page, '.photo-bar', 15000))) return { problems: ['photo: the photo bar never showed'], summary: null }
  await waitFrames(page, 2, { maxMs: 8000 })
  const start = await page.evaluate(() => ({ ...window.__SC_TEST__.photo }))
  await page.mouse.move(640, 300)
  await page.mouse.down()
  await page.mouse.move(820, 220, { steps: 8 })
  await page.mouse.up()
  await page.mouse.wheel(0, 300)
  await waitFrames(page, 3, { minMs: 300, maxMs: 8000 })
  const moved = await page.evaluate(() => ({ ...window.__SC_TEST__.photo }))
  const shown = await page.evaluate(() =>
    ['.pause-card', '.hud-score', '.hud-kills-count', '.hud-pause-button', '.mute-button', '.crosshair-svg']
      .filter((sel) => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0)),
  )
  if (shown.length) problems.push(`photo: still on screen in photo mode: ${shown.join(', ')}`)
  if (!start.on) problems.push('photo: the photo camera never took over')
  if (!(Math.abs(moved.yaw - start.yaw) > 0.3)) problems.push(`photo: a 180 px drag turned the orbit ${(moved.yaw - start.yaw).toFixed(2)} rad`)
  if (!(moved.radius > start.radius * 1.2)) problems.push(`photo: the wheel didn't zoom out (radius ${start.radius.toFixed(1)} -> ${moved.radius.toFixed(1)})`)
  if (!(moved.clearance > 0)) problems.push(`photo: the camera is under the terrain (${moved.clearance.toFixed(1)})`)
  await page.screenshot({ path: path.join(OUT, `${levelId}-photo.png`), timeout: SHOT_TIMEOUT })
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
    // The blob download counts as a navigation the click would wait out.
    page.getByRole('button', { name: 'Save', exact: true }).click({ timeout: 10000, noWaitAfter: true }).catch((e) => problems.push(`photo: click Save: ${e.message.split('\n')[0]}`)),
  ])
  let png = null
  if (!file) problems.push('photo: Save started no download')
  else {
    if (!/^scoaster-[\w-]+-\d{8}-\d{6}\.png$/.test(file.suggestedFilename())) problems.push(`photo: the download is named ${file.suggestedFilename()}`)
    const out = path.join(OUT, `${levelId}-photo-save.png`)
    await file.saveAs(out)
    png = await imageStats(page, fs.readFileSync(out))
    if (looksBlank(png)) problems.push(`photo: the saved PNG looks blank (stddev ${png.stddev.toFixed(1)}, ${png.distinctColors} colours)`)
  }
  await page.getByRole('button', { name: 'Back' }).click({ timeout: 10000 }).catch((e) => problems.push(`photo: click Back: ${e.message}`))
  if (!(await waitVisible(page, '.pause-card', 15000))) problems.push('photo: Back did not bring the pause card back')
  await waitFrames(page, 2, { maxMs: 8000 })
  const after = await page.evaluate(() => window.__SC_TEST__.cameraPose())
  const drift = before && after ? Math.max(...[...before.position, ...before.forward].map((v, i) => Math.abs(v - [...after.position, ...after.forward][i]))) : null
  if (drift === null || drift > 1e-4) problems.push(`photo: Back left the ride camera off its pose (drift ${drift})`)
  return {
    problems,
    summary: { yaw: [start.yaw, moved.yaw], radius: [start.radius, moved.radius], saved: png ? Math.round(png.stddev) : null, drift },
  }
}

/** Pause rebound to P in the pause menu's Settings (#998): P pauses mid-ride and Esc doesn't; Reset gives Esc back. */
async function rebindPauseInRun(page) {
  const problems = []
  const phaseIs = (want) =>
    page.waitForFunction((p) => window.__SC_TEST__.phase() === p, want, { timeout: 10000, polling: 100 }).then(() => true, () => false)
  const viaSettings = async (key) => {
    await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
    await page.getByRole('button', { name: 'Settings', exact: true }).click({ timeout: 30000 })
    await rebindPause(page, key)
    await page.locator('.settings-back').click({ timeout: 30000 })
    await page.keyboard.press('Escape')
    return phaseIs('playing')
  }
  if (!(await viaSettings('p'))) return ['rebinding pause in the pause menu\'s Settings did not get back to the ride']
  await page.keyboard.press('Escape')
  await waitFrames(page, 3, { minMs: 500, maxMs: 5000 })
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') problems.push('Esc still paused with pause bound to P')
  await page.keyboard.press('p')
  if (!(await phaseIs('paused'))) problems.push('P did not pause with pause bound to P')
  await waitVisible(page, '.pause-card', 30000)
  await page.keyboard.press('p')
  if (!(await phaseIs('playing'))) problems.push('P did not resume with pause bound to P')
  if (!(await viaSettings(null))) problems.push('Reset in Settings did not get back to the ride')
  await page.keyboard.press('Escape')
  if (!(await phaseIs('paused'))) problems.push('Esc did not pause after Reset')
  await waitVisible(page, '.pause-card', 30000)
  await page.keyboard.press('Escape')
  await phaseIs('playing')
  return problems
}

/**
 * The pause menu (#36), opened through the hook: a card inside the viewport with the level name, Resume focused (pause.png);
 * ArrowDown moves focus, Esc resumes through the Ready / GO countdown, and Restart starts the level over.
 */
async function pauseMenuCheck(page, levelId) {
  const problems = []
  if (!(await startLevelReady(page, levelId))) return { id: 'pause-menu', problems: [NOT_LOADED(levelId)] }
  await waitFrames(page, 3, { minMs: 3000, maxMs: 30000 })
  const name = await page.evaluate((id) => window.__SC_TEST__.levels().find((l) => l.id === id)?.name ?? null, levelId)
  await page.evaluate(() => window.__SC_TEST__.killNearest(1))
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  if (!(await waitVisible(page, '.pause-card', 30000))) return { id: 'pause-menu', problems: ['the pause card never showed'] }
  // The card fades and the backdrop blurs in; let a frame or two land under it.
  await waitFrames(page, 1, { minMs: 400, maxMs: 8000 })
  const card = await pauseCardLayout(page)
  problems.push(...card.problems.map((p) => `desktop 1280x720: ${p}`))
  if (name && card.title !== name) problems.push(`the card is titled "${card.title}", not the level name "${name}"`)
  if (card.focused !== 'Resume') problems.push(`"${card.focused}" has focus when the menu opens, not Resume`)
  await page.screenshot({ path: path.join(OUT, 'pause.png'), timeout: SHOT_TIMEOUT })
  await page.keyboard.press('ArrowDown')
  const afterArrow = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? null)
  if (afterArrow !== 'Restart') problems.push(`ArrowDown moved focus to "${afterArrow}", not Restart`)
  const photo = await photoModeProblems(page, levelId)
  problems.push(...photo.problems)
  await page.keyboard.press('Escape')
  const resumed = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 15000, polling: 100 })
    .then(() => true, () => false)
  if (!resumed) problems.push('Esc did not resume the run')
  problems.push(...(await rebindPauseInRun(page)))

  await waitFrames(page, 2, { maxMs: 10000 })
  const rideBefore = await page.evaluate(() => window.__SC_TEST__.rideProgress)
  const levelTimeBefore = await page.evaluate(() => window.__SC_TEST__.nextWave()?.levelTime ?? 0)
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  await waitVisible(page, '.pause-card', 30000)
  const restarted = await page
    .getByRole('button', { name: 'Restart' })
    .click({ timeout: 30000 })
    .then(() => true, () => false)
  await waitFrames(page, 1, { maxMs: 10000 })
  const after = await page.evaluate(() => ({ ...window.__SC_TEST__.stats(), ride: window.__SC_TEST__.rideProgress }))
  const levelTime = await page.evaluate(() => window.__SC_TEST__.nextWave()?.levelTime ?? null)
  if (!restarted) problems.push('Restart button not clickable')
  if (after.currentLevel !== levelId) problems.push(`Restart opened "${after.currentLevel}", not ${levelId}`)
  if (after.phase !== 'playing') problems.push(`Restart left the phase "${after.phase}"`)
  if (after.kills !== 0 || after.score !== 0) problems.push(`Restart kept the run's kills / score (${after.kills} / ${after.score})`)
  if (!(levelTime !== null && levelTime < levelTimeBefore)) problems.push(`Restart kept the level timer (${levelTimeBefore.toFixed(1)} -> ${levelTime?.toFixed(1)} s in)`)
  if (!(after.ride < rideBefore)) problems.push(`Restart did not put the coaster back at the start (track ${rideBefore.toFixed(4)} -> ${after.ride.toFixed(4)})`)
  // The HUD strip and the card must count this run's kills, not the last run's (#235).
  await waitVisible(page, '.hud-kills-count', 10000)
  const hudKills = await page.evaluate(() => document.querySelector('.hud-kills-count')?.textContent ?? null)
  if (!hudKills?.startsWith('0 of ')) problems.push(`after Restart the HUD kill strip reads "${hudKills}", not 0`)
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  await waitVisible(page, '.pause-card', 30000)
  const cardHits = await page.evaluate(() => {
    return document.querySelector('.pause-card [data-stat="hits"]')?.textContent?.trim() ?? null
  })
  if (!cardHits?.startsWith('0 of ')) problems.push(`after Restart the pause card reads "${cardHits}" hit, not 0`)
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  return {
    id: 'pause-menu',
    problems,
    pauseMenu: { level: levelId, card: card.rect, focusOnOpen: card.focused, afterArrow, photo: photo.summary, restart: { ride: [rideBefore, after.ride], levelTime: [levelTimeBefore, levelTime] } },
  }
}

/** Wind-streak opacity the speed check needs to see at top speed. */
const STREAK_FLOOR = 0.05

/** Most game time (s) one frame rides in the speed step, well inside level 1's top-speed stretch (0.85+ for over a second). */
const SPEED_STEP_MAX = 0.25

/** Game seconds `rideFast` holds a point for: past `rideFastest`'s 1.5 s lead and the rig's ease-in, and at most while it still speeds up. */
const SPEED_HOLD_MIN = 2.5
const SPEED_HOLD_MAX = 4

/** Track fractions the speed check tries for its banked fast section. */
const SPEED_SCAN = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]

/**
 * Hold top speed from `fraction` until the ride stops speeding up (1.5–4 s and ≥ 3 frames, so the rig and streaks ease
 * in); returns the camera weight at the fastest reading. The speed peaks in game time: a slow runner draws a frame or
 * two per poll, so a fixed 1.5 s caught level 1's fastest point at 0.76 on the way up (#913), and one poll past its peak
 * (0.90) it was back at 0.71. `bank` is the most roll (degrees, absolute) over the hold's counted readings: every `rideTo`
 * resets the rig, whose bank eases in (`BANK_RESPONSE`), and on a slow runner the fastest reading came a few frames after
 * the jump with level 1's 0.15 at 0.5° where the settled bank is 6.4° (PR #1478's red `level1-steps`).
 * The fastest frame is the page's own record (`cameraWeight.peak`, reset with the jump in one evaluate so no frame comes
 * between them), not the polls': polls a second or more apart on a slow runner stepped over level 1's short top-speed
 * stretch, every reading 0.70 or less (#1929). The hold goes on while that record still climbs.
 * The hold is measured in game time (`rideClock`), not wall time: `rideFastest` starts 1.5 s of game time before the top
 * speed, and a wall-clock hold on a runner drawing a few frames a second stopped short of it, the whole scan at 0.76 or
 * less (#1985).
 */
async function rideFast(page, fraction) {
  const clock0 = await page.evaluate((f) => {
    const api = window.__SC_TEST__
    api.rideTo = f
    Object.assign(api.cameraWeight.peak, { speed: 0, streaks: 0, roll: 0 })
    return api.rideClock
  }, fraction)
  const start = Date.now()
  const f0 = await getFrames(page)
  let w
  let top = null
  let bank = 0
  let last = { frames: f0, speed: -1 }
  while (Date.now() - start < 20000) {
    await page.evaluate(() => { window.__SC_TEST__.rideSpeed = 1 })
    await page.waitForTimeout(250)
    const now = await page.evaluate(() => ({ frames: window.__SC_TEST__.frames, clock: window.__SC_TEST__.rideClock, w: window.__SC_TEST__.cameraWeight }))
    w = now.w
    // Judged over polls with frames drawn in between: on a throttled page a poll can see none.
    if (now.frames - last.frames < 2) continue
    const climbing = w.peak.speed > last.speed + 0.005
    last = { frames: now.frames, speed: w.peak.speed }
    if (now.frames - f0 < 3) continue
    bank = Math.max(bank, Math.abs(w.roll))
    if (!top || w.speed > top.speed) top = w
    // At most 4 s: a point still speeding up after that is a long climb.
    if (now.clock - clock0 >= (climbing ? SPEED_HOLD_MAX : SPEED_HOLD_MIN)) break
  }
  const best = top ?? w
  const { peak } = w
  return { ...best, speed: Math.max(best.speed, peak.speed), streaks: Math.max(best.streaks ?? 0, peak.streaks), bank: Math.max(bank, peak.roll) }
}

/**
 * #888: the level core's chunk fails once at startup. The browser keeps that import failed for the page's life, so the
 * page must reload (`app/staleReload.ts`) and the reloaded page load the level. `page` is fresh, its route not yet set.
 */
async function chunkRetryCheck(page, base, levelId) {
  const requests = []
  await page.route(/\/LevelScene-[^/]*\.js$/, (route) => {
    requests.push(route.request().url())
    return requests.length === 1 ? route.abort() : route.continue()
  })
  // #2053: hold `staleReload`'s check of the page (a no-store fetch of it) until the failed page asks for the chunk
  // again, or 10 s, so every runner takes the slow nightly's order: a same-page re-fetch first, the reload after it.
  await page.route((url) => url.pathname === '/', async (route) => {
    if (route.request().resourceType() === 'fetch') {
      const until = Date.now() + 10000
      while (requests.length < 2 && Date.now() < until) await new Promise((r) => setTimeout(r, 100))
    }
    return route.continue()
  })
  let loads = 0
  page.on('load', () => loads++)
  await page.goto(`${base}/?e2e=1`)
  const problems = []
  // Wait on the reload itself, not on a second request (#2053): `lazyChunk` forgets a failure, so on a slow runner the
  // failed page's next `loadLevelScene()` can fetch the chunk again before `staleReload` reloads it.
  const deadline = Date.now() + 30000
  while ((loads < 2 || requests.length < 2) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 250))
  if (!requests.length) problems.push('the level chunk was never requested')
  else if (loads < 2) problems.push(`the page never reloaded after its level chunk failed (${requests.length} request(s), ${loads} page load)`)
  else if (requests.length === 1) problems.push('the reloaded page never fetched the level chunk again')
  else {
    await page.waitForLoadState('load')
    await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
    if (!(await startLevelReady(page, levelId))) problems.push(`${NOT_LOADED(levelId)} after its chunk failed once`)
  }
  return { id: 'chunkRetry', level: levelId, requests: requests.length, loads, problems }
}

/**
 * #938: a run starting as the title fades in must still swap the title for the HUD (the title stayed up over the run, its
 * PLAY under the crosshair, #933, when framer's lazy animation features landed mid-fade; the fades run on the Web
 * Animations API since #2213). The run starts `ticks` scheduler tasks after the test hook is up: 0 ahead of the title's
 * first paint, 1–2 as its enter fade has just started.
 */
async function lateMotionCheck(page, base, levelId, ticks) {
  await page.goto(`${base}/?e2e=1`)
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.evaluate(async ([id, n]) => {
    const task = () => new Promise((r) => {
      const c = new MessageChannel()
      c.port1.onmessage = () => r()
      c.port2.postMessage(0)
    })
    for (let i = 0; i < n; i++) await task()
    window.__SC_TEST__.startLevel(id)
  }, [levelId, ticks])
  const hud = await waitVisible(page, '.hud-score', 10000)
  const title = await page.evaluate(() => !!document.querySelector('.title-logo'))
  if (hud && !title) return []
  return [`with the run starting ${ticks} task(s) after the hook, ${title ? 'the title stayed up' : 'the title left'} and the HUD ${hud ? 'mounted' : 'never mounted'} (${await runReport(page, levelId, { width: 1280, height: 720 })})`]
}

/** Sense of speed (#27) at the default Screen-shake setting: streaks and bank at top speed, within the caps (speed.png). */
async function speedCheck(page, levelId) {
  if (!(await startLevelReady(page, levelId))) return { id: 'speed', problems: [NOT_LOADED(levelId)] }
  await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
  // GO's launch shove must play out to its peak before the scan: every `rideTo` jump resets the rig, and on a slow
  // runner the first jump came a frame or two after GO, cutting the shove off at 0.23 (#902).
  await page
    .waitForFunction(() => {
      const w = window.__SC_TEST__.cameraWeight
      return w.feelMax.launch > 0 && w.feel.launch < w.feelMax.launch
    }, null, { timeout: 30000, polling: 100 })
    .catch(() => {})
  // The level timer held from here to the end of the step: the scan and its re-rides take 75 s or more of wall time on a slow
  // runner, past the run's 60 s, and once the run reached results the camera stopped reporting (streaks 0, tunnel index -1).
  // Each frame rides at most SPEED_STEP_MAX of game time, so one long frame can't carry the car over the top-speed stretch.
  const steps = await page.evaluate((cap) => {
    const api = window.__SC_TEST__
    const before = { rideRate: api.rideRate, timerStepMax: api.timerStepMax }
    Object.assign(api, { holdLevelTime: true, rideRate: 1, timerStepMax: cap })
    return before
  }, SPEED_STEP_MAX)
  try {
    const result = await speedScan(page, levelId)
    const phase = await page.evaluate(() => window.__SC_TEST__.phase())
    if (phase !== 'playing') result.problems.unshift(`the run left playing (phase ${phase}) during the speed step`)
    return result
  } finally {
    await page.evaluate((before) => { Object.assign(window.__SC_TEST__, { holdLevelTime: false, ...before }) }, steps)
  }
}

/** `speedCheck`'s scan, held point and tunnel shots, under a held level timer. */
async function speedScan(page, levelId) {
  // Streaks at the most banked point where the scan saw them (opacity past STREAK_FLOOR), else the point with the most;
  // the bank at the scan's most banked point. A v2 ride's turns can be slower than its drops (level 1's top speed is the
  // straight at the first drop's foot) and its top speed short, so it also tries `rideFastest`. The pick goes by the
  // streaks measured, not by speed past `caps.streakSpeed`: just past it they are faint by design (smoothstep, × the
  // default Screen-shake scale), and a slow runner held a point at 0.76 that drew 0.045 (#913).
  const samples = []
  const fastest = await page.evaluate(() => window.__SC_TEST__.rideFastest)
  for (const fraction of fastest === null ? SPEED_SCAN : [...SPEED_SCAN, fastest]) {
    const w = await rideFast(page, fraction)
    samples.push({ fraction, roll: w.bank, speed: w.speed, streaks: w.streaks ?? 0 })
  }
  const streaky = samples.filter((s) => s.streaks > STREAK_FLOOR)
  const best = streaky.length
    ? streaky.reduce((a, b) => (b.roll > a.roll ? b : a))
    : samples.reduce((a, b) => (b.streaks > a.streaks || (b.streaks === a.streaks && b.speed > a.speed) ? b : a))
  const w = await rideFast(page, best.fraction)
  await page.screenshot({ path: path.join(OUT, 'speed.png'), timeout: SHOT_TIMEOUT })
  const problems = []
  // The held point's streaks, or the scan's there if the re-ride came in a little slower on a slow runner.
  const streaks = Math.max(w.streaks ?? 0, best.streaks)
  if (!(streaks > STREAK_FLOOR)) problems.push(`no wind streaks at top speed (opacity ${streaks.toFixed(3)}, speed ${w.speed?.toFixed(2)}, the scan's most ${best.streaks.toFixed(3)} at track ${best.fraction.toFixed(3)})`)
  // The bank is judged on the scan and the held re-ride together: a slow runner's scan can under-read every point while the
  // held point banks fully (#1479's CI run: 0.54° scanned, 6.4° held at 0.150).
  const banked = [...samples, { fraction: best.fraction, roll: w.bank }].reduce((a, b) => (b.roll > a.roll ? b : a))
  if (!(banked.roll >= 1)) problems.push(`camera barely banks at speed (${banked.roll.toFixed(2)}° at track ${banked.fraction.toFixed(3)}, the most of the scan)`)
  // Ride feel (#697): GO's launch shoved the view, and the wheels rumble at top speed.
  if (!(w.feelMax?.launch > 0.3)) problems.push(`no launch shove after GO (peak ${w.feelMax?.launch?.toFixed(2)})`)
  if (!(w.feel?.rumble > 0)) problems.push('no rail rumble at top speed')
  problems.push(...cameraWeightProblems(w))
  const translation = await page.evaluate(() => window.__SC_TEST__.cameraTranslation.max)
  if (translation > 1e-6) problems.push(`camera translated ${translation.toFixed(3)} units off the track pose`)
  const tunnel = await tunnelShot(page, levelId)
  problems.push(...tunnel.problems)
  return { id: 'speed', problems, speed: { level: levelId, fraction: best.fraction, scan: samples, ...w }, tunnel: tunnel.result }
}

/** Past the full hole (track fraction) that `<id>-hole.png` is shot from: the corkscrew, over the drop. */
const HOLE_SHOT_PAST_FULL = 0.02

/**
 * Level 9's clouds part (#1400, the hook's `cloudHole`): with game time held by the ride step, jump the car past the moment the hole is
 * full, shoot `<id>-hole.png` (the world below through it; not blank) and check the hole is open, then put the car back
 * where the ride step left it, the hole shut again.
 */
async function cloudHoleShot(page, levelId) {
  const hole = await page.evaluate(() => window.__SC_TEST__.cloudHole && { ...window.__SC_TEST__.cloudHole })
  if (!hole) return { problems: [], result: null }
  const back = await page.evaluate(() => window.__SC_TEST__.rideProgress)
  const jump = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
  }
  // Game time is already held by the ride step (its stop at the shot's moment); `rideTo` still moves the car
  await jump(hole.full + HOLE_SHOT_PAST_FULL)
  const open = await page.evaluate(() => ({ radius: window.__SC_TEST__.cloudHole.radius, drawCalls: window.__SC_TEST__.drawCalls }))
  const img = await imageStats(page, await page.screenshot({ path: path.join(OUT, `${levelId}-hole.png`), timeout: SHOT_TIMEOUT }))
  await jump(back)
  const shut = await page.evaluate(() => window.__SC_TEST__.cloudHole.radius)
  const problems = []
  if (!(open.radius > 0)) problems.push(`the clouds never parted past the corkscrew (hole radius ${open.radius})`)
  if (looksBlank(img)) problems.push('the frame over the hole looks blank')
  if (shut !== 0) problems.push(`the hole stayed open (radius ${shut}) with the car back before the jump`)
  return { problems, result: { tear: hole.tear, full: hole.full, radius: Math.round(open.radius), drawCalls: open.drawCalls } }
}

/** How far through a tunnel `<id>-tunnel.png` is shot: past the middle, with the exit ahead. */
const TUNNEL_SHOT_AT = 0.75
/** `<id>-tunnel-entry.png` looks at its entry portal from this far back (× the tunnel's length). */
const TUNNEL_APPROACH = 0.3

/**
 * A level with a tunnel (#332, `TrackParams.tunnels`): shoot its first one's entry portal on the approach
 * (`<id>-tunnel-entry.png`, not blank), then ride into it, freeze and shoot `<id>-tunnel.png`.
 * The car must be inside (`tunnel.index`), the frame must not look blank, and it must be mostly dark: the tube, not
 * the open sky, with its lights on (a share of near-white pixels).
 */
async function tunnelShot(page, levelId) {
  const spans = await page.evaluate(() => window.__SC_TEST__.tunnel.spans)
  if (!spans.length) return { problems: [], result: null }
  const { from, to } = spans[0]
  // Game time frozen for the shots (the speed step already holds the level timer); `rideTo` still moves the car.
  await page.evaluate(() => { window.__SC_TEST__.setTimeScale(0) })
  const freezeAt = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
  }
  await freezeAt(from - (to - from) * TUNNEL_APPROACH)
  const entry = await imageStats(page, await page.screenshot({ path: path.join(OUT, `${levelId}-tunnel-entry.png`), timeout: SHOT_TIMEOUT }))
  const at = from + (to - from) * TUNNEL_SHOT_AT
  await freezeAt(at)
  const state = await page.evaluate(() => ({ ...window.__SC_TEST__.tunnel, fovKick: window.__SC_TEST__.cameraWeight.fovKick, streaks: window.__SC_TEST__.cameraWeight.streaks }))
  const png = await page.screenshot({ path: path.join(OUT, `${levelId}-tunnel.png`), timeout: SHOT_TIMEOUT })
  const mirror = await mirrorShatter(page, levelId, () => freezeAt(at))
  await page.evaluate(() => { window.__SC_TEST__.setTimeScale(1) })
  const light = await page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 90
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let dark = 0
    let bright = 0
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      if (l < 50) dark++
      else if (l > 200) bright++
    }
    const n = d.length / 4
    return { dark: dark / n, bright: bright / n }
  }, png.toString('base64'))
  const img = await imageStats(page, png)
  const problems = []
  if (state.index !== 0) problems.push(`tunnel shot: the car is not in the tunnel at track ${at.toFixed(4)} (index ${state.index})`)
  if (looksBlank(img)) problems.push('tunnel shot looks blank')
  if (looksBlank(entry)) problems.push('tunnel entry shot looks blank')
  if (light.dark < 0.35) problems.push(`tunnel shot: only ${(light.dark * 100).toFixed(0)}% of the frame is dark (the tube should close round the rider)`)
  if (light.bright < 0.003) problems.push(`tunnel shot: its lights barely show (${(light.bright * 100).toFixed(2)}% near white)`)
  problems.push(...mirror.problems)
  return { problems, result: { at, ...state, ...light, image: img, mirror: mirror.result } }
}

/**
 * Repair drones (#1613, level 7): runs the level on to the next street with a free repair drone over it and shoots down
 * the bot it answers (`downRepairableBot()`), then holds the level timer. The drone must take the job and mend over the
 * wreck, frozen for `<id>-repair.png` (and `<id>-repair-closeup.png`, 3x on the wreck), then the bot must stand again
 * (`repairs().rebuilt`). Only on a level with a repair crew out (`repairs().crew`).
 */
async function repairCheck(page, id) {
  const before = await page.evaluate(() => window.__SC_TEST__.repairs())
  if (!before.crew) return { problems: [], result: null }
  // The ride is held at the end of the first street, where the car turns away from a wreck before it is mended: let the level
  // run until the next street's drone is out and shoot the first bot on screen it would answer the frame it can be, holding the timer from there.
  // The car rides on game time (`rideRate` 1, as at 60 fps) like the drone flies: on the frame's own time a slow runner
  // (~0.5-1.2 s a frame against game time's 0.25 s cap) carried the car past the wreck before the drone reached it (#1826).
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.holdLevelTime = false
    s.rideRate = 1
  })
  const down = await page
    .waitForFunction((met) => {
      const s = window.__SC_TEST__
      const hit = s.repairs().met > met ? s.downRepairableBot(met) : null
      if (hit) s.holdLevelTime = true
      return hit
    }, before.met, { timeout: 90000, polling: 'raf' })
    .then((h) => h.jsonValue(), () => null)
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })
  if (!down) {
    const now = await page.evaluate(() => {
      const s = window.__SC_TEST__
      s.rideRate = null
      return s.repairs()
    })
    return { problems: [`repair drones: no billboard bot in a free drone's reach (${JSON.stringify(now)})`], result: { before, now } }
  }
  // Frozen on the frame the mending is first seen, in that same call: a round trip later the car had ridden on (#1826).
  const mending = await page
    .waitForFunction(() => {
      const s = window.__SC_TEST__
      if (s.repairs().mending === 0) return false
      s.setTimeScale(0)
      return true
    }, null, { timeout: 30000, polling: 'raf' })
    .then(() => true, () => false)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const atShot = await page.evaluate(() => window.__SC_TEST__.repairs())
  await page.screenshot({ path: path.join(OUT, `${id}-repair.png`), timeout: SHOT_TIMEOUT })
  // The wreck is small, down in its street: a 3x close-up of it (the drone over it, the welder's sparks).
  if (atShot.mendingAt) {
    const vp = page.viewportSize()
    const w = Math.round(vp.width / 3)
    const h = Math.round(vp.height / 3)
    const cx = ((atShot.mendingAt.x + 1) / 2) * vp.width
    const cy = ((1 - atShot.mendingAt.y) / 2) * vp.height
    const clip = { x: Math.min(vp.width - w, Math.max(0, Math.round(cx - w / 2))), y: Math.min(vp.height - h, Math.max(0, Math.round(cy - h / 2))), width: w, height: h }
    await page.screenshot({ path: path.join(OUT, `${id}-repair-closeup.png`), clip, scale: 'css', timeout: SHOT_TIMEOUT })
  }
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.rideRate = null
    s.setTimeScale(1)
  })
  const rebuilt = await page
    .waitForFunction((n) => window.__SC_TEST__.repairs().rebuilt > n, before.rebuilt, { timeout: 30000, polling: 100 })
    .then(() => true, () => false)
  const after = await page.evaluate(() => window.__SC_TEST__.repairs())
  const problems = []
  if (!down.called) problems.push(`repair drones: no drone took the job when bot ${down.id} went down`)
  else if (!mending) problems.push('repair drones: the drone never reached the wreck to mend it')
  else if (!atShot.mendingAt) problems.push('repair drones: the wreck being mended is off screen in the repair shot')
  if (down.called && !rebuilt) problems.push(`repair drones: bot ${down.id} was never rebuilt`)
  return { problems, result: { down, before, atShot, after } }
}

/**
 * The roost shot looks from this far (arc units) short of the roost's first cap, and this many of its bats must be on
 * screen: the first two sleepers hang large under their caps there. From further back the drift's pitch and its sets'
 * lanterns hide them, bunched in one aim circle.
 */
const ROOST_VIEW_BACK = 100
const ROOST_ON_SCREEN = 2

/**
 * Bat roosts (#1610, #1994, level 10): runs the level on until a roost hangs, then puts the car `ROOST_VIEW_BACK` short of
 * it, frozen for `<id>-roost.png`: every bat must hang asleep, drawn folded (mirrored, so the wing shader tucks its wings)
 * and upside down, `ROOST_ON_SCREEN` or more on screen. Then a near miss (`nearMissRoost()`: a real shot past a sleeper,
 * aimed at no bat) must wake the roost: every bat still alive drops, unfolds and swarms at the car (`<id>-roost-woken.png`).
 * Only on a level with roosts.
 */
async function roostCheck(page, id) {
  const before = await page.evaluate(() => window.__SC_TEST__.roosts())
  if (before.roosts.length === 0) return { problems: [], result: null }
  const problems = []
  // On game time (`rideRate` 1, as the repair check), held the frame a roost hangs, in that same call (#1826); each bat
  // must have posed once (drawn folded) so its spot is posted.
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.holdLevelTime = false
    s.rideRate = 1
  })
  const hung = await page
    .waitForFunction(() => {
      const s = window.__SC_TEST__
      const roost = s.roosts().roosts.find((r) => r.hung && r.bats.every((b) => b.folded))
      if (!roost) return null
      s.holdLevelTime = true
      s.setTimeScale(0)
      return { wave: roost.wave }
    }, null, { timeout: 60000, polling: 'raf' })
    .then((h) => h.jsonValue(), () => null)
  const restore = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    s.holdLevelTime = true
    s.rideRate = null
    s.setTimeScale(1)
  })
  if (!hung) {
    const now = await page.evaluate(() => window.__SC_TEST__.roosts())
    await restore()
    return { problems: [`roost: no roost hung (${JSON.stringify(now)})`], result: { before, now } }
  }
  const { wave } = hung
  await page.evaluate(([w, back]) => {
    const s = window.__SC_TEST__
    s.rideTo = s.roostView(w, back)
  }, [wave, ROOST_VIEW_BACK])
  await waitFrames(page, 4, { maxMs: 20000, pollMs: 100 })
  const pick = (all, w) => all.roosts.find((r) => r.wave === w)
  const asleepAt = pick(await page.evaluate(() => window.__SC_TEST__.roosts()), wave)
  const image = await imageStats(page, await page.screenshot({ path: path.join(OUT, `${id}-roost.png`), timeout: SHOT_TIMEOUT }))
  if (looksBlank(image)) problems.push('roost: the roost shot looks blank')
  const unfolded = asleepAt.bats.filter((b) => !b.asleep || !b.folded || !b.hanging).length
  if (unfolded) problems.push(`roost: ${unfolded} of wave ${wave}'s ${asleepAt.bats.length} bats not hanging asleep and folded in the roost shot`)
  const seen = asleepAt.bats.filter((b) => b.ndc).length
  if (seen < ROOST_ON_SCREEN) problems.push(`roost: ${seen} of wave ${wave}'s bats on screen in the roost shot (need ${ROOST_ON_SCREEN})`)
  // The car holds still (`rideRate` 0) as game time runs on: each bat judges the shot on its next frame, from the camera it was aimed from.
  const shot = await page.evaluate((w) => window.__SC_TEST__.nearMissRoost(w), wave)
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.rideRate = 0
    s.setTimeScale(1)
  })
  if (!shot) {
    await restore()
    problems.push(`roost: no near miss past wave ${wave}'s sleepers clear of every target`)
    return { problems, result: { wave, asleepAt } }
  }
  // The wake runs `ROOST.wakeGap` apart nearest the shot first, then `ROOST.unfold` each: well inside 10 s of game time.
  const woke = await page
    .waitForFunction((w) => {
      const s = window.__SC_TEST__
      const roost = s.roosts().roosts.find((r) => r.wave === w)
      if (!roost.bats.every((b) => b.dead || (b.woken && b.open && b.swarming && !b.folded && !b.hanging))) return false
      s.setTimeScale(0)
      return true
    }, wave, { timeout: 30000, polling: 'raf' })
    .then(() => true, () => false)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const after = pick(await page.evaluate(() => window.__SC_TEST__.roosts()), wave)
  if (woke) await page.screenshot({ path: path.join(OUT, `${id}-roost-woken.png`), timeout: SHOT_TIMEOUT })
  await restore()
  if (!woke) {
    const still = after.bats.filter((b) => !b.dead && !(b.woken && b.open && b.swarming && !b.folded && !b.hanging)).length
    problems.push(`roost: a near miss (${shot.miss.toFixed(0)} from a sleeper) left ${still} of wave ${wave}'s bats asleep, folded or not swarming (${JSON.stringify(after.bats)})`)
  }
  return { problems, result: { wave, shot, asleepAt, after } }
}

/**
 * The Hall of Mirrors (#1369, `TunnelSpec.mirror`): inside the tunnel, shoot one reflection (`shootReflection()`). Its panel
 * must shatter (`mirrors().shattered` 1) and the score must not move: a reflection is a decoy, not an enemy.
 * `<id>-mirror-shattered.png` shows the dark panel. Only on a level whose tunnel has mirrors (`mirrors().panels`).
 */
async function mirrorShatter(page, levelId, rideBack) {
  const before = await page.evaluate(() => ({ ...window.__SC_TEST__.mirrors(), score: window.__SC_TEST__.stats().score }))
  if (!before.panels) return { problems: [], result: null }
  // The speed step holds the level timer early in the run, before the tube's balloons hang (level 1's `TUNNEL_BALLOONS_AT`,
  // 14 s): let it run to then, freeze it again and put the car back where the tunnel shot was. The level timer runs on
  // the frame time, not the time scale, so the speed step's per-frame cap (SPEED_STEP_MAX) comes off for the wait: under it a
  // page drawing 1-2 frames a second never reached 14.5 s within the 30 s (#1930's red `level1-steps`). speedCheck restores it.
  await page.evaluate(() => { Object.assign(window.__SC_TEST__, { holdLevelTime: false, timerStepMax: null }); window.__SC_TEST__.setTimeScale(4) })
  await page
    .waitForFunction(() => window.__SC_TEST__.sight().levelTime >= 14.5, null, { timeout: 30000, polling: 100 })
    .catch(() => {})
  await page.evaluate(() => { window.__SC_TEST__.setTimeScale(0); window.__SC_TEST__.holdLevelTime = true })
  await rideBack()
  const shown = await page
    .waitForFunction(() => window.__SC_TEST__.mirrors().reflections > 0, null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  if (!shown) {
    const levelTime = await page.evaluate(() => window.__SC_TEST__.sight().levelTime)
    return { problems: [`mirror maze: no reflection showed in the tunnel (level time ${levelTime.toFixed(1)} s)`], result: before }
  }
  Object.assign(before, await page.evaluate(() => ({ ...window.__SC_TEST__.mirrors(), score: window.__SC_TEST__.stats().score })))
  const hit = await page.evaluate(() => window.__SC_TEST__.shootReflection())
  await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
  const after = await page.evaluate(() => ({ ...window.__SC_TEST__.mirrors(), score: window.__SC_TEST__.stats().score }))
  await page.screenshot({ path: path.join(OUT, `${levelId}-mirror-shattered.png`), timeout: SHOT_TIMEOUT })
  const problems = []
  if (!hit) problems.push('mirror maze: shootReflection() found no reflection to hit')
  else if (after.shattered !== before.shattered + 1) problems.push(`mirror maze: a shot reflection shattered ${after.shattered - before.shattered} panels, want 1`)
  if (after.score !== before.score) problems.push(`mirror maze: a shot reflection scored ${after.score - before.score}, want 0`)
  return { problems, result: { before, after } }
}

/** The wave the spawn-choreography check watches arrive: level2's first crow wave, a V (#30). */
/**
 * The don't-shoot rule (#518): with a score and a 2×+ chain, one hit on a live climber must take the penalty off the
 * score (floored at 0), reset the combo and count no kill and no hit. Screenshot `<id>-bystander.png` holds the red
 * popup beside the friendly climber. First in the ride, before the climbers top out. Only on a level whose roster brings
 * bystanders (`stats().levelBystanders`).
 */
async function bystanderProblems(page, id) {
  const r = await page.evaluate(async () => {
    const s = window.__SC_TEST__
    if (!s.stats().levelBystanders) return null
    s.killNearest(2)
    // killNearest fires a real shot at the first: let it land or fly out (two frames, then until none is drawn; 5 s at
    // most), so it can't hit an enemy behind under the check.
    const f0 = s.frames
    for (let waited = 0; (s.frames - f0 < 2 || s.bullets().drawn > 0) && waited < 5000; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100))
    s.primeCombo(5)
    s.holdFeedback = true
    const before = s.stats()
    const hit = s.shootBystander()
    await new Promise((resolve) => setTimeout(resolve, 250))
    return { hit, before, after: s.stats(), hint: document.querySelector('.hud-bystander-hint')?.textContent ?? null }
  })
  if (!r) return []
  await page.screenshot({ path: path.join(OUT, `${id}-bystander.png`), timeout: SHOT_TIMEOUT })
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })
  const { hit, before, after, hint } = r
  if (!hit) return ['no live climber to check the bystander penalty on']
  const problems = []
  const expected = Math.max(0, before.score - hit.penalty)
  if (Math.abs(after.score - expected) > 1) problems.push(`bystander hit: score ${before.score} → ${after.score}, expected ${expected}`)
  if (after.combo !== 0) problems.push(`bystander hit left the combo at ${after.combo}`)
  if (after.kills !== before.kills || after.hits !== before.hits) problems.push('bystander hit counted as a kill or a hit')
  if (after.bystandersHit !== 1) problems.push(`bystandersHit ${after.bystandersHit}, expected 1`)
  if (!hint) problems.push("no don't-shoot hint after the first bystander hit")
  console.log(`  ${id} bystander: score ${before.score} → ${after.score}, combo ${before.combo} → ${after.combo} (${hit.id}, ${before.onScreenBystanders} climbers on screen)`)
  return problems
}

const WAVE_CHECK = { level: STEP_LEVELS.wave[0], type: 'crow', label: 'Haboob!', minOnScreen: 5 }

const WAVE_PAUSE_MS = 2000
/** From this level time (s) the timer steps a fixed `WAVE_TIMER_STEP` s a frame, so a slow frame can't jump the tell and the wave together. */
const WAVE_STEP_FROM = 12
const WAVE_TIMER_STEP = 0.25
/** How long the tell's banner card may take to commit after the `wave:incoming` event (the level timer is held meanwhile). */
const TELL_BANNER_WAIT_MS = 1000

/**
 * Spawn choreography (#30): the crow wave's tell must lead it, then its V flies in, frozen for `level2-wave.png`.
 * The run is paused and resumed between the tell and the wave: the wave must still come, and no tell or wave twice (#198).
 * The level timer is held on the tick the tell fires, so the pause lands in that gap on any runner, however fast (#279).
 */
async function waveCheck(page) {
  const { level, type, label, minOnScreen } = WAVE_CHECK
  const problems = []
  if (!(await startLevelReady(page, level))) return { id: 'wave', problems: [NOT_LOADED(level)] }
  await page.evaluate((l) => {
    const s = window.__SC_TEST__
    const push = s.waveEvents.push.bind(s.waveEvents)
    s.waveEvents.push = (...entries) => {
      if (entries.some((e) => e.kind === 'incoming' && e.label === l)) s.holdLevelTime = true
      return push(...entries)
    }
  }, label)
  const event = (kind) => page
    .waitForFunction(([k, l]) => window.__SC_TEST__.waveEvents.find((e) => e.kind === k && e.label === l) ?? null, [kind, label], { timeout: 90000, polling: 200 })
    .then((h) => h.jsonValue(), () => null)
  await page.waitForFunction((t) => (window.__SC_TEST__.nextWave()?.levelTime ?? 0) >= t, WAVE_STEP_FROM, { timeout: 90000, polling: 100 }).catch(() => {})
  await page.evaluate((s) => { window.__SC_TEST__.timerStep = s }, WAVE_TIMER_STEP)
  const tell = await event('incoming')
  // Read every banner card, not the first: an earlier wave's card can still be mounted for its 0.2 s exit
  // (AnimatePresence) while the tell's own card commits, so wait briefly for the tell's label among them.
  const tellShown = tell
    ? await page
      .waitForFunction((l) => {
        const texts = [...document.querySelectorAll('.wave-banner-text')].map((el) => el.textContent)
        return texts.includes(l) ? { pulse: !!document.querySelector('.wave-tell'), text: l } : null
      }, label, { timeout: TELL_BANNER_WAIT_MS, polling: 50 })
      .then((h) => h.jsonValue(), () => page.evaluate(() => ({
        pulse: !!document.querySelector('.wave-tell'),
        text: [...document.querySelectorAll('.wave-banner-text')].map((el) => el.textContent).join(' | ') || null,
      })))
    : null
  // The pause holds the timer from here; the test's own hold is released inside it.
  const atPause = await page.evaluate((l) => {
    const s = window.__SC_TEST__
    s.setPhase('paused')
    s.holdLevelTime = false
    return { levelTime: s.nextWave()?.levelTime ?? null, arrived: s.waveEvents.find((e) => e.kind === 'announce' && e.label === l) ?? null }
  }, label)
  if (atPause.arrived)
    problems.push(`the wave arrived at ${atPause.arrived.levelTime?.toFixed(2)} s, before the pause at ${atPause.levelTime?.toFixed(2)} s: the pause between tell and wave was skipped`)
  await page.waitForTimeout(WAVE_PAUSE_MS)
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  const arrival = await event('announce')
  await page.evaluate(() => { window.__SC_TEST__.timerStep = null })
  // The entry takes 1.2–1.8 s of game time.
  await waitFrames(page, 3, { minMs: 2500, maxMs: 30000 })
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const flock = await page.evaluate((t) => window.__SC_TEST__.enemies().filter((e) => e.type === t), type)
  await page.screenshot({ path: path.join(OUT, `${level}-wave.png`), timeout: SHOT_TIMEOUT })
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))

  if (!tell) problems.push(`no wave:incoming tell for "${label}"`)
  else if (!tellShown?.pulse) problems.push('the tell showed no screen-edge pulse (.wave-tell)')
  if (tell && tellShown?.text !== label) problems.push(`the tell showed "${tellShown?.text}", not "${label}"`)
  if (!arrival) problems.push(`the "${label}" wave never arrived`)
  // On level time, not wall time (#262): the tell is on time when the wave tick before it was still short of `due - tellS`.
  const { tellS, log } = await page.evaluate(() => ({ tellS: window.__SC_TEST__.waveTellSeconds, log: window.__SC_TEST__.waveEvents }))
  const order = (kind) => log.findIndex((e) => e.kind === kind && e.label === label)
  const timing = tell ? { due: tell.due, tellAt: tell.levelTime, tickBefore: tell.lastTick } : null
  if (tell && arrival) {
    const { due, tellAt, tickBefore } = timing
    if (order('announce') < order('incoming')) problems.push('the wave arrived before its tell')
    else if (tellAt < due - tellS) problems.push(`the tell came early: at ${tellAt.toFixed(2)} s, ${(due - tellAt).toFixed(2)} s before the wave at ${due} s`)
    else if (tickBefore !== null && tickBefore >= due - tellS) {
      problems.push(`the tell came late: the wave tick at ${tickBefore.toFixed(2)} s was already within ${tellS} s of the wave at ${due} s`)
    }
  }
  // Labelled events only: an unlabelled wave's events carry no label, and their `due` is the spawner's next wave, which two
  // tells fired in one tick share (level2's waves at 6 and 7 s), so they can't be told from a repeat.
  const events = log.filter((e) => e.label !== 'undefined').map((e) => `${e.kind} "${e.label}"`)
  const repeated = [...new Set(events.filter((e, i) => events.indexOf(e) !== i))]
  if (repeated.length) problems.push(`wave events fired twice after a pause and Resume: ${repeated.join(', ')}`)
  if (flock.length < minOnScreen) problems.push(`only ${flock.length} ${type}s on screen after the wave flew in (want ≥ ${minOnScreen})`)
  const nearest = flock.reduce((m, e) => Math.min(m, e.distance), Infinity)
  if (nearest < 40) problems.push(`a ${type} is ${nearest.toFixed(0)} units from the camera (near field 40)`)
  return {
    id: 'wave',
    problems,
    wave: { level, onScreen: flock.length, largestPx: Math.round(flock[0]?.px ?? 0), nearest: Math.round(nearest), timing },
  }
}

/** The levels with a weather pulse (#798, `EnemyWave.weather`); the step reads each one's wave time and length from `levels()`. */
const WEATHER_LEVELS = STEP_LEVELS.weather
/**
 * Seconds after the weather's wave arrives to shoot it: past its ramp in (`peak`, its pulse's rise: the sandstorm's 1.5 s),
 * well before it clears. Level 4's blizzard builds for 7 s to hold over the airtime crest (#1384): it is shot just before
 * its height (a ride stopped at 25.3–26.7 s of level time stalled there), while it is still building.
 */
const weatherShotAt = (weather) => Math.max(3, weather.peak - 0.3)
/** Seconds from a weather wave's level time to its storm's start. */
const WEATHER_START_LAG = 1
/** The strength the weather must have reached when shot: 0.9 of where its rise has it then. */
const weatherWant = (weather) => +(0.9 * Math.min(1, (weatherShotAt(weather) - WEATHER_START_LAG) / weather.peak)).toFixed(2)
const WEATHER_MIN_ON_SCREEN = 3

/** The weather pulse (#798), frozen at its height for `<id>-weather.png` with its wave on screen, then played until the fog is the biome's own again. */
async function weatherCheck(page, id) {
  const problems = []
  const weather = await page.evaluate((l) => window.__SC_TEST__.levels().find((x) => x.id === l)?.weather ?? null, id)
  if (!weather) return { id: 'weather', level: id, problems: [`${id} has no weather in levels()`] }
  const ride = await rideToLevelTime(page, id, weather.at + weatherShotAt(weather), MIN_FRAMES)
  if (ride.levelTime == null) return { id: 'weather', level: id, problems: [NOT_LOADED(id)] }
  if (ride.stuck) problems.push(ride.stuck)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const held = await page.evaluate(() => ({ ...window.__SC_TEST__.weather }))
  const onScreen = await page.evaluate(() => window.__SC_TEST__.enemies().length)
  await page.screenshot({ path: path.join(OUT, `${id}-weather.png`), timeout: SHOT_TIMEOUT })
  if (!(held.envelope >= weatherWant(weather))) problems.push(`the ${weather.kind} is at ${held.envelope?.toFixed(2)} ${weatherShotAt(weather)} s after its wave (want ≥ ${weatherWant(weather)})`)
  if (!(held.streaks > 0)) problems.push(`the ${weather.kind} drew no streaks`)
  if (!(held.fogFar < held.baseFogFar)) problems.push(`the fog did not close in (far ${held.fogFar}, the biome's ${held.baseFogFar})`)
  if (onScreen < WEATHER_MIN_ON_SCREEN) problems.push(`only ${onScreen} enemies on screen in the ${weather.kind} (want ≥ ${WEATHER_MIN_ON_SCREEN})`)

  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  const cleared = await pollUntil(page, () => page.evaluate(() => window.__SC_TEST__.weather?.envelope === 0), { ms: 30000 })
  const after = await page.evaluate(() => ({ ...window.__SC_TEST__.weather }))
  const programs = await programsAfterWarmup(page)
  if (!cleared) problems.push(`the ${weather.kind} never cleared (strength ${after.envelope?.toFixed(2)})`)
  else if (after.fogNear !== after.baseFogNear || after.fogFar !== after.baseFogFar)
    problems.push(`the fog is ${after.fogNear}–${after.fogFar} after the ${weather.kind}, not the biome's ${after.baseFogNear}–${after.baseFogFar}`)
  return {
    id: 'weather',
    level: id,
    problems,
    weather: { kind: weather.kind, envelope: +(held.envelope ?? 0).toFixed(2), streaks: held.streaks, fogFar: Math.round(held.fogFar), onScreen, programs },
  }
}

/** Seconds into level 8's run before the Bloom's shots: the scene in and settled. */
const BLOOM_START_AT = 2

/**
 * Level 8's Bloom (#1418): the game frozen, the car put just short of the passage's east door (`<id>-bloom-before.png`,
 * nothing grown) and then in the grown nave over the helix (`<id>-bloom.png`, all of it), neither frame blank, and no
 * shader compiled past the warm-up.
 */
async function bloomCheck(page, id) {
  const problems = []
  const ride = await rideToLevelTime(page, id, BLOOM_START_AT, MIN_FRAMES)
  if (ride.levelTime == null) return { id: 'bloom', level: id, problems: [NOT_LOADED(id)] }
  if (ride.stuck) problems.push(ride.stuck)
  const marks = await page.evaluate(() => window.__SC_TEST__.bloom && { ...window.__SC_TEST__.bloom })
  if (!marks) return { id: 'bloom', level: id, problems: [`${id} has no Bloom in the test hook`] }
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  const at = async (t, name) => {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
    const growth = await page.evaluate(() => window.__SC_TEST__.bloom.growth)
    const img = await imageStats(page, await page.screenshot({ path: path.join(OUT, `${id}-${name}.png`), timeout: SHOT_TIMEOUT }))
    if (looksBlank(img)) problems.push(`${name} shot looks blank`)
    return growth
  }
  const before = await at(marks.wake - 0.004, 'bloom-before')
  const after = await at(marks.nave, 'bloom')
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  if (before !== 0) problems.push(`the jungle has grown ${before.toFixed(2)} before the east door (want 0)`)
  if (after !== 1) problems.push(`the jungle is grown ${after.toFixed(2)} in the nave (want 1)`)
  const programs = await programsAfterWarmup(page)
  return { id: 'bloom', level: id, problems, bloom: { before, after, programs } }
}

/** Level seconds a pacing step (settled steps, `settledSteps.mjs`: the same run on any runner): 0.5 is 120 steps a run. */
const PACING_STEP = Number(arg('pacing-step', 0.5))

/** Pacing (#450): the whole run played (#925: `PLAYER_HITS_PER_SECOND` on what the rider can shoot), sampled once a settled step; `rideRate` 1 rides as at 60 fps, so the rider meets each wave where a player would. */
async function pacingCheck(page, id) {
  const problems = []
  const started = await page.evaluate(([lid, seed, step, rate, size]) => {
    const s = window.__SC_TEST__
    s.rideRate = 1
    s.holdLevelTime = false
    // Fired from the settled step, not a frame (#1273): every run's hits see the same targets.
    s.autoFire(true, rate, true)
    const run = { samples: [], probes: [], end: null, done: false }
    s.pacingRun = run
    // The flicker probe (#2035): the scene drawn down after the render of a step's second held frame. A draw reads the whole
    // canvas back and waits for the GPU (~50 ms a frame on SwiftShader), so once a step: at every held frame the pacing step
    // took 11% longer. A step samples on a quiet frame at least 3 held frames on, so what it reads was drawn after the step.
    s.probeScene(size, () => run.stepper?.heldSinceStep === 2)
    run.stepper = window.__SC_STEP_SETTLED__(step, () => {
      // The step deadline below passed (#535): stop where the run is.
      if (run.abort) return false
      const w = s.nextWave()
      const st = s.stats()
      // No step until the level's waves are registered: the scene, its timer and ride mount together, settled.
      if (!w && !run.samples.length) return 'hold'
      // The challenge measures (#1058) read the run's score and enemies as they stand at its last step.
      run.score = st.score
      run.tally = s.runTally()
      if (st.phase === 'playing' && w) {
        run.end ??= w.levelTime + st.timeRemaining
        // What the rider can shoot (#925): in view, readable and in sight, not every enemy whose centre projects on screen.
        const v = s.sight()
        const away = new Map(s.enemies().map((e) => [e.id, e.distance]))
        run.samples.push({
          score: st.score, ids: v.ids, away: v.ids.map((i) => away.get(i) ?? 0),
          t: v.levelTime, targets: v.shootable, hidden: v.occluded, specks: v.tiny, track: s.rideProgress, live: st.liveEnemies,
          waveTell: w.due != null && v.levelTime >= w.due - s.waveTellSeconds, bossTell: v.bossStage === 'incoming',
          bossStage: v.bossStage, bossFramed: v.bossFramed, bunch: v.bunch, ...(v.boss ? { boss: v.boss } : {}),
          combo: st.combo, lapses: st.comboLapses,
          exposed: s.boss().exposed.map(({ id, open, onScreen, ndcX, ndcY }) => ({ id, open, onScreen, ndcX, ndcY })),
        })
        run.probes.push({ t: v.levelTime, luma: s.sceneLuma() })
        // This step's hits after its sample, on the settled state the sample read (#1273): the next sample sees what they killed.
        s.playerFire()
      } else if (run.samples.length) {
        run.done = true
        return false
      }
    })
    run.maxScore = s.levels().find((l) => l.id === lid)?.maxScore ?? 0
    s.startLevel(lid, seed)
    return s.frames
  }, [id, SEED, PACING_STEP, PLAYER_HITS_PER_SECOND, FLICKER_PROBE])
  let last = { frames: started, at: Date.now() }
  // A step that never settles (React committing on every held frame, or a level that never registers its waves) would hold
  // until the job's timeout (#535): each step gets FRAME_DEADLINE_MS, the first the level's load (LEVEL_READY_MS) on top.
  let lastStep = { steps: 0, held: 0, at: Date.now() }
  for (;;) {
    await page.waitForTimeout(2000)
    const now = await page.evaluate(() => {
      const s = window.__SC_TEST__
      const { done, stepper } = s.pacingRun
      return { done, frames: s.frames, steps: stepper.steps, held: stepper.heldFrames, waves: s.nextWave() != null }
    })
    if (now.done) break
    if (now.frames !== last.frames) last = { frames: now.frames, at: Date.now() }
    else if (Date.now() - last.at > FRAME_DEADLINE_MS) {
      problems.push(`render loop stalled (no frame in ${(FRAME_DEADLINE_MS / 1000).toFixed(0)} s)`)
      break
    }
    if (now.steps !== lastStep.steps) lastStep = { steps: now.steps, held: now.held, at: Date.now() }
    else if (Date.now() - lastStep.at > FRAME_DEADLINE_MS + (now.steps ? 0 : LEVEL_READY_MS) && now.held - lastStep.held >= MIN_FRAMES) {
      const seconds = ((Date.now() - lastStep.at) / 1000).toFixed(0)
      problems.push(now.waves
        ? `never settled: step ${now.steps + 1} held ${now.held - lastStep.held} frames over ${seconds} s (React kept committing)`
        : `the level registered no waves: nextWave() still null after ${seconds} s`)
      // `overdue` calls the settled callback on the next frame, quiet or not, and `abort` stops the run there.
      await page.evaluate(() => {
        const run = window.__SC_TEST__.pacingRun
        run.abort = true
        run.stepper.overdue = true
      })
      break
    }
  }
  const { samples, probes, end, stepper, score, maxScore, tally } = await page.evaluate(() => {
    window.__SC_TEST__.probeScene(null)
    return window.__SC_TEST__.pacingRun
  })
  if (!samples.length) return { id: 'pacing', level: id, problems: [...problems, 'no playing frame sampled'], pacing: null, timeline: [] }
  console.log(`     ${id} fingerprint (${stepper.heldFrames} held): ${pacingFingerprint(samples)}`)
  const pacing = pacingMetrics(samples, end)
  pacing.boss = bossFraming(samples, end)
  pacing.bossAim = bossAim(samples.map(({ exposed, ...s }) => ({ ...s, ...bossAimSample(exposed) })), pacing.boss)
  pacing.bossTail = bossTail(samples, PACING_STEP)
  pacing.chainLosses = chainLosses(samples)
  pacing.challenge = challengeMetrics(samples, { score, maxScore, ...tally }, pacing.boss)
  pacing.flicker = sceneFlicker(probes)
  const shaders = await programsAfterWarmup(page)
  if (samplingCutShort(samples, end, PACING_STEP)) problems.push(`sampling stopped at ${samples.at(-1).t.toFixed(1)} s of ${end.toFixed(0)} s`)
  const report = { id: 'pacing', level: id, problems, samples: samples.length, heldFrames: stepper.heldFrames, pacing, timeline: pacingTimeline(samples), shaders }
  // The phone report (#2288) has no ceilings: only a broken run is a problem.
  if (PLAN.phone) return report
  gatePrograms(problems, shaders)
  // Overgrowth (#1415): the player cuts creepers on a level that grows them, and no other level grows one.
  const creepers = await page.evaluate((lid) => ({
    grows: window.__SC_TEST__.levels().find((l) => l.id === lid)?.overgrowth ?? false,
    ...window.__SC_TEST__.overgrowth(),
  }), id)
  pacing.overgrowth = creepers
  if (creepers.grows && creepers.cut === 0) problems.push(`overgrowth: ${creepers.grown} creepers grown, none cut`)
  if (!creepers.grows && creepers.grown > 0) problems.push(`overgrowth: ${creepers.grown} creepers grown on a level without it`)
  const budget = BUDGETS.pacing?.[id]
  // A placeholder is filled by the caller once the page's errors are counted too (`fillPlaceholderBudget`).
  const placeholder = isPlaceholder(budget) ? pacing : null
  const { fail, warn } = placeholder
    ? { fail: [], warn: [] }
    : pacingGate(budget, pacingBudgetProblems(id, pacing, budget), [...bossStandingProblems(id, pacing.boss), ...bossFramingProblems(pacing.boss, budget)])
  if (warn.length) console.log(`     WARN pacing over budget (known, ${budget.knownOver}): ${warn.join('; ')}`)
  problems.push(...fail)
  // A boss fight never runs the chain out (#2170, #2182): a 2×+ chain that lapses with the boss active fails.
  const chain = bossChainGate(budget, bossChainProblems(id, pacing.chainLosses))
  if (chain.warn.length) console.log(`     WARN chain lost in the boss fight (known, ${budget.chainKnownOver}): ${chain.warn.join('; ')}`)
  problems.push(...chain.fail)
  const challenge = challengeBudget(BUDGETS, id)
  const hard = challengeGate(pacing.challenge, challenge)
  if (hard.warn.length) console.log(`     WARN too easy (known, ${challenge.knownOver}): ${hard.warn.join('; ')}`)
  problems.push(...hard.fail)
  // Flicker (#2035, RIDE-KIT rule 8): no region of the screen spikes more than the level's ceiling.
  const flicker = flickerGate(budget, flickerProblems(id, pacing.flicker, budget))
  if (flicker.warn.length) console.log(`     WARN flicker over budget (known, ${budget.flickerKnownOver}): ${flicker.warn.join('; ')}`)
  problems.push(...flicker.fail)
  // Cut the rope bridge (#1417): the model player shoots level 8's two ropes while its pack is aboard and sends riders down.
  const bridge = await page.evaluate(() => window.__SC_TEST__.bridge())
  if (bridge) {
    pacing.bridge = bridge
    if (bridge.cutAt === null) problems.push(`the rope bridge was never cut (${bridge.cuts} of 2 ropes)`)
    else if (!bridge.fell) problems.push(`the rope bridge was cut at ${bridge.cutAt.toFixed(1)} s with no rider on it`)
  }
  // A run that fails with its boss standing prints the fight step by step (#1273): CI's log names the stall's cause.
  if (problems.length && pacing.boss && pacing.boss.beatenAt == null) for (const line of bossTrace(samples)) console.log(`     ${line}`)
  return { ...report, placeholder }
}

/**
 * #452: a boss fight lasts from its arrival to the end of the run (`pacing.ts`: 20 s of 60; a check's `fightSeconds` when its
 * level brings the boss earlier). The boss step proves a
 * player hitting `BOSS_HITS_PER_SECOND` (a 60 ms blaster fires ~16 shots a second) clears it in that window: the game
 * seconds the boss moved before each phase was on screen, plus every weak point's hp at that rate.
 */
const BOSS_HITS_PER_SECOND = 2
/** Game seconds a `stepBoss` step moves the boss, and how far past its `seconds` it may go looking for `ready`. */
const BOSS_STEP = 0.25
const BOSS_STEP_EXTRA_S = 20
/** A boss's projectile counts as on screen in `<level>-boss.png` only this far inside the frame's edges (NDC): one on
 *  the edge (the Yeti's snowball at y 1.00, #920) is half out of the shot and leaves it on the next step. */
const PROJECTILE_INNER_NDC = 0.9
const projectileInFrame = (p) => p.onScreen && Math.abs(p.ndcX) <= PROJECTILE_INNER_NDC && Math.abs(p.ndcY) <= PROJECTILE_INNER_NDC

/**
 * Moves the boss alone (`bossStep`, game time and the level timer frozen) in steps of 0.25 game seconds, at least
 * `seconds` and then on until `ready` holds, at most `BOSS_STEP_EXTRA_S` more: the game seconds it moved, or null if
 * never ready; `seconds` 0 still waits for `ready` (#905: it returned 0 unchecked). The steps and the check run in the
 * page, one step a rendered frame and `ready` checked after each, so
 * it stops on the step that made it ready whatever the frame rate (#634: polled from here, a slow renderer took a step
 * or two more before the stop landed, and the Yeti's snowball in flight was gone by the screenshot).
 * `ready`: `{ exposed, projectiles }`, the boss's weak points on screen and thrown things inside the frame it needs
 * (`PROJECTILE_INNER_NDC`).
 */
async function stepBoss(page, seconds, ready) {
  return page.evaluate(({ step, minSteps, maxSteps, need, inner, deadlineMs }) => new Promise((resolve) => {
    const s = window.__SC_TEST__
    const isReady = () => {
      const b = s.boss()
      return b.exposed.filter((e) => e.onScreen).length >= need.exposed
        && b.projectiles.filter((p) => p.onScreen && Math.abs(p.ndcX) <= inner && Math.abs(p.ndcY) <= inner).length >= need.projectiles
        && (!need.ramHeld || s.whaleRescue()?.ramHeld === true)
        && (!need.open || b.exposed.some((e) => e.id === need.open && e.onScreen))
        && (!need.event || s.bossEvents[need.event] > 0)
    }
    const stop = (result) => {
      s.bossStep = null
      resolve(result)
    }
    const deadline = Date.now() + deadlineMs
    let steps = 0
    let framesAtStep = -1
    // Registered outside the game's frame callback, so on every frame it runs after it: a step set here is taken by
    // the next game frame, which `frames` moving past `framesAtStep` confirms.
    const frame = () => {
      if (framesAtStep >= 0) {
        if (s.frames === framesAtStep) {
          if (Date.now() > deadline) return stop(null)
          requestAnimationFrame(frame)
          return
        }
        s.bossStep = null
        framesAtStep = -1
        steps++
      }
      if (steps >= minSteps && isReady()) return stop(steps * step)
      if (steps >= maxSteps || Date.now() > deadline) return stop(null)
      s.bossStep = step
      framesAtStep = s.frames
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }), {
    step: BOSS_STEP,
    minSteps: Math.ceil(seconds / BOSS_STEP),
    maxSteps: Math.ceil((seconds + BOSS_STEP_EXTRA_S) / BOSS_STEP),
    need: { exposed: 0, projectiles: 0, ...ready },
    inner: PROJECTILE_INNER_NDC,
    deadlineMs: 30000 + seconds * 8000,
  })
}

/**
 * Boss, summoned: large with its bar (<level>-boss.png), hit in phase order by a real bullet and
 * `bossHit` (<level>-<midShot>.png), then defeated into its burst + the big popup (<level>-boss-down.png).
 * Game time is frozen while it is hit; if the wall-clock level timer still runs out, the step is skipped.
 */
/** Boss seconds stepped after each of level 1's tow jumps (`towShots`), so the blimp is on its tow place again. */
const TOW_SHOT_SETTLE_S = 1.5
/** Boss seconds stepped before `openShot`, so a blimp that has just lost its balloons has centred its gondola in the view. */
const OPEN_SHOT_SETTLE_S = 2.2
/** Game seconds the boss step's real bullet moves a frame, and the frames it is awaited: its 5 s lifetime (`BulletPool`'s
 *  `BULLET_LIFETIME_MS`, which a fixed step turns off) in those steps, so a bullet that would have expired in play misses. */
const BOSS_BULLET_STEP = 0.25
const BOSS_BULLET_FRAMES = 5 / BOSS_BULLET_STEP

async function bossCheck(page, check) {
  const { level, minWidthFrac, weakPoints, firstPhase, lastPhase, midShot, minOnScreen, settleS, midSettleS, minProjectiles = 0, midPhases = 0, midShots = [], rideTo = null, summonAt = null, lastRideTo = null, openShot = null, passShots = [], breakAt = [], lastShot = null, killCam = false, holdLevelTime = false, ram = null, towShots = [], handoff = null, fightSeconds = BOSS_FIGHT_SECONDS } = check
  const problems = []
  const boss = () => page.evaluate(() => window.__SC_TEST__.boss())
  const events = () => page.evaluate(() => ({ ...window.__SC_TEST__.bossEvents }))
  const playing = async () => (await page.evaluate(() => window.__SC_TEST__.phase())) === 'playing'
  // Before the start: the timer runs while `levelReady` waits for the shader warm-up, on a slow runner into level 9's first gust (#2241).
  if (holdLevelTime) await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })
  if (!(await startLevelReady(page, level))) return { id: 'boss', problems: [NOT_LOADED(level)] }
  await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
  const startStats = await getStats(page)
  // Counted before the ride jumps on: a ride-keyed tell (level4's Yeti) is due on the way to `summonAt`, so it runs there.
  const toldBefore = (await events()).tell
  // The ride frozen before the summon, so a boss that picks its place off the rider's arrives in the same spot against
  // a still camera on any runner: riding on through its arrival, the car was wherever the wall clock had taken it by
  // then, and the same step saw the Yeti 15% to 49% of the frame wide (#920) and the Golden Blimp, placed off a heading
  // the camera had turned from by the freeze, out of the frame (#905). `summonAt` then steps back to `rideTo`.
  await page.evaluate((t) => {
    if (t !== null) window.__SC_TEST__.rideTo = t
    window.__SC_TEST__.setTimeScale(0)
  }, summonAt ?? towShots[0]?.at ?? rideTo)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  // The summoned boss stays `incoming` until its tell has run a frame, so the tell and its event are covered too.
  await page.evaluate(() => window.__SC_TEST__.summonBoss())
  const spawned = await pollUntil(page, async () => (await events()).spawn > 0, { ms: 20000 })
  const tellEvent = (await boss()).tellEvent
  const tellHeard = tellEvent === null || ((await events()).tell[tellEvent] ?? 0) > (toldBefore[tellEvent] ?? 0)
  // A couple of frames so it is placed and drawn.
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  // Level 1's catch (#1888): the car jumped through the tow's start, the boss stepped onto its place at each, then shot.
  for (const shot of towShots) {
    await page.evaluate((t) => { window.__SC_TEST__.rideTo = t }, shot.at)
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
    await stepBoss(page, TOW_SHOT_SETTLE_S, {})
    await page.screenshot({ path: path.join(OUT, `${level}-${shot.name}.png`), timeout: SHOT_TIMEOUT })
  }
  if (summonAt !== null || towShots.length) await page.evaluate((t) => { window.__SC_TEST__.rideTo = t }, rideTo)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  if (towShots.length) await stepBoss(page, TOW_SHOT_SETTLE_S, {})
  const settled = await stepBoss(page, settleS, { exposed: minOnScreen, projectiles: minProjectiles })
  const tell = await page.evaluate(() => window.__SC_TEST__.waveEvents.filter((e) => e.kind === 'incoming').map((e) => e.label))
  const before = await boss()
  const drawCalls = await page.evaluate(() => window.__SC_TEST__.drawCalls)
  const bar = await waitVisible(page, '.hud-boss', 10000)
  const barMissing = bar ? null : await runReport(page, level, { width: 1280, height: 720 })
  const hud = await hudLayoutProblems(page, 'desktop 1280x720 with the boss bar', [...HUD_SELECTORS, '.hud-boss'])
  await page.screenshot({ path: path.join(OUT, `${level}-boss.png`), timeout: SHOT_TIMEOUT })

  // Its projectiles: each shot is a kill on the combo; the boss's hp doesn't move. Before the real bullet, so none is in its way.
  const projectiles = {
    onScreen: before.projectiles.filter(projectileInFrame).length,
    at: before.projectiles.map((p) => [p.ndcX.toFixed(2), p.ndcY.toFixed(2)]),
    shot: 0,
    kills: 0,
    combo: 0,
    hpMoved: false,
  }
  if (minProjectiles) {
    const s0 = await getStats(page)
    projectiles.shot = await page.evaluate(() => window.__SC_TEST__.projectileHit())
    const s1 = await getStats(page)
    projectiles.kills = s1.kills - s0.kills
    projectiles.combo = s1.combo - s0.combo
    projectiles.hpMoved = (await boss()).hpFraction !== before.hpFraction
  }

  // One real bullet at an exposed weak point, which only the boss's weak points can take (`bulletsHitOnly`): on the
  // nightly (#1046) the shots at the Golden Blimp and the volcano each killed an enemy crossing the bullet's path from
  // the muzzle instead, most likely a bird flown back round in front of the rider (#1020). Time frozen, bullets stepping
  // `BOSS_BULLET_STEP` a frame, and the hit awaited in the page for the bullet's lifetime in those steps, whatever the
  // frame rate (#1939: the Magma Titan stands ~10 steps out, and a wall-clock wait of 8 s gave a slow runner too few frames).
  const target = before.exposed.find((e) => e.onScreen)
  let hitPopup = null
  let bulletHit = false
  let bulletKills = 0
  let bulletFlight = null
  if (target) {
    const killsBefore = (await getStats(page)).kills
    await page.waitForTimeout(100) // past the pool's fire delay
    bulletFlight = await page.evaluate(({ x, y, step, maxFrames, deadlineMs }) => new Promise((resolve) => {
      const s = window.__SC_TEST__
      const hitsBefore = s.bossEvents.hit
      s.holdFeedback = true
      s.bulletStep = step
      s.bulletsHitOnly = 'boss:'
      const fired = s.fireShot(x, y)
      const f0 = s.frames
      const deadline = Date.now() + deadlineMs
      const frame = () => {
        const frames = s.frames - f0
        const hit = s.bossEvents.hit > hitsBefore
        if (!fired || hit || frames >= maxFrames || Date.now() > deadline) {
          s.bulletStep = null
          s.bulletsHitOnly = null
          return resolve({ fired, hit, frames, inFlight: s.bullets().drawn })
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }), { x: target.ndcX, y: target.ndcY, step: BOSS_BULLET_STEP, maxFrames: BOSS_BULLET_FRAMES, deadlineMs: FRAME_DEADLINE_MS })
    bulletHit = bulletFlight.hit
    bulletKills = (await getStats(page)).kills - killsBefore
    // A hit that breaks nothing pays too (#2252): its small popup, clear of the weak point's middle.
    if (bulletHit && target.hp > 1) {
      await waitVisible(page, '.score-popup--hit', 5000)
      await waitFrames(page, 2, { minMs: 1000, maxMs: 8000, pollMs: 100 })
      hitPopup = await page.evaluate((id) => {
        const el = document.querySelector('.score-popup--hit')
        const at = window.__SC_TEST__.boss().exposed.find((e) => e.id === id)
        if (!el || !at) return null
        const r = el.getBoundingClientRect()
        return { text: el.textContent, covers: at.x > r.left && at.x < r.right && at.y > r.top && at.y < r.bottom }
      }, target.id)
      await page.screenshot({ path: path.join(OUT, `${level}-boss-hit.png`), timeout: SHOT_TIMEOUT })
    }
    await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })
  }

  // Clear the first phase through processHit: what is left of its hp, in rounds while a weak point shut for now (`retract`:
  // the Kraken's pads while their arm slams, #1059) is no target until it opens again.
  const openingPhase = (await boss()).phase
  let phaseOneHits = 0
  for (let round = 0; round < 8 && (await boss()).phase === openingPhase; round++) {
    if (round > 0) await stepBoss(page, 0.5, { exposed: 1 })
    const hp = (await boss()).exposed.reduce((sum, e) => sum + e.hp, 0)
    phaseOneHits += await page.evaluate((n) => window.__SC_TEST__.bossHit(n), hp)
  }
  // Phases between the first and the last (the Medusa's second four snakes): each let surface, then cleared, in rounds
  // while a snake is shut between its strikes (`snakeShut`, #1059).
  let midHits = 0
  let midSurfaced = 0
  for (let i = 0; i < midPhases; i++) {
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
    midSurfaced += (await stepBoss(page, midSettleS, { exposed: 1 })) ?? midSettleS
    const midPhase = (await boss()).phase
    const shot = midShots[i]
    if (shot) {
      const ids = (await boss()).exposed.map((e) => e.id)
      if (!ids.length || ids.some((id) => !shot.ids.some((p) => id.startsWith(p))))
        problems.push(`in mid phase ${midPhase} the exposed weak points are [${ids}] (want only ${shot.ids.join('* / ')}*)`)
      await page.screenshot({ path: path.join(OUT, `${level}-${shot.name}.png`), timeout: SHOT_TIMEOUT })
    }
    for (let round = 0; round < 8 && (await boss()).phase === midPhase; round++) {
      if (round > 0) await stepBoss(page, 0.5, { exposed: 1 })
      const hp = (await boss()).exposed.reduce((sum, e) => sum + e.hp, 0)
      midHits += hp
      await page.evaluate((n) => window.__SC_TEST__.bossHit(n), hp)
    }
  }
  let midway = await boss()
  // A last phase fought somewhere of its own (the scorpion's sinkhole beside the final lift, #1365): ride there first.
  if (lastRideTo !== null) await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, lastRideTo)
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const surfaced = await stepBoss(page, midSettleS, { exposed: 1 })
  // A last phase shut until it has surfaced (the Guardian's heart, open once its head is down across the rails, #1419).
  if (midway.exposed.length === 0) midway = await boss()
  await page.screenshot({ path: path.join(OUT, `${level}-${midShot}.png`), timeout: SHOT_TIMEOUT })
  if (openShot) {
    if ((await stepBoss(page, OPEN_SHOT_SETTLE_S, { open: openShot.id })) === null) problems.push(`${openShot.id} never open on screen for ${openShot.name}`)
    await page.screenshot({ path: path.join(OUT, `${level}-${openShot.name}.png`), timeout: SHOT_TIMEOUT })
    const viewport = page.viewportSize()
    await page.setViewportSize({ width: 390, height: 844 })
    await waitFrames(page, 2, { minMs: 300, maxMs: 5000 })
    const onPhone = (await boss()).exposed.some((e) => e.id === openShot.id && e.onScreen)
    await page.screenshot({ path: path.join(OUT, `${level}-${openShot.name}-phone.png`), timeout: SHOT_TIMEOUT })
    await page.setViewportSize(viewport)
    await waitFrames(page, 2, { minMs: 300, maxMs: 5000 })
    if (!onPhone) problems.push(`${openShot.id} off screen in the portrait phone frame (${level}-${openShot.name}-phone.png)`)
  }
  // Ducked back for her last phase: the ride's last stretch past her, for a look that it stays clear of her bust.
  // A rock that landed there (#1498): its pass shot shows the broken span with the car over it.
  for (const t of breakAt) if (!(await page.evaluate((f) => window.__SC_TEST__.breakTrackAt(f), t))) problems.push(`no breakable span at ${t} to break`)
  for (const t of passShots) {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
    await page.screenshot({ path: path.join(OUT, `${level}-boss-pass-${Math.round(t * 100)}.png`), timeout: SHOT_TIMEOUT })
  }
  // The Temple Guardian's head down across the rails (#1419): the car carried into its throat for the last phase, its
  // heart in the back of it, and beaten there, so the kill's shot is the burst out through its crown.
  let inside = null
  if (lastShot) {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, lastShot.at)
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
    inside = await boss()
    await page.screenshot({ path: path.join(OUT, `${level}-${lastShot.name}.png`), timeout: SHOT_TIMEOUT })
  }
  // Free the Whale's ram (#1486): freed, and under the sea with the head over the rider, until it holds the eye open.
  let ramHeldAfter = null
  if (ram !== null) {
    await page.evaluate((f) => {
      window.__SC_TEST__.freeWhale()
      window.__SC_TEST__.rideTo = f
    }, ram)
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
    ramHeldAfter = await stepBoss(page, 1, { ramHeld: true })
    await page.screenshot({ path: path.join(OUT, `${level}-boss-ram.png`), timeout: SHOT_TIMEOUT })
  }
  const lastHits = await page.evaluate((n) => window.__SC_TEST__.bossHit(n), midway.exposed.reduce((sum, e) => sum + e.hp, 0))
  const finalHits = await boss()
  // Let the last pop finish (slowly, so the confetti stays near) with its popup held, and the level timer with it: a boss
  // whose kill ends the run (`endsRun`, #1498) would have the results up 2 s of level time after it.
  // A check that held the timer from the start (`holdLevelTime`) lets it run again after, as the others do.
  const heldBefore = !holdLevelTime && await page.evaluate(() => window.__SC_TEST__.holdLevelTime)
  await page.evaluate(() => {
    window.__SC_TEST__.holdLevelTime = true
    window.__SC_TEST__.holdFeedback = true
    window.__SC_TEST__.setTimeScale(0.25)
  })
  const defeated = await pollUntil(page, async () => (await events()).defeated > 0, { ms: 15000, pollMs: 100 })
  await waitFrames(page, 2, { minMs: 600, maxMs: 20000, pollMs: 100 })
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await waitFrames(page, 1, { maxMs: 20000, pollMs: 100 })
  // Level 1's hand-off (#1890): beaten over the tow, the blimp holds the car to its end; jumped there, the car is set down
  // and let go (`<level>-<name>.png`, the line whipping away), and the blimp crashes beside the track in the view.
  if (handoff) {
    for (const t of [handoff.settleAt, handoff.at]) {
      await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
      await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
      if (t === handoff.settleAt) await stepBoss(page, TOW_SHOT_SETTLE_S, {})
    }
    if ((await stepBoss(page, 0, { event: 'release' })) === null) problems.push(`the beaten blimp never let go of the car at the tow's end (blimp:release, ride at ${handoff.at})`)
    await page.screenshot({ path: path.join(OUT, `${level}-${handoff.name}.png`), timeout: SHOT_TIMEOUT })
    if ((await stepBoss(page, 0, { event: 'crash' })) === null) problems.push('the beaten blimp never crashed after letting go (blimp:crash)')
    // Past the burst of its dust, deflating.
    await stepBoss(page, 2 * BOSS_STEP, {})
    const inView = await page.evaluate(() => window.__SC_TEST__.boss().box?.centreOnScreen === true)
    if (!inView) problems.push(`the crashed blimp's centre is out of the rider's view (${level}-boss-down.png)`)
  }
  await page.screenshot({ path: path.join(OUT, `${level}-boss-down.png`), timeout: SHOT_TIMEOUT })
  const popup = await page.evaluate(() => [...document.querySelectorAll('.score-popup--big')].map((e) => e.textContent))
  const end = await getStats(page)
  const after = await boss()
  const stillPlaying = await playing()
  await page.evaluate((held) => {
    window.__SC_TEST__.holdFeedback = false
    window.__SC_TEST__.holdLevelTime = held
    window.__SC_TEST__.setTimeScale(1)
  }, heldBefore)

  const result = {
    level, spawned, settled, surfaced, onScreenAtStart: before.exposed.filter((e) => e.onScreen).length, tell, bar, drawCalls, widthFrac: before.box?.widthFrac ?? 0, exposedAtStart: before.exposed.map((e) => e.id),
    ramHeldAfter, bulletHit, phaseOneHits, exposedMidway: midway.exposed.map((e) => e.id), lastHits, hitPopup, hpMidway: midway.hpFraction,
    stage: after.stage, kills: end.kills - startStats.kills, score: end.score - startStats.score, popup, skipped: false, projectiles,
  }
  const hits = [...before.exposed, ...midway.exposed].reduce((sum, e) => sum + e.hp, midHits)
  result.fightSeconds = (settled ?? settleS) + midSurfaced + (surfaced ?? midSettleS) + hits / BOSS_HITS_PER_SECOND
  if (!stillPlaying && !defeated) {
    result.skipped = true
    return { id: 'boss', problems, boss: result }
  }
  problems.push(...hud.problems)
  if (!spawned) problems.push('summonBoss() never brought the boss in (no boss:spawn)')
  if (!tell.length) problems.push('no tell (wave:incoming) before the boss')
  if (!tellHeard) problems.push(`its tell's event (${tellEvent}) never went on the bus`)
  if (!bar) problems.push(`the boss bar (.hud-boss) never showed (${barMissing})`)
  if (!(result.widthFrac >= minWidthFrac)) problems.push(`the boss is ${(result.widthFrac * 100).toFixed(0)}% of the frame wide (want ≥ ${minWidthFrac * 100}%)`)
  if (settled === null || result.onScreenAtStart < minOnScreen)
    problems.push(`${result.onScreenAtStart} first-phase weak points on screen after ${settled ?? settleS + BOSS_STEP_EXTRA_S} s (want ≥ ${minOnScreen})`)
  if (surfaced === null) problems.push(`the last phase [${lastPhase}] never came on screen within ${midSettleS} s`)
  if (inside && !inside.exposed.some((e) => e.onScreen && lastPhase.includes(e.id)))
    problems.push(`from inside at track ${lastShot.at} the last phase [${lastPhase}] is not on screen ([${inside.exposed.map((e) => `${e.id}${e.onScreen ? '' : ' off'}`)}])`)
  if (ram !== null && ramHeldAfter === null) problems.push(`the freed whale never rammed the Kraken within ${1 + BOSS_STEP_EXTRA_S} s under the sea (${level}-boss-ram.png)`)
  if (!(result.fightSeconds <= fightSeconds))
    problems.push(`the fight takes ${result.fightSeconds.toFixed(1)} s at ${BOSS_HITS_PER_SECOND} hits a second (${hits} hp, on screen after ${settled} + ${surfaced} s): over its ${fightSeconds} s window`)
  const firstPrefixes = [firstPhase].flat()
  if (!result.exposedAtStart.length || result.exposedAtStart.some((id) => !firstPrefixes.some((p) => id.startsWith(p))))
    problems.push(`at arrival the exposed weak points are [${result.exposedAtStart}] (want only ${firstPrefixes.join('* / ')}*)`)
  if (!target) problems.push('no exposed weak point on screen to shoot')
  else if (!bulletHit)
    problems.push(`a real bullet at an exposed weak point never hit it (boss:hit)${bulletFlight.fired ? ` in ${bulletFlight.frames} steps of ${BOSS_BULLET_STEP} s (${bulletFlight.inFlight} still in flight)` : ': fireShot fired nothing'}${bulletKills ? `: it killed ${bulletKills} other enemy in its way` : ''}`)
  if (bulletHit && target.hp > 1) {
    if (!hitPopup) problems.push(`no small score popup for a hit on the boss (${level}-boss-hit.png)`)
    else if (hitPopup.covers) problems.push(`the hit's popup ${hitPopup.text} covers the weak point (${level}-boss-hit.png)`)
  }
  if (JSON.stringify(result.exposedMidway) !== JSON.stringify(lastPhase))
    problems.push(`after the first phase the exposed weak points are [${result.exposedMidway}] (want [${lastPhase}])`)
  if (!(midway.hpFraction < before.hpFraction)) problems.push(`hp did not drop (${before.hpFraction} -> ${midway.hpFraction})`)
  if (finalHits.hpFraction !== 0) problems.push(`hp ${finalHits.hpFraction} after hitting the last phase`)
  if (!defeated) problems.push('boss:defeated never fired')
  if (result.kills - projectiles.kills !== weakPoints)
    problems.push(`${result.kills - projectiles.kills} kills from the boss (want one per weak point, ${weakPoints})`)
  if (minProjectiles) {
    if (projectiles.onScreen < minProjectiles) problems.push(`${projectiles.onScreen} projectiles inside the frame in ${level}-boss.png (want ≥ ${minProjectiles}; at ${projectiles.at.map(([x, y]) => `${x},${y}`).join(' ') || 'none'})`)
    if (projectiles.kills !== projectiles.shot || projectiles.combo !== projectiles.shot)
      problems.push(`${projectiles.shot} projectiles shot gave ${projectiles.kills} kills and +${projectiles.combo} combo (want one each)`)
    if (projectiles.hpMoved) problems.push('shooting its projectiles moved the boss hp')
  }
  if (!popup.length) problems.push('no big score popup for the defeat')
  // Every boss keeps at least 300 for the kill (#2252); less is another part's points, still popping.
  else if (!popup.some((text) => parseInt(text.slice(1), 10) >= 300)) problems.push(`the defeat's big popup shows ${popup}, not the kill's reward`)
  if (killCam) {
    const clip = await killCamCheck(page, level)
    result.killCam = clip.result
    problems.push(...clip.problems)
  }
  return { id: 'boss', problems, boss: result }
}

/**
 * The kill-cam (#1309), after the boss step's defeat: the run ended, its results must show the card with the clip's
 * frames drawn (`<level>-killcam.png`, the card alone, must show the boss going down), and the capture's cost.
 */
async function killCamCheck(page, level) {
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  const shown = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  if (!shown) return { problems: [`kill-cam: the results screen never finished its reveal (${await revealStall(page)})`], result: null }
  const card = await page
    .waitForFunction(() => document.querySelector('.results-killcam canvas'), null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  const result = await page.evaluate(() => ({ ...window.__SC_TEST__.killCam }))
  const problems = []
  if (!card) problems.push('kill-cam: no kill-cam card on the results after the boss went down')
  if (!(result.frames > 0)) problems.push(`kill-cam: the clip has ${result.frames} frames`)
  if (result.killIndex === null || result.killIndex >= result.frames) problems.push(`kill-cam: kill frame ${result.killIndex} of ${result.frames}`)
  if (card) {
    // Two frames so the card's first frame is drawn, then the card alone.
    await waitFrames(page, 2, { minMs: 500, maxMs: 8000, pollMs: 100 })
    const { lit } = await page.evaluate(() => {
      const c = document.querySelector('.results-killcam canvas')
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let sum = 0
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
      return { lit: sum / (d.length / 4) / 3 }
    })
    result.meanLuma = Math.round(lit)
    if (!(lit > 8)) problems.push(`kill-cam: the card's frame is blank (mean ${lit.toFixed(1)})`)
    await page.locator('.results-killcam').screenshot({ path: path.join(OUT, `${level}-killcam.png`), timeout: SHOT_TIMEOUT })
  }
  return { problems, result }
}

const PICKUP_CHECK = { level: STEP_LEVELS.pickup[0], min: 2, max: 4, weapon: 'spread', gun: 'confetti', bullets: 3, pauseMs: 3000 }
/** The Night Ride (#829, #880): its levels, and the brightest the sky band (top 30% of the frame, mean luma 0-255) may be. */
const NIGHT_CHECK = { levels: STEP_LEVELS.night, maxSkyLuma: 80 }

/**
 * A level's Night Ride, ridden to the ride step's moment (`<id>-night.png`, `<id>-night-enemy.png`): a night run, a
 * dark sky, enemies as readable as by day, the level's `scene` budget held and the night's own materials (lamps,
 * torches) compiled by the warm-up (programs after warm-up, gated under `--gate-programs`).
 */
async function nightCheck(page, level) {
  const { maxSkyLuma } = NIGHT_CHECK
  const ride = await rideToLevelTime(page, level, SECONDS, MIN_FRAMES, { variant: 'night' })
  const stats = await page.evaluate(() => {
    const s = window.__SC_TEST__
    return { variant: s.variant(), phase: s.phase(), drawCalls: s.drawCalls, triangles: s.triangles, scene: s.sceneStats?.() ?? null }
  })
  const png = await page.screenshot({ path: path.join(OUT, `${level}-night.png`), timeout: SHOT_TIMEOUT })
  const img = await imageStats(page, png)
  const sky = await imageStats(page, png, [[0, 0.3, 1, 1]])
  const enemies = await captureEnemyCloseup(page, `${level}-night`, png)
  const programs = await programsAfterWarmup(page)
  const problems = []
  gatePrograms(problems, programs)
  if (ride.frames < MIN_FRAMES) problems.push(`render loop stalled (${ride.frames} frames)`)
  else if (ride.stuck) problems.push(ride.stuck)
  if (stats.variant !== 'night') problems.push(`the run is "${stats.variant}", not the Night Ride`)
  if (stats.phase !== 'playing') problems.push(`unexpected phase "${stats.phase}" on the Night Ride`)
  if (looksBlank(img)) problems.push('night frame looks blank')
  if (sky.mean > maxSkyLuma) problems.push(`the night sky is too bright: mean luma ${sky.mean.toFixed(0)} (max ${maxSkyLuma})`)
  if (enemies.error) problems.push(`enemy probe failed: ${enemies.error}`)
  else if (enemies.onScreen === 0) problems.push(`no enemies on screen at ${ride.levelTime?.toFixed(1)} s of the Night Ride`)
  else if (enemies.readable < Math.min(MIN_READABLE, enemies.onScreen)) {
    problems.push(`${enemies.readable} readable enemies (≥ ${READABLE_PX} px) of ${enemies.onScreen} on screen on the Night Ride (need ${Math.min(MIN_READABLE, enemies.onScreen)})`)
  }
  const perfGate = PERF_GATE ? sceneBudgetCheck(level, stats) : null
  if (perfGate?.over.length && !perfGate.knownOver) problems.push(`over budget at night: ${perfGate.over.join(', ')}`)
  return {
    id: 'night', level, problems, image: img, skyLuma: Math.round(sky.mean), enemies, programs,
    drawCalls: stats.drawCalls, triangles: stats.triangles, scene: stats.scene,
  }
}

/** Track-parameter leads behind the first pickup to park the coaster at. */
const PICKUP_LEADS = [0.006, 0.01, 0.015, 0.004, 0.02, 0.03]

/** Weapon pickups (#185): shoot the first, then the spread fan, badge, pause-safe expiry and restart (level1-pickup.png). */
async function pickupCheck(page) {
  const { level, min, max, weapon, gun, bullets, pauseMs } = PICKUP_CHECK
  const problems = []
  const api = (fn, arg) => page.evaluate(fn, arg)
  const weaponState = () => api(() => window.__SC_TEST__.weaponState())
  if (!(await startLevelReady(page, level))) return { id: 'pickup', problems: [NOT_LOADED(level)] }
  await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
  await api(() => window.__SC_TEST__.setTimeScale(0))

  let pickups = await api(() => window.__SC_TEST__.pickups())
  const result = { count: pickups.length, ids: pickups.map((p) => p.id), lead: null, px: null }
  if (pickups.length < min || pickups.length > max) problems.push(`${pickups.length} pickups (want ${min}–${max})`)
  if (result.ids[1] !== gun) problems.push(`the second pickup is ${result.ids[1]} (want the world's own ${gun})`)
  const first = pickups[0]
  let target = null
  if (first) {
    for (const lead of PICKUP_LEADS) {
      await api((t) => { window.__SC_TEST__.rideTo = t }, first.t - lead)
      await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
      pickups = await api(() => window.__SC_TEST__.pickups())
      const p = pickups[0]
      if (p.onScreen && Math.abs(p.ndcX) < 0.8 && Math.abs(p.ndcY) < 0.8) {
        target = p
        result.lead = lead
        break
      }
    }
  }
  const drawCalls = await api(() => window.__SC_TEST__.drawCalls)
  if (!target) problems.push(`the first pickup never came on screen from ${PICKUP_LEADS.length} spots behind it`)
  else {
    result.px = { x: Math.round(target.x), y: Math.round(target.y), distance: Math.round(target.distance) }
    await api(({ x, y }) => {
      window.__SC_TEST__.bulletStep = 0.25
      window.__SC_TEST__.fireShot(x, y)
    }, { x: target.ndcX, y: target.ndcY })
    const got = await pollUntil(page, async () => (await weaponState()).pickup === weapon, { ms: 8000, frames: 8, pollMs: 200 })
    if (!got) problems.push(`shooting the ${target.id} pickup did not arm it (${JSON.stringify(await weaponState())})`)
    await api(() => window.__SC_TEST__.setTimeScale(1))
    const gone = await pollUntil(page, async () => (await api(() => window.__SC_TEST__.pickups()))[0].gone, { ms: 10000, frames: 1, pollMs: 100 })
    await api(() => window.__SC_TEST__.setTimeScale(0))
    if (!gone) problems.push('the shot pickup never popped')
  }

  const before = await getStats(page)
  await page.waitForTimeout(100) // past the fire interval
  await api(() => {
    window.__SC_TEST__.bulletStep = 0
    window.__SC_TEST__.holdFeedback = true
    window.__SC_TEST__.fireShot(0.1, 0.35)
  })
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const after = await getStats(page)
  const drawn = (await api(() => window.__SC_TEST__.bullets())).drawn
  result.fan = { shots: after.shotsFired - before.shotsFired, drawn }
  if (result.fan.shots !== bullets) problems.push(`a spread pull counted ${result.fan.shots} shots (want ${bullets})`)
  if (drawn < bullets) problems.push(`a spread pull drew ${drawn} bullets (want ${bullets})`)
  const badge = await waitVisible(page, '.hud-weapon', 10000)
  if (!badge) problems.push('no weapon badge with a pickup active')
  const hud = await hudLayoutProblems(page, 'desktop 1280x720 with the weapon badge', [...HUD_SELECTORS, '.hud-weapon'])
  problems.push(...hud.problems)
  const label = await api(() => document.querySelector('.hud-weapon-label')?.textContent ?? null)
  if (label?.toLowerCase() !== weapon) problems.push(`badge reads "${label}" (want ${weapon})`)
  await page.screenshot({ path: path.join(OUT, `${level}-pickup.png`), timeout: SHOT_TIMEOUT })
  await api(() => {
    window.__SC_TEST__.holdFeedback = false
    window.__SC_TEST__.bulletStep = null
  })

  const held = await weaponState()
  await api(() => {
    window.__SC_TEST__.setTimeScale(1)
    window.__SC_TEST__.setPhase('paused')
  })
  await page.waitForTimeout(pauseMs)
  const paused = await weaponState()
  if (Math.abs(paused.remaining - held.remaining) > 1e-6)
    problems.push(`the pickup ran down while paused (${held.remaining.toFixed(3)} -> ${paused.remaining.toFixed(3)})`)
  await api(() => {
    window.__SC_TEST__.setPhase('playing')
    window.__SC_TEST__.setTimeScale(4)
  })
  const expired = await pollUntil(page, async () => (await weaponState()).active === 'blaster', { ms: 60000, frames: 2, pollMs: 500 })
  if (!expired) problems.push(`the pickup never expired (${JSON.stringify(await weaponState())})`)
  else if (!(await pollUntil(page, () => api(() => !document.querySelector('.hud-weapon.is-visible')), { ms: 5000, frames: 1, pollMs: 250 })))
    problems.push('the weapon badge stayed up after the pickup expired')

  await api(([lid, seed]) => window.__SC_TEST__.startLevel(lid, seed), [level, SEED])
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const restarted = { weapon: await weaponState(), collected: (await api(() => window.__SC_TEST__.pickups())).filter((p) => p.collected).length }
  if (restarted.weapon.pickup !== null) problems.push(`startRun kept the pickup (${restarted.weapon.pickup})`)
  if (restarted.collected) problems.push(`${restarted.collected} pickup(s) still collected after a restart`)
  return { id: 'pickup', problems, pickup: { ...result, drawCalls, badge: hud.rects.at(-1) } }
}

/**
 * Balloon animals (#1608): the level; its settled steps (level seconds, `rideRate` 1: as a player rides it), `search` until
 * a balloon animal is on screen, then `step` until one is shootable well inside the frame and through its loose balloons'
 * flight; the deadline for that; and how many game seconds after the pop to freeze.
 */
const SPLIT_CHECK = { level: STEP_LEVELS.split[0], search: 1, step: 0.1, waitMs: 180000, freezeAfter: 0.5 }

/**
 * A balloon animal's split (#1608, #1635): rides level 1 in settled steps (`settledSteps.mjs`, #1917) until a balloon
 * animal is shootable well inside the frame, pops it (`popBalloonAnimal()`) on a settled frame, holds game time until its
 * loose balloons are all out, then steps on and freezes `freezeAfter` game seconds after the pop, as they scatter
 * (`level1-split.png`). All three must be out and on screen there. Every step lands on the same level time on any runner,
 * so the same animal pops and the freeze falls at the same game time on every run (on wall-time polling at a sped-up
 * clock, the pop and the freeze drifted by up to a second and the bunch had sometimes left the frame).
 */
async function splitCheck(page) {
  const { level, search, step, waitMs, freezeAfter } = SPLIT_CHECK
  await page.evaluate(([lid, seed, search, step, after]) => {
    const s = window.__SC_TEST__
    s.rideRate = 1
    const run = { animal: null, levelTime: null, heldFor: 0, loose: null, done: false }
    s.splitRun = run
    run.stepper = window.__SC_STEP_SETTLED__(step, () => {
      if (run.abort) return false
      if (!s.levelReady() || s.rideLevelTime() == null) return 'hold'
      if (!run.animal) {
        run.animal = s.popBalloonAnimal()
        if (!run.animal) return s.enemies().some((e) => e.type === 'balloonAnimal') ? step : search
        run.levelTime = s.rideLevelTime()
        return 'hold'
      }
      const l = s.looseBalloons()
      // They mount on a render after the pop: their flight starts on the first step once they are all out.
      if (l.since === 0 && l.out < l.of) {
        run.heldFor++
        return 'hold'
      }
      // A hair under, against float drift in the summed steps.
      if (l.since < after - 1e-6) return
      run.loose = l
      s.setTimeScale(0)
      s.rideRate = null
      run.done = true
      return false
    })
    s.startLevel(lid, seed)
  }, [level, SEED, search, step, freezeAfter])
  const finished = await page
    .waitForFunction(() => window.__SC_TEST__.splitRun.done, null, { timeout: waitMs, polling: 250 })
    .then(() => true, () => false)
  const run = await page.evaluate(() => {
    const r = window.__SC_TEST__.splitRun
    // Past the deadline: stop on the next frame, settled or not.
    r.abort = true
    r.stepper.overdue = true
    return { animal: r.animal, levelTime: r.levelTime, heldFor: r.heldFor, loose: r.loose, levelReady: window.__SC_TEST__.levelReady(), steps: r.stepper.steps }
  })
  if (!finished && !run.levelReady) return { id: 'split', problems: [NOT_LOADED(level)] }
  if (!run.animal) return { id: 'split', problems: [`no balloon animal came into frame to shoot within ${waitMs / 1000} s (${run.steps} steps)`] }
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const png = await page.screenshot({ path: path.join(OUT, `${level}-split.png`), timeout: SHOT_TIMEOUT })
  const img = await imageStats(page, png)
  const { animal, levelTime, heldFor, steps, loose } = run
  const problems = []
  if (!loose) problems.push(`balloon animal ${animal} popped at ${levelTime.toFixed(2)} s, but its loose balloons never all came out and flew ${freezeAfter} s`)
  else if (loose.out !== loose.of) problems.push(`balloon animal ${animal}'s loose balloons: ${loose.out} of ${loose.of} still out ${loose.since.toFixed(2)} s after the pop`)
  else if (loose.inView !== loose.out) problems.push(`${loose.inView} of ${loose.out} loose balloons on screen ${loose.since.toFixed(2)} s after the pop`)
  if (looksBlank(img)) problems.push('split shot looks blank')
  return { id: 'split', problems, split: { animal, levelTime, heldFor, steps, ...loose, image: img } }
}

/**
 * A level with a dark section (#752, `TrackParams.darkSections`, the hook's `darkSection`): with game time held, ride to
 * the middle of its first one, then fire one real shot with the muzzle flash held. The ride must be fully dark there and
 * the shot's flash must light it. With `shots` (the nightly `dark` step) it also shoots `<id>-dark.png` before the shot
 * and `<id>-dark-flash.png` with the flash: the frame mostly dark but not blank, its glow (saturated bright pixels: the
 * gym's blacklit holds) showing, and the flash lighting the frame up. A full frame capture costs ~15 s on a software
 * renderer, which the PR's level6 shard can't carry (#766: its `switch` step went 86 -> 266 s with them).
 */
async function darkSectionShot(page, levelId, { shots: shoot = false } = {}) {
  const spans = await page.evaluate(() => window.__SC_TEST__.darkSection.spans)
  if (!spans.length) return { problems: [], result: null }
  const at = (spans[0].from + spans[0].to) / 2
  const frameLight = (png) => page.evaluate(async (b64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${b64}`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 160
    c.height = 90
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let dark = 0
    let glow = 0
    let sum = 0
    for (let i = 0; i < d.length; i += 4) {
      const max = Math.max(d[i], d[i + 1], d[i + 2])
      const min = Math.min(d[i], d[i + 1], d[i + 2])
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
      sum += l
      if (l < 50) dark++
      else if (max > 150 && max - min > 0.5 * max) glow++
    }
    const n = d.length / 4
    return { dark: dark / n, glow: glow / n, mean: sum / n }
  }, png.toString('base64'))
  await page.evaluate((t) => {
    const s = window.__SC_TEST__
    s.setTimeScale(0)
    s.rideTo = t
    s.holdFeedback = true
  }, at)
  await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
  const depth = await page.evaluate(() => window.__SC_TEST__.darkSection.depth)
  const problems = []
  if (!(depth > 0.99)) problems.push(`dark section: not dark in its middle at track ${at.toFixed(4)} (depth ${depth?.toFixed(2)})`)
  let light = null
  if (shoot) {
    const png = await page.screenshot({ path: path.join(OUT, `${levelId}-dark.png`), timeout: SHOT_TIMEOUT })
    light = await frameLight(png)
    if (looksBlank(await imageStats(page, png))) problems.push('dark section shot looks blank')
    if (light.dark < DARK_SHOT.dark) problems.push(`dark section: only ${(light.dark * 100).toFixed(0)}% of the frame is dark (need ${DARK_SHOT.dark * 100}%)`)
    if (light.glow < DARK_SHOT.glow) problems.push(`dark section: its glow barely shows (${(light.glow * 100).toFixed(2)}% saturated bright, need ${DARK_SHOT.glow * 100}%)`)
  }
  await page.evaluate(() => window.__SC_TEST__.fireShot(0, 0))
  await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  const flash = await page.evaluate(() => window.__SC_TEST__.darkSection.flash)
  const flashLight = shoot ? await frameLight(await page.screenshot({ path: path.join(OUT, `${levelId}-dark-flash.png`), timeout: SHOT_TIMEOUT })) : null
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })
  if (!(flash > 0)) problems.push(`dark section: a shot's muzzle flash lit nothing (light ${flash?.toFixed(2)})`)
  else if (shoot && flashLight.mean < light.mean + DARK_SHOT.flash)
    problems.push(`dark section: a shot's muzzle flash lit nothing on screen (mean ${light.mean.toFixed(0)} -> ${flashLight.mean.toFixed(0)})`)
  return { problems, result: { at, depth, flash, ...light, flashMean: flashLight?.mean } }
}
/** The dark shots' floors: the share of the frame that is dark, of saturated bright pixels (the blacklit glow), and how much the flash brightens the frame's mean (0–255). */
const DARK_SHOT = { dark: 0.4, glow: 0.002, flash: 3 }

const SWITCH_CHECK = { level: STEP_LEVELS.switch[0] }
/** On-screen rats on the branch the hard run must see once its wave is in. */
const BRANCH_WAVE_ON_SCREEN = 2
/** Track-parameter leads behind the switch sign to park the coaster at. */
const SWITCH_LEADS = [0.012, 0.008, 0.018, 0.005, 0.025]

/**
 * Shoot-to-switch (#702): a run that shoots the V2 sign with a real bullet rides the V8 branch, a run that leaves it rides
 * the easy way, and a restart sets it back (level6-switch.png: the sign in view, level6-switch-hard.png: on the branch).
 * With the level timer jumped to the branch wave's second (#720), the hard run meets it on the branch, on screen and in the
 * kill count; the easy run, past the sign, never does.
 * The same run then checks the cave's dark section; the nightly `dark` step (`darkShots`) adds its frame shots, which
 * are too slow for the PR's `level6` shard (#766).
 */
async function switchCheck(page, { darkShots = false } = {}) {
  const { level } = SWITCH_CHECK
  const problems = []
  const api = (fn, arg) => page.evaluate(fn, arg)
  /** Jumps the held level timer to `seconds` in one frame and lets the waves due by then tell and arrive, the ride held. */
  const toLevelTime = async (seconds) => {
    await api((x) => {
      const s = window.__SC_TEST__
      s.timerStep = x
      s.stopAtLevelTime = x
      s.setTimeScale(1)
    }, seconds)
    await waitFrames(page, 4, { maxMs: 20000, pollMs: 100 })
    await api(() => {
      const s = window.__SC_TEST__
      s.setTimeScale(0)
      s.timerStep = null
      s.stopAtLevelTime = null
    })
  }
  /** Arrivals of the branch wave since load (`waveEvents` spans the page's runs). */
  const branchArrivals = () => api((label) => window.__SC_TEST__.waveEvents.filter((e) => e.kind === 'announce' && e.label === label).length, branchWave.label)
  const read = () => api(() => window.__SC_TEST__.trackSwitch())
  const rideTo = async (t) => {
    await api((x) => { window.__SC_TEST__.rideTo = x }, t)
    await waitFrames(page, 2, { maxMs: 20000, pollMs: 100 })
  }
  // Held at its start from its first frame (#779): ridden on the frame time until levelReady, a slow runner's car passed
  // the sign before the step parked behind it, and the switch, closed for the run once passed, ignored the shot.
  const start = async () => {
    await api(([lid, seed]) => {
      const s = window.__SC_TEST__
      s.timerStep = 0
      s.rideRate = 0
      s.startLevel(lid, seed)
    }, [level, SEED])
    if (!(await levelReady(page))) return false
    await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
    await api(() => {
      const s = window.__SC_TEST__
      s.setTimeScale(0)
      s.timerStep = null
      s.rideRate = null
    })
    return true
  }
  if (!(await start())) return { id: 'switch', problems: [NOT_LOADED(level)] }
  let sw = await read()
  if (!sw) return { id: 'switch', problems: [`${level} has no switch (trackSwitch() is null)`] }
  // The hard route's own wave (#720, the level's roster `branch`), read from the game so a re-timed fork can't drift from it.
  const { branchWave } = sw
  if (!branchWave) return { id: 'switch', problems: [`${level} has a switch but no hard-route wave`] }
  const mid = (sw.from + sw.to) / 2
  const result = { t: sw.t, lead: null, px: null, hard: null, easy: null, branchRats: null, totals: { hard: null, easy: null } }

  // The run that shoots it: park where it is on screen, fire a real bullet at it.
  let target = null
  for (const lead of SWITCH_LEADS) {
    await rideTo(sw.t - lead)
    sw = await read()
    if (sw.open && sw.onScreen && Math.abs(sw.ndcX) < 0.8 && Math.abs(sw.ndcY) < 0.8) {
      target = sw
      result.lead = lead
      break
    }
  }
  if (!target) problems.push(`the switch never came on screen from ${SWITCH_LEADS.length} spots behind it`)
  else {
    result.px = { x: Math.round(target.x), y: Math.round(target.y), distance: Math.round(target.distance) }
    await page.screenshot({ path: path.join(OUT, `${level}-switch.png`), timeout: SHOT_TIMEOUT })
    await api(({ x, y }) => {
      window.__SC_TEST__.bulletStep = 0.25
      window.__SC_TEST__.fireShot(x, y)
    }, { x: target.ndcX, y: target.ndcY })
    if (!(await pollUntil(page, async () => (await read()).hard, { ms: 8000, frames: 8, pollMs: 200 })))
      problems.push('shooting the switch did not set the hard way')
    await api(() => { window.__SC_TEST__.bulletStep = 0 })
    const before = await branchArrivals()
    await toLevelTime(branchWave.at)
    if ((await branchArrivals()) === before) problems.push(`the hard route's wave (${branchWave.label}) never arrived at ${branchWave.at} s`)
    // The total keeps the ones that slipped away as misses (#2101).
    result.totals.hard = (await read()).totalEnemies
    await rideTo(mid)
    sw = await read()
    result.hard = sw.riding
    if (sw.riding !== 'hard') problems.push(`after the switch was shot the ride took the ${sw.riding} way`)
    result.branchRats = (await api(() => window.__SC_TEST__.enemies())).filter((e) => e.type === 'rat').length
    if (result.branchRats < BRANCH_WAVE_ON_SCREEN) problems.push(`on the branch only ${result.branchRats} rats on screen (need ${BRANCH_WAVE_ON_SCREEN})`)
    await page.screenshot({ path: path.join(OUT, `${level}-switch-hard.png`), timeout: SHOT_TIMEOUT })
  }

  // A fresh run that leaves it: set back to the easy way, and ridden that way.
  if (!(await start())) return { id: 'switch', problems: [...problems, NOT_LOADED(level)] }
  sw = await read()
  if (sw.hard) problems.push('a restart kept the hard way')
  await rideTo(mid)
  sw = await read()
  result.easy = sw.riding
  if (sw.riding !== 'easy') problems.push(`without a shot the ride took the ${sw.riding} way`)
  if (sw.open) problems.push('the switch was still open in the junction')
  // The cave the switch stands at the mouth of rides dark (#752): checked on the same run, held.
  const dark = await darkSectionShot(page, level, { shots: darkShots })
  problems.push(...dark.problems)
  // Past the sign the easy way is settled: its wave's second brings nothing, and the kill count never counts it.
  const before = await branchArrivals()
  await toLevelTime(branchWave.at)
  if ((await branchArrivals()) !== before) problems.push(`the easy route met the hard route's wave (${branchWave.label})`)
  result.totals.easy = (await read()).totalEnemies
  if (result.totals.hard != null && result.totals.hard - result.totals.easy !== branchWave.count)
    problems.push(`the hard run's kill count has ${result.totals.hard} enemies, the easy run's ${result.totals.easy}: not ${branchWave.count} apart`)
  return { id: 'switch', problems, trackSwitch: result, darkSection: dark.result }
}

/**
 * #2486, in a context whose save has seen the ending: Back before a held level core arrives stays on the title; the reload
 * for a failed park chunk waits for the ending to close; Enter held since the plate doesn't click the focused Levels button.
 */
async function endingLoadsCheck(ctx) {
  const problems = []
  const page = await ctx.newPage()
  let release
  const held = new Promise((r) => (release = r))
  await page.route(/\/LevelScene-[^/]*\.js$/, async (route) => {
    await held
    await route.continue()
  })
  await page.route(/\/world-themePark-[^/]*\.js$/, (route) => route.abort())
  const pageCheck = page.waitForResponse((r) => new URL(r.url()).pathname === '/' && r.request().resourceType() === 'fetch', { timeout: 60000 }).catch(() => null)
  await page.goto(page.context().pages()[0].url())
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const toWall = () => page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))

  await toWall()
  await page.locator('.level-select-ending').click({ timeout: 30000 })
  await page.locator('.level-select-back').click({ timeout: 30000 })
  const core = page.waitForResponse(/\/LevelScene-/, { timeout: 30000 })
  release()
  await (await core).finished()
  await page.waitForTimeout(1000)
  const late = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), ending: !!document.querySelector('.ending') }))
  if (late.phase !== 'title' || late.ending) return [`the level core arriving after Back opened the ending: ${JSON.stringify(late)}`]

  await toWall()
  await page.locator('.level-select-ending').focus({ timeout: 30000 })
  await page.keyboard.down('Enter')
  await page.waitForSelector('.ending[data-open="true"]', { timeout: 30000 }).catch(() => problems.push('the ending never opened without its park chunk'))
  const focused = await page.evaluate(() => document.activeElement?.className ?? '')
  if (!focused.includes('ending-levels')) problems.push(`the open ending's focus is on "${focused}", not Levels`)
  await page.keyboard.down('Enter')
  if (!(await pageCheck)) problems.push('the failed park chunk never had the page checked')
  await page.waitForTimeout(1000)
  if (!(await page.locator('.ending').count())) problems.push('a held Enter closed the ending, or the page reloaded over it')
  await page.keyboard.up('Enter')
  const reloaded = page.waitForEvent('load', { timeout: 30000 }).catch(() => problems.push('the page never reloaded once the ending closed'))
  await page.keyboard.press('Escape')
  await reloaded
  return problems
}

/**
 * The campaign's ending (#2464), reopened from the level select of a save that has seen it (`ending-<page>-<size>.png`): on a
 * desktop to its own end, on an upright phone left by a tap, a key and, on the reduced-motion still page, a tap.
 */
async function endingCheck(newPage, levels) {
  const problems = []
  const savedScores = Object.fromEntries(levels.map((l, i) => [l.id, { level: l.id, score: 9000 + i * 750, maxScore: 1, stars: 1 + (i % 3), timestamp: 0 }]))
  const stars = Object.values(savedScores).reduce((sum, s) => sum + s.stars, 0)
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  // The pages turn on their own clock and a slow runner's screenshot can outlast one: each is noted in the page as it comes up.
  const open = async () => {
    await page.evaluate(() => {
      const seen = (window.__endingSeen = {})
      const note = () => {
        const at = document.querySelector('.ending[data-open="true"]')?.dataset.page
        if (!at) return
        // A page counts as seen when it opens; its total is kept once it is on the page, so a note taken a frame early never stands for it.
        seen[at] ??= ''
        seen[at] ||= document.querySelector('.ending-total')?.textContent ?? ''
      }
      window.__endingWatch?.disconnect()
      window.__endingWatch = new MutationObserver(note)
      window.__endingWatch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-page', 'data-open'] })
    })
    await page.locator('.level-select-ending').click({ timeout: 30000 }).catch((e) => problems.push(`the ending's plate: ${e.message}`))
    await page.waitForFunction(() => Object.keys(window.__endingSeen).length > 0, null, { timeout: 30000 }).catch(() => problems.push('the ending never opened'))
  }
  const shot = async (at, size, settleMs) => {
    await page.waitForFunction((p) => p in window.__endingSeen, at, { timeout: 30000 }).catch(() => problems.push(`${size}: no ${at} page`))
    await page.waitForTimeout(settleMs)
    await page.screenshot({ path: path.join(OUT, `ending-${at}-${size}.png`), timeout: SHOT_TIMEOUT })
  }
  const total = async (at) => {
    const text = await page.evaluate((p) => window.__endingSeen[p] ?? '', at)
    if (!text.startsWith(`${stars} of ${levels.length * 3} stars`)) problems.push(`the ${at} page counts "${text}", the save has ${stars} stars`)
    return text
  }
  const closed = async (how) => {
    await page.waitForSelector('.level-select', { timeout: 30000 }).catch(() => problems.push(`${how} did not end on the level select`))
    const phase = await page.evaluate(() => window.__SC_TEST__.phase())
    if (phase !== 'levelSelect') problems.push(`${how} went on to ${phase}`)
  }

  await page.evaluate((state) => localStorage.setItem('shootercoaster-scores', JSON.stringify({ state, version: 0 })), { savedScores, endingSeen: true })
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  await open()
  await shot('goodnight', 'desktop', 1200)
  await shot('worlds', 'desktop', 3500)
  await shot('left', 'desktop', 1200)
  const figures = await total('left')
  await closed('the last page')
  const wall = await page.evaluate(() => {
    const bottom = () => Math.max(...[...document.querySelectorAll('.level-card')].map((c) => c.getBoundingClientRect().bottom))
    const plate = document.querySelector('.level-select-ending')
    const withPlate = bottom()
    plate.style.display = 'none'
    const without = bottom()
    plate.style.display = ''
    return { withPlate, without }
  })
  if (Math.abs(wall.withPlate - wall.without) > 1) problems.push(`the ending's plate moves the 1280x720 wall: ${JSON.stringify(wall)}`)

  await page.setViewportSize({ width: 390, height: 844 })
  await open()
  await shot('goodnight', 'phone', 1200)
  await page.mouse.click(195, 300)
  await closed('a tap')
  await open()
  await page.keyboard.press('Escape')
  await closed('Escape')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open()
  await shot('still', 'phone', 1200)
  await total('still')
  await page.mouse.click(195, 300)
  await closed('a tap on the still page')

  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  problems.push(...(await endingLoadsCheck(ctx)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'ending', ok: problems.length === 0, problems, errors, ending: { figures, wall } }
}

/**
 * A shared link's dare (#2559, `dare-*.png` at 960x540, 390x844 and 844x390) on a world the visitor hasn't opened: the title says it, PLAY
 * rides it with the sender's seed, the HUD and results answer it, Replay keeps it, Levels drops it and the save stays as it was.
 * Then the way past it, and a broken link's ordinary title.
 */
async function dareCheck(newPage, levels) {
  const problems = []
  const { id, name } = levels[4]
  const { page, ctx, errors } = await newPage(`e2e=1&quality=low&dare=${id}.9000.4242`)
  const both = async (shot) => {
    for (const [size, width, height] of [['phone', 390, 844], ['landscape', 844, 390], ['desktop', 960, 540]]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      const spill = await page.evaluate(() => [...document.querySelectorAll('.title-screen > *, .results-dare, .results-panel, .hud-best')].filter((e) => {
        const r = e.getBoundingClientRect()
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
      }).map((e) => e.className))
      if (spill.length) problems.push(`${shot} at ${width}x${height}: ${spill.join(', ')} off the screen`)
      await page.screenshot({ path: path.join(OUT, `dare-${shot}-${size}.png`), timeout: SHOT_TIMEOUT })
    }
  }
  const says = async (sel, want) => {
    const text = await page.locator(sel).first().textContent({ timeout: 30000 }).catch(() => null)
    if (!text?.includes(want)) problems.push(`${sel} says ${JSON.stringify(text)}, expected "${want}"`)
  }
  const kept = () =>
    page.evaluate(() => {
      const { savedScores, savedMedals, leaderboards, lastLevel } = JSON.parse(localStorage.getItem('shootercoaster-scores')).state
      return JSON.stringify({ savedScores, savedMedals, leaderboards, lastLevel })
    })
  const ride = async (what) => {
    await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 90000, polling: 100 }).catch(() => problems.push(`${what}: never playing`))
    const run = await page.evaluate(() => ({ ...window.__SC_TEST__.stats(), mode: window.__SC_TEST__.daily().runMode }))
    if (run.currentLevel !== id || run.runSeed !== 4242 || run.mode.beat !== 9000 || !run.mode.guest) problems.push(`${what} rode ${run.currentLevel} seed ${run.runSeed} ${JSON.stringify(run.mode)}`)
  }
  const finish = async (score) => {
    await page.evaluate((s) => {
      window.__SC_TEST__.setScore(s)
      window.__SC_TEST__.endLevel()
    }, score)
    await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the results never settled'))
  }

  await page.waitForSelector('.title-skip-dare', { timeout: 30000 }).catch(() => problems.push('the title offers no way past the dare'))
  await page.waitForTimeout(2500)
  await says('.title-tagline', `Beat 9,000 on ${name}.`)
  await both('title')
  await page.keyboard.press('Enter')
  await ride('Enter on the title')
  await says('.hud-best', '9,000 to beat')
  await both('hud')
  await finish(8680)
  await says('.results-dare', '9,000 still stands. You were 320 short.')
  await both('results')
  await page.locator('.results-actions button', { hasText: 'Replay' }).click()
  await ride('Replay')
  await finish(9100)
  await says('.results-dare', 'You beat 9,000 by 100.')
  const save = await kept()
  if (save !== '{"savedScores":{},"savedMedals":{},"leaderboards":{},"lastLevel":null}') problems.push(`a guest ride saved ${save}`)
  await page.locator('.results-actions button', { hasText: 'Levels' }).click()
  await page.waitForSelector('.level-card', { timeout: 30000 }).catch(() => problems.push('Levels never opened the level select'))
  if (!(await page.locator(`.level-card[data-level="${id}"]`).isDisabled())) problems.push(`the dare opened ${id}`)
  await page.evaluate(() => window.__SC_TEST__.setPhase('title'))
  await page.waitForSelector('.title-screen', { timeout: 30000 })
  if (await page.locator('.title-skip-dare').count()) problems.push('the title still offers the dare after the level select')

  await page.reload({ waitUntil: 'load' })
  await page.locator('.title-skip-dare').click({ timeout: 30000 }).catch((e) => problems.push(`Skip the Dare: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__?.phase() === 'playing', null, { timeout: 90000, polling: 100 }).catch(() => problems.push('Skip the Dare started nothing'))
  const own = await page.evaluate(() => ({ level: window.__SC_TEST__.stats().currentLevel, mode: window.__SC_TEST__.daily().runMode }))
  if (own.level !== levels[0].id || 'beat' in own.mode) problems.push(`Skip the Dare rode ${JSON.stringify(own)}`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()

  const broken = await newPage(`e2e=1&quality=low&dare=${encodeURIComponent(`${id}.999999.1<img src=x>`)}`)
  await broken.page.waitForSelector('.title-play', { timeout: 30000 })
  if (await broken.page.locator('.title-skip-dare').count()) problems.push('a broken link offers a dare')
  errors.push(...broken.errors, ...(await broken.page.evaluate(() => window.__SC_TEST__.errors)))
  await broken.ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'dare', ok: problems.length === 0, problems, errors, dare: `${id} rode as a guest, beaten on the replay` }
}

/**
 * A house rule called on a finished ride (#2516, `rule-*.png`): no switch before the ending, then by gamepad from the board to a ride
 * under the rule, whose results leave the campaign's save, boards and ghosts as they were; Replay keeps it, Levels drops it.
 */
async function calledRuleCheck(newPage, levels) {
  const problems = []
  const savedScores = Object.fromEntries(levels.map((l, i) => [l.id, { level: l.id, score: 9000, maxScore: 1, stars: 1 + (i % 3), timestamp: 0 }]))
  const { page, ctx, errors } = await newPage('e2e=1&quality=low&countdown=1')
  const shot = (name) => page.screenshot({ path: path.join(OUT, `rule-${name}.png`), timeout: SHOT_TIMEOUT })
  const wall = async (state) => {
    await page.evaluate((s) => localStorage.setItem('shootercoaster-scores', JSON.stringify({ state: s, version: 0 })), state)
    await page.reload({ waitUntil: 'load' })
    await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    await page.waitForSelector('.level-card', { timeout: 30000 })
    return page.locator('.level-rule').count()
  }
  const kept = () =>
    page.evaluate(() => {
      const { savedRuleScores, lastLevel, ...rest } = JSON.parse(localStorage.getItem('shootercoaster-scores')).state
      return JSON.stringify([rest, Object.keys(localStorage).filter((k) => k.startsWith('shootercoaster-ghost'))])
    })
  const tap = async (button) => {
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: true, touched: true, value: 1 }), button)
    await waitFrames(page, 3, { maxMs: 20000 })
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: false, touched: false, value: 0 }), button)
    await waitFrames(page, 3, { maxMs: 20000 })
  }
  const PAD = { a: 0, up: 12, down: 13 }
  const phaseIs = (phase) => page.waitForFunction((p) => window.__SC_TEST__.phase() === p, phase, { timeout: 90000, polling: 100 }).catch(() => problems.push(`called rule: never reached ${phase}`))
  const mode = () => page.evaluate(() => window.__SC_TEST__.daily().runMode)

  await page.setViewportSize({ width: 960, height: 540 })
  const before = await wall({ savedScores, endingSeen: false })
  if (before !== 0) problems.push(`${before} house rule switches before the ending, expected none`)
  const open = await wall({ savedScores, endingSeen: true })
  const finished = Object.keys(savedScores).length
  if (open !== finished) problems.push(`${open} house rule switches after the ending, expected ${finished}`)

  await page.evaluate(() => {
    const off = () => ({ pressed: false, touched: false, value: 0 })
    window.__pad = { id: 'stub', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, off) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad] })
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  const card = page.locator('.level-card[data-level="level1"]')
  await card.focus()
  await tap(PAD.up)
  await tap(PAD.a)
  const called = await card.getAttribute('aria-label')
  if (!called?.includes('House rule: a Showstopper every 25')) problems.push(`the gamepad called no rule on level1: ${called}`)
  await shot('select-desktop')
  await page.setViewportSize({ width: 844, height: 390 })
  await shot('select-landscape')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('select-phone')
  await tap(PAD.down)
  const save = await kept()
  await tap(PAD.a)
  await page.waitForSelector('.house-rule', { timeout: 90000 }).catch(() => problems.push('no house rule over the start'))
  await shot('start-phone')
  await page.setViewportSize({ width: 960, height: 540 })
  await shot('start-desktop')
  const run = await mode()
  if (run?.mode !== 'campaign' || run.rule?.id !== 'showstopper') problems.push(`the board started ${JSON.stringify(run)}, expected level1 under the showstopper rule`)
  await phaseIs('playing')
  await page.evaluate(() => {
    window.__SC_TEST__.setScore(12345)
    window.__SC_TEST__.endLevel()
  })
  await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the ruled results never settled'))
  await page.waitForTimeout(500)
  await shot('results-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('results-phone')
  const text = (await page.locator('.results-screen').textContent()) ?? ''
  for (const line of ['House rule: a Showstopper every 25', 'Prizes and boards stay put', '12,345 is your best under this rule on this device'])
    if (!text.includes(line)) problems.push(`the ruled results don't say "${line}"`)
  if (await page.locator('.results-board').count()) problems.push('the ruled results show a board')
  if ((await kept()) !== save) problems.push(`a ruled ride changed the campaign's save: ${await kept()}`)
  await page.locator('.results-actions button', { hasText: 'Replay' }).click()
  await phaseIs('playing')
  if ((await mode())?.rule?.id !== 'showstopper') problems.push('Replay dropped the house rule')
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  await page.waitForFunction(() => document.querySelector('.results-actions')?.dataset.shown === 'true', null, { timeout: 60000, polling: 250 }).catch(() => {})
  await page.locator('.results-actions button', { hasText: 'Levels' }).click()
  await page.waitForSelector('.level-rule', { timeout: 30000 }).catch(() => {})
  if (await page.locator('.level-rule:not([data-rule="none"])').count()) problems.push('Levels kept the house rule')
  const picked = () => page.locator('.level-slot:has([data-level="level1"]) .level-rule').getAttribute('data-rule')
  await page.locator('.level-slot:has([data-level="level1"]) .level-rule').click()
  if ((await picked()) !== 'showstopper') problems.push(`a click called ${await picked()}, expected showstopper`)
  await card.focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  if ((await picked()) !== 'spread') problems.push(`the keyboard called ${await picked()}, expected spread`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'calledRule', ok: problems.length === 0, problems, errors, calledRule: { run: run?.rule?.id ?? null, switches: open } }
}

/** Level select with saved progress (3★, 1★): cards, locks, star total, 1280x720 fit, keyboard-only start. */
/** #2560: at 4 stars, up from the board of `level` to the plate, the tin finish picked by keys (a gamepad sends the same), saved, and back down. */
async function gunFinishProblems(page, level) {
  const problems = []
  const onPlate = () => page.evaluate(() => document.activeElement?.matches('.gun-finish-plate') ?? false)
  for (let i = 0; i < 4 && !(await onPlate()); i++) await page.keyboard.press('ArrowUp')
  if (!(await onPlate())) return ['gun finishes: ArrowUp from the boards never reached the plate']
  for (const key of ['Enter', 'ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  const seen = await page.evaluate(() => ({
    picked: document.querySelector('.gun-finish[aria-checked="true"]')?.dataset.finish,
    saved: JSON.parse(localStorage.getItem('shootercoaster-settings') ?? '{}').state?.gunFinish,
    locked: [...document.querySelectorAll('.gun-finish:disabled')].map((b) => b.textContent.trim()).join(),
  }))
  if (seen.picked !== 'tin' || seen.saved !== 'tin' || seen.locked !== '8,14,20,25,30') problems.push(`gun finishes at 4 stars: ${JSON.stringify(seen)}`)
  await page.screenshot({ path: path.join(OUT, 'levelSelect-finishes.png'), timeout: SHOT_TIMEOUT })
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  const back = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), focus: document.activeElement?.dataset?.level }))
  if (back.phase !== 'levelSelect' || back.focus !== level) problems.push(`gun finishes: Escape then ArrowDown led to ${JSON.stringify(back)}, expected the board of ${level}`)
  return problems
}

async function levelSelectCheck(page, levels) {
  const problems = []
  const scores = {}
  const earned = [3, 1]
  levels.slice(0, 2).forEach((l, i) => {
    scores[l.id] = { level: l.id, score: 1000 * (2 - i), maxScore: 0, stars: earned[i], timestamp: 0 }
  })
  const expectStars = earned.slice(0, levels.length).reduce((a, b) => a + b, 0)
  const expectOpen = Math.min(levels.length, 3)
  const champions = ['ACE', 'BOB']
  const boards = Object.fromEntries(
    Object.values(scores).map((e, i) => [e.level, [{ initials: champions[i], score: e.score, stars: e.stars, date: 1 }]]),
  )
  // Reloaded so the cards come back from localStorage.
  // #879: the first level has won two of its four medals (#1304: the fourth its Hidden Gold); #2225: the second its Hidden Gold.
  const firstMedals = 2
  const goldLevel = levels[1]?.id ?? null
  await medalsReady(page)
  await page.evaluate(([s, b, lid, n, gid]) => {
    window.__SC_TEST__.setSavedScores(s)
    window.__SC_TEST__.setLeaderboards(b)
    window.__SC_TEST__.setSavedMedals({ [lid]: window.__SC_TEST__.levelMedalIds(lid).slice(0, n), ...(gid ? { [gid]: ['hiddenGold'] } : {}) })
  }, [scores, boards, levels[0].id, firstMedals, goldLevel])
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  if (!(await waitVisible(page, '.level-select-back'))) problems.push('level select never appeared')
  await page.waitForTimeout(800) // fade-in
  await waitFrames(page, 2, { maxMs: 10000 })
  // #2249: each open card shows its world's own frame; a boarded one keeps the drawn postcard. (The Daily Run's ticket hides its picture at this size.)
  await page
    .waitForFunction(() => [...document.querySelectorAll('.level-card[data-level] .level-postcard-still')].every((i) => i.complete), null, { timeout: 10000 })
    .catch(() => {})
  const wrongStills = await page.evaluate(() =>
    [...document.querySelectorAll('.level-card[data-level]')].flatMap((c) => {
      const open = c.dataset.locked !== 'true'
      const shown = (c.querySelector('.level-postcard-still')?.naturalWidth ?? 0) > 0
      return open === shown ? [] : [`${c.dataset.level} (${open ? 'open' : 'boarded'}) shows ${shown ? 'one' : 'none'}`]
    }),
  )
  if (wrongStills.length) problems.push(`world pictures: ${wrongStills.join(', ')}`)
  await page.screenshot({ path: path.join(OUT, 'levelSelect.png'), timeout: SHOT_TIMEOUT })

  const layout = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.level-card')]
    const root = document.querySelector('.level-select')
    const off = cards.filter((c) => {
      const r = c.getBoundingClientRect()
      return r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight
    })
    return {
      cards: cards.length,
      locked: cards.filter((c) => c.dataset.locked === 'true').length,
      total: document.querySelector('.level-select-total')?.dataset.stars ?? null,
      totalText: document.querySelector('.level-select-total')?.textContent ?? '',
      offscreen: off.map((c) => c.dataset.level ?? (c.classList.contains('level-card-daily') ? 'daily' : c.dataset.rush ? 'bossRush' : c.dataset.tour ? 'grandTour' : '?')),
      initials: cards.filter((c) => c.dataset.level).map((c) => c.querySelector('.level-card-initials')?.textContent ?? null),
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      focused: document.activeElement?.dataset?.level ?? null,
      shelf: (() => {
        const shelf = document.querySelector('.prize-shelf')
        const prizes = [...document.querySelectorAll('.prize-hook[data-prize]')].filter((h) => h.getBoundingClientRect().height > 0)
        return {
          won: Number(shelf?.dataset.won ?? -1),
          gold: Number(shelf?.dataset.gold ?? -1),
          hooks: document.querySelectorAll('.prize-hook').length,
          shown: prizes.map((h) => h.dataset.prize),
          line: shelf?.querySelector('.prize-shelf-line')?.textContent ?? '',
        }
      })(),
      medals: cards
        .filter((c) => c.dataset.level)
        .map((c) => [c.querySelectorAll('.level-medal').length, c.querySelectorAll('.level-medal[data-earned="true"]').length]),
    }
  })
  // One card per level plus the Daily Run (#184), Boss Rush (#1011) and Grand Tour (#1299) tickets.
  if (layout.cards !== levels.length + 3) problems.push(`${layout.cards} cards for ${levels.length} levels + Daily + Boss Rush + Grand Tour`)
  if (layout.locked !== levels.length - expectOpen) problems.push(`${layout.locked} locked cards, expected ${levels.length - expectOpen}`)
  if (Number(layout.total) !== expectStars || !layout.totalText.includes(`${expectStars} / ${levels.length * 3}`)) {
    problems.push(`star total "${layout.totalText.trim()}", expected ${expectStars} / ${levels.length * 3}`)
  }
  if (layout.offscreen.length) problems.push(`cards off a 1280x720 screen: ${layout.offscreen.join(',')}`)
  const expectInitials = levels.map((_, i) => champions[i] ?? null)
  if (JSON.stringify(layout.initials) !== JSON.stringify(expectInitials))
    problems.push(`card initials ${JSON.stringify(layout.initials)} after a reload, expected ${JSON.stringify(expectInitials)}`)
  if (layout.hScroll) problems.push('level select scrolls sideways')
  const expectMedals = levels.map((_, i) => (i >= expectOpen ? [0, 0] : [4, i === 0 ? firstMedals : i === 1 ? 1 : 0]))
  // #2225: the prize shelf hangs one prize per star and Hidden Gold in the save, on one hook of four per world.
  const expectGold = goldLevel ? 1 : 0
  const { shelf } = layout
  if (shelf.won !== expectStars + expectGold || shelf.gold !== expectGold || shelf.hooks !== levels.length * 4 || shelf.shown.length !== shelf.won)
    problems.push(`prize shelf ${JSON.stringify(shelf)}, expected ${expectStars} star prizes and ${expectGold} Hidden Gold on ${levels.length * 4} hooks`)
  else if (expectGold && !shelf.shown.includes('duck')) problems.push(`no Hidden Gold duck on the prize shelf: ${shelf.shown.join(',')}`)
  if (JSON.stringify(layout.medals) !== JSON.stringify(expectMedals))
    problems.push(`card medals [shown, won] ${JSON.stringify(layout.medals)} after a reload, expected ${JSON.stringify(expectMedals)}`)

  const focused = () => page.evaluate(() => document.activeElement?.dataset?.level ?? null)
  const target = levels[Math.min(2, levels.length - 1)].id
  problems.push(...featsProblems(await page.evaluate(shownFeats), target, 'at open'))
  if (layout.focused !== target) problems.push(`initial focus on ${layout.focused}, expected ${target}`)
  if (expectStars === 4) problems.push(...(await gunFinishProblems(page, target)))

  // #1057: the bullseye stands in for the hidden pointer, so it draws over the screen.
  const pointer = await page.evaluate(() => {
    const z = (sel) => Number(getComputedStyle(document.querySelector(sel) ?? document.body).zIndex) || 0
    return { crosshair: z('.crosshair-svg'), screen: z('.level-select') }
  })
  if (!(pointer.crosshair > pointer.screen)) problems.push(`the crosshair (z ${pointer.crosshair}) draws under level select (z ${pointer.screen})`)

  // #1057: the 3-star first level's sun/moon switch, on its board's corner, turns that board to night.
  const nightId = levels[0].id
  await page.locator(`[data-night="${nightId}"]`).click({ timeout: 10000 }).catch((e) => problems.push(`Night Ride switch: ${e.message}`))
  const night = await page.evaluate((id) => {
    const sw = document.querySelector(`[data-night="${id}"]`)
    const card = document.querySelector(`.level-card[data-level="${id}"]`)
    const s = sw?.getBoundingClientRect()
    const c = card?.getBoundingClientRect()
    return {
      checked: sw?.getAttribute('aria-checked') ?? null,
      cardNight: !!card?.classList.contains('is-night'),
      postcardNight: !!card?.querySelector('.level-postcard.is-night'),
      onCorner: !!s && !!c && s.left >= c.left - 8 && s.right <= c.right + 8 && s.top >= c.top - 8 && s.top <= c.top + 24 && s.right >= c.right - 24,
      switches: document.querySelectorAll('[data-night]').length,
    }
  }, nightId)
  await page.screenshot({ path: path.join(OUT, 'levelSelect-night.png'), timeout: SHOT_TIMEOUT })
  if (night.switches !== 1) problems.push(`${night.switches} Night Ride switches, expected 1 (only ${nightId} has its three stars)`)
  if (night.checked !== 'true' || !night.cardNight || !night.postcardNight || !night.onCorner)
    problems.push(`Night Ride switch on ${nightId} ${JSON.stringify(night)}, expected it checked, on the board's top corner, the board and its postcard at night`)
  const wall = await wallCheck(page, levels)
  problems.push(...wall.problems)
  await page.locator(`.level-card[data-level="${target}"]`).focus()
  let keyboard = null
  if (levels.length >= 4) {
    await page.keyboard.press('ArrowLeft')
    const left = await focused()
    problems.push(...featsProblems(await page.evaluate(shownFeats), levels[1].id, 'after ArrowLeft'))
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    const locked = await focused()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(700)
    const phaseAfterLocked = await page.evaluate(() => window.__SC_TEST__.phase())
    await page.keyboard.press('ArrowLeft')
    await page.evaluate(() => {
      window.__sawLaunch = false
      const root = document.querySelector('.level-select')
      new MutationObserver(() => {
        if (root?.classList.contains('is-launching')) window.__sawLaunch = true
      }).observe(root, { attributes: true, attributeFilter: ['class'] })
    })
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 15000 }).catch(() => {})
    const after = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), level: window.__SC_TEST__.stats().currentLevel, sawLaunch: window.__sawLaunch }))
    keyboard = { left, locked, phaseAfterLocked, ...after }
    if (left !== levels[1].id) problems.push(`ArrowLeft focused ${left}, expected ${levels[1].id}`)
    if (locked !== levels[3].id) problems.push(`ArrowRight x2 focused ${locked}, expected ${levels[3].id}`)
    if (phaseAfterLocked !== 'levelSelect') problems.push(`Enter on a locked card left level select (${phaseAfterLocked})`)
    if (!after.sawLaunch) problems.push('no launch transition before the run started')
    if (after.phase !== 'playing' || after.level !== target) problems.push(`Enter started ${after.level} (${after.phase}), expected ${target}`)
  }
  return { id: 'levelSelect', ok: problems.length === 0, problems, levelSelect: { ...layout, keyboard, wall: wall.figures } }
}

/** The worlds the board wall is built to hold on one 1280x720 screen (#1191). */
const WALL_WORLDS = 10

/** #1191: reopened with stand-in worlds up to `WALL_WORLDS`, every card fits 1280x720, none overlaps and ArrowRight reaches each one. */
async function wallCheck(page, levels) {
  const problems = []
  const extra = Math.max(0, WALL_WORLDS - levels.length)
  const reopen = async (n) => {
    await page.evaluate((n) => {
      window.__SC_TEST__.setExtraWorlds(n)
      window.__SC_TEST__.setPhase('title')
    }, n)
    await page.waitForFunction(() => !document.querySelector('.level-select'), null, { timeout: 10000 }).catch(() => {})
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    await waitVisible(page, '.level-select-back')
    await page.waitForTimeout(800) // fade-in
  }
  await reopen(extra)
  const figures = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.level-card')]
    const rects = cards.map((c) => c.getBoundingClientRect())
    const name = (i) => cards[i].dataset.level ?? (cards[i].classList.contains('level-card-daily') ? 'daily' : cards[i].dataset.tour ? 'grandTour' : 'bossRush')
    const overlaps = []
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b, k) => {
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps.push(`${name(i)}/${name(i + 1 + k)}`)
      }),
    )
    const off = rects.flatMap((r, i) => (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight ? [name(i)] : []))
    return { cards: cards.length, overlaps, off }
  })
  await page.screenshot({ path: path.join(OUT, 'levelSelect-wall.png'), timeout: SHOT_TIMEOUT })
  const expectCards = levels.length + extra + 3
  if (figures.cards !== expectCards) problems.push(`wall: ${figures.cards} cards for ${levels.length + extra} worlds + Daily + Boss Rush + Grand Tour`)
  if (figures.off.length) problems.push(`wall: cards off a 1280x720 screen at ${WALL_WORLDS} worlds: ${figures.off.join(',')}`)
  if (figures.overlaps.length) problems.push(`wall: cards overlap at ${WALL_WORLDS} worlds: ${figures.overlaps.join(' ')}`)
  await page.locator('.level-card').first().focus()
  const reached = new Set()
  for (let i = 0; i < expectCards; i++) {
    reached.add(await page.evaluate(() => document.activeElement?.dataset?.level ?? document.activeElement?.className ?? null))
    await page.keyboard.press('ArrowRight')
  }
  figures.reached = reached.size
  if (reached.size !== expectCards) problems.push(`wall: ArrowRight from the first card reached ${reached.size} of ${expectCards} cards`)
  await reopen(0)
  return { problems, figures }
}

/**
 * The level select's medal tickets on screen (#978): each shown one's level, feat count, whether it stays in the viewport,
 * and the cards and switches it covers (#1057: none; the desktop's one ticket sits over the grid, a phone's in its card).
 */
function shownFeats() {
  return [...document.querySelectorAll('.level-feats')]
    .filter((t) => t.getBoundingClientRect().height > 0 && getComputedStyle(t).visibility !== 'hidden')
    .map((t) => {
      const r = t.getBoundingClientRect()
      const own = t.closest('.level-card')
      const covers = [...document.querySelectorAll('.level-card, .level-night, .level-select-back')].filter((c) => {
        if (c === own) return false
        const q = c.getBoundingClientRect()
        return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top
      })
      return {
        level: t.dataset.level ?? own?.dataset.level ?? null,
        feats: [...t.querySelectorAll('.level-feat-line')].filter((l) => l.textContent.trim()).length,
        inView: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        covers: covers.map((c) => c.dataset.level ?? c.dataset.night ?? c.className),
      }
    })
}

/** One ticket out, the focused card's, with its three feats on screen, covering no card or control. */
function featsProblems(shown, level, when) {
  if (shown.length !== 1 || shown[0].level !== level) return [`medal tickets ${when} ${JSON.stringify(shown)}, expected only ${level}'s`]
  const [t] = shown
  return t.feats === 4 && t.inView && t.covers.length === 0
    ? []
    : [`${level}'s medal ticket ${when} ${JSON.stringify(t)}, expected 4 feats on screen covering nothing`]
}

/** Click the level select's Daily card (#184) and return the run it started and its spawnDigest(). */
async function startDailyFromCard(page, savedScores) {
  await page.evaluate((s) => {
    window.__SC_TEST__.setSavedScores(s)
    window.__SC_TEST__.setPhase('levelSelect')
  }, savedScores)
  if (!(await waitVisible(page, '.level-card-daily'))) return { run: null, digest: null }
  const ticket = await page.locator('.level-card-daily').textContent()
  await page.locator('.level-card-daily').click({ timeout: 30000 })
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const run = await page.evaluate(() => {
    const s = window.__SC_TEST__
    return { ...s.daily(), phase: s.phase(), runSeed: s.stats().runSeed, currentLevel: s.stats().currentLevel }
  })
  return { run, ticket, digest: await nextSpawnDigest(page, null) }
}

/**
 * Kill up to three of the nearest enemies, again every half second until the run has a score (at most `timeoutMs`), so a
 * run ended next is a New best. The daily's level opens with nothing in reach on a slow runner sometimes; a 0 score is
 * no record and sends nothing (the 2026-11-26 nightly's `record null, 0 submission(s)`, #1074). Returns the score.
 */
async function scoreSomething(page, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs
  for (;;) {
    const score = await page.evaluate(() => {
      const s = window.__SC_TEST__
      if (s.stats().score <= 0) s.killNearest(3)
      return s.stats().score
    })
    if (score > 0 || Date.now() > until) return score
    await page.waitForTimeout(500)
  }
}

/**
 * Daily Run (#184): the card starts today's level on today's seed in daily mode, two loads spawn the same,
 * the results say Daily Run / New best with no Next Level, Replay keeps the seed, and campaign saves stay as they were.
 */
async function dailyCheck(newPage) {
  const problems = []
  const campaign = { level1: { level: 'level1', score: 1000, maxScore: 0, stars: 3, timestamp: 0 } }
  const first = await newPage()
  // #1042: the run starts by fetching the day's World best ghost from the (stubbed) board, which then rides with it.
  const online = await stubOnlineBoard(first.page, { ghost: ghostAimingAt(GHOST_AT) })
  await first.page.evaluate((endpoint) => window.__SC_TEST__.onlineBoard(endpoint), ONLINE_ENDPOINT)
  const a = await startDailyFromCard(first.page, campaign)
  const { run } = a
  if (!run) problems.push('no Daily card on the level select')
  else {
    if (run.phase !== 'playing') problems.push(`the Daily card left the game in "${run.phase}"`)
    if (run.runMode?.mode !== 'daily' || run.runMode.dateKey !== run.dateKey) problems.push(`run mode ${JSON.stringify(run.runMode)}, expected daily ${run.dateKey}`)
    if (run.runSeed !== run.seed) problems.push(`daily run seed ${run.runSeed}, expected dailySeed(${run.dateKey}) = ${run.seed}`)
    if (run.currentLevel !== run.level) problems.push(`daily started ${run.currentLevel}, expected ${run.level}`)
  }
  // #2417: from 2027 the ticket and the results say the day's house rule, and the run is under it.
  const rule = run?.runMode?.rule?.line
  if (run && !!rule !== run.dateKey >= '2027-01-01') problems.push(`the daily of ${run.dateKey} runs under ${JSON.stringify(rule)}`)
  if (rule && !a.ticket?.includes(rule)) problems.push(`the Daily ticket says ${JSON.stringify(a.ticket)}, not the house rule "${rule}"`)
  if (!a.digest) problems.push('spawnDigest() never reported the daily spawns')
  await first.page.waitForFunction(() => document.querySelector('.ghost-crosshair')?.hidden === false, null, { timeout: 8000, polling: 50 }).catch(() => {})
  const worldGhost = await readGhost(first.page)
  await first.page.screenshot({ path: path.join(OUT, 'daily-ghost.png'), timeout: SHOT_TIMEOUT })
  problems.push(...ghostSeenProblems(worldGhost, "the day's World best ghost"))
  if (online.ghostGets.length !== 1 || online.ghostGets[0] !== run?.dateKey)
    problems.push(`daily ghost: fetched for ${JSON.stringify(online.ghostGets)}, expected once for ${run?.dateKey}`)

  // Score something so the day's first result is a new best, then end the run: it goes on the (stubbed) day's World board (#854).
  await first.page.evaluate(() => window.__SC_TEST__.setLeaderboards({}, 'DAY'))
  const firstScore = await scoreSomething(first.page)
  if (!(firstScore > 0)) problems.push(`the daily's first run scored nothing in 20 s (killNearest found no enemy), so its results can't be a New best`)
  await waitFrames(first.page, 2, { maxMs: 20000 })
  await first.page.evaluate(() => window.__SC_TEST__.endLevel())
  const resultsShown = await first.page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await first.page.waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'today', null, { timeout: 8000, polling: 50 }).catch(() => {})
  await first.page.waitForTimeout(1000)
  await first.page.screenshot({ path: path.join(OUT, 'daily-results.png'), timeout: SHOT_TIMEOUT })
  const world = await readBoard(first.page)
  await first.page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const results = await first.page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const s = window.__SC_TEST__
    return {
      mode: el?.dataset.mode ?? null,
      badge: el?.querySelector('.results-badge')?.textContent ?? null,
      message: el?.querySelector('.results-message')?.textContent ?? null,
      record: el?.querySelector('.results-record')?.textContent ?? null,
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      entry: !!el?.querySelector('.results-initials-ok, .results-board[data-editing]'),
      boards: s.leaderboards().boards,
      score: s.stats().score,
      daily: s.daily(),
      savedScores: JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state?.savedScores ?? null,
    }
  })
  const savedDay = run ? results.daily.savedDaily[run.dateKey] : undefined
  if (!resultsShown) problems.push(`daily results screen never finished its reveal (${await revealStall(first.page)})`)
  if (results.mode !== 'daily' || !results.badge) problems.push(`daily results lack the Daily badge (mode ${results.mode})`)
  if (rule && !results.message?.includes(rule)) problems.push(`daily results say "${results.message}", not the house rule "${rule}"`)
  if (results.score > 0 && results.record !== 'New best') problems.push(`first daily result shows "${results.record}", expected New best`)
  if (results.buttons.includes('Next Level')) problems.push('daily results offer Next Level')
  // #317: a daily never enters the campaign leaderboard and opens no initials entry; #854: its new best goes up once
  // under the last initials, and the board shown is the day's World board.
  if (results.entry) problems.push('daily results open an initials entry')
  const [sent, ...extraPosts] = online.posts
  if (!sent || extraPosts.length || online.gets.length) problems.push(`daily World board: ${online.posts.length} submission(s) and ${online.gets.length} fetch(es), expected 1 submission`)
  else if (sent.daily !== run?.dateKey || sent.level !== run?.level || sent.initials !== 'DAY' || sent.score !== Math.round(results.score))
    problems.push(`daily World board: submitted ${JSON.stringify(sent)}, expected ${run?.level} DAY ${Math.round(results.score)} daily ${run?.dateKey}`)
  else if (typeof sent.ghost !== 'string' || !/^1;\d+;[A-Za-z0-9+/]{4,}$/.test(sent.ghost)) problems.push(`daily World board: submitted no ghost with the run (${String(sent.ghost).slice(0, 40)})`)
  if (world.source !== 'today' || world.rows !== 10 || world.rank !== '1' || world.label !== "The world's top 10 today")
    problems.push(`daily World board not shown from the stub: ${JSON.stringify(world)}`)
  if (Object.keys(results.boards).length) problems.push(`a daily run entered the campaign leaderboards: ${JSON.stringify(results.boards)}`)
  if (!savedDay || savedDay.score !== Math.round(results.score)) problems.push(`today's daily best ${JSON.stringify(savedDay)}, expected score ${Math.round(results.score)}`)
  if (results.daily.streak.count !== 1 || results.daily.streak.lastKey !== run?.dateKey) problems.push(`daily streak ${JSON.stringify(results.daily.streak)}, expected 1 day`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(campaign)) problems.push(`a daily run changed the campaign saves: ${JSON.stringify(results.savedScores)}`)
  // #272: the daily's share image carries the Daily badge and date (daily-card.png, daily-card-story.png).
  if (run) problems.push(...(await scoreCardProblems(first.page, 'daily', `shootercoaster-${run.level}-${Math.round(results.score)}.png`)).problems)

  // Replay replays the same seed in daily mode.
  await first.page.locator('.results-actions button', { hasText: 'Replay' }).click({ timeout: 10000 }).catch((e) => problems.push(`click Replay: ${e.message}`))
  await first.page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const replay = await first.page.evaluate(() => ({ runSeed: window.__SC_TEST__.stats().runSeed, mode: window.__SC_TEST__.daily().runMode.mode }))
  if (run && (replay.runSeed !== run.seed || replay.mode !== 'daily')) problems.push(`Replay ran seed ${replay.runSeed} (${replay.mode}), expected the daily seed ${run.seed}`)
  const errors = [...first.errors, ...(await first.page.evaluate(() => window.__SC_TEST__.errors))]
  await first.ctx.close()

  // A second load on the same date spawns the same enemies; with the board's API down its new best keeps the local record alone.
  const second = await newPage()
  const down = await stubOnlineBoard(second.page, { down: true })
  await second.page.evaluate((endpoint) => window.__SC_TEST__.onlineBoard(endpoint), ONLINE_ENDPOINT)
  const b = await startDailyFromCard(second.page, {})
  // No ghost from a board that's down, and nothing errors.
  const noGhost = await readGhost(second.page)
  if (noGhost.shown || down.ghostGets.length !== 1) problems.push(`daily ghost with the board's API down: ${down.ghostGets.length} fetch(es), ring ${noGhost.shown ? 'shown' : 'hidden'}; expected 1, hidden`)
  const secondScore = await scoreSomething(second.page)
  if (!(secondScore > 0)) problems.push(`the daily's second load scored nothing in 20 s (killNearest found no enemy), so its results can't be a New best`)
  await waitFrames(second.page, 2, { maxMs: 20000 })
  await second.page.evaluate(() => window.__SC_TEST__.endLevel())
  await second.page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .catch(() => {})
  await second.page.waitForTimeout(1000)
  const offline = await second.page.evaluate(() => ({
    board: !!document.querySelector('.results-board'),
    record: document.querySelector('.results-record')?.textContent ?? null,
    saved: Object.keys(window.__SC_TEST__.daily().savedDaily).length,
  }))
  await second.page.screenshot({ path: path.join(OUT, 'daily-results-offline.png'), timeout: SHOT_TIMEOUT })
  errors.push(...second.errors, ...(await second.page.evaluate(() => window.__SC_TEST__.errors)))
  await second.ctx.close()
  if (down.posts.length !== 1 || offline.board || offline.record !== 'New best' || offline.saved !== 1)
    problems.push(`daily with the board's API down (503): ${down.posts.length} submission(s), ${JSON.stringify(offline)}; expected 1, no board, New best, the local record saved`)
  if (b.run?.runSeed !== run?.seed) problems.push(`second load ran seed ${b.run?.runSeed}, expected ${run?.seed}`)
  if (b.digest !== a.digest) problems.push(`two loads of today's daily spawned differently (${a.digest} vs ${b.digest})`)
  if (errors.length) problems.push(`${errors.length} error(s)`)

  return {
    id: 'daily',
    ok: problems.length === 0,
    problems,
    errors,
    daily: { dateKey: run?.dateKey, level: run?.level, seed: run?.seed, digest: a.digest, digestAgain: b.digest, record: results.record, replaySeed: replay.runSeed, world, offline, worldGhost },
  }
}

/**
 * The run that opens the modes (#2356): with two stars on every ride but one, the Boss Rush ticket names that ride; two stars
 * there open both modes at once (the fullest results), a line for each at desktop and phone size (`modeOpens-*.png`), and the
 * Boss Rush's plate starts it. `bossRushCheck` has a star everywhere open the rush alone.
 */
async function modeOpensCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  const first = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const [first, ...rest] = s.levels()
    s.setSavedScores(Object.fromEntries(rest.map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 2, timestamp: 0 }])))
    s.setPhase('levelSelect')
    return { id: first.id, name: first.name }
  })
  await waitVisible(page, '.level-card-rush')
  const hint = await page.locator('.level-card-rush .level-card-locked-hint').textContent({ timeout: 10000 }).catch(() => null)
  if (hint !== `Opens with a star on ${first.name}`) problems.push(`the locked Boss Rush ticket reads "${hint}", expected it to name ${first.name}`)
  await page.screenshot({ path: path.join(OUT, 'modeOpens-tickets.png'), timeout: SHOT_TIMEOUT })
  await page.locator(`.level-card[data-level="${first.id}"]`).click({ timeout: 30000 }).catch((e) => problems.push(`click ${first.id}: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  await page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  await page.evaluate(() => {
    window.__SC_TEST__.setScore(12000)
    window.__SC_TEST__.endLevel()
  })
  await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 })
    .catch(() => problems.push('the results never finished their reveal'))
  await page.keyboard.press('Enter') // signs the board entry
  const desktop = page.viewportSize()
  for (const [name, size] of [['desktop', desktop], ['phone', { width: 390, height: 844 }], ['phone-landscape', { width: 844, height: 390 }]]) {
    await page.setViewportSize(size)
    await page.waitForTimeout(1000)
    await page.locator('.results-opened').first().scrollIntoViewIfNeeded({ timeout: 10000 }).catch(() => {})
    problems.push(...(await resultsActionsProblems(page, `${name} ${size.width}x${size.height}`)))
    await page.screenshot({ path: path.join(OUT, `modeOpens-${name}.png`), timeout: SHOT_TIMEOUT })
  }
  await page.setViewportSize(desktop)
  const opened = await page.evaluate(() => [...document.querySelectorAll('.results-opened')].map((el) => el.dataset.opened))
  if (opened.join() !== 'bossRush,grandTour') problems.push(`the results say ${JSON.stringify(opened)} opened, expected the Boss Rush and the Grand Tour`)
  await page.locator('[data-opened="bossRush"] button').click({ timeout: 30000 }).catch((e) => problems.push(`click the opened Boss Rush: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const mode = await page.evaluate(() => window.__SC_TEST__.daily().runMode)
  if (mode?.mode !== 'bossRush' || mode.stage !== 0) problems.push(`the results' plate started ${JSON.stringify(mode)}, expected Boss Rush stage 0`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'bossRush-opens', ok: problems.length === 0, problems, errors, modeOpens: { hint, opened } }
}

/**
 * Boss Rush (#1011): with a star on every level its ticket opens and the Grand Tour's stays shut (#2356); the first stage starts near its boss with no waves, beating
 * the boss moves on to the next level's stage with the death-effect pool kept (#2395), the timer running out there ends the rush on its results (`bossrush-results.png`),
 * and nothing reaches the campaign saves or boards.
 */
async function bossRushCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  // Each world chunk's first request, in order (#1204): stage 2's must go out while stage 1 plays, not after its boss falls.
  const worldRequests = []
  page.on('request', (req) => {
    const biome = /\/world-(\w+)-[^/]*\.js$/.exec(req.url())?.[1]
    if (biome && !worldRequests.some((w) => w.biome === biome)) worldRequests.push({ biome, at: Date.now() })
  })
  const stars = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const saved = Object.fromEntries(s.levels().map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 1, timestamp: 0 }]))
    s.setSavedScores(saved)
    s.setPhase('levelSelect')
    return saved
  })
  if (!(await waitVisible(page, '.level-card-rush[data-rush="open"]'))) problems.push('no open Boss Rush ticket with a star on every level')
  if (!(await page.locator('.level-card-tour[data-tour="locked"]').count())) problems.push('a star on every level opened the Grand Tour too')
  await page.locator('.level-card-rush').click({ timeout: 30000 }).catch((e) => problems.push(`click Boss Rush: ${e.message}`))
  const run = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    const stats = s.stats()
    return { phase: s.phase(), mode: s.daily().runMode, level: stats.currentLevel, enemies: s.enemyScreenPoints(50).length, strip: document.querySelector('[data-rush-stage]')?.textContent ?? null }
  })
  const ready = () => page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  await ready()
  const first = await run()
  if (first.mode?.mode !== 'bossRush' || first.mode.stage !== 0) problems.push(`the ticket started ${JSON.stringify(first.mode)}, expected Boss Rush stage 0`)
  const disposedBefore = await page.evaluate(() => window.__SC_TEST__.deaths().disposed)
  if (first.enemies !== 0) problems.push(`a rush stage shows ${first.enemies} wave enemies, expected the boss alone`)
  await page.evaluate(() => window.__SC_TEST__.summonBoss())
  const fell = await pollUntil(page, async () => {
    await page.evaluate(() => window.__SC_TEST__.bossHit(20))
    return (await page.evaluate(() => window.__SC_TEST__.bossEvents.defeated)) > 0
  }, { ms: 60000, frames: 2, pollMs: 300 })
  if (!fell) problems.push(`stage 1 (${first.level}): the boss never fell`)
  const fellAt = Date.now()
  const moved = await pollUntil(page, async () => (await run()).mode?.stage === 1, { ms: 60000, frames: 2, pollMs: 300 })
  const movedAt = Date.now()
  await ready()
  const switchMs = Date.now() - movedAt
  const preloaded = worldRequests.length > 1 && worldRequests[1].at < fellAt
  if (!preloaded) problems.push(`stage 2's world chunk was not requested while stage 1 played: ${JSON.stringify(worldRequests.map((w) => w.biome))}`)
  await waitFrames(page, 3, { maxMs: 20000 })
  const second = await run()
  if (!moved || second.level === first.level) problems.push(`beating the boss did not move on to stage 2: ${JSON.stringify(second)}`)
  const deaths = await page.evaluate(() => window.__SC_TEST__.deaths())
  if (!deaths.mounted || deaths.disposed !== disposedBefore) problems.push(`the move to stage 2's world disposed ${deaths.disposed - disposedBefore} death-effect meshes still in the scene (pool mounted: ${deaths.mounted})`)
  if (!(second.mode?.seconds > 0)) problems.push(`stage 2 carries no time from stage 1: ${JSON.stringify(second.mode)}`)
  if (!second.strip?.startsWith('Boss 2 of')) problems.push(`the HUD's stage strip reads "${second.strip}", expected "Boss 2 of …"`)
  // The timer runs out on stage 2: the rush ends there.
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1 })
  const ended = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.mode === 'bossRush', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await page.evaluate(() => { window.__SC_TEST__.timerStep = null })
  await page.waitForTimeout(800)
  await page.screenshot({ path: path.join(OUT, 'bossrush-results.png'), timeout: SHOT_TIMEOUT })
  const results = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const saved = JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state ?? {}
    return {
      bosses: el?.querySelector('[data-stat="bosses"]')?.textContent ?? null,
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      savedScores: saved.savedScores ?? null,
      boards: window.__SC_TEST__.leaderboards().boards,
      best: saved.bossRushBest ?? null,
    }
  })
  if (!ended) problems.push('the rush never reached its results when the timer ran out on stage 2')
  else if (!results.bosses?.startsWith('1 of')) problems.push(`rush results read "${results.bosses}", expected 1 boss beaten`)
  if (ended && !results.buttons.includes('Replay')) problems.push(`rush results offer ${JSON.stringify(results.buttons)}, no Replay`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(stars)) problems.push('a Boss Rush changed the campaign saves')
  if (Object.keys(results.boards).length) problems.push(`a Boss Rush entered the leaderboards: ${JSON.stringify(results.boards)}`)
  if (results.best !== null) problems.push(`a lost rush saved a best time (${results.best})`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'bossRush', ok: problems.length === 0, problems, errors, bossRush: { stages: [first.level, second.level], seconds: second.mode?.seconds ?? null, switchMs } }
}

/**
 * Grand Tour (#1299): with 2 stars on every level its ticket opens; the first world rides with its waves and no boss to the
 * timer's end, then the next world takes the score on (its chunk requested while the first played); the hook jumps to the
 * last world (`grandTour-stage.png`: its HUD stage and the carried score), whose boss's defeat ends the tour on its results
 * (`grandTour-results.png`) with the score saved as the best, and nothing reaches the campaign saves or boards.
 */
async function grandTourCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  const worldRequests = []
  page.on('request', (req) => {
    const biome = /\/world-(\w+)-[^/]*\.js$/.exec(req.url())?.[1]
    if (biome && !worldRequests.some((w) => w.biome === biome)) worldRequests.push({ biome, at: Date.now() })
  })
  const stars = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const saved = Object.fromEntries(s.levels().map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 2, timestamp: 0 }]))
    s.setSavedScores(saved)
    s.setPhase('levelSelect')
    return saved
  })
  const worlds = Object.keys(stars).length
  if (!(await waitVisible(page, '.level-card-tour[data-tour="open"]'))) problems.push('no open Grand Tour ticket with 2 stars on every level')
  await page.locator('.level-card-tour').click({ timeout: 30000 }).catch((e) => problems.push(`click Grand Tour: ${e.message}`))
  const run = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    const stats = s.stats()
    return { phase: s.phase(), mode: s.daily().runMode, level: stats.currentLevel, score: stats.score, bossSpawns: s.bossEvents.spawn, strip: document.querySelector('[data-tour-stage]')?.textContent ?? null }
  })
  const ready = () => page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  const playing = () => page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 120000 }).catch(() => {})
  await playing()
  await ready()
  const first = await run()
  if (first.mode?.mode !== 'grandTour' || first.mode.stage !== 0) problems.push(`the ticket started ${JSON.stringify(first.mode)}, expected Grand Tour stage 0`)
  // Waves on: the model player scores on the first world before its timer is run out.
  await page.evaluate(() => window.__SC_TEST__.autoFire(true))
  const scored = await pollUntil(page, async () => (await run()).score > 0, { ms: 60000, frames: 2, pollMs: 300 })
  if (!scored) problems.push('the first world scored nothing in a minute of play: no waves?')
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1 })
  let endOfFirst = null
  const moved = await pollUntil(page, async () => {
    const r = await run()
    if (r.mode?.stage === 0) endOfFirst = r
    return r.mode?.stage === 1
  }, { ms: 90000, frames: 2, pollMs: 100 })
  const movedAt = Date.now()
  await page.evaluate(() => {
    window.__SC_TEST__.timerStep = null
    window.__SC_TEST__.autoFire(false)
  })
  await ready()
  const switchMs = Date.now() - movedAt
  await waitFrames(page, 3, { maxMs: 20000 })
  const second = await run()
  if (!moved || second.level === first.level) problems.push(`the first world's end did not move on to the second: ${JSON.stringify(second)}`)
  if (endOfFirst?.bossSpawns) problems.push(`the first world brought its boss out (${endOfFirst.bossSpawns} spawns), expected none before the last world`)
  if (!(second.mode?.score > 0) || second.score < second.mode.score) problems.push(`the second world did not carry the score on: ${JSON.stringify(second)}`)
  const preloaded = worldRequests.length > 1 && worldRequests[1].at < movedAt
  if (!preloaded) problems.push(`the second world's chunk was not requested while the first played: ${JSON.stringify(worldRequests.map((w) => w.biome))}`)
  // A whole tour is ~15 minutes: the hook jumps to the last world with the score so far.
  const carried = second.score
  await page.evaluate(([stage, score]) => window.__SC_TEST__.startTourStage(stage, score), [worlds - 1, carried])
  await playing()
  await ready()
  await waitFrames(page, 3, { maxMs: 20000 })
  const last = await run()
  if (last.mode?.stage !== worlds - 1 || last.score !== carried) problems.push(`the last world started as ${JSON.stringify(last)}, expected stage ${worlds - 1} carrying ${carried}`)
  if (!last.strip?.startsWith(`World ${worlds} of ${worlds}`)) problems.push(`the HUD's stage strip reads "${last.strip}", expected "World ${worlds} of ${worlds}, …"`)
  await page.screenshot({ path: path.join(OUT, 'grandTour-stage.png'), timeout: SHOT_TIMEOUT })
  // The pause card shows the stage line, not stars: the carried score is the tour's, not this world's.
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  if (!(await waitVisible(page, '.pause-card', 30000))) problems.push('the pause card never showed on the last world')
  else {
    const card = await page.evaluate(() => ({
      stage: document.querySelector('.pause-card .pause-stage')?.textContent ?? null,
      stars: document.querySelector('.pause-card .fair-stars') !== null,
    }))
    if (card.stars || !card.stage?.startsWith(`World ${worlds} of ${worlds}`)) problems.push(`the pause card reads ${JSON.stringify(card)}, expected the stage line and no stars`)
    await page.screenshot({ path: path.join(OUT, 'grandTour-pause.png'), timeout: SHOT_TIMEOUT })
  }
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  await playing()
  await page.evaluate(() => window.__SC_TEST__.summonBoss())
  const fell = await pollUntil(page, async () => {
    await page.evaluate(() => window.__SC_TEST__.bossHit(20))
    return (await page.evaluate(() => window.__SC_TEST__.bossEvents.defeated)) > 0
  }, { ms: 60000, frames: 2, pollMs: 300 })
  if (!fell) problems.push(`the last world's (${last.level}) boss never fell`)
  const ended = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.mode === 'grandTour', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await page.waitForTimeout(800)
  await page.screenshot({ path: path.join(OUT, 'grandTour-results.png'), timeout: SHOT_TIMEOUT })
  const results = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const saved = JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state ?? {}
    return {
      score: Number(el?.querySelector('[data-score]')?.dataset.score ?? NaN),
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      savedScores: saved.savedScores ?? null,
      boards: window.__SC_TEST__.leaderboards().boards,
      best: saved.grandTourBest ?? null,
    }
  })
  if (!ended) problems.push('the tour never reached its results when the last boss fell')
  else if (!(results.score >= carried)) problems.push(`tour results show ${results.score}, expected at least the carried ${carried}`)
  if (ended && !results.buttons.includes('Replay')) problems.push(`tour results offer ${JSON.stringify(results.buttons)}, no Replay`)
  if (ended && results.best?.score !== results.score) problems.push(`the tour's score was not saved as the best: ${JSON.stringify(results.best)}`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(stars)) problems.push('a Grand Tour changed the campaign saves')
  if (Object.keys(results.boards).length) problems.push(`a Grand Tour entered the leaderboards: ${JSON.stringify(results.boards)}`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'grandTour', ok: problems.length === 0, problems, errors, grandTour: { stages: [first.level, second.level, last.level], carried, score: results.score, switchMs } }
}

/** The settings card (#35): inside the viewport, no sideways scroll, every control there and ≥ 44 px tall. */
async function settingsLayout(page, label, { fromTitle = false } = {}) {
  const r = await page.evaluate(() => {
    const card = document.querySelector('.settings-card')
    const root = document.querySelector('.settings-screen')
    const b = card?.getBoundingClientRect()
    const targets = [...document.querySelectorAll('.settings-card button, .settings-card .settings-row')]
    return {
      rect: b ? { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null,
      vw: window.innerWidth,
      vh: window.innerHeight,
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      quality: [...document.querySelectorAll('[aria-labelledby="settings-quality-label"] [role="radio"]')].map((el) => el.textContent),
      aimAssist: [...document.querySelectorAll('[aria-labelledby="settings-aim-label"] [role="radio"]')].map((el) => el.textContent),
      sliders: document.querySelectorAll('.settings-card input[type="range"]').length,
      switches: document.querySelectorAll('.settings-card input[role="switch"]').length,
      // The Vibration toggle (#995) shows only on a touch-first device that can vibrate (the phone run).
      vibration: typeof navigator.vibrate === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches,
      smallTargets: targets.filter((el) => el.getBoundingClientRect().height < 44).length,
    }
  })
  const problems = []
  if (!r.rect) problems.push('no settings card')
  else if (r.rect.left < 0 || r.rect.top < 0 || r.rect.right > r.vw || r.rect.bottom > r.vh)
    problems.push(`the settings card (${r.rect.left},${r.rect.top})-(${r.rect.right},${r.rect.bottom}) leaves the ${r.vw}x${r.vh} viewport`)
  if (r.hScroll) problems.push('settings scroll sideways')
  if (r.quality.length !== 4) problems.push(`${r.quality.length} quality options (${r.quality.join('/')}), expected Auto / Low / Med / High`)
  if (r.aimAssist.join('/') !== 'Off/Normal/Strong') problems.push(`aim assist options ${r.aimAssist.join('/') || 'missing'}, expected Off / Normal / Strong (#1286)`)
  if (r.sliders !== 2) problems.push(`${r.sliders} volume sliders, expected music + effects`)
  const switches = 5 + (r.vibration ? 1 : 0) + (fromTitle ? 1 : 0)
  if (r.switches !== switches)
    problems.push(`${r.switches} switches, expected show FPS + ghost + large crosshair + reduced camera motion + reduced motion${r.vibration ? ' + vibration' : ''}${fromTitle ? ' + internal device' : ''}`)
  if (r.smallTargets) problems.push(`${r.smallTargets} settings control(s) under the 44 px touch target`)
  return { ...r, problems: problems.map((p) => `${label}: ${p}`) }
}

const savedPauseKey = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('shootercoaster-bindings') ?? 'null')?.keys.pause ?? 'Escape')

/** Rebind pause to `key` in the open Settings' Controls (#998); null clicks Reset. */
async function rebindPause(page, key) {
  if (key === null) await page.getByRole('button', { name: 'Reset', exact: true }).click({ timeout: 30000 })
  else {
    await page.getByRole('button', { name: /^Pause key:/ }).click({ timeout: 30000 })
    await page.keyboard.press(key)
  }
}

/**
 * Settings' Controls (#998): Esc in the key prompt backs out of the prompt, not Settings; a pressed key binds and
 * saves; Reset clears it; at 390 px wide (no touch, so the list shows) the card keeps to the width
 * (settings-controls.png, settings-phone.png).
 */
async function controlsProblems(page) {
  const problems = []
  await page.getByRole('button', { name: /^Pause key:/ }).click({ timeout: 30000 })
  await page.screenshot({ path: path.join(OUT, 'settings-controls.png'), timeout: SHOT_TIMEOUT })
  await page.keyboard.press('Escape')
  await waitFrames(page, 2, { maxMs: 5000 })
  if (!(await page.locator('.settings-card').isVisible())) return ['Esc in the Controls key prompt closed Settings']
  await rebindPause(page, 'p')
  if ((await savedPauseKey(page)) !== 'p') problems.push(`pause bound to P saved as "${await savedPauseKey(page)}"`)
  await rebindPause(page, null)
  if ((await savedPauseKey(page)) !== 'Escape') problems.push('Reset left pause off Esc')
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await waitFrames(page, 2, { minMs: 300, maxMs: 5000 })
  const phone = await page.evaluate(() => {
    const root = document.querySelector('.settings-screen')
    const card = document.querySelector('.settings-card')?.getBoundingClientRect()
    return { controls: !!document.querySelector('.settings-binds'), hScroll: root ? root.scrollWidth > root.clientWidth : true, right: card?.right ?? 0 }
  })
  await page.screenshot({ path: path.join(OUT, 'settings-phone.png'), timeout: SHOT_TIMEOUT })
  if (!phone.controls) problems.push('no Controls list in Settings on a desktop browser')
  if (phone.hScroll || phone.right > 390) problems.push('Settings with Controls scroll sideways at 390 px')
  await page.setViewportSize(viewport)
  return problems
}

/** The most a Reduced camera motion ride may tilt the horizon (degrees): float error, not a lean. */
const STEADY_ROLL_MAX = 0.5
/** The seat tilt (degrees) a scanned point needs to count as banked. */
const STEADY_BANK_MIN = 5

/**
 * Reduced camera motion on (#1823): ride level 1, jump through `SPEED_SCAN`'s points and require a level horizon
 * (`cameraPose().roll`) and no FOV kick at every one, then shoot the most banked (`settings-steady-ride.png`).
 */
async function steadyRideCheck(page) {
  if (!(await startLevelReady(page, 'level1'))) return { problems: [NOT_LOADED('level1')], result: null }
  await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })
  const problems = []
  const read = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
    return page.evaluate(() => {
      const s = window.__SC_TEST__
      return { roll: s.cameraPose()?.roll ?? NaN, tilt: s.cameraWeight.seatTilt, fovKick: s.cameraWeight.fovKick }
    })
  }
  try {
    let best = null
    let worstRoll = 0
    for (const t of SPEED_SCAN) {
      const r = await read(t)
      if (!(Math.abs(r.roll) <= STEADY_ROLL_MAX)) problems.push(`horizon tilted ${r.roll.toFixed(2)}° at ${t} with Reduced camera motion on (seat ${r.tilt.toFixed(1)}°)`)
      if (r.fovKick > 0.01) problems.push(`FOV kick ${r.fovKick.toFixed(2)}° at ${t} with Reduced camera motion on`)
      worstRoll = Math.max(worstRoll, Math.abs(r.roll))
      if (!best || r.tilt > best.tilt) best = { t, ...r }
    }
    if (best.tilt < STEADY_BANK_MIN) problems.push(`no banked stretch in level 1's scan (most ${best.tilt.toFixed(1)}°)`)
    const shot = await read(best.t)
    await page.screenshot({ path: path.join(OUT, 'settings-steady-ride.png'), timeout: SHOT_TIMEOUT })
    return { problems, result: { at: best.t, seatTilt: shot.tilt, roll: shot.roll, worstRoll } }
  } finally {
    await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = false })
  }
}

/**
 * Settings from the title (settings.png): the card's layout, Esc back to the title, and the quality +
 * music volume picked there still set after a reload; the internal-device toggle (#446), last in the card,
 * shows the title's "not tracked" marker after that reload. The Comfort group (settings-comfort.png): Aim assist
 * Strong and Large crosshair (#1286) survive the reload too, and the title's reticle comes back bigger. Reduced camera
 * motion (#1823) starts off, survives the reload on, and rides level 1 with a level horizon (`steadyRideCheck`).
 */
async function settingsCheck(page) {
  const problems = []
  if (!(await waitVisible(page, '.settings-button'))) return { id: 'settings', problems: ['no settings button on the title'] }
  await page.locator('.settings-button').click({ timeout: 30000 })
  if (!(await waitVisible(page, '.settings-card', 30000))) return { id: 'settings', problems: ['the settings card never showed'] }
  await waitFrames(page, 1, { minMs: 400, maxMs: 8000 })
  const layout = await settingsLayout(page, 'desktop 1280x720', { fromTitle: true })
  problems.push(...layout.problems)
  await page.screenshot({ path: path.join(OUT, 'settings.png'), timeout: SHOT_TIMEOUT })
  // Low first (#1327): the title's scene behind the card renders at its cheapest for the rest of the step.
  const before = await page.evaluate(() => window.__SC_TEST__.graphics().quality)
  if (before !== 'auto') problems.push(`quality "${before}" by default, expected auto`)
  await page.getByRole('radio', { name: 'Low', exact: true }).click({ timeout: 30000 })
  await page.waitForFunction(() => window.__SC_TEST__.graphics().quality === 'low', null, { timeout: 5000 }).catch(() => {})
  const picked = await page.evaluate(() => window.__SC_TEST__.graphics().quality)
  await page.locator('.settings-card input[type="range"]').first().fill('0.3')
  if (picked !== 'low') problems.push(`clicking Low set the quality to "${picked}"`)
  const aimDefault = await page.locator('[aria-labelledby="settings-aim-label"] [aria-checked="true"]').textContent()
  if (aimDefault !== 'Normal') problems.push(`aim assist "${aimDefault}" by default, expected Normal`)
  await page.getByRole('radio', { name: 'Strong', exact: true }).click({ timeout: 30000 })
  await page.getByRole('switch', { name: /^Large crosshair/ }).click({ timeout: 30000 })
  const steadySwitch = page.getByRole('switch', { name: /^Reduced camera motion/ })
  if (await steadySwitch.isChecked({ timeout: 30000 })) problems.push('Reduced camera motion is on in a fresh browser')
  await steadySwitch.click({ timeout: 30000 })
  const comfort = page.locator('.settings-group', { has: page.locator('h3', { hasText: 'Comfort' }) })
  await comfort.scrollIntoViewIfNeeded()
  await comfort.screenshot({ path: path.join(OUT, 'settings-comfort.png'), timeout: SHOT_TIMEOUT })
  problems.push(...(await controlsProblems(page)))
  const internalSwitch = page.locator('.settings-card input[role="switch"]').last()
  const lastRow = await internalSwitch.evaluate((el) => {
    const rows = [...document.querySelectorAll('.settings-card .settings-row')]
    return rows.at(-1)?.contains(el) ? rows.at(-1).textContent : null
  })
  if (!lastRow?.startsWith('Internal device')) problems.push(`the card's last row is not the internal-device toggle (${lastRow})`)
  if (await internalSwitch.isChecked()) problems.push('the internal-device toggle is on in a fresh browser')
  await internalSwitch.click({ timeout: 30000 })

  // Every preset change rebuilds the post composer (its MSAA): the old one's render targets must be freed (#249).
  const cycleQuality = async (rounds) => {
    for (let i = 0; i < rounds; i++) {
      for (const name of ['Med', 'High', 'Low']) {
        await page.getByRole('radio', { name, exact: true }).click({ timeout: 30000 })
        await waitFrames(page, 2, { maxMs: 8000 })
      }
    }
    return page.evaluate(() => window.__SC_TEST__.gpuMemory().textures)
  }
  const texturesAfterOne = await cycleQuality(1)
  const texturesAfterThree = await cycleQuality(2)
  if (texturesAfterThree > texturesAfterOne)
    problems.push(`GPU textures grew ${texturesAfterOne} -> ${texturesAfterThree} over 6 more quality changes (old composer render targets not freed?)`)
  await page.keyboard.press('Escape')
  const closed = await page
    .waitForSelector('.settings-card', { state: 'detached', timeout: 10000 })
    .then(() => true, () => false)
  if (!closed) problems.push('Esc did not close settings')
  if (!(await waitVisible(page, '.title-screen .title-play', 30000))) problems.push('the title did not come back after settings')

  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const reloaded = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('shootercoaster-settings') ?? '{}').state ?? {}
    const reticle = document.querySelector('.crosshair-svg')?.getBoundingClientRect()
    return {
      quality: window.__SC_TEST__.graphics().quality, musicVolume: saved.musicVolume,
      aimAssist: saved.aimAssist, largeCrosshair: saved.largeCrosshair, reducedCameraMotion: saved.reducedCameraMotion, reticleWidth: reticle ? Math.round(reticle.width) : null,
    }
  })
  if (reloaded.quality !== 'low') problems.push(`quality "${reloaded.quality}" after a reload, expected low`)
  if (reloaded.musicVolume !== 0.3) problems.push(`music volume ${reloaded.musicVolume} after a reload, expected 0.3`)
  if (reloaded.aimAssist !== 'strong') problems.push(`aim assist "${reloaded.aimAssist}" after a reload, expected strong`)
  if (reloaded.largeCrosshair !== true) problems.push('Large crosshair off after a reload')
  if (reloaded.reducedCameraMotion !== true) problems.push('Reduced camera motion off after a reload')
  // 48 px at normal size, ×1.6 large (Crosshair.tsx LARGE_CROSSHAIR_SCALE); null when the title draws none (a touch-first page).
  if (reloaded.reticleWidth !== null && reloaded.reticleWidth < 70) problems.push(`the title's reticle is ${reloaded.reticleWidth} px wide with Large crosshair on, expected ~77`)
  if (!(await waitVisible(page, '.internal-marker', 30000))) problems.push('no "not tracked" marker after turning on the internal-device toggle and reloading')
  const steady = await steadyRideCheck(page)
  problems.push(...steady.problems)
  return {
    id: 'settings',
    problems,
    settings: {
      steady: steady.result,
      card: layout.rect, quality: [before, picked, reloaded.quality], musicVolume: reloaded.musicVolume,
      aimAssist: [aimDefault, reloaded.aimAssist], largeCrosshair: reloaded.largeCrosshair, reticleWidth: reloaded.reticleWidth,
      textures: [texturesAfterOne, texturesAfterThree],
    },
  }
}

/**
 * `?quality=low` (#35) against the default on the same level, seed and frozen track point, both at device
 * dpr 2: dpr 1 instead of 2, no contact shadows, fewer draw calls (no bloom passes). `<id>-low.png`.
 */
async function qualityCheck(newPage, levelId) {
  const sample = async (query, png) => {
    const { ctx, page, errors } = await newPage(query, { deviceScaleFactor: 2 })
    // Held at its start from its first frame (level timer, game clock and ride at 0, as `tourShots`): however long a
    // runner takes to load the level, no enemy flies in and no effect ages before the count (#972: 77 vs 91 draws).
    await page.evaluate(([lid, seed]) => {
      const t = window.__SC_TEST__
      t.timerStep = 0
      t.rideRate = 0
      t.startLevel(lid, seed)
    }, [levelId, SEED])
    const ready = await levelReady(page)
    await page.evaluate(() => {
      window.__SC_TEST__.setTimeScale(0)
      window.__SC_TEST__.rideTo = 0.1
    })
    await waitDrawsSettled(page)
    const s = await page.evaluate(() => {
      const t = window.__SC_TEST__
      return { drawCalls: t.drawCalls, dpr: t.view()?.dpr, graphics: t.graphics(), shadows: !!t.sceneStats().byName['contact-shadows'], errors: t.errors }
    })
    s.ready = ready
    if (png) await page.screenshot({ path: path.join(OUT, png), timeout: SHOT_TIMEOUT })
    await ctx.close()
    return { ...s, errors: [...errors, ...s.errors] }
  }
  const high = await sample('e2e=1')
  const low = await sample('e2e=1&quality=low', `${levelId}-low.png`)
  const problems = [high, low].flatMap((s, i) => (s.ready ? [] : [`${['default', 'low'][i]}: ${NOT_LOADED(levelId)}`]))
  if (high.graphics.quality !== 'auto' || high.dpr !== 2) problems.push(`default: quality ${high.graphics.quality} at dpr ${high.dpr}, expected auto at 2`)
  if (low.graphics.quality !== 'low') problems.push(`?quality=low set the quality to "${low.graphics.quality}"`)
  if (low.dpr !== 1) problems.push(`low quality renders at dpr ${low.dpr}, expected 1`)
  if (!high.shadows) problems.push('no contact shadows on the default quality')
  if (low.shadows) problems.push('contact shadows still drawn on low quality')
  if (!(low.drawCalls < high.drawCalls)) problems.push(`low quality draws ${low.drawCalls} calls, not fewer than the default's ${high.drawCalls}`)
  return { id: 'quality', problems, errors: [...high.errors, ...low.errors], quality: { level: levelId, drawCalls: [high.drawCalls, low.drawCalls], dpr: [high.dpr, low.dpr] } }
}

/** Fetches of the score engine's chunks so far (`audio/musicEngine.ts`, `scrim/synth.ts`: loaded on the first gesture, never at startup). */
const engineRequests = (page) =>
  page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/(player|synth)-[^/]*\.js$/.test(e.name)).length)

/** Attract mode (#419, #493): idle at once, the menu steps aside, letterbox bars slide in and the camera blends to its closer shot
 *  (`title-attract.png`); a pointer move (not a key: the first key press must still be what loads the score engine) brings the menu back. */
async function titleAttractShot(page) {
  const problems = []
  await page.evaluate(() => (window.__SC_TEST__.titleAttractIdleMs = 0))
  const entered = await page
    .waitForSelector('.title-screen.is-attract .title-attract', { timeout: 10000 })
    .then(() => true, () => false)
  await page.evaluate(() => (window.__SC_TEST__.titleAttractIdleMs = null))
  if (!entered) return { problems: ['the title never entered attract mode with titleAttractIdleMs 0'], result: null }
  // The camera's blend to the attract shot (BLEND_S, 4 s) and the bars' 0.9 s slide.
  await waitFrames(page, 2, { minMs: 4500, maxMs: 30000 })
  const { width, height } = page.viewportSize()
  const scene = await captureTitleScene(page, path.join(OUT, 'title-attract.png'), 10000)
  if (looksBlank(scene)) problems.push('title-attract.png: the 3D scene looks blank')
  // The bars are 9vh tall: a 7vh strip at the top and bottom must be black.
  const strip = Math.floor(height * 0.07)
  const bars = []
  for (const y of [0, height - strip]) {
    bars.push(await imageStats(page, await page.screenshot({ clip: { x: 0, y, width, height: strip }, timeout: SHOT_TIMEOUT })))
  }
  if (bars.some((b) => b.mean > 4)) problems.push(`attract mode's letterbox bars are not black (mean ${bars.map((b) => b.mean.toFixed(1)).join(' / ')})`)
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.move(width / 2 + 20, height / 2 + 20)
  const woke = await page
    .waitForSelector('.title-screen:not(.is-attract)', { timeout: 10000 })
    .then(() => true, () => false)
  if (!woke) problems.push('a pointer move did not bring the title menu back from attract mode')
  return { problems, result: { woke, bars: bars.map((b) => +b.mean.toFixed(1)) } }
}

/** Seconds per phase of a step (`lap(name)` closes the phase since the last lap), so a slow step's summary line says where its time went (#608). */
function lapTimer() {
  const laps = {}
  let last = Date.now()
  const lap = (name) => {
    laps[name] = +((Date.now() - last) / 1000).toFixed(1)
    last = Date.now()
  }
  lap.laps = laps
  return lap
}

/** Title (#28): another camera angle 6 s later (`title-2.png`; its draw calls go on `drawCalls`), the start hint, and a key press fading to level select
 *  that also loads the score engine (#187: not before it), unlocks audio and starts the title score. */
async function titleFlyBy(page, drawCalls, lap) {
  const problems = []
  const pose = () => page.evaluate(() => window.__SC_TEST__.cameraPose())
  const a = await pose()
  const at = Date.now()
  await waitFrames(page, 2, { minMs: 6000, maxMs: 30000 })
  const b = await pose()
  drawCalls.push(await page.evaluate(() => window.__SC_TEST__.drawCalls))
  const waited = (Date.now() - at) / 1000
  lap('6s')
  // Re-shot like title.png: a GPU CI runner can return one black canvas capture (#291 CI), a black scene stays black.
  const scene2 = await captureTitleScene(page, path.join(OUT, 'title-2.png'), 10000)
  lap('shot2')
  if (looksBlank(scene2)) problems.push(`title-2.png: the 3D scene behind the UI looks blank (mean ${scene2.mean.toFixed(1)} stddev ${scene2.stddev.toFixed(1)} colours ${scene2.distinctColors})`)
  // #344: a sparkle's centre on a pixel centre must blend to a colour in [0, 1], not NaN that Bloom spreads to a black frame
  const sparkle = await page.evaluate(() => window.__SC_TEST__.pointCentreColour('title-sparkles'))
  if (!sparkle) problems.push('no title-sparkles points in the title scene')
  else if (!sparkle.every((v) => v >= 0 && v <= 1)) problems.push(`a title sparkle's centre pixel blends to [${sparkle.map((v) => v.toFixed(2)).join(', ')}], not a colour in [0, 1] (NaN blacks out the frame through Bloom)`)
  let turnedDeg = 0
  let moved = 0
  if (!a || !b) problems.push('no title camera')
  else {
    const dot = a.forward.reduce((sum, v, i) => sum + v * b.forward[i], 0)
    turnedDeg = (Math.acos(Math.min(1, dot)) * 180) / Math.PI
    moved = Math.hypot(...a.position.map((v, i) => v - b.position[i]))
    if (turnedDeg < 8 && moved < 30)
      problems.push(`title camera barely moved in ${waited.toFixed(1)} s (${turnedDeg.toFixed(1)} deg, ${moved.toFixed(0)} units)`)
  }
  const hint = await page.locator('.title-hint').textContent({ timeout: 5000 }).catch(() => null)
  if (!hint) problems.push('no start hint on the first title')
  lap('hint')
  const attract = await titleAttractShot(page)
  lap('attract')
  problems.push(...attract.problems)

  const engineBefore = { requests: await engineRequests(page), loaded: await page.evaluate(() => window.__SC_TEST__.audio().engineLoaded) }
  if (engineBefore.requests > 0 || engineBefore.loaded) problems.push('the score engine loaded before the first key press on the title')
  // The veil lives ~1 s; on a slow software renderer rAF-polled waits can fall between its frames, so a MutationObserver records it.
  await page.evaluate(() => {
    window.__veilSeen = false
    const seen = () => !!document.querySelector('.screen-veil')
    const observer = new MutationObserver(() => {
      if (seen()) (window.__veilSeen = true), observer.disconnect()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  // W is WORLDS (#329); PLAY's own path, straight into a run, is `titlePlayCheck` after the title budget.
  await page.keyboard.press('w')
  const veiled = await page
    .waitForFunction(() => window.__veilSeen, null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  if (!veiled) problems.push('W on the title did not fade to black')
  const opened = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'levelSelect', null, { timeout: 30000 })
    .then(() => true, () => false)
  if (!opened) problems.push('W on the title did not open level select')
  const veilGone = await page
    .waitForSelector('.screen-veil', { state: 'detached', timeout: 30000 })
    .then(() => true, () => false)
  if (!veilGone) problems.push('the fade to black never cleared over level select')
  lap('key')
  const engineAfter = await page
    .waitForFunction(() => {
      const a = window.__SC_TEST__.audio()
      return a.engineLoaded && a.ready && a.scrim?.current === 'title'
    }, null, { timeout: 30000 })
    .then(() => true, () => false)
  lap('engine')
  if (!engineAfter) problems.push('the key press on the title did not load the score engine, unlock audio and start the title score')
  return { problems, result: { turnedDeg, moved, waited, hint, attract: attract.result, veiled, opened, engineBefore, engineAfter, sparkle } }
}

/** Title PLAY (#329): Enter on a fresh save starts level1's run with no level select in between. */
async function titlePlayCheck(page) {
  const problems = []
  await page.evaluate(() => window.__SC_TEST__.setPhase('title'))
  if (!(await waitVisible(page, '.title-screen .title-play', 30000))) return ['the title did not come back for PLAY']
  await page.waitForTimeout(800) // PLAY's fade-in: a key before it lands still plays, but on a settled title
  await page.evaluate(() => {
    const seen = (window.__phasesSeen = [])
    const tick = () => {
      const p = window.__SC_TEST__.phase()
      if (seen[seen.length - 1] !== p) seen.push(p)
      if (p !== 'playing') requestAnimationFrame(tick)
    }
    tick()
  })
  await page.keyboard.press('Enter')
  const started = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 60000 })
    .then(() => true, () => false)
  const { seen, level } = await page.evaluate(() => ({ seen: window.__phasesSeen, level: window.__SC_TEST__.stats().currentLevel }))
  if (!started) problems.push(`Enter on the title did not start a run (phases: ${seen.join(' > ')})`)
  else if (level !== 'level1') problems.push(`Enter on a fresh title started ${level}, not level1`)
  if (seen.includes('levelSelect')) problems.push(`PLAY went through level select (${seen.join(' > ')})`)
  return problems
}

/** Longest the cold load may take to hand the poster over to the live scene before the poster check gives up. */
const POSTER_HANDOFF_MS = 60000
/** The poster's pieces and the live title's that must land on them; `x: false` compares only the vertical (the hint's text differs). */
const POSTER_PAIRS = [
  { name: 'logo', poster: '#poster .poster-logo svg', live: '.title-screen .title-logo svg' },
  { name: 'tagline', poster: '#poster .poster-tag', live: '.title-screen .title-tagline' },
  { name: 'PLAY', poster: '#poster .poster-play', live: '.title-screen .title-play' },
  { name: 'Worlds', poster: '#poster .poster-worlds', live: '.title-screen .worlds-button' },
  { name: 'Settings', poster: '#poster .poster-settings', live: '.title-screen .settings-button' },
  { name: 'hint', poster: '#poster .poster-hint', live: '.title-screen .title-hint', x: false },
]
/** Px a live piece may sit off the poster's before the handoff counts as a jump. */
const POSTER_JUMP_PX = 1.5

/** The furthest each live title piece sits from its poster twin (px), while both are on the page; null when they never were. */
function posterOffsets(page) {
  return page.evaluate((pairs) => {
    if (!document.getElementById('poster') || !document.querySelector('.title-screen')) return null
    const out = {}
    for (const { name, poster, live, x } of pairs) {
      const a = document.querySelector(poster)?.getBoundingClientRect()
      const b = document.querySelector(live)?.getBoundingClientRect()
      if (!a || !b) continue
      const dy = Math.max(Math.abs(a.top - b.top), Math.abs(a.height - b.height))
      out[name] = x === false ? dy : Math.max(dy, Math.abs(a.left - b.left), Math.abs(a.width - b.width))
    }
    return out
  }, POSTER_PAIRS)
}

/** The poster (#376), before any JS: with JS off, index.html alone must paint the title's still and logo (`poster.png`). */
async function posterWithoutJs(browser, base, stats) {
  const problems = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, javaScriptEnabled: false })
  const still = []
  const page = await ctx.newPage()
  page.on('response', (r) => r.url().includes('/poster/') && still.push(r.status()))
  await page.goto(`${base}/`, { waitUntil: 'load' })
  const logo = await page.locator('#poster .poster-logo').isVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
  // A JS-off page can't be asked whether the still has decoded: retry the shot once, and report a failure as a problem.
  let shot = null
  for (let attempt = 0; attempt < 2 && !shot; attempt++) {
    shot = await page.screenshot({ path: path.join(OUT, 'poster.png'), timeout: SHOT_TIMEOUT }).catch(() => null)
    if (!shot) await page.waitForTimeout(500)
  }
  await ctx.close()
  if (!shot) {
    problems.push('with JS off, the poster page could not be screenshotted')
    return problems
  }
  if (!logo) problems.push('with JS off, index.html shows no poster logo')
  if (!still.includes(200)) problems.push(`with JS off, the poster still did not load (${still.join(', ') || 'never requested'})`)
  if (looksBlank(await imageStats(stats, shot, TITLE_UI))) problems.push('poster.png: the poster behind the logo looks blank')
  return problems
}

/**
 * The poster's handoff (#376), on the title page as it loads: shot over and over from the first paint until the poster
 * has gone and the live scene shows. No shot may be blank outside the title UI (`poster-blank-<n>.png` keeps any that is).
 */
async function posterHandoff(page) {
  await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0, null, { timeout: 30000, polling: 20 })
  const blank = []
  const offsets = {}
  let shots = 0
  let afterPoster = 0
  const until = Date.now() + POSTER_HANDOFF_MS
  // Two shots once the poster is gone: the live scene alone.
  while (afterPoster < 2 && Date.now() < until) {
    for (const [name, px] of Object.entries((await posterOffsets(page)) ?? {})) offsets[name] = Math.max(offsets[name] ?? 0, px)
    const gone = await page.evaluate(() => !document.getElementById('poster'))
    const png = await page.screenshot({ timeout: SHOT_TIMEOUT })
    shots++
    if (gone) afterPoster++
    if (looksBlank(await imageStats(page, png, TITLE_UI))) {
      blank.push(shots)
      fs.writeFileSync(path.join(OUT, `poster-blank-${shots}.png`), png)
    }
  }
  const problems = []
  if (afterPoster === 0) problems.push(`the poster was still up ${POSTER_HANDOFF_MS / 1000} s into a cold load`)
  if (blank.length) problems.push(`a cold load showed a blank frame: shot(s) ${blank.join(', ')} of ${shots} (poster-blank-<n>.png)`)
  const jumps = Object.entries(offsets).filter(([, px]) => px > POSTER_JUMP_PX)
  if (jumps.length) problems.push(`the live title jumped off the poster: ${jumps.map(([name, px]) => `${name} ${px.toFixed(1)} px`).join(', ')}`)
  return { problems, shots, offsets }
}

/** The title scene against its `scene` budget: draw calls are the most of the given readings (they vary with the shot). */
async function titleBudget(page, drawCalls) {
  const scene = await page.evaluate(() => window.__SC_TEST__.sceneStats())
  const stats = { drawCalls: Math.max(...drawCalls), scene }
  return { ...stats, over: sceneBudgetCheck('title', stats).over }
}

const LANDING_PATH = '/go/smoke-check'

/** Posted links point at `/go/<campaign>` and analytics attributes them by that path, so it must boot and survive (#171). */
async function landingPathCheck(browser, base) {
  const problems = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  const errors = []
  collectErrors(page, errors)
  const failed = []
  const analytics = []
  page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`))
  page.on('requestfailed', (r) => failed.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`))
  page.on('request', (r) => /\/_vercel\/insights\//.test(r.url()) && analytics.push(r.url()))
  const pathname = new URL(`${base}${LANDING_PATH}`).pathname
  await page.goto(`${base}${LANDING_PATH}?e2e=1&internal=1`, { waitUntil: 'load' })
  // A wrong asset base serves index.html for the scripts here, so the game never boots.
  const booted = await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 }).then(() => true, () => false)
  if (!booted) {
    await ctx.close()
    const landing = { requested: pathname, pathname: '-', search: '', phase: 'none', marker: false, failed: failed.length }
    return { id: 'landing', ok: false, problems: [`the game did not boot on ${LANDING_PATH}`, ...failed.slice(0, 3)], errors, landing }
  }
  await waitFrames(page, 2, { minMs: 2000, maxMs: FRAME_DEADLINE_MS })
  const marker = await page.locator('.internal-marker').isVisible().catch(() => false)
  const after = await page.evaluate(() => ({ pathname: location.pathname, search: location.search, phase: window.__SC_TEST__.phase() }))
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  if (after.phase !== 'title') problems.push(`phase "${after.phase}" on ${LANDING_PATH} (want title)`)
  if (after.pathname !== pathname) problems.push(`path rewritten on boot: ${pathname} -> ${after.pathname}`)
  if (after.search !== '?e2e=1') problems.push(`search "${after.search}" after boot (want ?internal stripped, ?e2e=1 kept)`)
  if (!marker) problems.push('no "not tracked" marker after ?internal=1')
  if (failed.length) problems.push(`${failed.length} failed request(s): ${failed.slice(0, 3).join(', ')}`)
  if (analytics.length) problems.push(`analytics request under ?e2e=1: ${analytics[0]}`)
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id: 'landing', ok: problems.length === 0, problems, errors, landing: { requested: pathname, ...after, marker, failed: failed.length } }
}

/**
 * A real start (`?e2e=1&countdown=1` keeps the hook but not its skip of the opening, #674): the loading screen
 * (`loading.png`) holds until the shader warm-up is done; then the intro tour (#675) runs its fixed length on its own clock
 * (`<level>-intro.png` as it runs); then Ready / Set / GO in the seat: a press fires nothing (not even when held on
 * into play), the timer holds. Pinned with `introAt`, the tour starts high over the seat
 * and ends exactly on the ride's start pose. A replay (`restartLevel`) of the warm level goes
 * straight to the countdown, where a tap after the 1 s mark skips to GO; a new start of the warm level passes the
 * loading screen at once and a tap skips its intro; leaving a level mid-warm-up must throw nothing.
 */
async function countdownCheck(page, levelId) {
  const start = () => page.evaluate(([lid, seed]) => window.__SC_TEST__.startLevel(lid, seed), [levelId, SEED])
  // Attached, not faded in: at ~1 fps, waiting on the fade could outlast the countdown.
  const stepShown = () => page
    .waitForSelector('.countdown-step', { state: 'attached', timeout: 30000 })
    .then(() => true, () => false)
  const waitPhase = (want, timeout) => page
    .waitForFunction((p) => window.__SC_TEST__.phase() === p, want, { timeout, polling: 50 })
    .then(() => true, () => false)
  // Stats read in the page the moment GO lands (the first playing frame doesn't count, the next may).
  const waitPlaying = () => page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'playing' && window.__SC_TEST__.stats(), null, { timeout: 30000, polling: 100 })
    .then((h) => h.jsonValue(), () => null)
  const pointer = { clientX: 640, clientY: 360, pointerId: 1, isPrimary: true, pointerType: 'mouse', bubbles: true }
  const tap = (at) => page.evaluate((p) => {
    const canvas = document.querySelector('canvas')
    canvas.dispatchEvent(new PointerEvent('pointerdown', p))
    canvas.dispatchEvent(new PointerEvent('pointerup', p))
  }, at)

  // Let the title draw first, so the startup timings cover it.
  await page.waitForFunction(() => window.__SC_TEST__.initTimings().titleFrame !== undefined, null, { timeout: 30000, polling: 100 }).catch(() => {})

  // 1. The loading screen until the level is warm, then the intro, left to run its length.
  // Parks the countdown on Ready once it comes (the intro runs its own clock, never held), so at ~1 fps the press check
  // still finds it. Held from before the start (#1937): set after the intro's screenshot, one 5 s frame there let the
  // whole countdown run out first.
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = true })
  await start()
  const startPhase = await page.evaluate(() => window.__SC_TEST__.phase())
  const loadingShown = await page
    .waitForSelector('.loading-screen', { state: 'attached', timeout: 30000 })
    .then(() => true, () => false)
  if (loadingShown) await page.screenshot({ path: path.join(OUT, 'loading.png'), timeout: SHOT_TIMEOUT })
  // A software renderer's warm-up takes a while.
  const reachedIntro = await waitPhase('intro', 180000)
  const atIntro = await page.evaluate(() => {
    const api = window.__SC_TEST__
    api.maxFrameMs = 0
    return { warm: api.shaderWarmup?.done === true, phase: api.phase() }
  })
  if (reachedIntro) {
    await waitFrames(page, 1, { maxMs: 30000 })
    await page.screenshot({ path: path.join(OUT, `${levelId}-intro.png`), timeout: SHOT_TIMEOUT })
  }
  const reachedCountdown = await waitPhase('countdown', 30000)
  const introRun = await page.evaluate(() => {
    const api = window.__SC_TEST__
    const r = { seconds: api.intro.seconds, handoff: api.intro.handoff, skipped: api.intro.skipped, goOffset: api.intro.goOffset, maxFrameMs: api.maxFrameMs }
    api.maxFrameMs = 0
    return r
  })

  // 2. Ready / Set / GO: press during it and hold the press on into play.
  const shown = await stepShown()
  // One JS turn, so GO can't land between the phase read and the press (shots fire on pointerdown).
  // holdFeedback holds the step through the screenshot and the pinned tour.
  const during = await page.evaluate((at) => {
    const api = window.__SC_TEST__
    if (api.phase() !== 'countdown') return null
    document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerdown', at))
    return api.stats()
  }, pointer)
  let stepText = null
  let swoop = null
  if (during) {
    // Settled: the held step has finished its scale-in (an exiting step is still mid-transform).
    await page
      .waitForFunction(() => {
        const el = document.querySelector('.countdown-step')
        return el && getComputedStyle(el).opacity === '1' && getComputedStyle(el).transform === 'none'
      }, null, { timeout: 30000, polling: 100 })
      .catch(() => {})
    stepText = await page.locator('.countdown-step').first().textContent().catch(() => null)
    await page.screenshot({ path: path.join(OUT, 'countdown.png'), timeout: SHOT_TIMEOUT })
    // The intro tour (#328, #675) pinned (`introAt` holds the camera on its path): at its reveal, high over the seat;
    // at its end, exactly on the ride's start pose, where the countdown sits. Every level's ride shoots its tour.
    const pinned = async (at) => {
      await page.evaluate((p) => { window.__SC_TEST__.introAt = p }, at)
      await waitFrames(page, 2, { maxMs: 30000 })
      return page.evaluate(() => ({ ...window.__SC_TEST__.intro, phase: window.__SC_TEST__.phase() }))
    }
    const high = await pinned(0.04)
    const seat = await pinned(1)
    await page.evaluate(() => { window.__SC_TEST__.introAt = null })
    await waitFrames(page, 1, { maxMs: 30000 })
    swoop = { high, seat }
  }
  // Read before letting the countdown run on: the timer is held at full.
  const held = await page.evaluate(() => {
    const api = window.__SC_TEST__
    api.holdFeedback = false
    return api.stats()
  })
  const goStats = await waitPlaying()
  const atGo = goStats ?? (await getStats(page))
  // The tour runs on under the countdown and lands at GO: its last distance off the seat is known only now.
  introRun.goOffset = await page.evaluate(() => window.__SC_TEST__.intro.goOffset)
  // Still holding in play: the trigger is down, but a press from the countdown never auto-fires.
  await waitFrames(page, 3, { minMs: 2000, maxMs: 30000 })
  const heldInPlay = await page.evaluate((at) => {
    const api = window.__SC_TEST__
    const r = { held: api.triggerHeld(), stats: api.stats() }
    document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerup', at))
    return r
  }, pointer)
  const warmup = await page.evaluate(() => window.__SC_TEST__.shaderWarmup)
  // First shot + kill after the warm-up: a new shader program here is the first-shot hitch (#28).
  const shotStart = await page.evaluate((at) => {
    const api = window.__SC_TEST__
    const r = { programs: api.programs(), avgFrameMs: api.avgFrameMs }
    api.maxFrameMs = 0
    const canvas = document.querySelector('canvas')
    canvas.dispatchEvent(new PointerEvent('pointerdown', at))
    canvas.dispatchEvent(new PointerEvent('pointerup', at))
    api.killNearest(1)
    return r
  }, pointer)
  await waitFrames(page, 4, { minMs: 1500, maxMs: 30000 })
  const firstShot = await page.evaluate((before) => {
    const api = window.__SC_TEST__
    return { ...before, programsAfter: api.programs(), maxFrameMs: api.maxFrameMs, shots: api.stats().shotsFired }
  }, shotStart)

  // 3. Replay through results (as the UI does): the warm level goes straight to Ready, and a tap after the 1 s mark
  // skips to GO (#140). holdFeedback parks the countdown on Ready, so only the skip can reach playing however slow the frames.
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  const replayPhase = await page.evaluate(() => {
    const api = window.__SC_TEST__
    api.restartLevel()
    api.holdFeedback = true
    return api.phase()
  })
  const shownAgain = await stepShown()
  // Frames too, so the countdown's mount effects (where its 1 s starts) have run.
  await waitFrames(page, 2, { minMs: 1500, maxMs: 30000 })
  const tappedIn = await page.evaluate(() => window.__SC_TEST__.phase())
  if (tappedIn === 'countdown') await tap(pointer)
  const afterTap = await waitPlaying()
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })

  // 4. A new start of the warm level: the loading screen ends at once, and a tap skips the intro.
  await start()
  const warmIntro = await waitPhase('intro', 30000)
  if (warmIntro) {
    await waitFrames(page, 1, { maxMs: 30000 })
    await tap(pointer)
  }
  const skipped = await waitPhase('countdown', 30000)
  const introSkip = await page.evaluate(() => ({ skipped: window.__SC_TEST__.intro.skipped, seconds: window.__SC_TEST__.intro.seconds }))

  // 5. Leave a fresh level mid-warm-up (#141). Level select first unmounts the level: its scene swap is a transition
  // (#597) that a software renderer's slow frames starve, and a start before it commits keeps the mounted level, so
  // nothing remounts (#646: at a 2-core runner's ~1.5 s frames that outlasted the 30 s this wait used to give up after,
  // silently, and the check below found no warm-up; 11 s at ~1 s frames). Both waits
  // are on their event, under the first warm-up's bound: a fast machine passes as soon as they happen.
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  const leftAt = Date.now()
  const unmountMs = await page
    .waitForFunction(() => !window.__SC_TEST__.levelReady(), null, { timeout: 180000, polling: 100 })
    .then(() => Date.now() - leftAt, () => null)
  const unmounted = unmountMs !== null
  await waitFrames(page, 2, { maxMs: 30000 })
  // The remount's first write of `shaderWarmup` (its mount effect, before the warm-up's first step) leaves: `true`
  // when that write is a warm-up under way, `false` when the level reported itself warm without one, `null` for none.
  const leftDuringWarmup = !unmounted ? null : await page.evaluate(([lid, seed]) => new Promise((resolve) => {
    const api = window.__SC_TEST__
    let warmup = null
    let first = null
    const leave = () => {
      clearTimeout(timer)
      delete api.shaderWarmup
      api.shaderWarmup = warmup
      api.setPhase('levelSelect')
      resolve(first && !first.done)
    }
    const timer = setTimeout(leave, 180000)
    Object.defineProperty(api, 'shaderWarmup', {
      configurable: true,
      enumerable: true,
      get: () => warmup,
      set: (w) => {
        warmup = w
        if (!w || first) return
        first = w
        // Once the mount effect has returned, as a player's click would land.
        setTimeout(leave, 0)
      },
    })
    api.startLevel(lid, seed)
  }), [levelId, SEED])
  await waitFrames(page, 3, { minMs: 1500, maxMs: 30000 })
  const initTimings = await page.evaluate(() => window.__SC_TEST__.initTimings())

  const problems = []
  if (startPhase !== 'loading') problems.push(`startLevel entered "${startPhase}", not loading`)
  if (!loadingShown) problems.push('no loading screen')
  if (!reachedIntro) problems.push(`the loading screen never handed over to the intro (phase "${atIntro.phase}")`)
  else if (!atIntro.warm) problems.push('the intro started before the shader warm-up was done')
  if (!reachedCountdown) problems.push('the intro never handed over to the countdown')
  else if (introRun.skipped) problems.push('the untouched intro ended as skipped')
  // Its own clock: the same length on any device, its end late only by the frames its timer waits behind (~1 s at
  // a software renderer's ~2 fps, one frame on a phone).
  else if (!(introRun.seconds >= introRun.handoff - 0.05 && introRun.seconds <= introRun.handoff + Math.max(1, (2 * introRun.maxFrameMs) / 1000)))
    problems.push(`the intro ran ${introRun.seconds?.toFixed(2)} s before Ready, not ${introRun.handoff} (longest frame ${Math.round(introRun.maxFrameMs)} ms)`)
  if (!shown) problems.push('no Ready / Set / GO on screen')
  if (!during) problems.push('countdown over before the press check')
  else if (during.shotsFired > 0) problems.push(`a press during the countdown fired ${during.shotsFired} shot(s)`)
  if (!goStats) problems.push(`phase never reached playing (still "${atGo.phase}")`)
  if (swoop) {
    const { high, seat } = swoop
    if (high.mode !== 'tour') problems.push(`introAt did not pin the tour before GO (camera "${high.mode}")`)
    else {
      if (high.height < 60) problems.push(`the tour starts only ${high.height.toFixed(1)} units over the seat`)
      if (seat.seatOffset > 1e-3 || seat.seatAngle > 1e-3)
        problems.push(`the tour ends ${seat.seatOffset.toFixed(3)} units / ${seat.seatAngle.toFixed(3)}° off the ride's start pose`)
    }
  }
  if (held.phase === 'countdown' && atGo.timeRemaining < held.timeRemaining - 3)
    problems.push(`timer ran during the countdown (${held.timeRemaining.toFixed(1)} -> ${atGo.timeRemaining.toFixed(1)} at GO)`)
  if (!heldInPlay.held) problems.push('the countdown press was no longer held after GO')
  if (heldInPlay.stats.shotsFired > 0)
    problems.push(`the trigger held through the countdown fired ${heldInPlay.stats.shotsFired} shot(s) after GO`)
  if (!warmup?.done) problems.push('shader warm-up never finished')
  if (firstShot.shots === 0) problems.push('the first-shot check fired nothing')
  if (firstShot.programsAfter > firstShot.programs)
    problems.push(`the first shot + kill compiled ${firstShot.programsAfter - firstShot.programs} shader program(s) after the warm-up`)
  if (replayPhase !== 'countdown') problems.push(`a replay of the warm level entered "${replayPhase}", not countdown`)
  if (!shownAgain) problems.push('no countdown on replay')
  if (tappedIn !== 'countdown') problems.push(`the replay's countdown was over before the skip tap (phase "${tappedIn}")`)
  else if (!afterTap) problems.push('the skip tap never reached playing')
  else if (afterTap.shotsFired > 0) problems.push(`the skip tap fired ${afterTap.shotsFired} shot(s)`)
  if (!warmIntro) problems.push('a new start of the warm level never reached its intro')
  else if (!skipped || !introSkip.skipped) problems.push('a tap did not skip the intro')
  if (!unmounted) problems.push('level select never unmounted the level')
  else if (leftDuringWarmup === null) problems.push('the remounted level never started its shader warm-up')
  else if (!leftDuringWarmup) problems.push('the remounted level reported itself warm without a shader warm-up')
  return {
    id: 'countdown',
    ok: problems.length === 0,
    problems,
    initTimings,
    countdown: {
      level: levelId,
      stepText,
      intro: introRun,
      introSkip,
      timerDuring: held.timeRemaining,
      timerAtGo: atGo.timeRemaining,
      shotsHeldIntoPlay: heldInPlay.stats.shotsFired,
      replayPhase,
      skipTapIn: tappedIn,
      swoop,
      unmountMs,
      leftDuringWarmup,
      warmup,
      firstShot,
    },
  }
}

/** #168: a `from` -> `to` switch must overlap: the latest `to` fade-in needs a `from` fade-out running under it, and its first note must land before that fade-out reaches 0. */
function crossfadeGaps(fades, from, to) {
  const incoming = fades.findLast((f) => f.name === to && f.ramp === 'in')
  if (!incoming) return []
  const overlapping = fades.filter(
    (f) => f !== incoming && f.name === from && f.ramp === 'out' && f.at <= incoming.at + incoming.seconds && f.at + f.seconds >= incoming.at,
  )
  if (!overlapping.length) return [`${from} -> ${to}: no ${from} fade-out overlaps the ${to} fade-in (the switch did not crossfade)`]
  return overlapping
    .filter((out) => incoming.firstNote == null || incoming.firstNote >= out.at + out.seconds)
    .map((out) =>
      incoming.firstNote == null
        ? `${from} -> ${to}: the fade-in logged no first note`
        : `${from} -> ${to}: first note ${(incoming.firstNote - out.at).toFixed(2)} s into a ${out.seconds} s fade-out (a gap)`,
    )
}

/**
 * Results -> next level and level -> level select (#168), after the phone run's results: each must fade out, fade in, leave one bus and pass `crossfadeGaps`.
 * The first switch starts from the results screen, so the results score (its own `results` bus since #645) is the one fading out, not the level's (#707).
 */
async function musicSwitches(page) {
  const problems = []
  const read = () => page.evaluate(() => window.__SC_TEST__.audio().music)
  const latest = (m) => Math.max(0, ...m.fades.map((f) => f.at))
  const switches = []
  const run = async (label, from, to, act) => {
    const before = await read()
    const playing = before.buses.map((b) => b.name)
    // A switch from a bus that isn't playing can't crossfade: say so, not "no fade-out" (#707).
    if (!playing.includes(from)) problems.push(`${label}: expected the ${from} bus playing before the switch, found ${playing.join(',') || 'none'}`)
    const since = latest(before)
    await act()
    const deadline = Date.now() + 30000
    let m = await read()
    const fresh = () => m.fades.filter((f) => f.at > since)
    const done = () =>
      fresh().some((f) => f.name === from && f.ramp === 'out') && fresh().some((f) => f.name === to && f.ramp === 'in') && m.buses.length === 1
    while (!done() && Date.now() < deadline) {
      await page.waitForTimeout(250)
      m = await read()
    }
    const fades = fresh()
    switches.push({ label, fades })
    if (!done()) problems.push(`${label}: no ${from} fade-out + ${to} fade-in leaving one bus (${m.buses.map((b) => b.name).join(',')})`)
    problems.push(...crossfadeGaps(fades, from, to).map((g) => `${label}: ${g}`))
  }
  await run('results -> next level', 'results', 'level', () => page.evaluate((seed) => window.__SC_TEST__.startLevel('level2', seed), SEED))
  await run('level -> level select', 'level', 'title', () => page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect')))
  return { problems, switches }
}

/** Title -> level music (#28) crossfades: read from the ramp log, since at ~1 fps a 1 s fade fits between two polls. */
async function musicCrossfade(page) {
  const problems = []
  const read = () => page.evaluate(() => window.__SC_TEST__.audio())
  const first = await read()
  if (!first.ready) return { problems: ['PLAY tap did not unlock audio'], result: null }
  const deadline = Date.now() + 30000
  let now = first
  while (Date.now() < deadline) {
    const names = now.music.buses.map((b) => b.name)
    if (names.includes('level') && !names.includes('title')) break
    await page.waitForTimeout(250)
    now = await read()
  }
  const { fades, buses } = now.music
  const titleOut = fades.findLast((f) => f.name === 'title' && f.ramp === 'out')
  const levelIn = fades.findLast((f) => f.name === 'level' && f.ramp === 'in')
  if (!titleOut) problems.push('the title music never faded out when the level started')
  else if (titleOut.from < 0.5 || titleOut.seconds < 0.5)
    problems.push(`title music fade-out was not a ramp from full (from ${titleOut.from.toFixed(2)} over ${titleOut.seconds} s)`)
  if (!levelIn || levelIn.seconds < 0.5) problems.push('the level music did not fade in')
  problems.push(...crossfadeGaps(fades, 'title', 'level'))
  if (buses.some((b) => b.name === 'title')) problems.push('the title music bus was never disposed')
  if (!buses.some((b) => b.name === 'level' && !b.fading)) problems.push('no level music playing')
  return { problems, result: { fades, buses } }
}

const AUDIO_CHECK = { level: STEP_LEVELS.audio[0], next: 'level2', maxNodes: 150, burst: [64, 32] }

/**
 * The score engine (#214, the only engine since #416): a real click unlocks audio and starts the title score; level1 must crossfade from it, keep its
 * long-lived node count flat (≤ maxNodes) while it plays, duck with game time frozen, follow the combo tier with its
 * intensity layers (#321: up to 2 at 3×, 3 at 5×, held through a pause, back down to 0 a layer at a time), hold its
 * song position while paused and pick it up again, sound its Resume Ready / GO through the pause (#246), then crossfade to
 * the results score, and from there to the title's on level select without opening a level score (#236); then a Night Ride's own
 * take, through pause, restart, day and next (#2471); nothing
 * dropped, no page errors.
 * The arcade SFX (#217): `audioBurst(64, 32)` must stay inside the voice budget (stealing, not growing), keep the SFX
 * node count flat across it, and throw or drop nothing.
 */
async function audioCheck(page) {
  const problems = []
  const audio = () => page.evaluate(() => window.__SC_TEST__.audio())
  /** Polls `audio()` until `check` holds; returns the last reading. */
  const until = async (check, ms = 30000) => {
    const deadline = Date.now() + ms
    let a = await audio()
    while (!check(a) && Date.now() < deadline) {
      await page.waitForTimeout(250)
      a = await audio()
    }
    return a
  }
  const busNames = (a) => a.music.buses.map((b) => b.name)
  const track = (a) => a.scrim?.tracks.at(-1) ?? null
  const result = {
    title: false, nodes: [], position: [], sfxNodes: [], voices: null, pausedHeld: null, resumeCountdown: 0, ducked: null, layers: null, results: null,
    levelsStray: 0, nights: [], dropped: 0,
  }

  // The hook installs before React mounts (main.tsx), so the page can be ready before the title's pointerdown listener is:
  // a click then is lost, and a cold production load lost it (#1203). Click once the title is up and its effects have run.
  if (!(await waitVisible(page, '.title-screen', 30000))) return { problems: ['the title screen never showed'], result }
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))))
  const vp = page.viewportSize()
  await page.mouse.click(8, vp.height - 8) // any pointer press on the title unlocks audio
  let a = await until((x) => x.scrim?.current === 'title')
  if (!a.ready) return { problems: ['a click did not unlock audio'], result }
  result.title = a.scrim?.current === 'title'
  if (!result.title) problems.push('the title score never started')

  await page.evaluate(([lid, seed]) => window.__SC_TEST__.startLevel(lid, seed), [AUDIO_CHECK.level, SEED])
  a = await until((x) => x.scrim?.current === AUDIO_CHECK.level && !busNames(x).includes('title'))
  const titleOut = a.music.fades.findLast((f) => f.name === 'title' && f.ramp === 'out')
  const levelIn = a.music.fades.findLast((f) => f.name === 'level' && f.ramp === 'in')
  if (a.scrim?.current !== AUDIO_CHECK.level) problems.push(`the ${AUDIO_CHECK.level} score never started (current "${a.scrim?.current}")`)
  if (!titleOut || titleOut.seconds < 0.5) problems.push('the title score did not fade out')
  if (!levelIn || levelIn.seconds < 0.5) problems.push('the level score did not fade in')
  if (busNames(a).includes('title')) problems.push('the title score bus was never disposed')
  problems.push(...crossfadeGaps(a.music.fades, 'title', 'level'))

  result.nodes.push(a.scrim.nodes)
  result.position.push(track(a)?.position ?? 0)
  await waitFrames(page, 2, { minMs: 3000, maxMs: 30000 })
  a = await audio()
  result.nodes.push(a.scrim.nodes)
  result.position.push(track(a)?.position ?? 0)
  if (result.nodes[1] !== result.nodes[0]) problems.push(`score engine nodes grew while playing: ${result.nodes.join(' -> ')}`)
  if (result.nodes[1] > AUDIO_CHECK.maxNodes) problems.push(`score engine holds ${result.nodes[1]} nodes (≤ ${AUDIO_CHECK.maxNodes})`)
  if (!(result.position[1] > result.position[0] + 1)) problems.push(`the level score is not advancing (${result.position.map((p) => p.toFixed(2)).join(' -> ')} s)`)
  if (!a.scrim.ticking) problems.push('the score scheduler is not ticking')

  const burst = await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), AUDIO_CHECK.burst)
  const v = burst.sfxVoices
  result.voices = v
  result.sfxNodes.push(burst.sfxNodes)
  if (!v) problems.push('no arcade SFX voice pool')
  else {
    if (v.peak > v.budget) problems.push(`audioBurst(${AUDIO_CHECK.burst}) took ${v.peak} voices (budget ${v.budget})`)
    if (v.played === 0) problems.push(`audioBurst(${AUDIO_CHECK.burst}) played no arcade SFX (bank never baked?)`)
    if (v.stolen + v.rejected === 0) problems.push(`audioBurst(${AUDIO_CHECK.burst}) never stole a voice: the budget is not being exercised`)
  }
  if (burst.dropped) problems.push(`audioBurst: ${burst.dropped} sound(s) dropped by an audio error (${burst.lastDrop?.split('\n')[0]})`)
  await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), AUDIO_CHECK.burst)
  result.sfxNodes.push((await audio()).sfxNodes)
  if (result.sfxNodes[1] !== result.sfxNodes[0] || !(result.sfxNodes[0] > 0))
    problems.push(`arcade SFX nodes not flat across two bursts: ${result.sfxNodes.join(' -> ')}`)

  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  result.ducked = (await until((x) => x.musicDucked, 20000)).musicDucked
  if (!result.ducked) problems.push('the score was not ducked with game time frozen')
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  if ((await until((x) => !x.musicDucked, 20000)).musicDucked) problems.push('the score stayed ducked at timeScale 1')

  // Combo windows run on game time: frozen, a primed chain holds while the layers move.
  const layers = { layered: false, rise: [], paused: null, resumed: null, fall: [] }
  result.layers = layers
  const intensity = (x) => track(x)?.intensity
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  layers.layered = !!track(await audio())?.layered
  if (!layers.layered) problems.push(`the ${AUDIO_CHECK.level} score has no intensity layers`)
  for (const [count, want] of [[8, 2], [15, 3]]) {
    await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), count)
    layers.rise.push(intensity(await until((x) => intensity(x) === want, 10000)))
    if (layers.rise.at(-1) !== want) problems.push(`a ${count}-kill combo left the score at intensity ${layers.rise.at(-1)} (want ${want})`)
  }

  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  a = await until((x) => track(x)?.paused)
  layers.paused = intensity(a)
  const heldAt = track(a)?.position ?? 0
  await page.waitForTimeout(2000)
  const stillAt = track(await audio())?.position ?? 0
  // Resume's Ready / GO plays while the run is still paused, on the UI voices past the pause gate (#246).
  const uiBefore = (await audio()).sfxVoices?.ui ?? 0
  const resumeClicked = await page
    .getByRole('button', { name: 'Resume' })
    .click({ timeout: 30000 })
    .then(() => true, () => false)
  if (!resumeClicked) problems.push('Resume button not clickable')
  const resumed = track(await until((x) => track(x) && !track(x).paused))
  const uiAfter = (await until((x) => (x.sfxVoices?.ui ?? 0) >= uiBefore + 2, 5000)).sfxVoices?.ui ?? 0
  result.resumeCountdown = uiAfter - uiBefore
  if (result.resumeCountdown < 2) problems.push(`the resume Ready / GO played ${result.resumeCountdown} countdown sound(s) (want 2)`)
  result.pausedHeld = { at: heldAt, after2s: stillAt, resumedAt: resumed?.position ?? null }
  if (!track(a)?.paused) problems.push('pausing the run did not hold the score')
  else if (stillAt !== heldAt) problems.push(`the score moved while paused (${heldAt.toFixed(2)} -> ${stillAt.toFixed(2)} s)`)
  if (!resumed || resumed.paused) problems.push('resuming the run did not resume the score')
  else if (resumed.position > heldAt + 2 || resumed.position < heldAt - 0.5)
    problems.push(`the score did not resume where it stopped (${heldAt.toFixed(2)} -> ${resumed.position.toFixed(2)} s)`)
  layers.resumed = resumed?.intensity ?? null
  if (layers.paused !== 3 || layers.resumed !== 3) problems.push(`the layers moved across the pause (3 -> ${layers.paused} paused -> ${layers.resumed} resumed)`)

  await page.evaluate(() => window.__SC_TEST__.primeCombo(0))
  await until((x) => {
    const i = intensity(x)
    if (layers.fall.at(-1) !== i) layers.fall.push(i)
    return i === 0
  }, 15000)
  if (layers.fall.at(-1) !== 0) problems.push(`a lost combo left the score at intensity ${layers.fall.at(-1)}`)
  else if (!layers.fall.some((i) => i === 1 || i === 2)) problems.push(`a lost combo cut the layers instead of winding down (${layers.fall.join(' -> ')})`)
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))

  await page.evaluate(() => window.__SC_TEST__.endLevel())
  a = await until((x) => x.scrim?.current?.startsWith('results-') && !busNames(x).includes('level'))
  const levelOut = a.music.fades.findLast((f) => f.name === 'level' && f.ramp === 'out')
  const resultsIn = a.music.fades.findLast((f) => f.name === 'results' && f.ramp === 'in')
  // endLevel ends the run on whatever it scored: a 0-1 star run gets the lose cut, 2-3 the win cut (#792).
  result.results = a.scrim?.current ?? null
  if (!result.results?.startsWith('results-')) problems.push(`no results score after the run (current "${a.scrim?.current}")`)
  if (!levelOut || levelOut.seconds < 0.5 || !resultsIn) problems.push('the level score did not crossfade to the results score')
  if (busNames(a).includes('level')) problems.push('the level score bus was never disposed')
  problems.push(...crossfadeGaps(a.music.fades, 'level', 'results'))

  // Results -> Levels fades the results score under the title's and opens no level score on the way (#236).
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  a = await until((x) => x.scrim?.current === 'title' && !busNames(x).includes('results'))
  await page.waitForTimeout(1500)
  a = await audio()
  const stray = a.music.fades.filter((f) => f.name === 'level' && f.ramp === 'in' && f.at > (resultsIn?.at ?? Infinity))
  result.levelsStray = stray.length
  if (stray.length || busNames(a).includes('level')) problems.push('leaving the results for level select opened a level score')
  if (a.scrim?.current !== 'title') problems.push(`level select did not bring the title score back (current "${a.scrim?.current}")`)

  // The Night Ride's own take (#2471): through a pause and a restart, then the same level by day, by night again, and the next level.
  const { level, next } = AUDIO_CHECK
  const night = `${level}.night`
  const plays = async (score, when) => {
    const x = await until((x) => x.scrim?.current === score && track(x)?.score === score && x.scrim.tracks.length === 1)
    if (x.scrim?.current !== score || track(x)?.score !== score || x.scrim.tracks.length !== 1)
      problems.push(`${when}: "${x.scrim?.current}" plays (${x.scrim?.tracks.map((t) => t.score).join(', ')}), want "${score}" alone`)
    else result.nights.push(score)
  }
  const start = (id, variant) => page.evaluate(([id, seed, variant]) => window.__SC_TEST__.startLevel(id, seed, variant), [id, SEED, variant])
  await start(level, 'night')
  await plays(night, 'a Night Ride')
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  if (!track(await until((x) => track(x)?.paused, 10000))?.paused) problems.push('pausing a Night Ride did not hold its score')
  await page.evaluate(() => window.__SC_TEST__.restartLevel())
  await plays(night, 'a Night Ride restarted from its pause')
  if (track(await until((x) => !track(x)?.paused, 10000))?.paused) problems.push('a restarted Night Ride left its score paused')
  await start(level, 'day')
  await plays(level, 'the same level by day after its Night Ride')
  await start(level, 'night')
  await plays(night, 'the Night Ride after the day')
  await start(next, 'day')
  await plays(next, 'the next level after a Night Ride')

  a = await audio()
  result.dropped = a.dropped
  if (a.dropped) problems.push(`${a.dropped} sound(s) dropped by an audio error (${a.lastDrop?.split('\n')[0]})`)
  return { problems, result }
}

/** Boss bar (#181) on the phone, from a paused run: resumed with the boss summoned, it must sit inside the viewport and clear of the HUD in portrait and landscape (mobile-level1-boss.png). */
async function mobileBossHud(page) {
  const selectors = [...HUD_SELECTORS, '.hud-boss']
  // Game time frozen first: the wall-clock level timer may be nearly out by now.
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.setTimeScale(0)
    s.setPhase('playing')
    s.summonBoss()
  })
  const shown = await waitVisible(page, '.hud-boss', 30000)
  if (!shown) {
    const s = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), stage: window.__SC_TEST__.boss().stage }))
    return { problems: [`phone: the boss bar (.hud-boss) never showed (phase ${s.phase}, boss ${s.stage})`], rects: null }
  }
  await waitFrames(page, 1, { maxMs: 8000, pollMs: 100 })
  const portrait = await hudLayoutProblems(page, 'portrait 390x844 with the boss bar', selectors)
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}-boss.png`), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 844, height: 390 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const landscape = await hudLayoutProblems(page, 'landscape 844x390 with the boss bar', selectors)
  await page.setViewportSize({ width: 390, height: 844 })
  return { problems: [...portrait.problems, ...landscape.problems], rects: { portrait: portrait.rects, landscape: landscape.rects } }
}

/**
 * The on-ride photo on the phone's results (#973): developed, its print loaded and inside the viewport in landscape
 * 844x390 (mobile-results-photo-landscape.png); in portrait it is last, under the leaderboard, so only its width must fit.
 */
async function mobileResultsPhoto(page, { ended }) {
  if (!ended) {
    await page.evaluate(() => window.__SC_TEST__.endLevel())
    const shown = await page
      .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
      .then(() => true, () => false)
    if (!shown) return { problems: [`phone: the results screen never finished its reveal (${await revealStall(page)})`], print: null }
  }
  const developed = await ridePhotoDeveloped(page)
  if (developed.problems.length) return { problems: developed.problems.map((p) => `phone: ${p}`), print: null }
  const rect = () => page
    .waitForFunction(() => {
      const img = document.querySelector('.results-photo img')
      return img?.complete && img.naturalWidth > 0
    }, null, { timeout: 10000, polling: 100 })
    .then(() => page.evaluate(() => {
      const r = document.querySelector('.results-photo').getBoundingClientRect()
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: window.innerWidth, vh: window.innerHeight }
    }), () => null)
  const problems = []
  const portrait = await rect()
  if (!portrait) problems.push('phone portrait 390x844: the results show no on-ride photo')
  else if (portrait.left < 0 || portrait.right > portrait.vw) problems.push(`phone portrait 390x844: the on-ride photo is cut off sideways (${portrait.left}..${portrait.right})`)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(1000)
  const landscape = await rect()
  if (!landscape) problems.push('phone landscape 844x390: the results show no on-ride photo')
  else if (landscape.left < 0 || landscape.top < 0 || landscape.right > landscape.vw || landscape.bottom > landscape.vh)
    problems.push(`phone landscape 844x390: the on-ride photo is not inside the viewport (${JSON.stringify(landscape)})`)
  await page.screenshot({ path: path.join(OUT, 'mobile-results-photo-landscape.png'), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  return { problems, print: { ...developed.photo, portrait, landscape } }
}

/** Phone results (#87, #40): initials by tap through 44 px buttons, then the buttons, board and share menu fit portrait and landscape (mobile-results*.png). */
async function mobileResults(page) {
  const problems = []
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  const shown = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  if (!shown) return { problems: [`phone: the results screen never finished its reveal (${await revealStall(page)})`], buttons: null, entry: null }
  if (!(await waitVisible(page, '.results-initials-ok', 30000))) {
    return { problems: ['phone: no initials entry on the results screen after a scoring run'], buttons: null, entry: null }
  }
  const layout = () => page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const small = [...document.querySelectorAll('.results-initials-pad button, .results-board-initials button')]
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width < 44 - 0.5 || r.height < 44 - 0.5).length
    const pad = document.querySelector('.results-initials-pad')?.getBoundingClientRect()
    const board = document.querySelector('.results-board')?.getBoundingClientRect()
    return {
      small,
      padInView: !!pad && pad.left >= 0 && pad.right <= vw && pad.top >= 0 && pad.bottom <= vh,
      boardInView: !!board && board.left >= 0 && board.right <= vw && board.top >= 0 && board.bottom <= vh,
    }
  })
  // The entry scrolls the board into view smoothly; on a slow runner that takes a few frames (#707).
  let portrait = await layout()
  for (const until = Date.now() + 5000; !portrait.padInView && Date.now() < until; portrait = await layout()) await page.waitForTimeout(250)
  if (portrait.small) problems.push(`phone: ${portrait.small} initials button(s) under 44 px`)
  if (!portrait.padInView) problems.push('phone portrait: the initials pad is not scrolled into view')
  const initialsShown = (text) => page
    .waitForFunction((t) => document.querySelector('.results-board li.is-new .results-board-initials')?.textContent === t, text, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  const tap = (selector) => page.locator(selector).first().tap({ timeout: 30000 }).catch((e) => problems.push(`phone: tap ${selector}: ${e.message}`))
  await tap('.results-initials-pad button[aria-label="Next letter"]')
  const first = await initialsShown('BAA')
  await tap('.results-board-initials button:nth-child(2)')
  await tap('.results-initials-pad button[aria-label="Next letter"]')
  const second = await initialsShown('BBA')
  if (!first || !second) problems.push('phone: tapping ▲ / a letter did not edit the initials (expected BAA then BBA)')
  await page.screenshot({ path: path.join(OUT, 'mobile-results-entry.png'), timeout: SHOT_TIMEOUT })
  await tap('.results-initials-ok')
  await page.waitForFunction(() => !document.querySelector('.results-board[data-editing]'), null, { timeout: 10000, polling: 100 }).catch(() => {})
  const stored = await page.evaluate(() => ({
    phase: window.__SC_TEST__.phase(),
    editing: !!document.querySelector('.results-board[data-editing]'),
    top: window.__SC_TEST__.leaderboards().boards.level1?.[0]?.initials ?? null,
  }))
  if (stored.editing) problems.push('phone: OK did not close the initials entry')
  if (stored.phase !== 'results' || stored.top !== 'BBA') problems.push(`phone: after OK phase ${stored.phase}, stored initials ${stored.top}`)

  // The buttons fade in after the reveal; frames take seconds on the phone run.
  await waitVisible(page, '.results-actions', 30000)
  await page.waitForTimeout(1500)
  const buttons = await page.evaluate(() => [...document.querySelectorAll('.results-actions button')].map((b) => b.textContent))
  problems.push(...(await resultsActionsProblems(page, 'phone portrait 390x844')))
  if (!buttons.includes('Share')) problems.push(`phone: results buttons ${JSON.stringify(buttons)} lack Share`)
  await page.screenshot({ path: path.join(OUT, 'mobile-results.png'), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(1000)
  problems.push(...(await resultsActionsProblems(page, 'phone landscape 844x390')))
  const landscape = await layout()
  if (!landscape.boardInView) problems.push('phone landscape 844x390: the leaderboard is cut off')
  await page.screenshot({ path: path.join(OUT, 'mobile-results-landscape.png'), timeout: SHOT_TIMEOUT })
  problems.push(...(await shareMenuProblems(page, 'phone landscape 844x390', { shot: 'mobile-share-landscape.png' })).problems)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  // No share sheet in headless Chromium, so the phone gets the menu too: it must fit 390 px.
  problems.push(...(await shareMenuProblems(page, 'phone portrait 390x844', { shot: 'mobile-share.png' })).problems)
  problems.push(...(await phoneImageShareProblems(page)))
  return { problems, buttons, entry: { initials: stored.top, portrait, landscape } }
}

/** #272: where the sheet takes files (stubbed `canShare` / `share`: headless Chromium has no sheet), Share sends the story card with the line and link.
 * #374: Share is tapped twice while the stubbed sheet stays up until the step closes it: one `share()` call, and no menu over the sheet. */
async function phoneImageShareProblems(page) {
  const problems = []
  await page.evaluate(() => {
    window.__sharedData = null
    window.__shareCalls = 0
    window.__openSheets = []
    const stub = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true, writable: true })
    stub('canShare', (data) => Array.isArray(data?.files) && data.files.every((f) => f.type === 'image/png'))
    stub('share', async (data) => {
      window.__shareCalls++
      window.__sharedData = data
      await new Promise((resolve) => window.__openSheets.push(resolve))
    })
  })
  for (const tap of ['tap', 'second tap']) {
    await page.locator('.results-share').tap({ timeout: 30000 }).catch((e) => problems.push(`phone: ${tap} on Share: ${e.message}`))
  }
  const shared = await page
    .waitForFunction(() => window.__sharedData, null, { timeout: 30000, polling: 100 })
    .then(() => page.evaluate(async () => {
      const d = window.__sharedData
      const file = d.files?.[0]
      const bitmap = file ? await createImageBitmap(file) : null
      return {
        url: d.url, text: d.text, files: d.files?.length ?? 0, name: file?.name, type: file?.type,
        size: bitmap ? `${bitmap.width}x${bitmap.height}` : null,
        score: window.__SC_TEST__.stats().score,
      }
    }), () => null)
  // The second tap's share() (the card is drawn by now) would follow its click within a few frames.
  await page.waitForTimeout(1000)
  const calls = await page.evaluate(() => window.__shareCalls)
  await page.evaluate(() => window.__openSheets.forEach((close) => close()))
  await page.waitForTimeout(500)
  const menu = await page.evaluate(() => !!document.querySelector('.share-menu'))
  await page.evaluate(() => {
    delete navigator.canShare
    delete navigator.share
  })
  if (!shared) return [...problems, 'phone: with canShare({ files }) true, Share never called the share sheet']
  if (shared.files !== 1 || shared.type !== 'image/png') problems.push(`phone: shared ${shared.files} file(s) of type ${shared.type}, expected one PNG`)
  if (shared.size !== '1080x1920') problems.push(`phone: shared a ${shared.size} image, not the 1080x1920 story card`)
  if (shared.name !== `shootercoaster-level1-${shared.score}.png`) problems.push(`phone: shared file named ${shared.name}`)
  if (!shared.url?.includes('utm_campaign=share_image_native')) problems.push(`phone: image share link ${shared.url} lacks utm_campaign=share_image_native`)
  if (!shared.text?.startsWith('I scored ')) problems.push(`phone: image share line ${JSON.stringify(shared.text)}`)
  if (calls !== 1) problems.push(`phone: two taps on Share while its sheet was up called share() ${calls} times, expected once`)
  if (menu) problems.push('phone: the share menu opened although the sheet took the image')
  return problems
}

/** Touch playtest on a phone-sized viewport: real taps through the whole flow. */
async function runMobile(browser, base) {
  const started = Date.now()
  const ctx = await browser.newContext(PHONE)
  const page = await ctx.newPage()
  if (LEVEL_CHUNK_DELAY_MS > 0) await delayLevelChunk(page)
  const errors = []
  collectErrors(page, errors)
  const problems = []
  const phase = () => page.evaluate(() => window.__SC_TEST__.phase())
  const waitPhase = (p, timeout) =>
    page.waitForFunction((want) => window.__SC_TEST__.phase() === want, p, { timeout }).catch(() => {})
  // ?seed= pins the run seed for real taps on the level card (the URL override path).
  await page.goto(`${base}/?e2e=1&seed=${SEED}`, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })

  // Title -> WORLDS (tap); a tap on PLAY is the prod check's phone run (e2e/prod-check.mjs)
  if (!(await waitVisible(page, '.title-screen .worlds-button'))) problems.push('WORLDS button never appeared')
  await tapCentre(page, '.title-screen .worlds-button').catch((e) => problems.push(`tap WORLDS: ${e.message}`))
  await waitPhase('levelSelect', 15000)
  if ((await phase()) !== 'levelSelect') problems.push('tapping WORLDS did not open level select')

  // Level select -> level 1 (tap)
  const card = `.level-card[data-level="${MOBILE_LEVEL}"]`
  if (!(await waitVisible(page, card))) problems.push('level card never appeared')
  const pictured = page.waitForFunction((sel) => document.querySelector(sel)?.naturalWidth > 0, `${card} .level-postcard-still`, { timeout: 10000 })
  await pictured.catch(() => problems.push(`phone: ${MOBILE_LEVEL}'s card never showed its world's picture`))
  await page.screenshot({ path: path.join(OUT, 'mobile-level-select.png'), timeout: SHOT_TIMEOUT })
  const selectLayout = await page.evaluate(() => {
    const root = document.querySelector('.level-select')
    const cards = [...document.querySelectorAll('.level-card')]
    const tooNarrow = cards.filter((c) => {
      const r = c.getBoundingClientRect()
      return r.left < 0 || r.right > window.innerWidth || r.height < 44
    })
    const open = cards.filter((c) => c.dataset.level && !c.dataset.locked)
    const noFeats = open.filter((c) => !(c.querySelector('.level-feats')?.getBoundingClientRect().height > 0))
    return { hScroll: root ? root.scrollWidth > root.clientWidth : true, bad: tooNarrow.map((c) => c.dataset.level), noFeats: noFeats.map((c) => c.dataset.level) }
  })
  if (selectLayout.hScroll) problems.push('phone level select scrolls sideways')
  // #978: a phone can't hover or focus a card without launching it, so every open board shows its medals' feats.
  if (selectLayout.noFeats.length) problems.push(`phone level cards without their medal ticket: ${selectLayout.noFeats.join(',')}`)
  if (selectLayout.bad.length) problems.push(`phone level cards off screen or under 44 px: ${selectLayout.bad.join(',')}`)
  await page.locator(card).tap({ timeout: 30000 }).catch((e) => problems.push(`tap level: ${e.message}`))
  await waitPhase('playing', 15000)
  if ((await phase()) !== 'playing') problems.push('tapping the level card did not start the level')
  const music = await musicCrossfade(page)
  problems.push(...music.problems)
  const runSeed = await page.evaluate(() => window.__SC_TEST__.stats().runSeed)
  if (runSeed !== SEED) problems.push(`?seed=${SEED} did not set the run seed (got ${runSeed})`)
  if (!(await levelReady(page))) problems.push(NOT_LOADED(MOBILE_LEVEL))

  if (!(await pollUntil(page, () => waitVisible(page, '.hud-pause-button', 500), { ms: 40000 }))) problems.push('HUD never appeared')
  await pollUntil(page, async () => (await getStats(page)).onScreenEnemies > 0, { ms: Math.max(SECONDS, 10) * 2000 })
  // Level time held as in the desktop level steps (#305): on a slow runner the 60 s run ended before the Pause tap (#464).
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })

  const portraitAspect = await aspectProblems(page, 'portrait 390x844')
  problems.push(...portraitAspect.problems)

  // 10 taps, each offset 15-30 px from the nearest on-screen enemy (touch aim assist).
  const portraitTaps = await offsetTapKills(page, 'portrait')
  problems.push(...portraitTaps.problems)
  const { tapsOnEnemies, tapShots, tapKills } = portraitTaps.result
  const crosshairScale = await page.evaluate(() => {
    const el = document.querySelector('.crosshair-svg')
    return el ? new DOMMatrixReadOnly(getComputedStyle(el).transform).a : 0
  })
  if (Math.abs(crosshairScale - 1.25) > 0.01) problems.push(`crosshair not in touch mode (scale ${crosshairScale})`)

  // If the taps got no kill (already reported), killNearest(3) still sets up the
  // screenshot / HUD checks below (3 so the combo counter shows in its phone position).
  let fallbackKills = 0
  if (tapKills === 0) {
    const killEventsBefore = await page.evaluate(() => window.__SC_TEST__.combat.kills)
    fallbackKills = await page.evaluate(() => window.__SC_TEST__.killNearest(3))
    // enemy:killed (explosion, HUD enemy count) follows the ~80 ms kill pop, and
    // the pop freezes once game time is frozen below — let it finish first.
    const popDeadline = Date.now() + 20000
    let killEvents = killEventsBefore
    do {
      await waitFrames(page, 1, { maxMs: 5000, pollMs: 30 })
      killEvents = await page.evaluate(() => window.__SC_TEST__.combat.kills)
    } while (Date.now() < popDeadline && killEvents - killEventsBefore < fallbackKills)
    if (fallbackKills > 0 && killEvents === killEventsBefore) problems.push('killNearest hits did not produce an enemy:killed event')
  }
  // The level timer runs on wall-clock time, so on a slow runner the level can
  // time out (HUD unmounts) before the layout + pause checks. Freeze game time
  // now that the touch-input checks are done; pause still works while frozen.
  if ((await phase()) !== 'playing') problems.push(`level left 'playing' (${await phase()}) before the HUD layout checks`)
  // One more real tap with feedback held, so the screenshot shows the weapon's
  // muzzle flash + tracer (#65); then freeze game time with them on screen.
  {
    const vp = page.viewportSize()
    const [pt] = await page.evaluate(() => {
      window.__SC_TEST__.holdFeedback = true
      return window.__SC_TEST__.enemyScreenPoints(1)
    })
    const x = Math.min(Math.max(pt?.x ?? vp.width / 2, 8), vp.width - 8)
    const y = Math.min(Math.max(pt?.y ?? vp.height / 2, 8), vp.height - 80)
    await page.touchscreen.tap(x, y)
    await waitFrames(page, 1, { minMs: 80, maxMs: 4000, pollMs: 40 })
  }
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}.png`), timeout: SHOT_TIMEOUT })
  // PLAY was a real tap, so audio is unlocked here: the SFX kit exists now (it was
  // used by the taps) and its node count must not grow with more shots / kills.
  // Frozen time counts as slow-mo, so the music low-pass must be ducked.
  const audioPortrait = await page.evaluate(() => window.__SC_TEST__.audio())
  if (audioPortrait.ready) {
    if (audioPortrait.sfxNodes === 0) problems.push('audio unlocked but no SFX nodes after shooting')
    if (!audioPortrait.musicDucked) problems.push('music not ducked with game time frozen (slow-mo low-pass)')
  }
  const burstPortrait = await audioBurstProblems(page, 'portrait')
  problems.push(...burstPortrait.problems)
  const weaponPortrait = await weaponProblems(page, 'portrait 390x844')
  problems.push(...weaponPortrait.problems)
  const end = await getStats(page)
  if (end.kills === 0 && end.score <= 0) problems.push('no kill reached')

  const portrait = await hudLayoutProblems(page, 'portrait 390x844')
  problems.push(...portrait.problems)
  problems.push(...(await longChainProblems(page)))
  problems.push(...(await showstopperHudProblems(page, 'phone', [[390, 844], [360, 740], [844, 390], [667, 375]])).problems)
  problems.push(...(await hudCallProblems(page, 'phone', [[390, 844], [360, 640, true]])).problems)
  problems.push(...(await weaponAimSweepProblems(page, 'portrait 390x844')))

  await page.setViewportSize({ width: 844, height: 390 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const landscapeAspect = await aspectProblems(page, 'landscape 844x390 (rotated)')
  problems.push(...landscapeAspect.problems)
  const landscape = await hudLayoutProblems(page, 'landscape 844x390')
  problems.push(...landscape.problems)
  // Offset taps must also land in landscape; wait for a target first.
  const lsEnemyDeadline = Date.now() + 20000
  while (Date.now() < lsEnemyDeadline && (await getStats(page)).onScreenEnemies === 0) {
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
    await waitFrames(page, 1, { maxMs: 4000, pollMs: 100 })
  }
  const landscapeTaps = (await phase()) === 'playing'
    ? await offsetTapKills(page, 'landscape')
    : { result: null, problems: [`landscape: level left 'playing' (${await phase()}) before the taps`] }
  problems.push(...landscapeTaps.problems)
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await waitFrames(page, 1, { maxMs: 5000, pollMs: 40 })
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}-landscape.png`), timeout: SHOT_TIMEOUT })
  const audioLandscape = await page.evaluate(() => window.__SC_TEST__.audio())
  if (audioPortrait.ready && audioLandscape.sfxNodes !== audioPortrait.sfxNodes)
    problems.push(`SFX nodes grew while playing: ${audioPortrait.sfxNodes} -> ${audioLandscape.sfxNodes} (audio nodes created per shot/kill)`)
  const burstLandscape = await audioBurstProblems(page, 'landscape (rotated)')
  problems.push(...burstLandscape.problems)
  const weaponLandscape = await weaponProblems(page, 'landscape 844x390')
  problems.push(...weaponLandscape.problems)
  const bullets = await page.evaluate(() => window.__SC_TEST__.bullets())
  if (bullets.maxScreenFrac > BULLET_SCREEN_CAP)
    problems.push(`a bullet covered ${(bullets.maxScreenFrac * 100).toFixed(1)}% of the canvas height (cap ${BULLET_SCREEN_CAP * 100}%)`)
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })

  // Back to normal speed: the music low-pass must open again.
  // LevelAudio sets the duck every frame: decided on two rendered frames, not on wall time (#248).
  // A FRENZY or last-kill slow-mo the taps set off still ducks the music, as it should: wait its envelope out
  // (1.5 s of play) so the check sees the game's own timeScale back at 1 (#969).
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  const unducked = await waitFrames(page, 2, { pollMs: 40 })
  const slowMoDeadline = Date.now() + 8000
  while (Date.now() < slowMoDeadline && (await getStats(page)).timeScale < 1) await waitFrames(page, 1, { maxMs: 2000, pollMs: 40 })
  await waitFrames(page, 2, { maxMs: 4000, pollMs: 40 }) // LevelAudio's next frame applies the duck
  const gameTimeScale = (await getStats(page)).timeScale
  if (unducked.frames < 2) problems.push(`only ${unducked.frames} frame(s) in ${unducked.ms} ms after timeScale 1: the music duck went unchecked`)
  else if (gameTimeScale < 1) problems.push(`game timeScale still ${gameTimeScale} 8 s after setTimeScale(1): a slow-mo envelope never ended`)
  else if (audioPortrait.ready && (await page.evaluate(() => window.__SC_TEST__.audio().musicDucked)))
    problems.push('music still ducked at timeScale 1')

  // The on-ride photo's moment, for the phone's results below (#973).
  const photo = await ridePhotoProblems(page, MOBILE_LEVEL)
  problems.push(...photo.problems.map((p) => `phone: ${p}`))

  // Pause is a button (touch has no Escape key).
  if ((await phase()) !== 'playing') problems.push(`level left 'playing' (${await phase()}) before the pause tap`)
  await page.locator('.hud-pause-button').tap({ timeout: 30000 }).catch((e) => problems.push(`tap pause: ${e.message}`))
  await waitPhase('paused', 15000)
  if ((await phase()) !== 'paused') problems.push('tapping Pause did not pause')
  const menus = has('mobileMenus')
  let pauseCards = null
  // Phone frames take seconds under software GL: the HUD fades out before the menu fades in.
  if (menus) {
    if (await waitVisible(page, '.pause-card', 60000)) {
      const landscapeCard = await pauseCardLayout(page)
      problems.push(...landscapeCard.problems.map((p) => `phone landscape 844x390: ${p}`))
      await page.screenshot({ path: path.join(OUT, 'mobile-pause-landscape.png'), timeout: SHOT_TIMEOUT })
      pauseCards = { landscape: landscapeCard.rect }
      problems.push(...(await widestPauseCard(page)))
    } else problems.push('phone: the pause card never showed')
  }

  // Rotate back to portrait: the camera must follow again.
  await page.setViewportSize({ width: 390, height: 844 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const backAspect = await aspectProblems(page, 'portrait 390x844 (rotated back)')
  problems.push(...backAspect.problems)
  if (pauseCards) {
    const portraitCard = await pauseCardLayout(page)
    problems.push(...portraitCard.problems.map((p) => `phone portrait 390x844: ${p}`))
    await page.screenshot({ path: path.join(OUT, 'mobile-pause.png'), timeout: SHOT_TIMEOUT })
    pauseCards.portrait = portraitCard.rect

    // Settings from the pause menu (#35): fits 390 px, Back returns to the menu (mobile-settings.png).
    await page.getByRole('button', { name: 'Settings' }).tap({ timeout: 30000 }).catch((e) => problems.push(`tap Settings: ${e.message}`))
    if (await waitVisible(page, '.settings-card', 60000)) {
      const settings = await settingsLayout(page, 'phone portrait 390x844')
      problems.push(...settings.problems)
      await page.screenshot({ path: path.join(OUT, 'mobile-settings.png'), timeout: SHOT_TIMEOUT })
      pauseCards.settings = settings.rect
      await page.locator('.settings-back').tap({ timeout: 30000 }).catch((e) => problems.push(`tap settings Back: ${e.message}`))
      if (!(await waitVisible(page, '.pause-card', 60000))) problems.push('phone: Back from settings did not return to the pause menu')
    } else problems.push('phone: Settings in the pause menu never opened')
  }

  const bossHud = menus && (await phase()) === 'paused' ? await mobileBossHud(page) : { problems: [], rects: null }
  problems.push(...bossHud.problems)

  const resultsLayout = menus ? await mobileResults(page) : { problems: [], buttons: null, entry: null }
  problems.push(...resultsLayout.problems)
  const print = photo.result?.taken ? await mobileResultsPhoto(page, { ended: menus }) : { problems: [], print: null }
  problems.push(...print.problems)
  const switches = menus ? await musicSwitches(page) : { problems: [], switches: null }
  problems.push(...switches.problems)

  const hookErrors = await page.evaluate(() => window.__SC_TEST__.errors)
  const allErrors = [...errors, ...hookErrors]
  if (allErrors.length) problems.push(`${allErrors.length} error(s)`)
  await ctx.close()
  return {
    id: `mobile-${MOBILE_LEVEL}`,
    ok: problems.length === 0,
    problems,
    seconds: (Date.now() - started) / 1000,
    mobile: {
      taps: 10, tapsOnEnemies, tapShots, tapKills, fallbackKills, crosshairScale,
      portraitTaps: portraitTaps.result, landscapeTaps: landscapeTaps.result,
      audio: { portrait: audioPortrait, landscape: audioLandscape, music: music.result, switches: switches.switches },
      audioBurst: { portrait: burstPortrait.burst, landscape: burstLandscape.burst },
      views: { portrait: portraitAspect.view, landscape: landscapeAspect.view, portraitAgain: backAspect.view },
      bulletMaxScreenFrac: bullets.maxScreenFrac,
      pauseCards,
      resultsButtons: resultsLayout.buttons,
      resultsEntry: resultsLayout.entry,
      ridePhoto: photo.result && { ...photo.result, print: print.print },
    },
    kills: end.kills,
    score: end.score,
    hud: { portrait: portrait.rects, landscape: landscape.rects, boss: bossHud.rects },
    weapon: { portrait: weaponPortrait.box, landscape: weaponLandscape.box },
    errors: allErrors,
  }
}

/** Far past a slow runner's stages, so only a visit that hangs meets them. */
const FIRST_VISIT_WAIT_MS = { title: 60000, ride: 120000, kill: 60000 }

/** Shader programs a first ride links after PLAY, once the title has built the shared ones (#2558). */
async function programsCheck(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  const errors = []
  collectErrors(page, errors)
  await page.addInitScript(() => {
    window.__linkedPrograms = 0
    const proto = WebGL2RenderingContext.prototype
    const link = proto.linkProgram
    proto.linkProgram = function (program) {
      window.__linkedPrograms++
      return link.call(this, program)
    }
  })
  await gotoPage(page, `${base}/?e2e=1&countdown=1&seed=${SEED}`, { waitUntil: 'commit' }, { onRetry: () => { errors.length = 0 } })
  const reached = (check, timeout) => page.waitForFunction(check, null, { timeout, polling: 50 }).then(() => true, () => false)
  const problems = []
  let linked = null
  if (await reached(() => window.__SC_TEST__?.initTimings().sharedPrograms !== undefined, FIRST_VISIT_WAIT_MS.title)) {
    const onTitle = await page.evaluate(() => window.__linkedPrograms)
    const pressed = await clickWhenHit(page, '.title-screen .title-play', 'PLAY')
    if (pressed) problems.push(pressed)
    if (await reached(() => window.__SC_TEST__.shaderWarmup?.done, FIRST_VISIT_WAIT_MS.ride)) linked = (await page.evaluate(() => window.__linkedPrograms)) - onTitle
  }
  problems.push(...firstRideProgramProblems(linked))
  errors.push(...(await page.evaluate(() => window.__SC_TEST__?.errors ?? [])))
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id: 'programs', ok: problems.length === 0, problems, errors, firstRidePrograms: linked }
}

/** A stranger's first visit (#2236): the model player shoots, so the kill waits on what is in sight, not on a bullet landing at ~2 fps. */
async function firstVisitCheck(browser, base, id, viewport) {
  const phone = viewport === 'phone'
  const ctx = await browser.newContext(phone ? PHONE : { viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  if (LEVEL_CHUNK_DELAY_MS > 0) await delayLevelChunk(page)
  const errors = []
  collectErrors(page, errors)
  const reached = (check, timeout) => page.waitForFunction(check, null, { timeout, polling: 50 }).then(() => true, () => false)
  await gotoPage(page, `${base}/?e2e=1&countdown=1&seed=${SEED}`, { waitUntil: 'commit' }, { onRetry: () => { errors.length = 0 } })

  const problems = []
  let kill = null
  if (await reached(() => window.__SC_TEST__?.initTimings().playReady !== undefined, FIRST_VISIT_WAIT_MS.title)) {
    await page.evaluate((rate) => {
      const api = window.__SC_TEST__
      api.autoFire(true, rate)
      const watch = () => {
        if (api.stats().kills === 0) return requestAnimationFrame(watch)
        window.__firstKill = { ms: Math.round(performance.now()), levelTime: api.rideLevelTime() }
        api.autoFire(false)
        api.setTimeScale(0)
      }
      watch()
    }, PLAYER_HITS_PER_SECOND)
    const pressed = await clickWhenHit(page, '.title-screen .title-play', 'PLAY', 30000, phone ? ({ x, y }) => page.touchscreen.tap(x, y) : undefined)
    if (pressed) problems.push(pressed)
    const riding = await reached(() => window.__SC_TEST__.initTimings().firstPlayingFrame !== undefined, FIRST_VISIT_WAIT_MS.ride)
    if (riding && (await reached(() => window.__firstKill, FIRST_VISIT_WAIT_MS.kill))) kill = await page.evaluate(() => window.__firstKill)
  }
  const { startup, runLog, level, phase } = await page.evaluate(() => {
    const api = window.__SC_TEST__
    return { startup: api?.initTimings() ?? {}, runLog: api?.runLog ?? [], level: api?.stats().currentLevel, phase: api?.phase() }
  })
  const times = { titleMs: startup.playReady ?? null, rideMs: startup.firstPlayingFrame ?? null, killMs: kill?.ms ?? null }
  const parts = firstVisitParts(runLog, times.rideMs)
  problems.push(...firstVisitProblems(viewport, times, BUDGETS.firstVisit))
  const shot = await page.screenshot({ path: path.join(OUT, phone ? 'mobile-first-kill.png' : 'first-kill.png'), timeout: SHOT_TIMEOUT })
  if (kill) {
    if (level !== 'level1') problems.push(`PLAY on a first visit started ${level}, not level1`)
    if (phase !== 'playing') problems.push(`the first kill's shot is in phase "${phase}", not the ride`)
    problems.push(...(await hudLayoutProblems(page, `first visit (${viewport})`)).problems)
    if (looksBlank(await imageStats(page, shot))) problems.push("the first kill's shot looks blank")
  }
  errors.push(...(await page.evaluate(() => window.__SC_TEST__?.errors ?? [])))
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id, ok: problems.length === 0, problems, errors, firstVisit: { viewport, times, parts, killLevelTime: kill?.levelTime ?? null, startup } }
}

async function run() {
  const runStarted = Date.now()
  const budget = startTimeBudget(runStarted)
  const base = arg('url') ?? (preview = await startPreview({ dist: DIST, base: BASE_PATH })).url
  if (arg('url')) {
    buildAtStart = await fetchFingerprint(base)
    console.log(buildAtStart ? `build under test: ${buildAtStart.entry}` : `build under test: unknown (no entry script in ${base}/)`)
  }
  const browser = await launchBrowser(['--autoplay-policy=no-user-gesture-required'])
  let failed = false

  /** `whileLoading(page)` runs from the navigation's commit, before the page has loaded; its result comes back as `loading`. */
  const newPage = async (query = 'e2e=1', options = {}, whileLoading = null) => {
    const ctx = await browser.newContext({ viewport: PLAN_VIEWPORT, ...options })
    // The results Share check reads back what it copied (#87).
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'])
    // Settled level steps for the ride and pacing (`settledSteps.mjs`): defined before React loads.
    await ctx.addInitScript(installSettledStepper)
    if (DATE_SHIFT_MS) await ctx.addInitScript(shiftPageDate, DATE_SHIFT_MS)
    const page = await ctx.newPage()
    if (LEVEL_CHUNK_DELAY_MS > 0) await delayLevelChunk(page)
    const errors = []
    collectErrors(page, errors)
    await gotoPage(page, `${base}/?${query}`, { waitUntil: whileLoading ? 'commit' : 'load' }, { onRetry: () => { errors.length = 0 } })
    const loading = whileLoading ? await whileLoading(page) : null
    await page.waitForLoadState('load')
    await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
    return { ctx, page, errors, loading }
  }
  /** `id` (and `level`) name the failed check when the step throws (`runStep.mjs`). */
  const step = async (fn, id, level) => {
    const r = await runStep(fn, { id, level, browser })
    failed ||= !r.ok
    results.push(r)
    // As each step ends: a run stopped at its cap prints no summary, and this is what its log keeps (#1693).
    console.log(`step ${r.id}${level && level !== r.id ? ` ${level}` : ''} ${r.ok ? 'ok' : 'failed'} ${r.seconds.toFixed(0)}s (${((Date.now() - runStarted) / 1000).toFixed(0)}s in)`)
    return r
  }
  // `finish(r)`: after the page's errors are counted, before the step passes or fails.
  const pageStep = (id, level, check, query, finish) => step(async () => {
    const p = await newPage(query)
    const r = await check(p.page)
    r.errors = [...p.errors, ...(await p.page.evaluate(() => window.__SC_TEST__.errors))]
    if (r.errors.length) r.problems.push(`${r.errors.length} error(s)`)
    finish?.(r)
    r.ok = r.problems.length === 0
    await p.ctx.close()
    return r
  }, id, level)

  // 1. Title screen
  const t = await newPage('e2e=1&gpuSync=1', {}, has('title') ? posterHandoff : null)
  const levels = await t.page.evaluate(() => window.__SC_TEST__.levels())
  if (has('title')) {
    await step(async () => {
      const lap = lapTimer()
      const titleWait = await waitFrames(t.page, MIN_FRAMES, { maxMs: FRAME_DEADLINE_MS, pollMs: 500 })
      lap('frames')
      const titleImg = await captureTitleScene(t.page, path.join(OUT, 'title.png'), FRAME_DEADLINE_MS)
      lap('shot')
      const drawCalls = [await t.page.evaluate(() => window.__SC_TEST__.drawCalls)]
      const fly = await titleFlyBy(t.page, drawCalls, lap)
      const budget = await titleBudget(t.page, drawCalls)
      const poster = t.loading
      const noJs = await posterWithoutJs(browser, base, t.page)
      lap('noJs')
      const fonts = await fontProblems(t.page)
      const play = await titlePlayCheck(t.page)
      lap('play')
      const problems = [...fly.problems, ...poster.problems, ...noJs, ...fonts, ...play]
      if (titleWait.frames < MIN_FRAMES) problems.push(`render loop stalled (${titleWait.frames} frames in ${(titleWait.ms / 1000).toFixed(0)}s)`)
      if (looksBlank(titleImg)) problems.push('title.png: the 3D scene behind the UI looks blank')
      if (budget.over.length && PERF_GATE) problems.push(`title scene over budget: ${budget.over.join(', ')}`)
      if (t.errors.length) problems.push(`${t.errors.length} error(s)`)
      return {
        id: 'title', ok: problems.length === 0, problems, frames: titleWait.frames, frameSeconds: titleWait.ms / 1000, image: titleImg,
        title: fly.result, drawCalls: budget.drawCalls, scene: budget.scene, posterShots: poster.shots, posterOffsets: poster.offsets, laps: lap.laps, errors: t.errors,
      }
    }, 'title')
  }
  await t.ctx.close()

  if (has('programs')) await step(() => programsCheck(browser, base), 'programs')
  if (has('firstVisit')) await step(() => firstVisitCheck(browser, base, 'firstVisit', 'desktop'), 'firstVisit')

  // 1a. Campaign landing path; not for portal builds (--base), which portals serve at their own path.
  if (has('landing') && !arg('base')) await step(() => landingPathCheck(browser, base), 'landing')

  // 1b. Level select with saved progress + keyboard-only start
  // At Low (#1327): nothing here reads the quality, and the scene behind the cards renders at its cheapest.
  if (has('levelSelect')) await pageStep('levelSelect', null, (page) => levelSelectCheck(page, levels), 'e2e=1&quality=low')

  if (has('ending')) await step(() => endingCheck(newPage, levels), 'ending')

  // 1b'. Daily Run from its card: today's seed, same spawns on a second load, daily results, campaign saves untouched
  if (has('daily')) await step(() => dailyCheck(newPage), 'daily')

  // 1b''. Boss Rush (#1011): opened by the run that puts a star everywhere, two stages, the rush's results, campaign saves untouched
  if (has('bossRush')) {
    await step(() => modeOpensCheck(newPage), 'bossRush-opens')
    await step(() => bossRushCheck(newPage), 'bossRush')
  }
  // 1b'''. Grand Tour (#1299): 2 stars everywhere open it, a stage change carries the score, the last boss ends it on its results
  if (has('grandTour')) await step(() => grandTourCheck(newPage), 'grandTour')
  if (has('calledRule')) await step(() => calledRuleCheck(newPage, levels), 'calledRule')
  if (has('dare')) await step(() => dareCheck(newPage, levels), 'dare')

  // 1c. Settings from the title (settings.png): layout, Esc, persisted across a reload
  if (has('settings')) await pageStep('settings', null, settingsCheck)

  // 2. Every level (or the requested subset); the first one also plays the FRENZY / leaderboard checks (`frenzy`)
  const wanted = planLevels(PLAN, levels.map((l) => l.id))
  const first = wanted[0]
  for (const id of has('ride') ? wanted : []) {
    const { ctx, page, errors } = await newPage()
    const started = Date.now()
    const cdp = CPU_THROTTLE > 1 ? await ctx.newCDPSession(page) : null
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE })
    const tour = await tourShots(page, id, { shots: has('tour') })
    // Ride frames only (#541): the level mount, the warm-up's compiles (#597) and the pinned tour shots are not the
    // ride's. The tour waited on `levelReady()`, so the warm-up is done unless the scene never loaded.
    if (cdp) {
      await page.evaluate(() => {
        const s = window.__SC_TEST__
        const reset = () => {
          if (!s.shaderWarmup?.done) return requestAnimationFrame(reset)
          s.maxFrameMs = 0
          s.longFrames = 0
        }
        reset()
      })
    }
    const ride = await rideToLevelTime(page, id, SECONDS, MIN_FRAMES, { started: !tour.problems.includes(NOT_LOADED(id)) })
    const throttled = cdp ? { rate: CPU_THROTTLE, ...(await page.evaluate(() => ({ maxMs: window.__SC_TEST__.maxFrameMs, count: window.__SC_TEST__.longFrames }))) } : null
    // Combat, the shot and the results run at full speed: their deadlines were set for it.
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    // Frozen at SECONDS of level time until the enemy probe: the ride stats, perf gate, shot and probe share that moment.
    const stats = await page.evaluate(() => {
      const s = window.__SC_TEST__
      return {
        levelTime: s.nextWave()?.levelTime ?? null, avgFrameMs: s.avgFrameMs, drawCalls: s.drawCalls, triangles: s.triangles,
        phase: s.phase(), hookErrors: s.errors, scene: s.sceneStats?.() ?? null, particles: s.particles(),
      }
    })
    const png = await page.screenshot({ path: path.join(OUT, `${id}.png`), timeout: SHOT_TIMEOUT })
    const img = await imageStats(page, png)
    const enemyShot = { ...(await captureEnemyCloseup(page, id, png)), levelTime: stats.levelTime }
    const hole = await cloudHoleShot(page, id)
    const { frames } = ride
    const frameSeconds = ride.ms / 1000
    const problems = [...tour.problems, ...hole.problems]
    stats.tour = tour.shots
    if (hole.result) stats.cloudHole = hole.result
    const spawnDigest = await nextSpawnDigest(page, null)
    if (!spawnDigest) problems.push('spawnDigest() never reported the spawns')

    if (frames < MIN_FRAMES) problems.push(`render loop stalled (${frames} frames in ${frameSeconds.toFixed(0)}s)`)
    else if (ride.levelTime == null) problems.push(`the level registered no waves: nextWave() still null after ${frameSeconds.toFixed(0)} s`)
    else if (ride.stuck) problems.push(ride.stuck)
    if (looksBlank(img)) problems.push('frame looks blank')
    if (stats.phase !== 'playing') problems.push(`unexpected phase "${stats.phase}" after ride`)
    if (enemyShot.error) problems.push(`enemy probe failed: ${enemyShot.error}`)
    else if (enemyShot.onScreen === 0) {
      problems.push(`no enemies on screen at ${enemyShot.levelTime?.toFixed(1)} s of level time`)
    } else if (enemyShot.readable < Math.min(MIN_READABLE, enemyShot.onScreen)) {
      // Every enemy on screen must be readable up to MIN_READABLE of them: one readable enemy of one passes (#250).
      problems.push(`${enemyShot.readable} readable enemies (≥ ${READABLE_PX} px) of ${enemyShot.onScreen} on screen at ${enemyShot.levelTime?.toFixed(1)} s of level time (need ${Math.min(MIN_READABLE, enemyShot.onScreen)})`)
    }
    if (stats.scene && !stats.scene.environment) problems.push('no scene.environment (sky env map not baked)')
    if (!stats.particles.mounted || stats.particles.points <= 0) problems.push('no ambient particle field (BiomeDefinition.particles)')
    const desktopAspect = await aspectProblems(page, 'desktop 1280x720')
    problems.push(...desktopAspect.problems)
    stats.view = desktopAspect.view
    const perfGate = PERF_GATE ? sceneBudgetCheck(id, stats) : null
    if (perfGate?.over.length && !perfGate.knownOver) problems.push(`over budget: ${perfGate.over.join(', ')}`)
    const frenzy = has('frenzy') && id === first
    await page.evaluate((cap) => { window.__SC_TEST__.timerStepMax = cap }, COMBAT_STEP_MAX)
    const online = frenzy ? await stubOnlineBoard(page) : null
    const repair = await repairCheck(page, id)
    problems.push(...repair.problems)
    stats.repair = repair.result
    const roost = await roostCheck(page, id)
    problems.push(...roost.problems)
    stats.roost = roost.result
    const play = await playLevel(page, id, { frenzy, leaderboard: frenzy, online, shot: has('shot'), results: has('results'), share: has('share'), falls: has('falls') })
      .finally(() => page.evaluate(() => { window.__SC_TEST__.holdLevelTime = false }).catch(() => {}))
    problems.push(...play.problems)
    const shaders = await programsAfterWarmup(page)
    gatePrograms(problems, shaders)
    const longFrame = GATE_LONG_FRAMES ? throttleGateProblem(id, throttled, BUDGETS.throttle) : null
    if (longFrame) problems.push(longFrame)
    const frenzyEnd = frenzy ? await frenzyEndProblems(page, id, online) : null
    if (frenzyEnd) problems.push(...frenzyEnd.problems)
    const hookErrors = await page.evaluate(() => window.__SC_TEST__.errors)
    const allErrors = [...errors, ...hookErrors]
    if (allErrors.length) problems.push(`${allErrors.length} error(s)`)
    if (perfGate?.placeholder) problems.push(...fillPlaceholderBudget('scene', id, perfGate.placeholder, problems))
    const ok = problems.length === 0
    failed ||= !ok
    delete stats.hookErrors
    results.push({
      id, ok, problems, frames, frameSeconds, rideMsPerFrame: frames > 0 ? ride.ms / frames : null,
      seconds: (Date.now() - started) / 1000, spawnDigest, ...stats, perfGate, shaders, throttled,
      kills: play.kills, score: play.score, combat: play.combat, results: play.results, frenzyEnd: frenzyEnd?.result ?? null, image: img, enemies: enemyShot, errors: allErrors,
    })
    await ctx.close()
  }

  // 2b. ?quality=low against the default: dpr 1, no contact shadows, fewer draw calls (<id>-low.png)
  if (has('quality') && first) {
    await step(async () => {
      const r = await qualityCheck(newPage, first)
      if (r.errors.length) r.problems.push(`${r.errors.length} error(s)`)
      r.ok = r.problems.length === 0
      return r
    }, 'quality', first)
  }

  // 3. Seeded spawns: a fresh page + the same seed gives the same enemies; another seed doesn't
  const firstLevel = results.find((r) => r.id === first)
  if (has('seed') && firstLevel?.spawnDigest) {
    await step(async () => {
      const s = await newPage()
      const r = await seedCheck(s.page, firstLevel)
      r.errors = s.errors
      await s.ctx.close()
      return r
    }, 'seed-check', first)
  }

  // 4. Leaving the tab pauses the run and never drains the timer; then 4b. the pause menu on the same page (pause.png)
  if (has('pause') && first) {
    const h = await newPage()
    // A slow runner's long frames are what let enemies change across the hide (#1938): `--cpu-throttle` reproduces it here too.
    const cdp = CPU_THROTTLE > 1 ? await h.ctx.newCDPSession(h.page) : null
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE })
    const r = await step(async () => {
      const r = await hiddenPauseCheck(h.page, first)
      r.errors = [...h.errors, ...(await h.page.evaluate(() => window.__SC_TEST__.errors))]
      if (r.errors.length) r.problems.push(`${r.errors.length} error(s)`)
      r.ok = r.problems.length === 0
      return r
    }, 'hidden-pause', first)
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    await step(async () => {
      const m = await pauseMenuCheck(h.page, first)
      m.errors = [...h.errors, ...(await h.page.evaluate(() => window.__SC_TEST__.errors))].slice(r.errors.length)
      if (m.errors.length) m.problems.push(`${m.errors.length} error(s)`)
      m.ok = m.problems.length === 0
      return m
    }, 'pause-menu', first)
    await h.ctx.close()
  }

  // 5. A real start: Ready / Set / GO over the warming-up level, then playing
  if (has('countdown') && first) await pageStep('countdown', first, (page) => countdownCheck(page, first), 'e2e=1&countdown=1')

  // 6. Top speed: banking + wind streaks (speed.png)
  if (has('speed') && first) await pageStep('speed', first, (page) => speedCheck(page, SPEED_LEVEL && wanted.includes(SPEED_LEVEL) ? SPEED_LEVEL : first))

  // 6a. A lazy chunk that fails once loads after the page reloads (#888): its own page, so the route is set before the first load
  if (has('chunkRetry') && first) {
    await step(async () => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
      const page = await ctx.newPage()
      const errors = []
      collectErrors(page, errors)
      const r = await chunkRetryCheck(page, base, first)
      // The aborted request is the one expected error.
      r.errors = [...errors.filter((e) => !/Failed to load resource: net::ERR_FAILED/.test(e)), ...(await page.evaluate(() => window.__SC_TEST__.errors))]
      await ctx.close()
      for (const ticks of [0, 1, 2]) {
        const lateCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
        const late = await lateCtx.newPage()
        collectErrors(late, r.errors)
        r.problems.push(...(await lateMotionCheck(late, base, first, ticks)))
        r.errors.push(...(await late.evaluate(() => window.__SC_TEST__.errors)))
        await lateCtx.close()
      }
      if (r.errors.length) r.problems.push(`${r.errors.length} error(s)`)
      r.ok = r.problems.length === 0
      return r
    }, 'chunkRetry', first)
  }

  // 6a'. A load that stops, and WebGL lost or missing: the boards and their ways on (load-stalled-*.png, graphics-*.png)
  if (has('loadStall') && first) {
    await step(async () => {
      const open = async (query, prepare) => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
        const page = await ctx.newPage()
        const errors = []
        collectErrors(page, errors)
        await prepare?.(page)
        await gotoPage(page, `${base}/?${query}`, { waitUntil: 'load' }, { onRetry: () => { errors.length = 0 } })
        await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
        // three, React Three Fiber and the composer (its `alpha`, which R3F reports though a boundary caught it) complain
        // of the context they lost or never got: the point here.
        const close = async () => {
          await ctx.close()
          return errors.filter((e) => !/WebGL|context|reading 'alpha'/i.test(e))
        }
        return { page, close }
      }
      const r = await loadStallCheck({ open, levelId: first, seed: SEED, out: OUT, shotTimeout: SHOT_TIMEOUT })
      return { ...r, errors: [], ok: r.problems.length === 0 }
    }, 'loadStall', first)
  }

  // 6b. Spawn choreography: the crow wave's tell, then its V flying in (level2-wave.png)
  if (has('wave') && wanted.includes(WAVE_CHECK.level)) await pageStep('wave', WAVE_CHECK.level, waveCheck)

  // 6b'. The weather pulse with its wave: sandstorm, blizzard (<level>-weather.png)
  for (const id of has('weather') ? WEATHER_LEVELS.filter((l) => wanted.includes(l)) : []) await pageStep('weather', id, (page) => weatherCheck(page, id))

  // 6b''. Level 8's Bloom: nothing grown short of the east door, all of it over the helix (level8-bloom-before.png, level8-bloom.png)
  for (const id of has('bloom') ? STEP_LEVELS.bloom.filter((l) => wanted.includes(l)) : []) await pageStep('bloom', id, (page) => bloomCheck(page, id))

  // 6c. The finales: summoned, shot down in phase order (<level>-boss.png, <level>-boss-down.png)
  for (const check of has('boss') ? BOSS_CHECKS.filter((c) => wanted.includes(c.level)) : []) {
    await pageStep('boss', check.level, async (page) => {
      if (CPU_THROTTLE > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE })
      return bossCheck(page, check)
    })
  }

  // 6e. Weapon pickups: one shot with a real bullet, the fan, the badge, expiry (level1-pickup.png)
  if (has('pickup') && wanted.includes(PICKUP_CHECK.level)) await pageStep('pickup', PICKUP_CHECK.level, pickupCheck)

  // 6e. A balloon animal pops into its loose balloons (level1-split.png)
  if (has('split') && wanted.includes(SPLIT_CHECK.level)) await pageStep('split', SPLIT_CHECK.level, splitCheck)

  // 6e'. The Night Rides: dark sky, readable enemies, inside the scene budget (level1-night.png, level2-night.png…)
  for (const id of has('night') ? NIGHT_CHECK.levels.filter((l) => wanted.includes(l)) : []) await pageStep('night', id, (page) => nightCheck(page, id))

  // 6f. Shoot-to-switch: the shot run rides the hard branch, the other the easy way (level6-switch.png, level6-switch-hard.png)
  if (has('switch') && wanted.includes(SWITCH_CHECK.level)) await pageStep('switch', SWITCH_CHECK.level, (page) => switchCheck(page, { darkShots: has('dark') }))

  // 6d. The score engine and arcade SFX: title -> level -> pause -> results
  if (has('audio') && wanted.includes(AUDIO_CHECK.level)) {
    await step(async () => {
      const sc = await newPage('e2e=1')
      const r = await audioCheck(sc.page)
      const errors = [...sc.errors, ...(await sc.page.evaluate(() => window.__SC_TEST__.errors))]
      if (errors.length) r.problems.push(`${errors.length} error(s)`)
      await sc.ctx.close()
      return { id: 'audio', ok: r.problems.length === 0, problems: r.problems, engine: r.result, errors }
    }, 'audio', AUDIO_CHECK.level)
  }

  // 6f. Pacing: every level's whole run, unfired, against budgets.json `pacing` (pacing.json)
  const pacing = {}
  for (const id of has('pacing') ? wanted : []) {
    const r = await pageStep('pacing', id, (page) => pacingCheck(page, id), undefined, (r) => {
      if (r.placeholder) r.problems.push(...fillPlaceholderBudget('pacing', id, r.placeholder, r.problems))
      delete r.placeholder
    })
    if (!r.threw && r.pacing) pacing[id] = { ...r.pacing, timeline: r.timeline }
    delete r.timeline
  }
  if (Object.keys(pacing).length) fs.writeFileSync(path.join(OUT, 'pacing.json'), JSON.stringify({ step: PACING_STEP, seed: SEED, size: PLAN_SIZE, levels: pacing }))

  // 7. The first visit and the touch playtest on a phone viewport (--mobile)
  if (has('mobileFirstVisit')) await step(() => firstVisitCheck(browser, base, 'mobileFirstVisit', 'phone'), 'mobileFirstVisit')
  if (has('mobile')) await step(() => runMobile(browser, base), `mobile-${MOBILE_LEVEL}`)

  // A shard with no ride reads the runner from the probe (#1804); with a ride, the ride says it.
  const probeMs = budget && !results.some((r) => r.rideMsPerFrame > 0) ? await probeRunner(browser) : null
  await browser.close()
  if (preview) stopPreview(preview.proc)

  if (budget) {
    const r = budget.result((Date.now() - runStarted) / 1000, probeMs)
    failed ||= !r.ok
    results.push(r)
  }
  const redeploy = failed ? await redeployedMidRun() : null
  if (redeploy) results.push(redeploy)
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
  if (CPU_THROTTLE > 1 && has('ride')) fs.writeFileSync(path.join(OUT, 'throttle.json'), JSON.stringify({ seed: SEED, ...throttleReport(CPU_THROTTLE, results) }, null, 2))
  for (const r of results) {
    const en = r.enemies && !r.enemies.error
      ? ` enemiesOnScreen=${r.enemies.onScreen}${r.enemies.levelTime != null ? ` at ${r.enemies.levelTime.toFixed(1)}s` : ''} readable=${r.enemies.readable} largestPx=${r.enemies.largestPx}`
      : ''
    const note = r.id === 'time' || r.id === 'build'
    const extra = note
      ? (r.ok ? ` ${r.text}` : '')
      : r.threw
      ? (r.level ? ` ${r.level}` : '')
      : r.id === 'title'
      ? (r.title ? ` 6 s later: turned ${r.title.turnedDeg.toFixed(1)} deg, moved ${r.title.moved.toFixed(0)}; hint "${r.title.hint}"; attract ${r.title.attract ? `bars ${r.title.attract.bars.join(' / ')}` : 'none'}; key -> ${r.title.opened ? 'levelSelect' : 'stuck'}` : '') +
        ` draws=${r.drawCalls} scene objs=${r.scene?.objects} tris=${r.scene?.triangles}; poster: ${r.posterShots} load shots, off by ${JSON.stringify(r.posterOffsets ?? {})}; s: ${Object.entries(r.laps ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}`
      : r.firstRidePrograms !== undefined
        ? ` ${r.firstRidePrograms} shader programs linked between PLAY and the ride`
      : r.firstVisit
        ? ` ${firstVisitSummary(r.firstVisit)}`
      : r.landing
        ? ` ${r.landing.requested} -> ${r.landing.pathname}${r.landing.search} phase=${r.landing.phase} internal marker=${r.landing.marker} failed requests=${r.landing.failed}`
      : r.grandTour
        ? ` stages ${r.grandTour.stages.join(' -> ')}, ${r.grandTour.carried} carried into the last world, ${r.grandTour.score} at the end, ready ${r.grandTour.switchMs} ms after the first switch`
      : r.modeOpens
        ? ` ticket "${r.modeOpens.hint}", results opened ${r.modeOpens.opened.join(',') || 'nothing'}`
      : r.bossRush
        ? ` stages ${r.bossRush.stages.join(' -> ')}, ${r.bossRush.seconds?.toFixed(1) ?? '-'} s carried into stage 2, ready ${r.bossRush.switchMs} ms after the switch`
      : r.daily
        ? ` ${r.daily.dateKey} ${r.daily.level} seed=${r.daily.seed} digest=${r.daily.digest} again=${r.daily.digestAgain} record=${r.daily.record} replaySeed=${r.daily.replaySeed}`
      : r.levelSelect
        ? ` cards=${r.levelSelect.cards} locked=${r.levelSelect.locked} stars=${r.levelSelect.total} top=${r.levelSelect.initials.filter(Boolean).join(',')}` +
          (r.levelSelect.shelf ? ` prizes=${r.levelSelect.shelf.shown.join(',')}` : '') +
          (r.levelSelect.keyboard ? ` keys: ${r.levelSelect.focused} <- ${r.levelSelect.keyboard.left}, locked ${r.levelSelect.keyboard.locked} Enter -> ${r.levelSelect.keyboard.phaseAfterLocked}, Enter -> ${r.levelSelect.keyboard.level} ${r.levelSelect.keyboard.phase}` : '')
      : r.settings
        ? ` card ${JSON.stringify(r.settings.card)} quality ${r.settings.quality.join(' -> ')} (reload) music ${r.settings.musicVolume} textures ${r.settings.textures.join(' -> ')}`
      : r.quality
        ? ` ${r.quality.level} draws default=${r.quality.drawCalls[0]} low=${r.quality.drawCalls[1]} dpr ${r.quality.dpr.join(' -> ')}`
      : r.seedCheck
        ? ` ${r.seedCheck.level} seed ${SEED}: ${r.seedCheck.digest} (reload ${r.seedCheck.reloaded}, again ${r.seedCheck.again}) seed ${SEED + 1}: ${r.seedCheck.other}`
      : r.hiddenPause
        ? ` ${r.hiddenPause.level} timer ${r.hiddenPause.before.toFixed(1)} -> after 5s hidden ${r.hiddenPause.whileHidden.toFixed(1)}` +
          ` -> ${r.hiddenPause.resumed.toFixed(1)} after ${r.hiddenPause.resumedSeconds.toFixed(0)}s resumed, trigger held ${r.hiddenPause.heldBefore}->${r.hiddenPause.heldAfter},` +
          ` kills ${r.hiddenPause.kills.join('->')}, live ${r.hiddenPause.liveEnemies.join('->')},` +
          ` ride ${r.hiddenPause.ride.map((t) => t.toFixed(4)).join('->')}, wave due ${r.hiddenPause.wave.due}s arrived ${typeof r.hiddenPause.wave.arrivedAt === 'number' ? r.hiddenPause.wave.arrivedAt.toFixed(2) + 's' : r.hiddenPause.wave.arrivedAt}`
      : r.pauseMenu
        ? ` ${r.pauseMenu.level} card ${JSON.stringify(r.pauseMenu.card)}, focus ${r.pauseMenu.focusOnOpen} -> ${r.pauseMenu.afterArrow},` +
          ` photo ${JSON.stringify(r.pauseMenu.photo)},` +
          ` restart ride ${r.pauseMenu.restart.ride.map((t) => t.toFixed(4)).join('->')} level time ${r.pauseMenu.restart.levelTime.map((t) => t?.toFixed(1)).join('->')}`
      : r.countdown
        ? ` ${r.countdown.level} intro ${r.countdown.intro.seconds?.toFixed(2)} s (longest frame ${r.countdown.intro.maxFrameMs.toFixed(0)} ms,` +
          ` ${r.countdown.intro.goOffset?.toFixed(2)} off the seat at its end; a tap skipped one at ${r.countdown.introSkip.seconds?.toFixed(2)} s),` +
          ` "${r.countdown.stepText}" timer ${r.countdown.timerDuring.toFixed(1)} -> ${r.countdown.timerAtGo.toFixed(1)} at GO,` +
          ` held into play: ${r.countdown.shotsHeldIntoPlay} shots, replay into ${r.countdown.replayPhase}, tap in ${r.countdown.skipTapIn},` +
          (r.countdown.swoop ? ` tour ${r.countdown.swoop.high.height.toFixed(0)} over the seat at its reveal,` : '') +
          ` shader warm-up ${r.countdown.warmup?.done ? `${r.countdown.warmup.ms.toFixed(0)} ms, ${r.countdown.warmup.programs} programs` : 'unfinished'},` +
          ` first shot: programs ${r.countdown.firstShot.programs} -> ${r.countdown.firstShot.programsAfter}, longest frame ${r.countdown.firstShot.maxFrameMs.toFixed(0)} ms (avg ${r.countdown.firstShot.avgFrameMs.toFixed(0)})` +
          ` | startup ${startupSummary(r.initTimings)}`
      : r.wave
        ? ` ${r.wave.level} wave at ${r.wave.timing?.due ?? '-'}s: tell at ${r.wave.timing?.tellAt?.toFixed(2) ?? '-'}s (tick before ${r.wave.timing?.tickBefore?.toFixed(2) ?? '-'}s), on screen ${r.wave.onScreen} (largest ${r.wave.largestPx}px, nearest ${r.wave.nearest})`
      : r.bloom
        ? ` ${r.level} grown ${r.bloom.before.toFixed(2)} short of the east door, ${r.bloom.after.toFixed(2)} in the nave${programGrowthSummary(r.bloom.programs)}`
      : r.weather
        ? ` ${r.level} ${r.weather.kind} at ${r.weather.envelope}: ${r.weather.streaks} streaks, fog far ${r.weather.fogFar}, on screen ${r.weather.onScreen}${programGrowthSummary(r.weather.programs)}`
      : r.boss
        ? (r.boss.skipped
          ? ` ${r.boss.level} skipped (level timed out)`
          : ` ${r.boss.level} tell "${r.boss.tell.at(-1) ?? '-'}" draws=${r.boss.drawCalls} width ${(r.boss.widthFrac * 100).toFixed(0)}% exposed [${r.boss.exposedAtStart.length} ${r.boss.exposedAtStart[0] ?? '-'}…] -> [${r.boss.exposedMidway}]` +
            ` bullet hit ${r.boss.bulletHit} hits ${r.boss.phaseOneHits}+${r.boss.lastHits} kills ${r.boss.kills} score +${r.boss.score} popup ${r.boss.popup[0] ?? '-'} stage ${r.boss.stage} fight ${r.boss.fightSeconds?.toFixed(1)} s`)
      : r.split
        ? ` ${r.split.animal} popped at ${r.split.levelTime?.toFixed(2)} s: ${r.split.inView ?? 0} of ${r.split.of ?? '-'} loose balloons on screen ${r.split.since?.toFixed(2) ?? '-'} s after the pop`
      : r.pickup
        ? ` ${r.pickup.count} pickups [${r.pickup.ids.join(',')}] draws=${r.pickup.drawCalls} first at ${r.pickup.px ? `${r.pickup.px.x},${r.pickup.px.y} (${r.pickup.px.distance} units, lead ${r.pickup.lead})` : '-'}` +
          ` fan shots=${r.pickup.fan?.shots} drawn=${r.pickup.fan?.drawn}`
      : r.trackSwitch
        ? ` switch at ${r.trackSwitch.t.toFixed(3)} ${r.trackSwitch.px ? `${r.trackSwitch.px.x},${r.trackSwitch.px.y} (${r.trackSwitch.px.distance} units, lead ${r.trackSwitch.lead})` : 'never on screen'}` +
          ` shot -> ${r.trackSwitch.hard ?? '-'}, left -> ${r.trackSwitch.easy ?? '-'}`
      : r.id === 'night'
        ? ` ${r.level} skyLuma=${r.skyLuma} draws=${r.drawCalls} tris=${r.triangles}${sceneSummary(r.scene)} enemiesOnScreen=${r.enemies?.onScreen ?? '-'} readable=${r.enemies?.readable ?? '-'} largestPx=${r.enemies?.largestPx ?? '-'}${programGrowthSummary(r.programs)}`
      : r.id === 'pacing'
        ? ` ${r.pacing ? `${pacingSummary(r.level, r.pacing)}; ${challengeSummary(r.pacing.challenge)}; ${flickerSummary(r.level, r.pacing.flicker, PLAN.phone ? undefined : BUDGETS.pacing?.[r.level])}` : r.level} (${r.samples ?? 0} steps, ${r.heldFrames ?? 0} held frames)${programGrowthSummary(r.shaders)}`
      : r.engine
        ? ` title=${r.engine.title} nodes ${r.engine.nodes.join('->')} position ${r.engine.position.map((p) => p.toFixed(1)).join('->')}s` +
          ` sfxNodes ${r.engine.sfxNodes.join('->')} voices ${r.engine.voices ? `peak ${r.engine.voices.peak}/${r.engine.voices.budget} stolen ${r.engine.voices.stolen} dropped ${r.engine.voices.rejected}` : 'none'}` +
          ` ducked=${r.engine.ducked} layers ${r.engine.layers ? `up ${r.engine.layers.rise.join('->')} paused ${r.engine.layers.paused} resumed ${r.engine.layers.resumed} down ${r.engine.layers.fall.join('->')}` : 'none'} paused at ${r.engine.pausedHeld?.at.toFixed(1)}s (${r.engine.pausedHeld?.after2s.toFixed(1)} 2 s later, resumed ${r.engine.pausedHeld?.resumedAt?.toFixed(1)}) results=${r.engine.results}`
      : r.id === 'chunkRetry'
        ? ` ${r.level}: the level chunk's first request aborted, ${r.requests} request(s) over ${r.loads} page load(s); runs started 0-2 tasks into the title's fade`
      : r.id === 'loadStall'
        ? ` ${r.level}: a hung world chunk, hung audio, WebGL lost loading and playing, no WebGL`
      : r.speed
        ? ` ${r.speed.level} at track ${r.speed.fraction.toFixed(3)}: speed ${r.speed.speed.toFixed(2)} streaks ${r.speed.streaks.toFixed(2)} ${weightSummary(r.speed)}`
      : r.ending
        ? ` ${r.ending.figures}`
      : r.dare
        ? ` ${r.dare}`
      : r.calledRule
        ? ` ${r.calledRule.switches} switches, level1 rode under ${r.calledRule.run}`
      : r.mobile
        ? ` taps=${r.mobile.taps} (on enemies ${r.mobile.tapsOnEnemies}) tapShots=${r.mobile.tapShots}` +
          ` tapKills=${r.mobile.tapKills} landscapeTapKills=${r.mobile.landscapeTaps?.tapKills ?? '-'}` +
          ` fallbackKills=${r.mobile.fallbackKills} sfxNodes=${audioSummary(r.mobile.audio)} audioBurst=${burstSummary(r.mobile.audioBurst.portrait)}/${burstSummary(r.mobile.audioBurst.landscape)} gunAimErr=${r.weapon?.portrait?.aimErrorDeg?.toFixed(0)}°/${r.weapon?.landscape?.aimErrorDeg?.toFixed(0)}° kills=${r.kills} score=${r.score} initials=${r.mobile.resultsEntry?.initials ?? '-'}${viewSummary(r.mobile.views)}`
      : ` levelTime=${r.levelTime?.toFixed(1)}s draws=${r.drawCalls} tris=${r.triangles} avgFrameMs=${r.avgFrameMs?.toFixed(1)}${sceneSummary(r.scene)}${en}` +
        ` particles=${r.particles?.points ?? '-'}${r.particles?.boostPoints ? `+${r.particles.boostPoints}` : ''}` +
        ` kills=${r.kills} (autofire ${r.combat.autofireKills}, shots ${r.combat.shotsFired}, mouse shots ${r.combat.mouseShots}) score=${r.score}` +
        ` audioBurst=${burstSummary(r.combat.audioBurst)} translationMax=${r.combat.translationMax?.toFixed(2)} traumaMax=${r.combat.traumaMaxDeg?.toFixed(2)}° weight=${weightSummary(r.combat.cameraWeight)} gunAimErr=${r.combat.freshShot?.aimErrorDeg?.toFixed(0)}° aimJump=${r.combat.freshShot?.aimJump?.aimErrorDeg?.toFixed(0)}°(turn ${r.combat.freshShot?.aimJump?.jumpDeg?.toFixed(0)}°) bullets=${bulletSummary(r.combat.freshShot)}${r.combat.gamepad?.shots !== undefined ? ` pad=${r.combat.gamepad.shots}shots/${r.combat.gamepad.hits}hits(aim ${r.combat.gamepad.aimErrorPx?.toFixed(1)} of ${r.combat.gamepad.target?.hitPx?.toFixed(1)}px)` : ''}${r.combat.fireworks ? ` fireworks=${r.combat.fireworks.launched}/${r.combat.fireworks.bursts}` : ''}${r.combat.deaths?.lastStyle ? ` death=${r.combat.deaths.lastStyle}${r.combat.deaths.last?.onScreen ? '' : '(off-screen)'}${r.combat.deaths.killStyle && r.combat.deaths.killStyle !== r.combat.deaths.lastStyle ? ` kill=${r.combat.deaths.killStyle}` : ''}` : ''}${resultsSummary(r.results)}${r.combat.killCheckSkipped ? ' killEvent=skipped(level timed out)' : ''}${programGrowthSummary(r.shaders)}${throttleSummary(r.throttled)}`
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.id.padEnd(10)}${r.frames === undefined ? '' : ` frames=${r.frames} in ${r.frameSeconds.toFixed(1)}s`}${extra}${note ? '' : ` ${r.seconds.toFixed(0)}s`}${r.problems?.length ? ' — ' + r.problems.join('; ') : ''}`)
    if (r.perfGate?.knownOver && r.perfGate.over.length) console.log(`     WARN over budget (known, ${r.perfGate.knownOver}): ${r.perfGate.over.join(', ')}`)
    for (const e of r.errors.slice(0, 5)) console.log(`     ${e}`)
  }
  if (PLAN.phone) console.log(`Phone figures at ${PHONE_SIZE}, a report with no ceilings (#2288):\n${figuresTable(wanted.map((level) => ({ level, runs: [pacing[level] ?? null] })))}`)
  console.log(`Screenshots + results.json in ${OUT} (total ${((Date.now() - runStarted) / 1000).toFixed(0)}s)`)
  process.exit(redeploy ? INCONCLUSIVE_EXIT : failed ? 1 : 0)
}

/** The deployed build's fingerprint, null when index.html can't be fetched. */
async function fetchFingerprint(url) {
  try {
    const res = await fetch(`${url}/`, { cache: 'no-store' })
    return res.ok ? buildFingerprint(await res.text()) : null
  } catch {
    return null
  }
}

/**
 * After a failed or crashed --url run: when production redeployed since the start, marks the failed checks
 * inconclusive and returns the `build` result that says so (#822); null when the build is unchanged or unknown.
 */
async function redeployedMidRun() {
  if (!buildAtStart) return null
  const now = await fetchFingerprint(arg('url'))
  const text = redeployVerdict(buildAtStart, now)
  if (!text) return null
  for (const r of results) if (!r.ok) r.inconclusive = true
  return { id: 'build', ok: false, inconclusive: true, problems: [text], before: buildAtStart, after: now, errors: [] }
}

/**
 * A --shard run's smokeSeconds budget (#353), judged by `shardTime.mjs` (#394: scaled up on a runner whose ride rendered
 * slower than its level's `smokeRideMsPerFrame`, #1148, or in a shard with no ride whose render probe did, #1804, or that built
 * the commit slower, SC_BUILD_SECONDS from ci.yml, #1935; #487: over it warns, past FAIL_FACTOR times it fails): enforced
 * on CI only, where a watchdog stops the run at WATCHDOG_FACTOR times the budget, or before the job timeout if sooner
 * (`watchdogSeconds`, #2212).
 */
function startTimeBudget(runStarted) {
  if (!arg('shard')) return null
  const shard = arg('shard')
  const budget = BUDGETS.smokeSeconds?.[shard]
  if (!budget) throw new Error(`no smokeSeconds budget for shard ${shard} in budgets.json`)
  const shardRideNormal = BUDGETS.smokeRideMsPerFrame?.[shard]
  const probeNormal = normalProbeMsPerFrame(BUDGETS.smokeRideMsPerFrame?.level1)
  const enforced = !!process.env.CI
  // How long CI took to build this commit on this runner (ci.yml), a second reading of its speed (#1935).
  const buildSeconds = Number(process.env.SC_BUILD_SECONDS) || null
  const annotate = (level, text) => process.env.GITHUB_ACTIONS && console.log(`::${level} title=smoke ${shard}::${text}`)
  if (enforced) {
    const deadline = Number(process.env.SC_JOB_DEADLINE) || null
    const { seconds: limit, byDeadline } = watchdogSeconds({ budget, deadline, now: Date.now() / 1000 })
    setTimeout(() => {
      const elapsed = (Date.now() - runStarted) / 60000
      const text = `${shard} shard still running after ${elapsed.toFixed(1)} min, budget ${(budget / 60).toFixed(1)}: stopped` +
        (byDeadline ? ' before the CI job timeout' : '')
      annotate('error', text)
      console.log(`FAIL time       ${text}`)
      results.push({ id: 'time', ok: false, problems: [text], shard, seconds: (Date.now() - runStarted) / 1000, budget, errors: [] })
      fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
      if (preview) stopPreview(preview.proc)
      process.exit(1)
    }, limit * 1000).unref()
  }
  return {
    result(seconds, probeMs) {
      const { source, msPerFrame, normalMsPerFrame } = runnerMeasure({ results, shardRideNormal, probeMs, probeNormal })
      const { ok, level, text, render, build, slowness, allowed, failsAt } = judgeShardTime({ shard, seconds, budget, msPerFrame, normalMsPerFrame, enforced, source, buildSeconds })
      annotate(level, text)
      return { id: 'time', ok, level, problems: ok ? [] : [text], text, shard, seconds, budget, source, msPerFrame, normalMsPerFrame, buildSeconds, render, build, slowness, allowed, failsAt, errors: [] }
    },
  }
}

/** Level phases from the run's start: the smoke picks when that is. */
function startupSummary(t) {
  const ms = (v) => (v === undefined ? '-' : `${v}`)
  const sinceRun = (v) => (v === undefined || t.runStart === undefined ? '-' : `+${v - t.runStart}`)
  return `boot=${ms(t.boot)} titleFrame=${ms(t.titleFrame)} playReady=${ms(t.playReady)} ms;` +
    ` run at ${ms(t.runStart)}: mounted=${sinceRun(t.levelMounted)} env=${sinceRun(t.envBaked)}` +
    ` warmup=${sinceRun(t.warmupDone)} playing=${sinceRun(t.firstPlayingFrame)} ms`
}

function resultsSummary(s) {
  if (!s) return ''
  const board = s.board ? ` board=${s.board.rows}${s.board.rank !== null ? ` #${Number(s.board.rank) + 1}` : ''}` : ' board=none'
  const entry = s.entry ? ` initials=${s.entry.initials}${s.entry.editing ? '(open)' : ''}` : ''
  return ` results=${s.stars}★ acc=${/^\d+%/.exec(s.rows.accuracy ?? '')?.[0] ?? 'none'} combo=${/\d+x/.exec(s.rows.combo ?? '')?.[0] ?? 'none'}${board}${entry}${s.revealMs !== undefined ? ` reveal=${(s.revealMs / 1000).toFixed(1)}s` : ''}`
}

/** Largest bullet screen radius (% of canvas height) since load, and the fresh shot's distance from the muzzle tip. */
function bulletSummary(b) {
  if (!b) return '?'
  const tip = b.tipDistPx == null ? '' : ` tip+${b.tipDistPx.toFixed(0)}px`
  if (b.skipped) return 'shot skipped (level ended)'
  return `muzzle ${(b.muzzleFrac * 100).toFixed(2)}% flight ${(b.flightFrac * 100).toFixed(2)}% max ${(b.maxScreenFrac * 100).toFixed(2)}%${tip}`
}

/** audioBurst result: "ok" or dropped sounds, then the kills that reached the engine. */
function burstSummary(b) {
  if (!b) return '-'
  const kills = `kills${b.killsPlayed}/${BURST[1]}`
  return b.dropped ? `drop${b.dropped} ${kills}` : `ok ${kills}`
}

/** SFX node count after the portrait / landscape taps (equal = no per-shot nodes). */
function audioSummary(a) {
  return a?.portrait?.ready ? `${a.portrait.sfxNodes}/${a.landscape.sfxNodes}` : 'locked'
}

/** Coaster camera weight now / max since load, for the summary line. */
const weightSummary = (w) =>
  w ? `roll ${w.roll.toFixed(1)}/${w.maxRoll.toFixed(1)}° pitch ${w.pitch.toFixed(1)}/${w.maxPitch.toFixed(1)}° fov+${w.fovKick.toFixed(1)}/${w.maxFovKick.toFixed(1)}°` : '-'

/** Camera vs canvas aspect + FOV per mobile orientation, for the summary line. */
function viewSummary(views) {
  if (!views) return ''
  const f = (v) => (v ? `${v.cameraAspect?.toFixed(2)}/${v.canvasAspect.toFixed(2)} fov ${v.fov?.toFixed(0)}x${v.hFov?.toFixed(0)}` : '-')
  const b = (v) => (v ? `${v.bufferWidth}x${v.bufferHeight}@${v.dpr?.toFixed(2)}` : '-')
  return ` buffer portrait=${b(views.portrait)} landscape=${b(views.landscape)} aspect cam/canvas portrait=${f(views.portrait)} landscape=${f(views.landscape)} back=${f(views.portraitAgain)}`
}

function trackTotals(scene) {
  if (!scene) return null
  const total = { objects: 0, triangles: 0 }
  for (const [name, e] of Object.entries(scene.byName)) {
    if (name.startsWith('track')) { total.objects += e.objects; total.triangles += e.triangles }
  }
  return total
}

/** Camera-independent totals: whole scene, and objects whose name starts with "track". */
function sceneSummary(scene) {
  if (!scene) return ''
  const track = trackTotals(scene)
  const env = scene.environment
  const envText = env ? ` env=${env.intensity} bake=${env.bakeMs?.toFixed(1)}ms` : ' env=none'
  return ` | scene objs=${scene.objects} tris=${scene.triangles} (track objs=${track.objects} tris=${track.triangles})${envText}`
}

// An exception that escapes run() still leaves results.json with what finished, plus the crash as a failed check.
run().catch(async (e) => {
  console.error(e)
  if (preview) stopPreview(preview.proc) // don't leak the vite preview server on failure
  results.push({ id: 'crash', ok: false, problems: [`the run stopped: ${String(e?.message ?? e).split('\n')[0]}`], errors: [] })
  const redeploy = await redeployedMidRun()
  if (redeploy) results.push(redeploy)
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
  if (redeploy) console.log(`INCONCLUSIVE ${redeploy.problems[0]}`)
  process.exit(redeploy ? INCONCLUSIVE_EXIT : 1)
})
