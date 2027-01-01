/** Loading: the title and its poster, the landing path, a first visit on a cold cache. */
import fs from 'node:fs'
import path from 'node:path'
import { TITLE_UI, imageStats, looksBlank, waitFrames, waitVisible } from '../pageChecks.mjs'
import { PLAYER_HITS_PER_SECOND } from '../pacingMetric.mjs'
import { gotoPage } from '../gotoPage.mjs'
import { firstRideProgramProblems, firstVisitParts, firstVisitProblems } from '../firstVisit.mjs'
import { BUDGETS, FRAME_DEADLINE_MS, LEVEL_CHUNK_DELAY_MS, OUT, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { sceneBudgetCheck } from '../smokeBudgets.mjs'
import { collectErrors, delayLevelChunk } from './level.mjs'
import { clickWhenHit, firstFinishProblems } from './results.mjs'
import { hudLayoutProblems } from './hud.mjs'
import { PHONE } from './phone.mjs'

export async function fontProblems(page) {
  const faces = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].map((f) => ({ family: f.family.replace(/["']/g, ''), status: f.status }))
  })
  return ['Lobster', 'Big Shoulders']
    .filter((family) => !faces.some((f) => f.family === family && f.status === 'loaded'))
    .map((family) => `${family} font not loaded (${JSON.stringify(faces.filter((f) => f.family === family))})`)
}

/** Re-shoots the title into `file` until its 3D scene has drawn (a cold start can show it black) or `maxMs` runs out. */
export async function captureTitleScene(page, file, maxMs) {
  const until = Date.now() + maxMs
  for (;;) {
    const scene = await imageStats(page, await page.screenshot({ path: file, timeout: SHOT_TIMEOUT }), TITLE_UI)
    if (!looksBlank(scene) || Date.now() >= until) return scene
    await page.waitForTimeout(1000)
  }
}

/** Imports of the score engine's chunks so far (`audio/musicEngine.ts`, `scrim/synth.ts`: run on the first gesture, never at startup). `canvas/rideAhead.ts` only `fetch`es them. */
const engineImports = (page) =>
  page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.initiatorType !== 'fetch' && /\/(player|synth|engine)-[^/]*\.js$/.test(e.name)).length)

/** #3018: the ride PLAY starts is on the device before the press. The chunks still missing after 15 s. */
const RIDE_AHEAD = ['playScreens', 'player', 'synth', 'engine', 'world-themePark']
async function rideAheadMissing(page) {
  const missing = () =>
    page.evaluate((names) => {
      const fetched = performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'fetch' && e.responseEnd > 0)
      return names.filter((name) => !fetched.some((e) => e.name.includes(`/assets/${name}-`)))
    }, RIDE_AHEAD)
  const until = Date.now() + 15000
  while ((await missing()).length && Date.now() < until) await page.waitForTimeout(250)
  return missing()
}

/** Attract mode (#419, #493): idle at once, the menu steps aside, letterbox bars slide in and the camera blends to its closer shot
 *  (`title-attract.png`); a pointer move (not a key: the first key press must still be what loads the score engine) brings the menu back. */
async function titleAttractShot(page) {
  const problems = []
  await page.evaluate(() => (window.__SC_TEST__.titleAttractIdleMs = 0))
  const entered = await page
    .waitForSelector('.title-screen.is-attract .title-attract', { timeout: 10000 })
    .then(() => true, () => false)
  await page.evaluate(() => (window.__SC_TEST__.titleAttractIdleMs = null))
  if (!entered) return { problems: ['the title never entered attract mode with titleAttractIdleMs 0'], result: null }
  // The camera's blend to the attract shot (BLEND_S, 4 s) and the bars' 0.9 s slide.
  await waitFrames(page, 2, { minMs: 4500, maxMs: 30000 })
  const { width, height } = page.viewportSize()
  const scene = await captureTitleScene(page, path.join(OUT, 'title-attract.png'), 10000)
  if (looksBlank(scene)) problems.push('title-attract.png: the 3D scene looks blank')
  // The bars are 9vh tall: a 7vh strip at the top and bottom must be black.
  const strip = Math.floor(height * 0.07)
  const bars = []
  for (const y of [0, height - strip]) {
    bars.push(await imageStats(page, await page.screenshot({ clip: { x: 0, y, width, height: strip }, timeout: SHOT_TIMEOUT })))
  }
  if (bars.some((b) => b.mean > 4)) problems.push(`attract mode's letterbox bars are not black (mean ${bars.map((b) => b.mean.toFixed(1)).join(' / ')})`)
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.move(width / 2 + 20, height / 2 + 20)
  const woke = await page
    .waitForSelector('.title-screen:not(.is-attract)', { timeout: 10000 })
    .then(() => true, () => false)
  if (!woke) problems.push('a pointer move did not bring the title menu back from attract mode')
  return { problems, result: { woke, bars: bars.map((b) => +b.mean.toFixed(1)) } }
}

