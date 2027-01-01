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
 * Without --shard / --steps / --nightly-part this is the full run (the nightly's depth, run nightly as parallel parts
 * plus the throttled `slow` pass); CI's PR shards run part of it (#372).
 *
 * --dist / --base: preview that build folder under that sub-path (`npm run smoke:portal`),
 * proving its relative asset URLs. Every local run fails on a request to another origin,
 * and the title fails unless Lobster and Big Shoulders (self-hosted, global.css) loaded.
 *
 * --mobile: iPhone 13-like context (390x844, touch, mobile UA) that taps PLAY,
 * taps level 1, then in portrait and again after rotating to 844x390 landscape
 * taps the canvas up to 10x at on-screen enemies, each tap offset 15-30 px from the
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
import fs from 'node:fs'
import path from 'node:path'
import { arg, launchBrowser, startPreview, stopPreview } from '../scripts/headless.mjs'
import { imageStats, looksBlank, shiftPageDate, waitFrames } from './pageChecks.mjs'
import { NIGHT_CHECK, planLevels, STEP_LEVELS } from './shards.mjs'
import { slowFrames } from './slowFrames.mjs'
import { throttleGateProblem, throttleReport } from './slowPass.mjs'
import { judgeShardTime, runnerMeasure, watchdogSeconds } from './shardTime.mjs'
import { normalProbeMsPerFrame, probeRunner } from './runnerProbe.mjs'
import { PHONE_SIZE, figuresTable } from './rideFigures.mjs'
import { challengeSummary, pacingSummary } from './pacingMetric.mjs'
import { installSettledStepper } from './settledSteps.mjs'
import { flickerSummary } from '../scripts/flicker.mjs'
import { buildFingerprint, INCONCLUSIVE_EXIT, redeployVerdict } from './buildFingerprint.mjs'
import { BOSS_CHECKS } from './bossChecks.mjs'
import { runStep } from './runStep.mjs'
import { loadStallCheck } from './loadStall.mjs'
import { loadingTargetsCheck } from './loadingTargets.mjs'
import { gotoPage } from './gotoPage.mjs'
import { firstVisitSummary } from './firstVisit.mjs'
import { BASE_PATH, BUDGETS, COMBAT_STEP_MAX, CPU_THROTTLE, DATE_SHIFT_MS, DIST, FRAME_DEADLINE_MS, FRAME_MS, GATE_LONG_FRAMES, LEVEL_CHUNK_DELAY_MS, MIN_FRAMES, MIN_READABLE, OUT, PERF_GATE, PLAN, PLAN_SIZE, PLAN_VIEWPORT, READABLE_PX, SECONDS, SEED, SHOT_TIMEOUT, SPEED_LEVEL, has } from './smokeConfig.mjs'
import { fillPlaceholderBudget, gatePrograms, programGrowthSummary, programsAfterWarmup, sceneBudgetCheck, trackTotals } from './smokeBudgets.mjs'
import { NOT_LOADED, captureEnemyCloseup, collectErrors, delayLevelChunk, nextSpawnDigest, rideToLevelTime, seedCheck, tourShots } from './steps/level.mjs'
import { playLevel } from './steps/play.mjs'
import { frenzyEndProblems, stubOnlineBoard } from './steps/results.mjs'
import { BURST, aspectProblems } from './steps/hud.mjs'
import { countdownCheck, hiddenPauseCheck, pauseMenuCheck } from './steps/pause.mjs'
import { chunkRetryCheck, cloudHoleShot, lateMotionCheck, repairCheck, roostCheck, speedCheck } from './steps/ride.mjs'
import { PICKUP_CHECK, SPLIT_CHECK, SWITCH_CHECK, WAVE_CHECK, WEATHER_LEVELS, bloomCheck, nightCheck, pickupCheck, splitCheck, switchCheck, waveCheck, weatherCheck } from './steps/rideEvents.mjs'
import { PACING_STEP, pacingCheck } from './steps/pacing.mjs'
import { bossCheck } from './steps/boss.mjs'
import { bossRushCheck, calledRuleCheck, dailyCheck, dareCheck, endingCheck, grandTourCheck, modeOpensCheck, passGunCheck, raceCheck } from './steps/modes.mjs'
import { togetherCheck } from './steps/together.mjs'
import { bookCheck } from './steps/book.mjs'
import { levelSelectCheck, qualityCheck, settingsCheck } from './steps/menus.mjs'
import { captureTitleScene, earlyTapCheck, fairCheck, firstVisitCheck, fontProblems, landingPathCheck, lapTimer, posterHandoff, posterTapCheck, posterWithoutJs, programsCheck, reloadTapCheck, titleBudget, titleFlyBy, titlePlayCheck } from './steps/loading.mjs'
import { AUDIO_CHECK, audioCheck } from './steps/audio.mjs'
import { MOBILE_LEVEL, runMobile } from './steps/phone.mjs'

