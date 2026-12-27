/** Two guns at once (#2693): the mouse and a stubbed pad on one ride. */
import path from 'node:path'
import { waitFrames } from '../pageChecks.mjs'
import { OUT, SHOT_TIMEOUT } from '../smokeConfig.mjs'

const PLAY_S = 10

/**
 * From the wall: no Start without a pad, one with it; then both hold fire for 10 s of level time, each at its own enemy (`together-*.png`), a
 * pad pulled out, while the world loads too, stops the ride and says so, the board shares out what fell with the save untouched, and the pad aims at the wall again.
 */
export async function togetherCheck(newPage) {
  const problems = []
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  await page.evaluate(() => {
    const savedScores = { level1: { level: 'level1', score: 900, maxScore: 1, stars: 1, timestamp: 0 } }
    localStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { savedScores }, version: 0 }))
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const shot = (name) => page.screenshot({ path: path.join(OUT, `together-${name}.png`), timeout: SHOT_TIMEOUT })
  const save = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('shootercoaster-')).sort()))
  const plug = (connected) =>
    page.evaluate((on) => {
      window.__pad ??= { mapping: 'standard', index: 0, id: 'pad', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }
      window.__pad.connected = on
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [on ? window.__pad : null] })
      window.dispatchEvent(new Event(on ? 'gamepadconnected' : 'gamepaddisconnected'))
    }, connected)
  const phase = (want) =>
    page.waitForFunction((p) => window.__SC_TEST__.phase() === p, want, { timeout: 90000, polling: 100 }).catch(() => problems.push(`never ${want}`))

  // The two tips a ride marks as read in the settings, in any mode: read already, so the save must not change at all.
  const settings = JSON.parse((await page.evaluate(() => localStorage.getItem('shootercoaster-settings'))) ?? '{"state":{},"version":0}')
  Object.assign(settings.state, { showstopperHintSeen: true, bystanderHintSeen: true })
  await page.evaluate((s) => localStorage.setItem('shootercoaster-settings', s), JSON.stringify(settings))
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.setViewportSize({ width: 960, height: 540 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  await page.locator('.level-select-pass:not(.level-select-book)').click({ timeout: 30000 })
  await page.locator('.pass-count button', { hasText: 'Together' }).click({ timeout: 30000 })
  if (await page.locator('.pass-setup .fair-go').count()) problems.push('Start is offered with no pad')
  if (!(await page.locator('.pass-setup [role="status"]').textContent())?.includes('controller')) problems.push('the page does not say what is needed')
  await page.waitForTimeout(600)
  await shot('no-pad')
  await plug(true)
  await page.locator('.pass-setup .fair-go').click({ timeout: 30000 }).catch(() => problems.push('no Start with a pad'))
  // Out again before the scene, and the second gun in it, has loaded: the ride still stops for it.
  await plug(false)
  await phase('paused')
  await plug(true)
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  await phase('playing')
  // Under the hook a ride is `playing` before its scene, and the guns in it, are up.
  await page.waitForFunction(() => window.__SC_TEST__.nextWave()?.levelTime > 0 && !!document.querySelector('.crosshair-second'), null, { timeout: 90000, polling: 100 }).catch(() => problems.push('the ride never started'))
  const before = await save()
  // As a long chain does, so the ride has one to spend.
  await page.evaluate(() => { window.__SC_TEST__.showstopper = true })

  // Each aims at an enemy of their own, the pad by its stick, and both hold their triggers.
  await page.evaluate(() => {
    const api = window.__SC_TEST__
    const send = (type, x, y) => window.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: 1 }))
    window.__blue = 0
    new MutationObserver((records) => {
      for (const r of records) for (const n of r.addedNodes) if (n.classList?.contains('score-popup--second')) window.__blue++
    }).observe(document.body, { childList: true, subtree: true })
    send('pointerdown', innerWidth / 2, innerHeight / 2)
    window.__pad.buttons[7] = { pressed: true, touched: true, value: 1 }
    const steer = () => {
      if (api.phase() !== 'playing') return
      const enemies = api.enemyScreenPoints(6)
      const mine = enemies[0]
      if (mine) send('pointermove', mine.x, mine.y)
      const theirs = enemies[enemies.length - 1]
      const { e, f } = new DOMMatrix(document.querySelector('.crosshair-second')?.style.transform)
      const [dx, dy] = theirs ? [theirs.x - e - 24, theirs.y - f - 24] : [0, 0]
      const far = Math.hypot(dx, dy)
      const push = far < 3 ? 0 : 0.15 + 0.85 * Math.sqrt(Math.min(1, far / 400))
      window.__pad.axes[2] = far ? (dx / far) * push : 0
      window.__pad.axes[3] = far ? (dy / far) * push : 0
      requestAnimationFrame(steer)
    }
    steer()
  })
  const time = () => page.evaluate(() => window.__SC_TEST__.nextWave()?.levelTime ?? 0)
  const start = await time()
  const played = (s) => page.waitForFunction((t) => (window.__SC_TEST__.nextWave()?.levelTime ?? 0) >= t, start + s, { timeout: 90000, polling: 100 }).catch(() => problems.push(`${s} s never played`))
  await played(PLAY_S / 2)
  await shot('ride-960')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await played(PLAY_S)
  await shot('ride-1920')
  await page.setViewportSize({ width: 960, height: 540 })
  await waitFrames(page, 2, { maxMs: 20000 })
  const figures = await page.evaluate(() => ({ shots: window.__SC_TEST__.stats().shotsFired, blue: window.__blue }))

  await plug(false)
  await phase('paused')
  if (!(await page.locator('.pause-stage').textContent({ timeout: 30000 }).catch(() => ''))?.includes('unplugged')) problems.push('the pause board does not say a pad came out')
  await shot('unplugged')
  await plug(true)
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  await page.waitForSelector('[data-mode="together"][data-ready="true"]', { timeout: 60000 }).catch(() => problems.push('no results'))
  await shot('results')
  const kills = (await page.locator('.together-board strong').allTextContents()).map((t) => parseInt(t, 10))
  if (!(kills[0] > 0) || !(kills[1] > 0)) problems.push(`the hits are shared ${kills.join(' and ')}: both should have some`)
  if (!figures.blue) problems.push("none of the second player's popups was in their colour")
  // Back at the wall the ride's mode is still set, but the only pad aims again.
  const aimX = () => page.evaluate(() => window.__SC_TEST__.aimPoint().x)
  await page.evaluate(() => {
    window.__SC_TEST__.setPhase('levelSelect')
    window.__pad.axes[2] = window.__pad.axes[3] = 0
  })
  await waitFrames(page, 2, { maxMs: 20000 })
  const rest = await aimX()
  await page.evaluate((x) => { window.__pad.axes[2] = x > innerWidth / 2 ? -1 : 1 }, rest)
  await waitFrames(page, 5, { maxMs: 20000 })
  if ((await aimX()) === rest) problems.push("the pad's stick is dead at the wall after the ride")
  const after = await save()
  if (after !== before) problems.push(`the ride changed the save: ${before} became ${after}`)

  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'together', ok: problems.length === 0, problems, errors, together: `${figures.shots} shots, ${kills.join(' and ')} hit, the save untouched` }
}
