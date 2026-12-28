/**
 * The `loadStall` step (#2254, nightly): each way a load can stop, forced on a page of its own. A world chunk whose
 * request hangs must bring up the stalled board, and Try again the ride; one that fails while the loading screen is open the same,
 * with the session's automatic reload unspent and spent (#2990); hanging audio must not hold the ride; a lost
 * WebGL context (loading, as a shader is linked, then playing) and no WebGL at all must show their boards, and Reload bring the ride back.
 */
import path from 'node:path'

const PHONE = { width: 390, height: 844 }
const PHONE_LANDSCAPE = { width: 844, height: 390 }
const DESKTOP = { width: 1280, height: 720 }
/** The longest limit in `src/core/loadWatchdog.ts` (30 s) counts at most 1 s a frame, and a software frame takes longer. */
const BOARD_MS = 150_000
/** A software renderer's whole warm-up. */
const LOAD_MS = 180_000

/** A failed chunk's own errors: the request, the import, and React's note (#520) that it recovered through the scene's boundary. */
const FAILED_DOWNLOAD = /net::ERR_FAILED|Failed to fetch dynamically imported module: \S*\/world-|Minified React error #520/

const appears = (page, selector, timeout) =>
  page.waitForSelector(selector, { state: 'visible', timeout }).then(() => true, () => false)

const phaseIn = (page, phases, timeout) =>
  page
    .waitForFunction((want) => want.includes(window.__SC_TEST__?.phase()), phases, { timeout, polling: 100 })
    .then(() => true, () => false)

/** Keeps the extension: a lost context's `getExtension` answers null, so `restoreContext` can't ask for it again. */
const loseContext = (page) =>
  page.evaluate(() => {
    window.__loseContext = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context')
    window.__loseContext.loseContext()
  })
const restoreContext = (page) => page.evaluate(() => window.__loseContext.restoreContext())

/** An early link of the title's: its program is used in the frame that links it, so the loss lands before the first use. */
const LOST_LINK = 2
const loseContextAtLink = (page) =>
  page.addInitScript((at) => {
    const { linkProgram } = WebGL2RenderingContext.prototype
    let links = 0
    WebGL2RenderingContext.prototype.linkProgram = function (program) {
      linkProgram.call(this, program)
      if (++links === at) this.getExtension('WEBGL_lose_context').loseContext()
    }
  }, LOST_LINK)

/** Clicks a board's plate that reloads the page, and waits for the new page's hook. */
async function clickToReload(page, name) {
  await Promise.all([page.waitForEvent('load', { timeout: 60_000 }), page.getByRole('button', { name }).click()])
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30_000 })
}

/** Holds the requests `pattern` matches while `held()`; a held one is never answered, as on a dead connection. */
const holdRequests = (page, pattern, held) => page.route(pattern, (route) => (held() ? undefined : route.continue()))

/**
 * `open(query, prepare)` opens a page on the title, `prepare(page)` before it loads; `close` closes it and returns its errors,
 * of which a visit's `expected` are its point.
 */