/** Seconds per phase of a step (`lap(name)` closes the phase since the last lap), so a slow step's summary line says where its time went (#608). */
export function lapTimer() {
  const laps = {}
  let last = Date.now()
  const lap = (name) => {
    laps[name] = +((Date.now() - last) / 1000).toFixed(1)
    last = Date.now()
  }
  lap.laps = laps
  return lap
}

/** Title (#28): another camera angle 6 s later (`title-2.png`; its draw calls go on `drawCalls`), the start hint, and a key press fading to level select
 *  that also loads the score engine (#187: not before it), unlocks audio and starts the title score. */
export async function titleFlyBy(page, drawCalls, lap) {
  const problems = []
  const pose = () => page.evaluate(() => window.__SC_TEST__.cameraPose())
  const a = await pose()
  const at = Date.now()
  await waitFrames(page, 2, { minMs: 6000, maxMs: 30000 })
  const b = await pose()
  drawCalls.push(await page.evaluate(() => window.__SC_TEST__.drawCalls))
  const waited = (Date.now() - at) / 1000
  lap('6s')
  // Re-shot like title.png: a GPU CI runner can return one black canvas capture (#291 CI), a black scene stays black.
  const scene2 = await captureTitleScene(page, path.join(OUT, 'title-2.png'), 10000)
  lap('shot2')
  if (looksBlank(scene2)) problems.push(`title-2.png: the 3D scene behind the UI looks blank (mean ${scene2.mean.toFixed(1)} stddev ${scene2.stddev.toFixed(1)} colours ${scene2.distinctColors})`)
  // #344: a sparkle's centre on a pixel centre must blend to a colour in [0, 1], not NaN that Bloom spreads to a black frame
  const sparkle = await page.evaluate(() => window.__SC_TEST__.pointCentreColour('title-sparkles'))
  if (!sparkle) problems.push('no title-sparkles points in the title scene')
  else if (!sparkle.every((v) => v >= 0 && v <= 1)) problems.push(`a title sparkle's centre pixel blends to [${sparkle.map((v) => v.toFixed(2)).join(', ')}], not a colour in [0, 1] (NaN blacks out the frame through Bloom)`)
  let turnedDeg = 0
  let moved = 0
  if (!a || !b) problems.push('no title camera')
  else {
    const dot = a.forward.reduce((sum, v, i) => sum + v * b.forward[i], 0)
    turnedDeg = (Math.acos(Math.min(1, dot)) * 180) / Math.PI
    moved = Math.hypot(...a.position.map((v, i) => v - b.position[i]))
    if (turnedDeg < 8 && moved < 30)
      problems.push(`title camera barely moved in ${waited.toFixed(1)} s (${turnedDeg.toFixed(1)} deg, ${moved.toFixed(0)} units)`)
  }
  const hint = await page.locator('.title-hint').textContent({ timeout: 5000 }).catch(() => null)
  if (!hint) problems.push('no start hint on the first title')
  lap('hint')
  const attract = await titleAttractShot(page)
  lap('attract')
  problems.push(...attract.problems)

  const notAhead = await rideAheadMissing(page)
  if (notAhead.length) problems.push(`not fetched while the title was up: ${notAhead.join(', ')} (src/canvas/rideAhead.ts)`)
  const engineBefore = { imports: await engineImports(page), loaded: await page.evaluate(() => window.__SC_TEST__.audio().engineLoaded) }
  if (engineBefore.imports > 0 || engineBefore.loaded) problems.push('the score engine loaded before the first key press on the title')
  // The veil lives ~1 s; on a slow software renderer rAF-polled waits can fall between its frames, so a MutationObserver records it.
  await page.evaluate(() => {
    window.__veilSeen = false
    const seen = () => !!document.querySelector('.screen-veil')
    const observer = new MutationObserver(() => {
      if (seen()) (window.__veilSeen = true), observer.disconnect()
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  // W is WORLDS (#329); PLAY's own path, straight into a run, is `titlePlayCheck` after the title budget.
  await page.keyboard.press('w')
  const veiled = await page
    .waitForFunction(() => window.__veilSeen, null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  if (!veiled) problems.push('W on the title did not fade to black')
  const opened = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'levelSelect', null, { timeout: 30000 })
    .then(() => true, () => false)
  if (!opened) problems.push('W on the title did not open level select')
  const veilGone = await page
    .waitForSelector('.screen-veil', { state: 'detached', timeout: 30000 })
    .then(() => true, () => false)
  if (!veilGone) problems.push('the fade to black never cleared over level select')
  lap('key')
  const engineAfter = await page
    .waitForFunction(() => {
      const a = window.__SC_TEST__.audio()
      return a.engineLoaded && a.ready && a.scrim?.current === 'title'
    }, null, { timeout: 30000 })
    .then(() => true, () => false)
  lap('engine')
  if (!engineAfter) problems.push('the key press on the title did not load the score engine, unlock audio and start the title score')
  return { problems, result: { turnedDeg, moved, waited, hint, attract: attract.result, veiled, opened, engineBefore, engineAfter, sparkle } }
}

/** Title PLAY (#329): Enter on a fresh save starts level1's run with no level select in between. */
export async function titlePlayCheck(page) {
  const problems = []
  await page.evaluate(() => window.__SC_TEST__.setPhase('title'))
  if (!(await waitVisible(page, '.title-screen .title-play', 30000))) return ['the title did not come back for PLAY']
  await page.waitForTimeout(800) // PLAY's fade-in: a key before it lands still plays, but on a settled title
  await page.evaluate(() => {
    const seen = (window.__phasesSeen = [])
    const tick = () => {
      const p = window.__SC_TEST__.phase()
      if (seen[seen.length - 1] !== p) seen.push(p)
      if (p !== 'playing') requestAnimationFrame(tick)
    }
    tick()
  })
  await page.keyboard.press('Enter')
  const started = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 60000 })
    .then(() => true, () => false)
  const { seen, level } = await page.evaluate(() => ({ seen: window.__phasesSeen, level: window.__SC_TEST__.stats().currentLevel }))
  if (!started) problems.push(`Enter on the title did not start a run (phases: ${seen.join(' > ')})`)
  else if (level !== 'level1') problems.push(`Enter on a fresh title started ${level}, not level1`)
  if (seen.includes('levelSelect')) problems.push(`PLAY went through level select (${seen.join(' > ')})`)
  return problems
}

/** Longest the cold load may take to hand the poster over to the live scene before the poster check gives up. */
const POSTER_HANDOFF_MS = 60000
/** The poster's pieces and the live title's that must land on them; `x: false` compares only the vertical (the hint's text differs). */
const POSTER_PAIRS = [
  { name: 'logo', poster: '#poster .poster-logo svg', live: '.title-screen .title-logo svg' },
  { name: 'tagline', poster: '#poster .poster-tag', live: '.title-screen .title-tagline' },
  { name: 'PLAY', poster: '#poster .poster-play', live: '.title-screen .title-play' },
  { name: 'Worlds', poster: '#poster .poster-worlds', live: '.title-screen .worlds-button' },
  { name: 'Settings', poster: '#poster .poster-settings', live: '.title-screen .settings-button' },
  { name: 'hint', poster: '#poster .poster-hint', live: '.title-screen .title-hint', x: false },
]
/** Px a live piece may sit off the poster's before the handoff counts as a jump. */
const POSTER_JUMP_PX = 1.5

/** The furthest each live title piece sits from its poster twin (px), while both are on the page; null when they never were. */
function posterOffsets(page) {
  return page.evaluate((pairs) => {
    if (!document.getElementById('poster') || !document.querySelector('.title-screen')) return null
    const out = {}
    for (const { name, poster, live, x } of pairs) {
      const a = document.querySelector(poster)?.getBoundingClientRect()
      const b = document.querySelector(live)?.getBoundingClientRect()
      if (!a || !b) continue
      const dy = Math.max(Math.abs(a.top - b.top), Math.abs(a.height - b.height))
      out[name] = x === false ? dy : Math.max(dy, Math.abs(a.left - b.left), Math.abs(a.width - b.width))
    }
    return out
  }, POSTER_PAIRS)
}

/** Starts watching, every frame until the poster has gone, that a logo and PLAY show and that the live PLAY can be pressed (#3236). */
function watchPosterTitle(page) {
  return page.evaluate(() => {
    const seen = (window.__posterTitle = { frames: 0, live: 0, noLogo: 0, noPlay: 0, noPress: 0 })
    const middle = (el) => {
      const r = el.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const shown = (el, poster) => {
      // A leaving poster takes no presses but still covers what is under it.
      poster.style.pointerEvents = 'auto'
      const stack = document.elementsFromPoint(...middle(el))
      poster.style.pointerEvents = ''
      const at = stack.findIndex((e) => e === el || el.contains(e))
      if (at < 0 || at > stack.indexOf(poster)) return false
      for (let e = el; e; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.99) return false
      return true
    }
    const tick = () => {
      const poster = document.getElementById('poster')
      if (!poster) return
      seen.frames++
      const play = document.querySelector('.title-screen .title-play')
      if (play) {
        seen.live++
        if (!shown(document.querySelector('.title-screen .title-logo'), poster)) seen.noLogo++
        if (!shown(play, poster)) seen.noPlay++
        if (document.elementFromPoint(...middle(play))?.closest('.title-play') !== play) seen.noPress++
      } else if (getComputedStyle(poster.querySelector('.poster-title')).visibility === 'hidden') {
        seen.noLogo++
        seen.noPlay++
      }
      requestAnimationFrame(tick)
    }
    tick()
  })
}

/** What `watchPosterTitle` saw go missing. */
function posterTitleProblems({ frames, live, noLogo, noPlay, noPress }) {
  if (!live) return [`the live title was never seen over the poster (${frames} frames)`]
  return [
    noLogo && `the logo was missing in ${noLogo} of the poster's ${frames} frames`,
    noPlay && `PLAY was missing in ${noPlay} of the poster's ${frames} frames`,
    noPress && `PLAY could not be pressed in ${noPress} of ${live} frames over the poster`,
  ].filter(Boolean)
}

/** Longest a tap on PLAY may take to leave the title. */
const TAP_START_MS = 15000

/** The centre of `selector`'s element once it is on the page. */
const centreOnceUp = (page, selector) =>
  page
    .waitForFunction((sel) => {
      const r = document.querySelector(sel)?.getBoundingClientRect()
      return r?.width && { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }, selector, { timeout: 30000, polling: 20 })
    .then((h) => h.jsonValue())

/** A phone's page for a check that taps PLAY, and a record for its failure line, kept out here because a reload would drop the page's own. */
async function tapPage(browser) {
  const ctx = await browser.newContext(PHONE)
  const page = await ctx.newPage()
  const t0 = Date.now()
  const seen = []
  const saw = (what) => void seen.push(`${((Date.now() - t0) / 1000).toFixed(1)} s ${what}`)
  const clicked = new Promise((resolve) => {
    void page.exposeFunction('__sawPress', (type, on) => {
      saw(`${type} on ${on}`)
      if (type === 'click') resolve()
    })
  })
  const isLevelChunk = (request) => /\/LevelScene-[^/]*\.js$/.test(request.url())
  page.on('framenavigated', () => saw('page loaded'))
  page.on('request', (r) => isLevelChunk(r) && saw('level chunk asked for'))
  page.on('requestfinished', (r) => isLevelChunk(r) && saw('level chunk arrived'))
  // Not the ones a reload cuts off.
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && saw(`${r.url().split('/').pop()} failed (${r.failure()?.errorText})`))
  page.on('pageerror', (e) => saw(`error: ${e.message.slice(0, 120)}`))
  await page.addInitScript(() => {
    for (const type of ['pointerdown', 'pointercancel', 'click'])
      window.addEventListener(type, (e) => window.__sawPress(type, e.target.className || e.target.tagName), { capture: true })
  })
  return {
    ctx,
    page,
    clicked,
    async rideProblems(tap) {
      const started = await page
        .waitForFunction(() => window.__SC_TEST__ && window.__SC_TEST__.phase() !== 'title', null, { timeout: TAP_START_MS, polling: 100 })
        .then(() => true, () => false)
      if (started) return []
      const phase = await page.evaluate(() => window.__SC_TEST__?.phase() ?? 'no game yet')
      return [`${tap} did not start the ride (phase ${phase}; ${seen.join(', ')})`]
    },
  }
}

/** A tap on PLAY while the poster is still up starts the ride (#3236): a phone's page, the level chunk held until the tap so the poster stays. */
export async function posterTapCheck(browser, base) {
  const { ctx, page, rideProblems } = await tapPage(browser)
  try {
    let release
    const tapped = new Promise((resolve) => (release = resolve))
    await page.route(/\/LevelScene-[^/]*\.js$/, (route) => tapped.then(() => route.continue()))
    await gotoPage(page, `${base}/?e2e=1&quality=low`, { waitUntil: 'commit' })
    const at = await centreOnceUp(page, '.title-screen .title-play')
    await page.touchscreen.tap(at.x, at.y)
    const overPoster = await page.evaluate(() => document.querySelector('#poster:not(.is-leaving)') !== null)
    release()
    if (!overPoster) return ['the poster had gone before PLAY could be tapped over it']
    return await rideProblems('a tap on PLAY over the poster')
  } finally {
    await ctx.close()
  }
}

/** A tap on the poster's own PLAY, before the game's script has arrived (held until the tap), starts the ride (#3357). */
export async function earlyTapCheck(browser, base) {
  const { ctx, page, clicked, rideProblems } = await tapPage(browser)
  try {
    await page.route(/\/assets\/index-[^/]*\.js$/, (route) => clicked.then(() => route.continue()))
    await gotoPage(page, `${base}/?e2e=1&quality=low`, { waitUntil: 'commit' })
    const at = await centreOnceUp(page, '#poster .poster-play')
    await page.touchscreen.tap(at.x, at.y)
    return await rideProblems("a tap on the poster's PLAY before the game had loaded")
  } finally {
    await ctx.close()
  }
}

/** A tap on PLAY as a failed chunk reloads the title (#3357) starts the ride on the new page: the reload is held until the old one has had the tap. */
export async function reloadTapCheck(browser, base) {
  const { ctx, page, clicked, rideProblems } = await tapPage(browser)
  try {
    let chunks = 0
    let loads = 0
    let reload
    const reloading = new Promise((resolve) => (reload = resolve))
    await page.route(/\/LevelScene-[^/]*\.js$/, (route) => (chunks++ ? route.continue() : route.abort()))
    await page.route((url) => url.searchParams.has('e2e'), (route) => {
      if (!route.request().isNavigationRequest() || !loads++) return route.continue()
      reload()
      return clicked.then(() => route.continue())
    })
    await gotoPage(page, `${base}/?e2e=1&quality=low`, { waitUntil: 'commit' })
    const at = await centreOnceUp(page, '.title-screen .title-play')
    if (!(await Promise.race([reloading.then(() => true), page.waitForTimeout(30000)]))) return ['the title did not reload after its level chunk failed']
    const reloaded = page.waitForEvent('framenavigated', { timeout: 30000 })
    await page.touchscreen.tap(at.x, at.y)
    await reloaded
    return await rideProblems('a tap on PLAY as the title reloaded')
  } finally {
    await ctx.close()
  }
}

/** The poster (#376), before any JS: with JS off, index.html alone must paint the title's still and logo (`poster.png`). */
export async function posterWithoutJs(browser, base, stats) {
  const problems = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, javaScriptEnabled: false })
  const still = []
  const page = await ctx.newPage()
  page.on('response', (r) => r.url().includes('/poster/') && still.push(r.status()))
  await page.goto(`${base}/`, { waitUntil: 'load' })
  const logo = await page.locator('#poster .poster-logo').isVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
  // A JS-off page can't be asked whether the still has decoded: retry the shot once, and report a failure as a problem.
  let shot = null
  for (let attempt = 0; attempt < 2 && !shot; attempt++) {
    shot = await page.screenshot({ path: path.join(OUT, 'poster.png'), timeout: SHOT_TIMEOUT }).catch(() => null)
    if (!shot) await page.waitForTimeout(500)
  }
  await ctx.close()
  if (!shot) {
    problems.push('with JS off, the poster page could not be screenshotted')
    return problems
  }
  if (!logo) problems.push('with JS off, index.html shows no poster logo')
  if (!still.includes(200)) problems.push(`with JS off, the poster still did not load (${still.join(', ') || 'never requested'})`)
  if (looksBlank(await imageStats(stats, shot, TITLE_UI))) problems.push('poster.png: the poster behind the logo looks blank')
  return problems
}

/**
 * The poster's handoff (#376), on the title page as it loads: shot over and over from the first paint until the poster
 * has gone and the live scene shows. No shot may be blank outside the title UI (`poster-blank-<n>.png` keeps any that is),
 * and a logo and PLAY must show in every frame, the live PLAY pressable (`watchPosterTitle`).
 */
export async function posterHandoff(page) {
  await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0, null, { timeout: 30000, polling: 20 })
  await watchPosterTitle(page)
  const blank = []
  const offsets = {}
  let shots = 0
  let afterPoster = 0
  const until = Date.now() + POSTER_HANDOFF_MS
  // Two shots once the poster is gone: the live scene alone.
  while (afterPoster < 2 && Date.now() < until) {
    for (const [name, px] of Object.entries((await posterOffsets(page)) ?? {})) offsets[name] = Math.max(offsets[name] ?? 0, px)
    const gone = await page.evaluate(() => !document.getElementById('poster'))
    const png = await page.screenshot({ timeout: SHOT_TIMEOUT })
    shots++
    if (gone) afterPoster++
    if (looksBlank(await imageStats(page, png, TITLE_UI))) {
      blank.push(shots)
      fs.writeFileSync(path.join(OUT, `poster-blank-${shots}.png`), png)
    }
  }
  const problems = []
  if (afterPoster === 0) problems.push(`the poster was still up ${POSTER_HANDOFF_MS / 1000} s into a cold load`)
  if (blank.length) problems.push(`a cold load showed a blank frame: shot(s) ${blank.join(', ')} of ${shots} (poster-blank-<n>.png)`)
  const jumps = Object.entries(offsets).filter(([, px]) => px > POSTER_JUMP_PX)
  if (jumps.length) problems.push(`the live title jumped off the poster: ${jumps.map(([name, px]) => `${name} ${px.toFixed(1)} px`).join(', ')}`)
  const title = await page.evaluate(() => window.__posterTitle)
  problems.push(...posterTitleProblems(title))
  return { problems, shots, offsets, title }
}

