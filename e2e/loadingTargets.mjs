/**
 * The `loadingTargets` step (#2733, nightly): the row of targets on the loading screen, its world chunk held back so the
 * screen stays up. A mouse and a finger each tip one, a press that waited behind a busy main thread tips the target it
 * was made on, reduced motion holds the row still and stands it up again once all are down, and a press held into the
 * ride neither skips the intro nor fires.
 */
import path from 'node:path'
import { gotoPage } from './gotoPage.mjs'

const SIZES = [['desktop', 960, 540], ['landscape', 844, 390], ['phone', 390, 844]]
/** A software renderer's whole warm-up. */
const LOAD_MS = 180_000
/** The row moves about half the gap between two targets in this: a press read at its handling, not its making, misses. */
const BUSY_MS = 1200

const down = (page) => page.locator('.loading-target.is-down').count()
/** The standing target nearest the rail's middle, in client px. */
const aim = (page) =>
  page.evaluate(() => {
    const rail = document.querySelector('.loading-row').getBoundingClientRect()
    const middle = rail.left + rail.width / 2
    const at = [...document.querySelectorAll('.loading-target:not(.is-down) > span')].map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })
    return at.sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle))[0]
  })

/**
 * How far the first target goes in `ms` of the page's animation clock, or null if the page drew nothing. The clock moves only
 * with a frame, and so does all CSS animates: on a wall clock, no frame inside the wait read as a row standing still (#3069).
 */
const drift = async (page, ms) => {
  const read = () =>
    page.evaluate(() => ({ left: document.querySelector('.loading-target > span').getBoundingClientRect().left, clock: document.timeline.currentTime }))
  const from = await read()
  const drawn = await page.waitForFunction((t) => document.timeline.currentTime >= t, from.clock + ms, { timeout: 30_000, polling: 50 }).then(() => true, () => false)
  return drawn ? Math.abs((await read()).left - from.left) : null
}

/** A press made now and handled after `BUSY_MS` of a busy main thread: the index aimed at, and those down after it. */
const lateTap = (page) =>
  page.evaluate(
    (busyMs) =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          const targets = [...document.querySelectorAll('.loading-target')]
          const rail = document.querySelector('.loading-row')
          const { left, width } = rail.getBoundingClientRect()
          const centre = (el) => {
            const r = el.firstElementChild.getBoundingClientRect()
            return r.left + r.width / 2
          }
          const aimed = targets.findIndex((el) => !el.classList.contains('is-down') && centre(el) > left + 20 && centre(el) < left + width * 0.7)
          const press = new PointerEvent('pointerdown', { clientX: centre(targets[aimed]), clientY: 0, pointerId: 9, isPrimary: true, pointerType: 'touch', bubbles: true })
          Object.defineProperty(press, 'timeStamp', { value: document.timeline.currentTime })
          const until = performance.now() + busyMs
          while (performance.now() < until);
          requestAnimationFrame(() => {
            rail.dispatchEvent(press)
            setTimeout(() => resolve({ aimed, tipped: targets.flatMap((el, i) => (el.classList.contains('is-down') ? [i] : [])) }), 0)
          })
        })
      }),
    BUSY_MS,
  )

export async function loadingTargetsCheck({ browser, base, levelId, seed, out, shotTimeout, collectErrors }) {
  const problems = []
  const errors = []
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, hasTouch: true })
  const page = await ctx.newPage()
  collectErrors(page, errors)
  let letIn
  const held = new Promise((resolve) => { letIn = resolve })
  await page.route(/\/world-[^/]*\.js$/, (route) => held.then(() => route.continue()))
  const phaseIn = (phases) =>
    page.waitForFunction((want) => want.includes(window.__SC_TEST__.phase()), phases, { timeout: LOAD_MS, polling: 50 }).then(() => true, () => false)
  const tips = async (what, shoot) => {
    const before = await down(page)
    const at = await aim(page)
    await shoot(at)
    if ((await down(page)) <= before) problems.push(`${what} at ${Math.round(at.x)},${Math.round(at.y)} tipped nothing`)
  }

  await gotoPage(page, `${base}/?e2e=1&countdown=1`, { waitUntil: 'load' }, { onRetry: () => { errors.length = 0 } })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30_000 })
  await page.evaluate(([id, s]) => {
    // Or the game calls the load stalled after 30 frames of a second each, and takes the row down (#3069).
    window.__SC_TEST__.holdLoad = true
    window.__SC_TEST__.startLevel(id, s)
  }, [levelId, seed])
  await page.waitForSelector('.loading-target', { state: 'attached', timeout: 30_000 })

  const moved = await drift(page, 500)
  if (moved === null) problems.push('the page drew no frame of the loading screen')
  else if (moved < 5) problems.push('the row stands still')
  await tips('a click', ({ x, y }) => page.mouse.click(x, y))
  await tips('a tap', ({ x, y }) => page.touchscreen.tap(x, y))
  for (const [name, width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    await page.screenshot({ path: path.join(out, `loading-targets-${name}.png`), timeout: shotTimeout })
    const board = await page.locator('.loading-card').boundingBox()
    if (board.y < 0 || board.y + board.height > height || board.x < 0 || board.x + board.width > width) problems.push(`the board runs off a ${width}x${height} screen`)
  }
  await page.waitForFunction(() => !document.querySelector('.loading-target.is-down'), null, { timeout: 20_000 }).catch(() => problems.push('a tipped target never came round standing'))
  const late = await lateTap(page)
  if (late.tipped.join() !== String(late.aimed)) problems.push(`a press held up by a busy page was on target ${late.aimed}, but down: ${late.tipped.join() || 'none'}`)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  if ((await drift(page, 500)) > 0) problems.push('the row moves under reduced motion')
  const targets = await page.locator('.loading-target').count()
  for (let i = await down(page); i < targets - 1; i++) await tips('a click under reduced motion', ({ x, y }) => page.mouse.click(x, y))
  const last = await aim(page)
  await page.mouse.click(last.x, last.y)
  await page.waitForFunction(() => !document.querySelector('.loading-target.is-down'), null, { timeout: 5_000 }).catch(() => problems.push('the row never stood up again under reduced motion once all were down'))
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  await page.mouse.down()
  await page.evaluate(() => { window.__SC_TEST__.holdLoad = false })
  letIn()
  if (await phaseIn(['intro'])) {
    await page.mouse.up()
    if (!(await phaseIn(['playing']))) problems.push('the ride never started')
    const { skipped, shotsFired, score } = await page.evaluate(() => ({ skipped: window.__SC_TEST__.intro.skipped, ...window.__SC_TEST__.stats() }))
    if (skipped) problems.push('a press held on the loading screen skipped the intro')
    if (shotsFired !== 0 || score !== 0) problems.push(`the ride started with ${shotsFired} shot(s) and a score of ${score}`)
  } else problems.push('the intro never came once the world was let in')
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'loadingTargets', level: levelId, ok: problems.length === 0, problems, errors }
}
