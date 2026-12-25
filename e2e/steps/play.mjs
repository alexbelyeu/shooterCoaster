/** Level play: combat, the first shot, ghosts, the gamepad (`playLevel` runs them all, then the results). */
import path from 'node:path'
import { getFrames, waitFrames } from '../pageChecks.mjs'
import { hudSignProblems } from '../hudSigns.mjs'
import { hudCallProblems, showstopperHudProblems } from '../showstopperHud.mjs'
import { createRevealWait } from '../revealWait.mjs'
import { COMBAT_MIN_FRAMES, COMBAT_SECONDS, OUT, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { getStats, runReport } from './level.mjs'
import { fallsShot, ridePhotoDeveloped, ridePhotoProblems } from './photo.mjs'
import { ONLINE_ENDPOINT, entryRowProblems, leaderboardEntryProblems, resultsEnterProblems, resultsScreenProblems } from './results.mjs'
import { COMBO_WIDEST_PRIME, FRENZY_PRIME, audioBurstProblems, cameraWeightProblems, weaponAimProblem, weaponAimSweepProblems, weaponProblems } from './hud.mjs'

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
export async function playLevel(page, id, { frenzy = false, leaderboard = false, online = null, shot: freshShot = false, results: resultsScreen = false, share = false, falls: fallsStep = false } = {}) {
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
  // The coaster is held until the screenshot: a firework is aimed where the camera looks at launch, and the ride turned away before its burst (#2546).
  const { nearestKilled, launchedBefore, rideRate } = await page.evaluate((primed) => {
    const s = window.__SC_TEST__
    const before = { launchedBefore: s.fireworks().launched, rideRate: s.rideRate }
    if (primed) {
      s.rideRate = 0
      s.primeCombo(primed)
    }
    return { ...before, nearestKilled: s.killNearest(5) }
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
  // Theme Park: the primed streak passes 15, so a pair of fireworks goes up (#182); the last to burst must be in frame.
  let fireworks = await page.evaluate(() => window.__SC_TEST__.fireworks())
  if (fireworks.mounted && frenzy && nearestKilled > 0 && !killCheckSkipped) {
    const burstShown = await page
      .waitForFunction((before) => {
        const f = window.__SC_TEST__.fireworks()
        return f.launched >= before + 2 && f.bursts === f.launched && f.burstsLive > 0
      }, launchedBefore, { timeout: 30000, polling: 100 })
      .then(() => true, () => false)
    fireworks = await page.evaluate(() => window.__SC_TEST__.fireworks())
    if (!burstShown || !fireworks.lastBurst?.onScreen) problems.push(`no firework burst on screen after a 15+ streak (launched ${fireworks.launched}, bursts ${fireworks.bursts}, live ${fireworks.burstsLive}, newest ${fireworks.lastBurst ? `${Math.round(fireworks.lastBurst.x)},${Math.round(fireworks.lastBurst.y)}` : 'none'})`)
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
  await page.evaluate((r) => { window.__SC_TEST__.rideRate = r }, rideRate)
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
  if (id === 'level6') problems.push(...(await hudSignProblems(page, 'desktop')).problems)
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

/** Largest screen radius a drawn bullet may have, as a fraction of the canvas height (#165). */
export const BULLET_SCREEN_CAP = 0.02

/** Shots at the ground beside the rails until one puffs (a target may stand in the way of the first). */
async function missPuffCheck(page) {
  const puffs = () => page.evaluate(() => window.__SC_TEST__.misses().puffs)
  const before = await puffs()
  for (let i = 0; i < 8; i++) {
    await page.evaluate((x) => window.__SC_TEST__.fireShot(x, -0.6), i % 2 ? 0.4 : -0.4)
    await waitFrames(page, 3, { maxMs: 8000, pollMs: 40 })
    if ((await puffs()) > before) return true
  }
  return false
}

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
  const puff = await missPuffCheck(page)
  if (!puff) problems.push('a shot at the ground kicked up nothing (#2647)')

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
export const GHOST_AT = { x: 0.62, y: 0.45 }

/** A ghost aiming at `at` for 60 s, in src/combat/ghost.ts's format: `1;stepMs;base64`, three bytes a sample (x 10 bits, y 10, flags 2). */
export function ghostAimingAt(at) {
  const x = Math.round(at.x * 1023)
  const y = Math.round(at.y * 1023)
  return `1;50;${btoa(String.fromCharCode(x & 255, (x >> 8) | ((y & 63) << 2), y >> 6).repeat(1200))}`
}

/** Where the ghost crosshair is, 0..1 of the view, and its opacity. */
export const readGhost = (page) => page.evaluate(() => {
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
export function ghostSeenProblems(seen, what) {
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
