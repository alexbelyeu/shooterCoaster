/** Pause and input: the hidden tab, the pause menu, photo mode, the countdown. */
import fs from 'node:fs'
import path from 'node:path'
import { imageStats, looksBlank, waitFrames, waitVisible } from '../pageChecks.mjs'
import { BROWSER_PHONE, BROWSER_PHONE_SIDE } from '../rideFigures.mjs'
import { OUT, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { NOT_LOADED, getStats, startLevelReady } from './level.mjs'
import { rebindPause } from './menus.mjs'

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

/** Loads a first Showstopper and waits its how-to line out (false if it never came or went), then counts its returns in `__SC_LINES__`. */
const showstopperLineTold = async (page) => {
  await page.evaluate(() => {
    window.__SC_TEST__.showstopperFired = false
    window.__SC_TEST__.showstopper = true
  })
  const line = page.locator('.hud-showstopper-hint')
  const told = await line.waitFor({ state: 'attached', timeout: 30000 })
    .then(() => line.waitFor({ state: 'detached', timeout: 30000 }))
    .then(() => true, () => false)
  await page.evaluate(() => {
    window.__SC_LINES__ = 0
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const el of addedNodes) if (el.querySelector?.('.hud-showstopper-hint')) window.__SC_LINES__++
    }).observe(document.body, { childList: true, subtree: true })
  })
  return told
}

/** Forward track distance from a to b as a fraction (the ride wraps at 1). */
const rideAdvance = (a, b) => (((b - a) % 1) + 1) % 1

/**
 * Leaving the tab pauses the run and drops the trigger; nothing drains or resets the timer (#118), the kills or the enemies (#198).
 * The world is frozen while paused (#133): the ride, the live enemies and the next wave's due time hold over 5 s and through
 * the Resume countdown; then the ride goes on from the same spot and the next wave comes at its original level time (#152).
 * The Showstopper's how-to line, told before the pause, doesn't come back after it (#3282).
 */
