/** What happens along a ride: waves, weather, bloom, night, pickups, split enemies, track switches. */
import path from 'node:path'
import { imageStats, looksBlank, waitFrames, waitVisible } from '../pageChecks.mjs'
import { NIGHT_CHECK, STEP_LEVELS, turnedRideName } from '../shards.mjs'
import { MIN_FRAMES, MIN_READABLE, OUT, PERF_GATE, READABLE_PX, SECONDS, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { gatePrograms, programsAfterWarmup, sceneBudgetCheck } from '../smokeBudgets.mjs'
import { NOT_LOADED, captureEnemyCloseup, getStats, levelReady, pollUntil, rideToLevelTime, startLevelReady } from './level.mjs'
import { HUD_SELECTORS, hudLayoutProblems } from './hud.mjs'

export const WAVE_CHECK = { level: STEP_LEVELS.wave[0], type: 'crow', label: 'Haboob!', minOnScreen: 5 }

const WAVE_PAUSE_MS = 2000
/**
 * The ride goes in settled steps (`settledSteps.mjs`), `WAVE_LEAD_STEP` level seconds each to `WAVE_STEP_FROM` and `WAVE_TIMER_STEP`
 * after it: no slow frame jumps the tell and the wave together (#3069: 11.26 s to 13.92 s in one), and no step is taken
 * before the crows of the last one are mounted, whose fly-in starts with their mount.
 */
const WAVE_STEP_FROM = 12
const WAVE_LEAD_STEP = 2
const WAVE_TIMER_STEP = 0.5
/** Level seconds after the wave arrives that its V is looked at: the entry takes 1.2 to 1.8 s. */
const WAVE_FLOWN_IN_S = 2
/** How long the tell's banner card may take to commit after the `wave:incoming` event (the level timer is held meanwhile). */
const TELL_BANNER_WAIT_MS = 1000

/**
 * Spawn choreography (#30): the crow wave's tell must lead it, then its V flies in, frozen for `level2-wave.png`.
 * The run is paused and resumed between the tell and the wave: the wave must still come, and no tell or wave twice (#198).
 * The level timer is held on the tick the tell fires, so the pause lands in that gap on any runner, however fast (#279).
 * All of it is set before the run starts, which plays up to 10 s of level time before `levelReady` on a busy runner (#3110).
 */
export async function waveCheck(page) {
  const { level, type, label, minOnScreen } = WAVE_CHECK
  const problems = []
  // Before the start: each call waits for a gap between frames, and a slow page rode most of the way to the wave first.
  await page.evaluate(([l, from, lead, step, flownIn]) => {
    const s = window.__SC_TEST__
    let arrivedAt = null
    // On the level's steps too, or the car goes on through the frames each step is held.
    s.rideRate = 1
    const push = s.waveEvents.push.bind(s.waveEvents)
    s.waveEvents.push = (...entries) => {
      for (const e of entries.filter((e) => e.label === l)) {
        if (e.kind === 'incoming') {
          s.holdLevelTime = true
          s.heldAt = s.rideLevelTime()
        } else arrivedAt ??= s.rideLevelTime()
      }
      return push(...entries)
    }
    // Noted in the page: the card is up 1.5 s of wall time, which a poll can miss.
    new MutationObserver((_, observer) => {
      if (s.heldAt === undefined || ![...document.querySelectorAll('.wave-banner-text')].some((el) => el.textContent === l)) return
      s.tellCard = { pulse: !!document.querySelector('.wave-tell'), text: l }
      observer.disconnect()
    }).observe(document.body, { childList: true, characterData: true, subtree: true })
    s.rideRun = window.__SC_STEP_SETTLED__(step, () => {
      const levelTime = s.rideLevelTime()
      // Nor while the tell holds the timer or the run is paused: a step would still move the car.
      if (levelTime == null || !s.levelReady() || s.holdLevelTime || s.phase() !== 'playing') return 'hold'
      if (levelTime < from) return lead
      if (arrivedAt === null || levelTime < arrivedAt + flownIn) return
      s.setTimeScale(0)
      return false
    })
  }, [label, WAVE_STEP_FROM, WAVE_LEAD_STEP, WAVE_TIMER_STEP, WAVE_FLOWN_IN_S])
  if (!(await startLevelReady(page, level))) return { id: 'wave', problems: [NOT_LOADED(level)] }
  const event = (kind) => page
    .waitForFunction(([k, l]) => window.__SC_TEST__.waveEvents.find((e) => e.kind === k && e.label === l) ?? null, [kind, label], { timeout: 90000, polling: 200 })
    .then((h) => h.jsonValue(), () => null)
  const tell = await event('incoming')
  const tellShown = tell
    ? await page
      .waitForFunction(() => window.__SC_TEST__.tellCard, null, { timeout: TELL_BANNER_WAIT_MS, polling: 50 })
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
    return { heldAt: s.heldAt, levelTime: s.rideLevelTime(), arrived: s.waveEvents.find((e) => e.kind === 'announce' && e.label === l) ?? null }
  }, label)
  if (atPause.arrived)
    problems.push(`the wave arrived at ${atPause.arrived.levelTime?.toFixed(2)} s, before the pause at ${atPause.levelTime?.toFixed(2)} s: the pause between tell and wave was skipped`)
  if (tell && atPause.levelTime !== atPause.heldAt)
    problems.push(`the level timer ran on from the tell at ${atPause.heldAt?.toFixed(2)} s to ${atPause.levelTime?.toFixed(2)} s before the pause`)
  await page.waitForTimeout(WAVE_PAUSE_MS)
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  const arrival = await event('announce')
  if (arrival)
    await page
      .waitForFunction(() => window.__SC_TEST__.rideRun.done, null, { timeout: 90000, polling: 100 })
      .catch(() => problems.push(`the ride never got ${WAVE_FLOWN_IN_S} s past the wave`))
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
export const WEATHER_LEVELS = STEP_LEVELS.weather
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
export async function weatherCheck(page, id) {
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
export async function bloomCheck(page, id) {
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

export const PICKUP_CHECK = { level: STEP_LEVELS.pickup[0], min: 2, max: 4, weapon: 'spread', gun: 'confetti', bullets: 3, pauseMs: 3000 }
/**
 * A level's turned-over ride (a Night Ride, level 7's Sunrise Ride or level 10's Day Shift), ridden to the ride step's moment (`<id>-night.png`, `<id>-night-enemy.png`): that run, a
 * dark sky (a bright one at sunrise; the mine has none), enemies as readable as by day, the level's `scene` budget held and the night's own materials (lamps,
 * torches) compiled by the warm-up (programs after warm-up, gated under `--gate-programs`).
 */
export async function nightCheck(page, level) {
  const { maxSkyLuma } = NIGHT_CHECK
  const sunrise = level === NIGHT_CHECK.sunrise
  const name = turnedRideName(level)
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
  if (stats.variant !== 'night') problems.push(`the run is "${stats.variant}", not the ${name}`)
  if (stats.phase !== 'playing') problems.push(`unexpected phase "${stats.phase}" on the ${name}`)
  if (looksBlank(img)) problems.push(`${name} frame looks blank`)
  if (level !== NIGHT_CHECK.skyless && sky.mean > maxSkyLuma !== sunrise) problems.push(`the ${name}'s sky is too ${sunrise ? 'dark' : 'bright'}: mean luma ${sky.mean.toFixed(0)} (${sunrise ? 'over' : 'at most'} ${maxSkyLuma})`)
  if (enemies.error) problems.push(`enemy probe failed: ${enemies.error}`)
  else if (enemies.onScreen === 0) problems.push(`no enemies on screen at ${ride.levelTime?.toFixed(1)} s of the ${name}`)
  else if (enemies.readable < Math.min(MIN_READABLE, enemies.onScreen)) {
    problems.push(`${enemies.readable} readable enemies (≥ ${READABLE_PX} px) of ${enemies.onScreen} on screen on the ${name} (need ${Math.min(MIN_READABLE, enemies.onScreen)})`)
  }
  const perfGate = PERF_GATE ? sceneBudgetCheck(level, stats) : null
  if (perfGate?.over.length && !perfGate.knownOver) problems.push(`over budget on the ${name}: ${perfGate.over.join(', ')}`)
  return {
    id: 'night', level, problems, image: img, skyLuma: Math.round(sky.mean), enemies, programs,
    drawCalls: stats.drawCalls, triangles: stats.triangles, scene: stats.scene,
  }
}

/** Track-parameter leads behind the first pickup to park the coaster at. */
const PICKUP_LEADS = [0.006, 0.01, 0.015, 0.004, 0.02, 0.03]

/** Seconds the spread pull flies before it is held: its pellets apart and still in front of the balloons. */
const FAN_STEP_S = 0.05

/** Weapon pickups (#185): shoot the first, then the spread fan, badge, pause-safe expiry and restart (level1-pickup.png). */
export async function pickupCheck(page) {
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
      window.__SC_TEST__.bulletsHitOnly = 'pickup' // not a balloon on the way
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
  // The rider can be inside a balloon's hit radius here, which spent the pellets before they were counted (#2997): these
  // hit nothing. One frame's flight carries them out of the muzzle flash, then they hold for the screenshot.
  await api((step) => new Promise((resolve) => {
    const s = window.__SC_TEST__
    s.bulletsHitOnly = 'none:'
    s.bulletStep = step
    s.holdFeedback = true
    s.fireShot(0.1, 0.35)
    const f0 = s.frames
    const frame = () => {
      if (s.frames === f0) return requestAnimationFrame(frame)
      s.bulletStep = 0
      resolve()
    }
    requestAnimationFrame(frame)
  }), FAN_STEP_S)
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
    window.__SC_TEST__.bulletsHitOnly = null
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
export const SPLIT_CHECK = { level: STEP_LEVELS.split[0], search: 1, step: 0.1, waitMs: 180000, freezeAfter: 0.5 }

/**
 * A balloon animal's split (#1608, #1635): rides level 1 in settled steps (`settledSteps.mjs`, #1917) until a balloon
 * animal is shootable well inside the frame, pops it (`popBalloonAnimal()`) on a settled frame, holds game time until its
 * loose balloons are all out, then steps on and freezes `freezeAfter` game seconds after the pop, as they scatter
 * (`level1-split.png`). All three must be out and on screen there. Every step lands on the same level time on any runner,
 * so the same animal pops and the freeze falls at the same game time on every run (on wall-time polling at a sped-up
 * clock, the pop and the freeze drifted by up to a second and the bunch had sometimes left the frame).
 */
export async function splitCheck(page) {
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

export const SWITCH_CHECK = { level: STEP_LEVELS.switch[0] }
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
export async function switchCheck(page, { darkShots = false } = {}) {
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