/** The title scene against its `scene` budget: draw calls are the most of the given readings (they vary with the shot). */
export async function titleBudget(page, drawCalls) {
  const scene = await page.evaluate(() => window.__SC_TEST__.sceneStats())
  const stats = { drawCalls: Math.max(...drawCalls), scene }
  return { ...stats, over: sceneBudgetCheck('title', stats).over }
}

const LANDING_PATH = '/go/smoke-check'

/** Posted links point at `/go/<campaign>` and analytics attributes them by that path, so it must boot and survive (#171). */
export async function landingPathCheck(browser, base) {
  const problems = []
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  const errors = []
  collectErrors(page, errors)
  const failed = []
  const analytics = []
  page.on('response', (r) => r.status() >= 400 && failed.push(`${r.status()} ${r.url()}`))
  page.on('requestfailed', (r) => failed.push(`${r.failure()?.errorText ?? 'failed'} ${r.url()}`))
  page.on('request', (r) => /\/_vercel\/insights\//.test(r.url()) && analytics.push(r.url()))
  const pathname = new URL(`${base}${LANDING_PATH}`).pathname
  await page.goto(`${base}${LANDING_PATH}?e2e=1&internal=1`, { waitUntil: 'load' })
  // A wrong asset base serves index.html for the scripts here, so the game never boots.
  const booted = await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 }).then(() => true, () => false)
  if (!booted) {
    await ctx.close()
    const landing = { requested: pathname, pathname: '-', search: '', phase: 'none', marker: false, failed: failed.length }
    return { id: 'landing', ok: false, problems: [`the game did not boot on ${LANDING_PATH}`, ...failed.slice(0, 3)], errors, landing }
  }
  await waitFrames(page, 2, { minMs: 2000, maxMs: FRAME_DEADLINE_MS })
  const marker = await page.locator('.internal-marker').isVisible().catch(() => false)
  const after = await page.evaluate(() => ({ pathname: location.pathname, search: location.search, phase: window.__SC_TEST__.phase() }))
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  if (after.phase !== 'title') problems.push(`phase "${after.phase}" on ${LANDING_PATH} (want title)`)
  if (after.pathname !== pathname) problems.push(`path rewritten on boot: ${pathname} -> ${after.pathname}`)
  if (after.search !== '?e2e=1') problems.push(`search "${after.search}" after boot (want ?internal stripped, ?e2e=1 kept)`)
  if (!marker) problems.push('no "not tracked" marker after ?internal=1')
  if (failed.length) problems.push(`${failed.length} failed request(s): ${failed.slice(0, 3).join(', ')}`)
  if (analytics.length) problems.push(`analytics request under ?e2e=1: ${analytics[0]}`)
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id: 'landing', ok: problems.length === 0, problems, errors, landing: { requested: pathname, ...after, marker, failed: failed.length } }
}

