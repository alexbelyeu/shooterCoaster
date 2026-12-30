/** The boss step (per-level checks in `../bossChecks.mjs`) and its kill cam. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { launchBrowser } from '../../scripts/headless.mjs'
import { waitFrames, waitVisible } from '../pageChecks.mjs'
import { BOSS_FIGHT_SECONDS } from '../pacingMetric.mjs'
import { FRAME_DEADLINE_MS, OUT, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { NOT_LOADED, getStats, pollUntil, runReport, startLevelReady } from './level.mjs'
import { revealStall } from './results.mjs'
import { HUD_SELECTORS, hudLayoutProblems } from './hud.mjs'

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

export async function bossCheck(page, check) {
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
  const popup = await page.evaluate(() => [...document.querySelectorAll('.score-popup--boss')].map((e) => e.textContent))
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
    const { luma: lit } = await cardState(page)
    result.meanLuma = Math.round(lit)
    if (!(lit > 8)) problems.push(`kill-cam: the card's frame is blank (mean ${lit.toFixed(1)})`)
    await page.locator('.results-killcam').screenshot({ path: path.join(OUT, `${level}-killcam.png`), timeout: SHOT_TIMEOUT })
    const clip = await clipCheck(page, level)
    result.clip = clip.result
    problems.push(...clip.problems)
  }
  return { problems, result }
}

/** The kill-cam card's mean brightness now, and whether the game's graphics are lost. */
function cardState(page) {
  return page.evaluate(() => {
    const c = document.querySelector('.results-killcam canvas')
    const d = c?.getContext('2d').getImageData(0, 0, c.width, c.height).data ?? []
    let sum = 0
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
    const lost = [...document.querySelectorAll('canvas')].some((canvas) => canvas.getContext('webgl2')?.isContextLost())
    return { luma: d.length ? sum / (d.length / 4) / 3 : null, lost }
  })
}

/**
 * Stops the game's scene drawing, or lets it go on. The clip is recorded in real time from frames already taken, so with the
 * scene behind the results still drawn in software, whether it came out whole was up to the runner (#3069).
 */
function drawScene(page, on) {
  return page.evaluate((on) => {
    for (const canvas of document.querySelectorAll('canvas')) {
      const gl = canvas.getContext('webgl2')
      for (const call of gl ? ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] : []) {
        // An own property over the prototype's.
        if (on) delete gl[call]
        else gl[call] = () => {}
      }
    }
  }, on)
}

/** Plays the file in a browser of its own: losing the game's graphics process, or its load, can't blank the player (#2997). */
async function playApart(clip) {
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage()
    return await page.evaluate(playClip, clip)
  } finally {
    await browser.close()
  }
}

/**
 * The kill-cam's clip (#2692): the plate under the print makes a video and downloads it, the scene not drawn meanwhile. The file is played back in
 * a second browser: 4 to 8 s, 720 px or more on its short side, under 6 MB, its first and last frames not blank and not the same
 * (`<level>-clip-first.png`, `-last.png`).
 */
