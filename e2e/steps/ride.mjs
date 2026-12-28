/** The ride itself: speed, tunnels, repairs, the roost, a slow or failed level chunk. */
import path from 'node:path'
import { getFrames, imageStats, looksBlank, waitFrames, waitVisible } from '../pageChecks.mjs'
import { OUT, RIDE_RATE, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { NOT_LOADED, runReport, startLevelReady } from './level.mjs'
import { cameraWeightProblems } from './hud.mjs'

/** Wind-streak opacity the speed check needs to see at top speed. */
const STREAK_FLOOR = 0.05

/** Most game time (s) one frame rides in the speed step, well inside level 1's top-speed stretch (0.85+ for over a second). */
const SPEED_STEP_MAX = 0.25

/** Game seconds `rideFast` holds a point for: past `rideFastest`'s 1.5 s lead and the rig's ease-in, and at most while it still speeds up. */
const SPEED_HOLD_MIN = 2.5
const SPEED_HOLD_MAX = 4

/** Track fractions the speed check tries for its banked fast section. */
export const SPEED_SCAN = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]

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
export async function chunkRetryCheck(page, base, levelId) {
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
export async function lateMotionCheck(page, base, levelId, ticks) {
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
export async function speedCheck(page, levelId) {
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
export async function cloudHoleShot(page, levelId) {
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

const REPAIR_STEP = 0.25
/** Level second to stop looking for a bot to shoot: the second drone's street comes at 12 s and it has flown off by here. */
const REPAIR_FIND_BY = 20
/** Game seconds a called drone has to start mending; its flight takes at most 1.4 s (`REPAIR_CREW`). */
const REPAIR_MEND_WITHIN = 5
/** Game seconds the mended bot has to stand again; the mending takes 2 (`REPAIR_CREW`). On game time, as a slow runner's 30 s was too few frames for it (#2875). */
const REPAIR_REBUILD_WITHIN = 5

/**
 * Repair drones (#1613, level 7): runs the level on to the next street with a free repair drone over it and shoots down
 * the bot it answers (`downRepairableBot()`), then holds the level timer. The drone must take the job and mend over the
 * wreck, frozen for `<id>-repair.png` (and `<id>-repair-closeup.png`, 3x on the wreck), then the bot must stand again
 * (`repairs().rebuilt`). Only on a level with a repair crew out (`repairs().crew`), called with game time still frozen
 * where the ride stopped; it leaves time running.
 */
export async function repairCheck(page, id) {
  const before = await page.evaluate(() => window.__SC_TEST__.repairs())
  if (!before.crew) return { problems: [], result: null }
  // The first street is no use: the car turns away from a wreck there before it is mended. The next one is placed ahead of
  // wherever the car is as its wave comes due, so settled steps at `RIDE_RATE` take it there: on frame time some runs met
  // it hidden behind the blocks till both drones had flown off (#2602).
  await page.evaluate(([met, step, rate, findBy, mendWithin]) => {
    const s = window.__SC_TEST__
    const run = { down: null, downAt: 0, mending: false, done: false, abort: false }
    s.repairRun = run
    s.holdLevelTime = false
    s.rideRate = rate
    window.__SC_STEP_SETTLED__(step, () => {
      if (run.abort) return false
      const r = s.repairs()
      if (!run.down && r.met > met) {
        s.rideRate = 1
        run.down = s.downRepairableBot(met)
        if (run.down) {
          run.downAt = r.time
          s.holdLevelTime = true
          return
        }
      }
      run.mending = run.down !== null && r.mending > 0
      if (!run.mending && (run.down ? r.time - run.downAt < mendWithin : s.rideLevelTime() < findBy)) return
      // Frozen on the step the mending is first seen, in that same call: a round trip later the car had ridden on (#1826).
      s.setTimeScale(0)
      run.done = true
      return false
    })
    s.setTimeScale(1)
  }, [before.met, REPAIR_STEP, RIDE_RATE, REPAIR_FIND_BY, REPAIR_MEND_WITHIN])
  await page.waitForFunction(() => window.__SC_TEST__.repairRun.done, null, { timeout: 90000, polling: 100 }).catch(() => {})
  const { down, mending } = await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.repairRun.abort = true
    s.holdLevelTime = true
    return s.repairRun
  })
  if (!down) {
    const now = await page.evaluate(() => {
      const s = window.__SC_TEST__
      s.rideRate = null
      s.setTimeScale(1)
      return s.repairs()
    })
    return { problems: [`repair drones: no billboard bot in a free drone's reach (${JSON.stringify(now)})`], result: { before, now } }
  }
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
  await page
    .waitForFunction(([n, until]) => {
      const r = window.__SC_TEST__.repairs()
      return r.rebuilt > n || r.time >= until
    }, [before.rebuilt, atShot.time + REPAIR_REBUILD_WITHIN], { timeout: 90000, polling: 100 })
    .catch(() => {})
  const after = await page.evaluate(() => window.__SC_TEST__.repairs())
  const problems = []
  if (!down.called) problems.push(`repair drones: no drone took the job when bot ${down.id} went down`)
  else if (!mending) problems.push('repair drones: the drone never reached the wreck to mend it')
  else if (!atShot.mendingAt) problems.push('repair drones: the wreck being mended is off screen in the repair shot')
  if (down.called && after.rebuilt <= before.rebuilt) problems.push(`repair drones: bot ${down.id} was never rebuilt (${(after.time - atShot.time).toFixed(1)} s of game time after the shot)`)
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
export async function roostCheck(page, id) {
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
