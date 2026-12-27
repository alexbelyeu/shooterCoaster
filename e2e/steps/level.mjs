/** Opens a page and a level, and rides it to a moment: the helpers every step family shares. */
import fs from 'node:fs'
import path from 'node:path'
import { arg } from '../../scripts/headless.mjs'
import { getFrames, ignored, imageStats, looksBlank, waitFrames } from '../pageChecks.mjs'
import { createRideDeadline } from '../rideDeadline.mjs'
import { FRAME_DEADLINE_MS, LEVEL_CHUNK_DELAY_MS, MIN_FRAMES, OUT, READABLE_PX, RIDE_RATE, RIDE_STEP, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'

/** Portals forbid requests to other origins (#88); a deployed --url isn't held to it. */
export function collectErrors(page, errors) {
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

/**
 * Readability probe: freeze game time, list on-screen enemies, and save a 4x
 * close-up of the largest one as `<id>-enemy.png` (for eyeballing rim light and
 * contrast). The level loop fails a ride with no enemy on screen, or fewer readable ones than min(MIN_READABLE, on screen).
 */
export async function captureEnemyCloseup(page, id, ridePng, { resume = true } = {}) {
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
    // Always resume time, or the combat phase that follows would run frozen; without `resume` the caller does it.
    if (resume) await page.evaluate(() => window.__SC_TEST__.setTimeScale(1)).catch(() => {})
  }
}

export const getStats = (page) => page.evaluate(() => window.__SC_TEST__.stats())

export async function delayLevelChunk(page) {
  await page.route(/\/(LevelScene|world-\w+|medals)-[^/]*\.js$/, async (route) => {
    await new Promise((r) => setTimeout(r, LEVEL_CHUNK_DELAY_MS))
    await route.continue()
  })
}

/** `?e2e=1` starts a run in `playing` before its lazy scene is there: on a slow runner steps measured the composer alone (#464). */
export const LEVEL_READY_MS = 60000
export const levelReady = (page) =>
  page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: LEVEL_READY_MS, polling: 100 }).then(() => true, () => false)

export async function startLevelReady(page, id) {
  await page.evaluate(([lid, seed]) => window.__SC_TEST__.startLevel(lid, seed), [id, SEED])
  return levelReady(page)
}
export const NOT_LOADED = (id) => `the ${id} scene never loaded (levelReady)`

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
export async function rideToLevelTime(page, id, seconds, minFrames, { started = false, variant = 'day' } = {}) {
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

/** The least room (world units) the intro's camera keeps from anything it flies past. */
const TOUR_ROOM = 3
/** The share of the view near things may fill on the flight, the station and the tunnel it lands in aside. */
const TOUR_VIEW_FILLED = 0.9

/** What `introSweep()` found wrong along the intro's flight (#2810), each naming the progress and the object. */
export function tourSweepProblems(sweep) {
  if (!sweep) return ['tour: introSweep() had no tour to check']
  const { nearest: [closest], through, fullest } = sweep
  const problems = through.map((t) => `tour: the camera flies through ${t.object} at progress ${t.progress.toFixed(3)}`)
  if (through.length === 0 && closest && closest.distance < TOUR_ROOM) problems.push(`tour: the camera comes within ${closest.distance.toFixed(1)} units of ${closest.object} at progress ${closest.progress.toFixed(3)}`)
  if (fullest.share >= TOUR_VIEW_FILLED) problems.push(`tour: ${fullest.object} fills ${(fullest.share * 100).toFixed(0)}% of the view at progress ${fullest.progress.toFixed(3)}`)
  return problems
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
export async function tourShots(page, id, { shots: shoot = false } = {}) {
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
  const sweep = await page.evaluate(() => window.__SC_TEST__.introSweep())
  problems.push(...tourSweepProblems(sweep))
  // The ride's own rails and station are always the closest at the end: the picture is of the world's scenery.
  const closest = sweep?.nearest.find(({ object }) => !/^(ride-structures|track|tunnel) /.test(object)) ?? null
  if (shoot && closest) {
    await page.evaluate((p) => { window.__SC_TEST__.introAt = p }, closest.progress)
    await waitFrames(page, 1, { maxMs: 30000 })
    await page.screenshot({ path: path.join(OUT, `${id}-tour-closest.png`), timeout: SHOT_TIMEOUT })
  }
  await page.evaluate(() => { window.__SC_TEST__.introAt = null })
  return { problems, shots, closest }
}

/** Poll `check()` until true; give up once `ms` passed *and* `frames` rendered, or at `ms` + FRAME_DEADLINE_MS. */
export async function pollUntil(page, check, { ms, frames = MIN_FRAMES, pollMs = 500 }) {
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
export async function runReport(page, id, vp) {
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

/** The hook's spawnDigest() once it is set and differs from `prev` (null on timeout). */
export async function nextSpawnDigest(page, prev) {
  return page
    .waitForFunction((p) => {
      const d = window.__SC_TEST__.spawnDigest()
      return d !== null && d !== p ? d : null
    }, prev, { timeout: 60000, polling: 250 })
    .then((h) => h.jsonValue())
    .catch(() => null)
}

/** Restart `level.id` on a fresh page with SEED, SEED + 1, then SEED again. */
export async function seedCheck(page, level) {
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