/** Far past a slow runner's stages, so only a visit that hangs meets them. */
const FIRST_VISIT_WAIT_MS = { title: 60000, ride: 120000, kill: 60000 }

/** Shader programs a first ride links after PLAY, once the title has built the shared ones (#2558). */
export async function programsCheck(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  const errors = []
  collectErrors(page, errors)
  await page.addInitScript(() => {
    window.__linkedPrograms = 0
    const proto = WebGL2RenderingContext.prototype
    const link = proto.linkProgram
    proto.linkProgram = function (program) {
      window.__linkedPrograms++
      return link.call(this, program)
    }
  })
  await gotoPage(page, `${base}/?e2e=1&countdown=1&seed=${SEED}`, { waitUntil: 'commit' }, { onRetry: () => { errors.length = 0 } })
  const reached = (check, timeout) => page.waitForFunction(check, null, { timeout, polling: 50 }).then(() => true, () => false)
  const problems = []
  let linked = null
  if (await reached(() => window.__SC_TEST__?.initTimings().sharedPrograms !== undefined, FIRST_VISIT_WAIT_MS.title)) {
    const onTitle = await page.evaluate(() => window.__linkedPrograms)
    const pressed = await clickWhenHit(page, '.title-screen .title-play', 'PLAY')
    if (pressed) problems.push(pressed)
    if (await reached(() => window.__SC_TEST__.shaderWarmup?.done, FIRST_VISIT_WAIT_MS.ride)) linked = (await page.evaluate(() => window.__linkedPrograms)) - onTitle
  }
  problems.push(...firstRideProgramProblems(linked))
  errors.push(...(await page.evaluate(() => window.__SC_TEST__?.errors ?? [])))
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id: 'programs', ok: problems.length === 0, problems, errors, firstRidePrograms: linked }
}