async function clipCheck(page, level) {
  await drawScene(page, false)
  const plate = page.locator('.results-clip')
  const download = page.waitForEvent('download', { timeout: 60000 }).catch(() => null)
  await plate.click({ timeout: 10000 }).catch(() => {})
  const making = await page.waitForFunction(() => document.querySelector('.results-clip[aria-busy="true"]')?.textContent, null, { timeout: 5000, polling: 50 }).then(() => true, () => false)
  const file = await download
  await drawScene(page, true)
  if (!file) return { problems: [`clip: no video 60 s after its plate was pressed (it says "${await plate.textContent({ timeout: 1000 }).catch(() => 'nothing')}", ${await page.evaluate(() => window.__SC_TEST__.killCam.clipDraws)} frames drawn)`], result: null }
  const name = file.suggestedFilename()
  const saved = path.join(OUT, `${level}-${name.endsWith('.mp4') ? 'clip.mp4' : 'clip.webm'}`)
  await file.saveAs(saved)
  const bytes = readFileSync(saved)
  const isMp4 = bytes.toString('latin1', 4, 8) === 'ftyp'
  const played = await playApart({ data: bytes.toString('base64'), type: isMp4 ? 'video/mp4' : 'video/webm' })
  const { shots, ...figures } = played
  const draws = await page.evaluate(() => window.__SC_TEST__.killCam.clipDraws)
  const card = await cardState(page)
  const result = { name, bytes: bytes.length, draws, card, ...figures }
  const problems = []
  const report = () => ({ problems: problems.map((p) => `${p} [${name}, ${bytes.length} bytes, ${isMp4 ? 'MP4' : 'WebM'}, ${draws} frames drawn, the card after it ${card.luma === null ? 'gone' : `mean ${card.luma.toFixed(1)}`}, graphics ${card.lost ? 'lost' : 'up'}]`), result })
  if (!making) problems.push('clip: the plate never said it was making the clip')
  if (!name.endsWith(isMp4 ? '.mp4' : '.webm')) problems.push(`clip: ${name} holds ${isMp4 ? 'an MP4' : 'a WebM'}`)
  if (bytes.length > 6e6) problems.push(`clip: ${bytes.length} bytes, over 6 MB`)
  if (played.error) {
    problems.push(`clip: the video does not play: ${played.error}`)
    return report()
  }
  for (const [at, shot] of Object.entries(shots)) {
    await page.evaluate((src) => {
      const img = Object.assign(document.createElement('img'), { id: 'clip-frame', src })
      img.style.cssText = 'position:fixed;inset:0;z-index:9999'
      document.body.append(img)
      return img.decode()
    }, shot)
    await page.locator('#clip-frame').screenshot({ path: path.join(OUT, `${level}-clip-${at}.png`), timeout: SHOT_TIMEOUT })
    await page.evaluate(() => document.getElementById('clip-frame').remove())
  }
  if (!(played.seconds >= 4 && played.seconds <= 8)) problems.push(`clip: ${played.seconds} s long, expected 4 to 8`)
  if (Math.min(played.width, played.height) < 720) problems.push(`clip: ${played.width}x${played.height}, under 720 on its short side`)
  if (!(played.firstLuma > 8) || !(played.lastLuma > 8)) problems.push(`clip: a blank frame (mean ${played.firstLuma} first, ${played.lastLuma} last)`)
  if (!(played.moved > 2)) problems.push(`clip: its last frame is its first (mean difference ${played.moved})`)
  return report()
}

/**
 * In a page: each picture is grabbed when the player says it has presented it (`requestVideoFrameCallback`): at
 * `loadeddata` or `seeked` it may still have the one before, or none, to draw (#2997). Returns a video file's length, size, and the mean brightness of the picture in its first and last frames.
 */
async function playClip({ data, type }) {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }))
  const video = Object.assign(document.createElement('video'), { muted: true, preload: 'auto' })
  const until = (event) =>
    new Promise((resolve, reject) => {
      video.addEventListener(event, resolve, { once: true })
      video.addEventListener('error', () => reject(new Error(video.error?.message || 'error')), { once: true })
      setTimeout(() => reject(new Error(`no ${event} in 20 s`)), 20000)
    })
  try {
    // Resolves with the picture's time in the file.
    const presented = () =>
      new Promise((resolve, reject) => {
        video.requestVideoFrameCallback((_, { mediaTime }) => resolve(mediaTime))
        setTimeout(() => reject(new Error('no picture presented in 20 s')), 20000)
      })
    const loaded = until('loadeddata')
    const opening = presented()
    video.src = url
    await Promise.all([loaded, opening])
    const { videoWidth: width, videoHeight: height } = video
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const context = canvas.getContext('2d', { willReadFrequently: true })
    // The picture's middle, inside the painted board: the board alone is never blank.
    const grab = () => {
      context.clearRect(0, 0, width, height)
      context.drawImage(video, 0, 0)
      if (!context.getImageData(0, 0, 1, 1).data[3]) throw new Error('the player had no picture to draw')
      const d = context.getImageData(width * 0.2, height * 0.1, width * 0.6, height * 0.25).data
      return { shot: canvas.toDataURL('image/png'), d }
    }
    const mean = (d, of) => {
      let sum = 0
      for (let i = 0; i < d.length; i += 4) sum += of(i) + of(i + 1) + of(i + 2)
      return Math.round((sum / (d.length / 4) / 3) * 10) / 10
    }
    const first = grab()
    // A recorder's WebM carries no length: a seek past the end lands on the last frame and finds it.
    const ended = until('seeked')
    const closing = presented()
    video.currentTime = 1e6
    await Promise.all([ended, closing])
    const seconds = Math.round(video.currentTime * 100) / 100
    const last = grab()
    return {
      width,
      height,
      seconds,
      firstLuma: mean(first.d, (i) => first.d[i]),
      lastLuma: mean(last.d, (i) => last.d[i]),
      moved: mean(last.d, (i) => Math.abs(last.d[i] - first.d[i])),
      shots: { first: first.shot, last: last.shot },
    }
  } catch (e) {
    return { error: e.message, shots: {} }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