export async function loadStallCheck({ open, levelId, seed, out, shotTimeout }) {
  const problems = []
  const start = (page) => page.evaluate(([id, s]) => window.__SC_TEST__.startLevel(id, s), [levelId, seed])
  const shots = async (page, name) => {
    for (const [suffix, size] of [['phone', PHONE], ['landscape', PHONE_LANDSCAPE], ['desktop', DESKTOP]]) {
      await page.setViewportSize(size)
      await page.waitForTimeout(500)
      await page.screenshot({ path: path.join(out, `${name}-${suffix}.png`), timeout: shotTimeout })
    }
  }
  const visit = async (query, prepare, check, expected) => {
    const p = await open(query, prepare)
    await check(p.page)
    problems.push(...(await p.close()).filter((e) => !expected?.test(e)))
  }

  let dead = true
  await visit('e2e=1&countdown=1', (page) => holdRequests(page, /\/world-[^/]*\.js$/, () => dead), async (page) => {
    await start(page)
    if (!(await appears(page, '.loading-plates', BOARD_MS))) return problems.push('no board for a world chunk that never came')
    if (await page.locator('.loading-row').count()) problems.push('targets still cross the stalled board')
    await shots(page, 'load-stalled')
    dead = false
    await clickToReload(page, 'Try again')
    if (!(await phaseIn(page, ['intro', 'countdown', 'playing'], LOAD_MS))) problems.push('Try again never reached the ride')
  })

  let failing = true
  let failNow = () => {}
  const opened = new Promise((resolve) => { failNow = resolve })
  const failWorld = (page) =>
    page.route(/\/world-[^/]*\.js$/, async (route) => {
      if (!failing) return route.continue()
      await opened
      return route.abort()
    })
  await visit('e2e=1&countdown=1', failWorld, async (page) => {
    await start(page)
    await page.waitForSelector('.loading-screen', { state: 'visible', timeout: 30_000 })
    failNow()
    if (!(await appears(page, '.loading-plates', 30_000))) return problems.push('no board for a world chunk that failed')
    // Longer than `staleReload`'s check of the page takes: its reload must not pull the board away.
    let reloaded = false
    page.once('load', () => { reloaded = true })
    await page.waitForTimeout(5_000)
    if (reloaded) problems.push('the page reloaded under the failed board')
    await shots(page, 'load-failed')
    await page.evaluate(() => sessionStorage.setItem('shootercoaster-stale-reload', '1'))
    await clickToReload(page, 'Try again')
    if (!(await appears(page, '.loading-plates', 60_000))) return problems.push('no board for a second failure, the automatic reload spent')
    failing = false
    await clickToReload(page, 'Try again')
    if (!(await phaseIn(page, ['intro', 'countdown', 'playing'], LOAD_MS))) problems.push('Try again never reached the ride after a failed download')
  }, FAILED_DOWNLOAD)

  await visit('e2e=1&countdown=1', (page) => holdRequests(page, /\/(engine|player)-[^/]*\.js$/, () => true), async (page) => {
    await page.locator('.title-play').click()
    if (!(await phaseIn(page, ['intro', 'countdown', 'playing'], LOAD_MS))) problems.push('hanging audio chunks held the ride back')
  })

  await visit('e2e=1&countdown=1', null, async (page) => {
    await start(page)
    await page.waitForSelector('.loading-screen', { state: 'attached', timeout: 30_000 })
    await loseContext(page)
    if (!(await appears(page, '.loading-plates', 30_000))) return problems.push('no board for a context lost while loading')
    await shots(page, 'graphics-lost')
    await clickToReload(page, 'Reload')
    if (!(await phaseIn(page, ['intro', 'countdown', 'playing'], LOAD_MS))) problems.push('Reload never reached the ride after a context lost while loading')
  })

  // Lost just as a shader is linked, so three first uses its program on the lost context, whose logs are null (#1203).
  await visit('e2e=1', loseContextAtLink, async (page) => {
    if (!(await appears(page, '.loading-plates', 60_000))) return problems.push(`no board for a context lost as shader ${LOST_LINK} was linked`)
    await page.waitForTimeout(500)
  })

  await visit('e2e=1', null, async (page) => {
    await start(page)
    if (!(await phaseIn(page, ['playing'], 30_000))) return problems.push('the run to lose its context never started')
    await page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: LOAD_MS })
    await loseContext(page)
    if (!(await appears(page, '.loading-plates', 30_000))) return problems.push('no board for a context lost in play')
    const phase = await page.evaluate(() => window.__SC_TEST__.phase())
    if (phase !== 'paused') problems.push(`the run went on behind the board (${phase})`)
    // A restored context plus a resize must not blank the page behind the board.
    await restoreContext(page)
    await page.setViewportSize({ width: 700, height: 500 })
    await page.waitForTimeout(500)
    if (!(await appears(page, '.loading-plates', 5_000))) problems.push('the board vanished after the context was restored and the window resized')
    await clickToReload(page, 'Reload')
    if (!(await phaseIn(page, ['playing'], 30_000))) problems.push('Reload never restarted the run lost in play')
  })

  const noWebgl = (page) =>
    page.addInitScript(() => {
      const { getContext } = HTMLCanvasElement.prototype
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : getContext.call(this, type, ...rest)
      }
    })
  await visit('e2e=1', noWebgl, async (page) => {
    if (!(await appears(page, '.loading-plates', 30_000))) return problems.push('no board without WebGL')
    await shots(page, 'graphics-none')
  })

  return { id: 'loadStall', level: levelId, problems }
}