/** A stranger's first visit (#2236): the model player shoots, so the kill waits on what is in sight, not on a bullet landing at ~2 fps. */
export async function firstVisitCheck(browser, base, id, viewport) {
  const phone = viewport === 'phone'
  const ctx = await browser.newContext(phone ? PHONE : { viewport: { width: 1280, height: 720 } })
  const page = await ctx.newPage()
  if (LEVEL_CHUNK_DELAY_MS > 0) await delayLevelChunk(page)
  const errors = []
  collectErrors(page, errors)
  const reached = (check, timeout) => page.waitForFunction(check, null, { timeout, polling: 50 }).then(() => true, () => false)
  await gotoPage(page, `${base}/?e2e=1&countdown=1&seed=${SEED}`, { waitUntil: 'commit' }, { onRetry: () => { errors.length = 0 } })

  const problems = []
  let kill = null
  if (await reached(() => window.__SC_TEST__?.initTimings().playReady !== undefined, FIRST_VISIT_WAIT_MS.title)) {
    await page.evaluate((rate) => {
      const api = window.__SC_TEST__
      api.autoFire(true, rate)
      const watch = () => {
        if (api.stats().kills === 0) return requestAnimationFrame(watch)
        window.__firstKill = { ms: Math.round(performance.now()), levelTime: api.rideLevelTime() }
        api.autoFire(false)
        api.setTimeScale(0)
      }
      watch()
    }, PLAYER_HITS_PER_SECOND)
    const pressed = await clickWhenHit(page, '.title-screen .title-play', 'PLAY', 30000, phone ? ({ x, y }) => page.touchscreen.tap(x, y) : undefined)
    if (pressed) problems.push(pressed)
    const riding = await reached(() => window.__SC_TEST__.initTimings().firstPlayingFrame !== undefined, FIRST_VISIT_WAIT_MS.ride)
    if (riding && (await reached(() => window.__firstKill, FIRST_VISIT_WAIT_MS.kill))) kill = await page.evaluate(() => window.__firstKill)
  }
  const { startup, runLog, level, phase } = await page.evaluate(() => {
    const api = window.__SC_TEST__
    return { startup: api?.initTimings() ?? {}, runLog: api?.runLog ?? [], level: api?.stats().currentLevel, phase: api?.phase() }
  })
  const times = { titleMs: startup.playReady ?? null, rideMs: startup.firstPlayingFrame ?? null, killMs: kill?.ms ?? null }
  const parts = firstVisitParts(runLog, times.rideMs)
  problems.push(...firstVisitProblems(viewport, times, BUDGETS.firstVisit, Number(process.env.SC_BUILD_SECONDS) || null))
  const shot = await page.screenshot({ path: path.join(OUT, phone ? 'mobile-first-kill.png' : 'first-kill.png'), timeout: SHOT_TIMEOUT })
  if (kill) {
    if (level !== 'level1') problems.push(`PLAY on a first visit started ${level}, not level1`)
    if (phase !== 'playing') problems.push(`the first kill's shot is in phase "${phase}", not the ride`)
    problems.push(...(await hudLayoutProblems(page, `first visit (${viewport})`)).problems)
    if (looksBlank(await imageStats(page, shot))) problems.push("the first kill's shot looks blank")
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
    problems.push(...(await firstFinishProblems(page, phone ? 'mobile-' : '')))
  }
  errors.push(...(await page.evaluate(() => window.__SC_TEST__?.errors ?? [])))
  if (errors.length) problems.push(`${errors.length} error(s)`)
  await ctx.close()
  return { id, ok: problems.length === 0, problems, errors, firstVisit: { viewport, times, parts, killLevelTime: kill?.levelTime ?? null, startup } }
}