export async function hiddenPauseCheck(page, levelId) {
  if (!(await startLevelReady(page, levelId))) return { id: 'hidden-pause', problems: [NOT_LOADED(levelId)] }
  await waitFrames(page, 3, { minMs: 3000, maxMs: 30000 })
  const lineTold = await showstopperLineTold(page)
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
  const linesAfter = await page.evaluate(() => {
    window.__SC_TEST__.showstopper = false
    return window.__SC_LINES__
  })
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
  if (!lineTold) problems.push("the Showstopper's how-to line did not hang and leave before the pause")
  if (linesAfter) problems.push(`the Showstopper's how-to line came back ${linesAfter} time(s) after the pause`)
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

/** Measures the open pause card once per `{ title, line }` put into it as text (`line` in the stars' place), and puts the card back before the page can paint. */
const measurePauseCards = (page, cards) => page.evaluate((list) => {
  const measure = () => {
    const card = document.querySelector('.pause-card')
    const root = document.querySelector('.pause-menu')
    const b = card?.getBoundingClientRect()
    const lining = card?.querySelector('.fair-lining > span')?.getBoundingClientRect()
    const buttons = [...document.querySelectorAll('.pause-actions button')].map((el) => el.getBoundingClientRect())
    const active = document.activeElement
    return {
      rect: b ? { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null,
      vw: window.innerWidth,
      vh: window.innerHeight,
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      buttons: buttons.length,
      smallButtons: buttons.filter((x) => x.height < 44).length,
      outside: lining
        ? [...document.querySelectorAll('.pause-card h2, .pause-run > *, .pause-actions button')].flatMap((el) => {
            // A grid item's box can be narrower than its text or stars: measure what is drawn.
            const drawn = document.createRange()
            drawn.selectNodeContents(el)
            const past = [el.getBoundingClientRect(), drawn.getBoundingClientRect()].some(
              (x) => x.left < lining.left || x.top < lining.top || x.right > lining.right || x.bottom > lining.bottom,
            )
            return past ? [el.getAttribute('aria-label') ?? el.textContent.trim()] : []
          })
        : ['no gilt lining: everything'],
      title: card?.querySelector('h2')?.textContent ?? null,
      focused: active?.closest('.pause-actions') ? active.textContent.trim() : null,
    }
  }
  return list.map(({ title, line }) => {
    const heading = document.querySelector('.pause-card h2')
    const was = heading?.textContent
    const slot = document.querySelector('.pause-run :is(.fair-stars, .pause-stage)')
    const stage = document.createElement('p')
    stage.className = 'pause-stage'
    stage.textContent = line ?? ''
    if (title) heading.textContent = title
    if (line) slot.replaceWith(stage)
    const measured = measure()
    if (line) stage.replaceWith(slot)
    if (title) heading.textContent = was
    return measured
  })
}, cards)

function pauseCardProblems(r) {
  const problems = []
  if (!r.rect) problems.push('no pause card')
  else if (r.rect.left < 0 || r.rect.top < 0 || r.rect.right > r.vw || r.rect.bottom > r.vh)
    problems.push(`the pause card (${r.rect.left},${r.rect.top})-(${r.rect.right},${r.rect.bottom}) leaves the ${r.vw}x${r.vh} viewport`)
  if (r.hScroll) problems.push('the pause menu scrolls sideways')
  if (r.buttons !== 5) problems.push(`${r.buttons} pause buttons, expected Resume / Restart / Photo / Settings / Quit`)
  if (r.smallButtons) problems.push(`${r.smallButtons} pause button(s) under the 44 px touch target`)
  if (r.outside.length) problems.push(`${r.outside.join(', ')} past the pause card's gilt lining`)
  return problems
}

/** The pause card must sit inside the viewport with no sideways scroll, and keep its title, the run's figures and every button (each 44 px tall) inside its gilt lining; also returns its title and the focused button. */
export async function pauseCardLayout(page) {
  const [card] = await measurePauseCards(page, [{}])
  return { ...card, problems: pauseCardProblems(card) }
}

/** The longest turn line Pass the Gun writes on the card (`stageLine` in PauseScreen.tsx). */
const LONGEST_TURN = 'WWW has the gun, turn 4 of 4'

/** The pause card at its widest: a five-digit score under every level name, with the stars and with the longest turn line, on eight phone sizes (#2582, #2588, #3252, #3326). */
export async function widestPauseCard(page) {
  const problems = []
  const { cards, ...was } = await page.evaluate((turn) => {
    const hook = window.__SC_TEST__
    const title = document.querySelector('.pause-card h2')
    const names = hook.levels().map((l) => l.name)
    const before = { score: hook.stats().score, title: title.textContent }
    title.textContent = names.reduce((a, b) => (b.length > a.length ? b : a))
    hook.setScore(88888)
    return { ...before, cards: names.flatMap((name) => [{ title: name }, { title: name, line: turn }]) }
  }, LONGEST_TURN)
  for (const [width, height, shot] of [
    [390, 844],
    [360, 640, 'mobile-pause-widest.png'],
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390, 'mobile-pause-landscape-widest.png'],
    [BROWSER_PHONE.width, BROWSER_PHONE.height, 'mobile-pause-browser.png'],
    [BROWSER_PHONE_SIDE.width, BROWSER_PHONE_SIDE.height, 'mobile-pause-browser-side.png'],
  ]) {
    await page.setViewportSize({ width, height })
    await waitFrames(page, 1, { minMs: 200, maxMs: 8000 })
    for (const [i, card] of (await measurePauseCards(page, cards)).entries())
      problems.push(...pauseCardProblems(card).map((p) => `phone ${width}x${height}, "${card.title}"${cards[i].line ? ` with "${LONGEST_TURN}"` : ''} at 88,888: ${p}`))
    if (shot) await page.screenshot({ path: path.join(OUT, shot), timeout: SHOT_TIMEOUT })
  }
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
export async function pauseMenuCheck(page, levelId) {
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
  // A big monitor (#3101).
  await page.setViewportSize({ width: 2560, height: 1440 })
  await waitFrames(page, 1, { minMs: 200, maxMs: 8000 })
  problems.push(...(await pauseCardLayout(page)).problems.map((p) => `desktop 2560x1440: ${p}`))
  await page.setViewportSize({ width: 1280, height: 720 })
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

/**
 * A real start (`?e2e=1&countdown=1` keeps the hook but not its skip of the opening, #674): the loading screen
 * (`loading.png`) holds until the shader warm-up is done; then the intro tour (#675) runs its fixed length on its own clock
 * (`<level>-intro.png` as it runs); then Ready / Set / GO in the seat: a press fires nothing (not even when held on
 * into play), the timer holds. Pinned with `introAt`, the tour starts high over the seat
 * and ends exactly on the ride's start pose. A replay (`restartLevel`) of the warm level goes
 * straight to the countdown, where a tap after the 1 s mark skips to GO; a new start of the warm level passes the
 * loading screen at once and a tap skips its intro; leaving a level mid-warm-up must throw nothing.
 */
export async function countdownCheck(page, levelId) {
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