let preview // module scope so the top-level catch can kill it
const results = [] // module scope so the time-budget watchdog can write what ran
// Stopped at a cap (`timeout`): launchBrowser's handler closes the browser and exits, and what throws meanwhile is no finding.
let stopped = false
process.once('SIGTERM', () => { stopped = true })
let buildAtStart = null // a --url run's deployed build (#822), fetched again when the run fails

function throttleSummary(t) {
  return t ? ` cpu ${t.rate}x: longest frame ${t.maxMs.toFixed(0)} ms, frames of 100 ms or more: ${t.count}` : ''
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
  if (FRAME_MS > 0) {
    const newContext = browser.newContext.bind(browser)
    browser.newContext = async (options) => {
      const ctx = await newContext(options)
      await ctx.addInitScript(slowFrames, FRAME_MS)
      return ctx
    }
  }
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
  /** As each step ends: a run stopped at its cap prints no summary, and this is what it leaves (#1693, #3171). */
  const record = (r, name, seconds) => {
    if (stopped) return
    results.push(r)
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
    console.log(`step ${name} ${r.ok ? 'ok' : 'failed'} ${seconds.toFixed(0)}s (${((Date.now() - runStarted) / 1000).toFixed(0)}s in)`)
  }
  /** `id` (and `level`) name the failed check when the step throws (`runStep.mjs`). */
  const step = async (fn, id, level) => {
    const r = await runStep(fn, { id, level, browser })
    failed ||= !r.ok
    record(r, `${r.id}${level && level !== r.id ? ` ${level}` : ''}`, r.seconds)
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
      const tap = [...(await posterTapCheck(browser, base)), ...(await earlyTapCheck(browser, base))]
      lap('tap')
      const fonts = await fontProblems(t.page)
      const play = await titlePlayCheck(t.page)
      lap('play')
      const problems = [...fly.problems, ...poster.problems, ...noJs, ...tap, ...fonts, ...play]
      if (titleWait.frames < MIN_FRAMES) problems.push(`render loop stalled (${titleWait.frames} frames in ${(titleWait.ms / 1000).toFixed(0)}s)`)
      if (looksBlank(titleImg)) problems.push('title.png: the 3D scene behind the UI looks blank')
      if (budget.over.length && PERF_GATE) problems.push(`title scene over budget: ${budget.over.join(', ')}`)
      if (t.errors.length) problems.push(`${t.errors.length} error(s)`)
      return {
        id: 'title', ok: problems.length === 0, problems, frames: titleWait.frames, frameSeconds: titleWait.ms / 1000, image: titleImg,
        title: fly.result, drawCalls: budget.drawCalls, scene: budget.scene, posterShots: poster.shots, posterOffsets: poster.offsets, posterTitle: poster.title, laps: lap.laps, errors: t.errors,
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
  if (has('race')) await step(() => raceCheck(newPage), 'race')
  if (has('dare')) await step((problems) => dareCheck(newPage, levels, problems), 'dare')
  if (has('fair')) await step(() => fairCheck(browser, base, newPage), 'fair')
  if (has('passGun')) await step(() => passGunCheck(newPage), 'passGun')
  if (has('together')) await step(() => togetherCheck(newPage), 'together')
  if (has('book')) await step(() => bookCheck(newPage), 'book')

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
    // `repairCheck` rides on from this frozen moment (#2602).
    const crewed = await page.evaluate(() => window.__SC_TEST__.repairs().crew > 0)
    const enemyShot = { ...(await captureEnemyCloseup(page, id, png, { resume: !crewed })), levelTime: stats.levelTime }
    const hole = await cloudHoleShot(page, id)
    const { frames } = ride
    const frameSeconds = ride.ms / 1000
    const problems = [...tour.problems, ...hole.problems]
    stats.tour = tour.shots
    stats.tourClosest = tour.closest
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
    record({
      id, ok, problems, frames, frameSeconds, rideMsPerFrame: frames > 0 ? ride.ms / frames : null,
      seconds: (Date.now() - started) / 1000, spawnDigest, ...stats, perfGate, shaders, throttled,
      kills: play.kills, score: play.score, combat: play.combat, results: play.results, frenzyEnd: frenzyEnd?.result ?? null, image: img, enemies: enemyShot, errors: allErrors,
    }, `ride ${id}`, (Date.now() - started) / 1000)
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
      r.problems.push(...(await reloadTapCheck(browser, base)))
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

  // 6a''. The row of targets to shoot on the loading screen (loading-targets-*.png)
  if (has('loadingTargets') && first) {
    await step(() => loadingTargetsCheck({ browser, base, levelId: first, seed: SEED, out: OUT, shotTimeout: SHOT_TIMEOUT, collectErrors }), 'loadingTargets', first)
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
        ? ` ${r.level}: a hung and a failed world chunk, hung audio, WebGL lost loading and playing, no WebGL`
      : r.id === 'loadingTargets'
        ? ` ${r.level}: a click, a tap and a late press each tip a target, reduced motion holds the row, a held press stays out of the ride`
      : r.speed
        ? ` ${r.speed.level} at track ${r.speed.fraction.toFixed(3)}: speed ${r.speed.speed.toFixed(2)} streaks ${r.speed.streaks.toFixed(2)} ${weightSummary(r.speed)}`
      : r.ending
        ? ` ${r.ending.figures}`
      : r.fair
        ? ` ${r.fair}`
      : r.dare
        ? ` ${r.dare}`
      : r.race
        ? ` ${r.race}`
      : r.passGun
        ? ` ${r.passGun}`
      : r.together
        ? ` ${r.together}`
      : r.book
        ? ` ${r.book}`
      : r.calledRule
        ? ` ${r.calledRule.switches} switches, level1 rode under ${r.calledRule.run}`
      : r.mobile
        ? ` taps=${r.mobile.taps} tapShots=${r.mobile.tapShots}` +
          ` tapKills=${r.mobile.tapKills} landscapeTapKills=${r.mobile.landscapeTaps?.tapKills ?? '-'}` +
          ` fallbackKills=${r.mobile.fallbackKills} sfxNodes=${audioSummary(r.mobile.audio)} audioBurst=${burstSummary(r.mobile.audioBurst.portrait)}/${burstSummary(r.mobile.audioBurst.landscape)} gunAimErr=${r.weapon?.portrait?.aimErrorDeg?.toFixed(0)}°/${r.weapon?.landscape?.aimErrorDeg?.toFixed(0)}° kills=${r.kills} score=${r.score} initials=${r.mobile.resultsEntry?.initials ?? '-'}${viewSummary(r.mobile.views)}`
      : ` levelTime=${r.levelTime?.toFixed(1)}s draws=${r.drawCalls} tris=${r.triangles} avgFrameMs=${r.avgFrameMs?.toFixed(1)}${sceneSummary(r.scene)}${en}` +
        ` particles=${r.particles?.points ?? '-'}${r.particles?.boostPoints ? `+${r.particles.boostPoints}` : ''}` +
        ` kills=${r.kills} (autofire ${r.combat.autofireKills}, shots ${r.combat.shotsFired}, fired on ${r.combat.autofire.fired} of ${r.combat.autofire.sighted} frames with a target, mouse shots ${r.combat.mouseShots}) score=${r.score}` +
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
  if (stopped) return
  console.error(e)
  if (preview) stopPreview(preview.proc) // don't leak the vite preview server on failure
  results.push({ id: 'crash', ok: false, problems: [`the run stopped: ${String(e?.message ?? e).split('\n')[0]}`], errors: [] })
  const redeploy = await redeployedMidRun()
  if (redeploy) results.push(redeploy)
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
  if (redeploy) console.log(`INCONCLUSIVE ${redeploy.problems[0]}`)
  process.exit(redeploy ? INCONCLUSIVE_EXIT : 1)
})