const NEW_YEAR_LINE = 'Old year out, new year in. Look up!'

/** The fair's calendar (#2653): New Year on the title at two sizes and PLAY from it, a still night under reduced motion, and the player's own clock. */
export async function fairCheck(browser, base, newPage) {
  const problems = []
  const errors = []
  const line = async (page, want, what) => {
    const text = await page.locator('.title-screen .title-tagline').textContent({ timeout: 60000 }).catch(() => null)
    if (text !== want) problems.push(`${what}: the title says ${JSON.stringify(text)}, expected "${want}"`)
  }
  const programsBuilt = (page) =>
    page.waitForFunction(() => window.__SC_TEST__.initTimings().sharedPrograms !== undefined, null, { timeout: 90000, polling: 100 })

  const eve = await newPage('e2e=1&quality=low&fair=2026-12-31', { viewport: { width: 960, height: 540 } })
  await line(eve.page, NEW_YEAR_LINE, '31 December')
  await programsBuilt(eve.page)
  for (const [name, width, height] of [['desktop', 960, 540], ['phone', 390, 844]]) {
    await eve.page.setViewportSize({ width, height })
    const before = await eve.page.evaluate(() => {
      window.__SC_TEST__.holdFeedback = false
      return window.__SC_TEST__.fireworks().bursts
    })
    // Held, the bursts stay up for the shot.
    const up = await eve.page
      .waitForFunction((n) => {
        window.__SC_TEST__.holdFeedback = true
        const f = window.__SC_TEST__.fireworks()
        return f.bursts >= n + 3 && f.burstsLive >= 3 && f.lastBurst?.onScreen
      }, before, { timeout: 60000, polling: 100 })
      .then(() => true, () => false)
    if (!up) problems.push(`no fireworks in view at ${width}x${height}: ${JSON.stringify(await eve.page.evaluate(() => window.__SC_TEST__.fireworks()))}`)
    await eve.page.screenshot({ path: path.join(OUT, `fair-new-year-${name}.png`), timeout: SHOT_TIMEOUT })
    const box = await eve.page.locator('.title-tagline span').boundingBox()
    if (!box || box.x < 0 || box.x + box.width > width) problems.push(`the line runs off a ${width} px screen: ${JSON.stringify(box)}`)
  }
  await eve.page.evaluate(() => (window.__SC_TEST__.holdFeedback = false))
  const pressed = await clickWhenHit(eve.page, '.title-screen .title-play', 'PLAY')
  if (pressed) problems.push(pressed)
  await eve.page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 60000 }).catch(() => problems.push('PLAY under the fireworks started no run'))
  errors.push(...eve.errors, ...(await eve.page.evaluate(() => window.__SC_TEST__.errors)))
  await eve.ctx.close()

  const still = await newPage('e2e=1&quality=low&fair=2027-01-01', { reducedMotion: 'reduce' })
  await line(still.page, NEW_YEAR_LINE, '1 January, reduced motion')
  await programsBuilt(still.page)
  await waitFrames(still.page, 4, { minMs: 3000, maxMs: FRAME_DEADLINE_MS })
  if (await still.page.evaluate(() => window.__SC_TEST__.fireworks().mounted)) problems.push('fireworks under reduced motion')
  errors.push(...still.errors, ...(await still.page.evaluate(() => window.__SC_TEST__.errors)))
  await still.ctx.close()

  // A player's page, with no hook: its clock alone dresses the fair. `internal` keeps it out of the analytics.
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, timezoneId: 'Pacific/Auckland' })
  const page = await ctx.newPage()
  await page.clock.setFixedTime(new Date('2026-12-30T11:30:00Z'))
  await gotoPage(page, `${base}/?internal=1`, { waitUntil: 'commit' })
  await line(page, NEW_YEAR_LINE, "half past midnight on Auckland's 31 December")
  await ctx.close()

  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'fair', ok: problems.length === 0, problems, errors, fair: 'fireworks at two sizes and PLAY, a still night under reduced motion, the player\'s own clock' }
}
