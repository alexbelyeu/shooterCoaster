/** The touch playtest on a phone viewport. */
import { devices } from 'playwright'
import path from 'node:path'
import { tapCentre, waitFrames, waitVisible } from '../pageChecks.mjs'
import { hudCallProblems, showstopperHudProblems } from '../showstopperHud.mjs'
import { BROWSER_PHONE, BROWSER_PHONE_SIDE } from '../rideFigures.mjs'
import { LEVEL_CHUNK_DELAY_MS, OUT, SEED, SHOT_TIMEOUT, has } from '../smokeConfig.mjs'
import { NOT_LOADED, collectErrors, delayLevelChunk, getStats, levelReady, pollUntil } from './level.mjs'
import { BULLET_SCREEN_CAP } from './play.mjs'
import { ridePhotoDeveloped, ridePhotoProblems } from './photo.mjs'
import { pastFirstFinish, resultsActionsProblems, revealStall, shareMenuProblems, soundButtonProblems } from './results.mjs'
import { HUD_SELECTORS, aspectProblems, audioBurstProblems, hudLayoutProblems, longChainProblems, offsetTapKills, weaponAimSweepProblems, weaponProblems } from './hud.mjs'
import { pauseCardLayout, widestPauseCard } from './pause.mjs'
import { backInSightProblems, phoneBackProblems, SAFARI_SIZES, settingsLayout } from './menus.mjs'
import { musicCrossfade, musicSwitches } from './audio.mjs'
import { holdLevel, playToFirstEnemy } from './target.mjs'

export const MOBILE_LEVEL = 'level1'
// Full-screen 390x844 portrait; the descriptor's own viewport, with Safari's toolbars, is `BROWSER_PHONES`. DPR 2 instead of 3 keeps
// software rendering tolerable.
const { defaultBrowserType: _unused, ...IPHONE } = devices['iPhone 13']
export const PHONE = { ...IPHONE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }
/** The phone as a link opens it, in Safari (#3326): each size's name in a shot and a failure. */
const BROWSER_PHONES = [['browser', BROWSER_PHONE], ['browser-side', BROWSER_PHONE_SIDE]]

/** Boss bar (#181) on the phone, from a paused run: resumed with the boss summoned, it must sit inside the viewport and clear of the HUD in portrait and landscape, full screen and in Safari (mobile-level1-boss*.png). */
async function mobileBossHud(page) {
  const selectors = [...HUD_SELECTORS, '.hud-boss']
  // Game time frozen first: the wall-clock level timer may be nearly out by now.
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.setTimeScale(0)
    s.setPhase('playing')
    s.summonBoss()
  })
  const shown = await waitVisible(page, '.hud-boss', 30000)
  if (!shown) {
    const s = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), stage: window.__SC_TEST__.boss().stage }))
    return { problems: [`phone: the boss bar (.hud-boss) never showed (phase ${s.phase}, boss ${s.stage})`], rects: null }
  }
  await waitFrames(page, 1, { maxMs: 8000, pollMs: 100 })
  const portrait = await hudLayoutProblems(page, 'portrait 390x844 with the boss bar', selectors)
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}-boss.png`), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 844, height: 390 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const landscape = await hudLayoutProblems(page, 'landscape 844x390 with the boss bar', selectors)
  const problems = [...portrait.problems, ...landscape.problems]
  const rects = { portrait: portrait.rects, landscape: landscape.rects }
  for (const [name, viewport] of BROWSER_PHONES) {
    await page.setViewportSize(viewport)
    await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
    const hud = await hudLayoutProblems(page, `phone ${name} ${viewport.width}x${viewport.height} with the boss bar`, selectors)
    problems.push(...hud.problems)
    rects[name] = hud.rects
    await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}-boss-${name}.png`), timeout: SHOT_TIMEOUT })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  return { problems, rects }
}

/**
 * The on-ride photo on the phone's results (#973): developed, its print loaded and inside the viewport in landscape
 * 844x390 (mobile-results-photo-landscape.png); in portrait it is last, under the leaderboard, so only its width must fit.
 */
async function mobileResultsPhoto(page, { ended }) {
  if (!ended) {
    await page.evaluate(() => window.__SC_TEST__.endLevel())
    const shown = await page
      .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
      .then(() => true, () => false)
    if (!shown) return { problems: [`phone: the results screen never finished its reveal (${await revealStall(page)})`], print: null }
  }
  const developed = await ridePhotoDeveloped(page)
  if (developed.problems.length) return { problems: developed.problems.map((p) => `phone: ${p}`), print: null }
  const rect = () => page
    .waitForFunction(() => {
      const img = document.querySelector('.results-photo img')
      return img?.complete && img.naturalWidth > 0
    }, null, { timeout: 10000, polling: 100 })
    .then(() => page.evaluate(() => {
      const r = document.querySelector('.results-photo').getBoundingClientRect()
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: window.innerWidth, vh: window.innerHeight }
    }), () => null)
  const problems = []
  const portrait = await rect()
  if (!portrait) problems.push('phone portrait 390x844: the results show no on-ride photo')
  else if (portrait.left < 0 || portrait.right > portrait.vw) problems.push(`phone portrait 390x844: the on-ride photo is cut off sideways (${portrait.left}..${portrait.right})`)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(1000)
  const landscape = await rect()
  if (!landscape) problems.push('phone landscape 844x390: the results show no on-ride photo')
  else if (landscape.left < 0 || landscape.top < 0 || landscape.right > landscape.vw || landscape.bottom > landscape.vh)
    problems.push(`phone landscape 844x390: the on-ride photo is not inside the viewport (${JSON.stringify(landscape)})`)
  await page.screenshot({ path: path.join(OUT, 'mobile-results-photo-landscape.png'), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  return { problems, print: { ...developed.photo, portrait, landscape } }
}

/** The phones whose results the corner's sound button must keep off (#3020). */
const SOUND_PHONES = [[360, 640], [568, 320], [844, 390], [390, 844], [BROWSER_PHONE.width, BROWSER_PHONE.height], [BROWSER_PHONE_SIDE.width, BROWSER_PHONE_SIDE.height]]

/** Phone results (#87, #40): initials by tap through 44 px buttons, then the buttons, board and share menu fit portrait and landscape, full screen and in Safari (mobile-results*.png). */
async function mobileResults(page) {
  const problems = []
  await pastFirstFinish(page, 'level1')
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  const shown = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  if (!shown) return { problems: [`phone: the results screen never finished its reveal (${await revealStall(page)})`], buttons: null, entry: null }
  if (!(await waitVisible(page, '.results-initials-ok', 30000))) {
    return { problems: ['phone: no initials entry on the results screen after a scoring run'], buttons: null, entry: null }
  }
  const layout = () => page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const small = [...document.querySelectorAll('.results-initials-pad button, .results-board-initials button')]
      .map((b) => b.getBoundingClientRect())
      .filter((r) => r.width < 44 - 0.5 || r.height < 44 - 0.5).length
    const pad = document.querySelector('.results-initials-pad')?.getBoundingClientRect()
    const board = document.querySelector('.results-board')?.getBoundingClientRect()
    return {
      small,
      padInView: !!pad && pad.left >= 0 && pad.right <= vw && pad.top >= 0 && pad.bottom <= vh,
      boardInView: !!board && board.left >= 0 && board.right <= vw && board.top >= 0 && board.bottom <= vh,
    }
  })
  // The entry scrolls the board into view smoothly; on a slow runner that takes a few frames (#707).
  let portrait = await layout()
  for (const until = Date.now() + 5000; !portrait.padInView && Date.now() < until; portrait = await layout()) await page.waitForTimeout(250)
  if (portrait.small) problems.push(`phone: ${portrait.small} initials button(s) under 44 px`)
  if (!portrait.padInView) problems.push('phone portrait: the initials pad is not scrolled into view')
  const initialsShown = (text) => page
    .waitForFunction((t) => document.querySelector('.results-board li.is-new .results-board-initials')?.textContent === t, text, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  const tap = (selector) => page.locator(selector).first().tap({ timeout: 30000 }).catch((e) => problems.push(`phone: tap ${selector}: ${e.message}`))
  await tap('.results-initials-pad button[aria-label="Next letter"]')
  const first = await initialsShown('BAA')
  await tap('.results-board-initials button:nth-child(2)')
  await tap('.results-initials-pad button[aria-label="Next letter"]')
  const second = await initialsShown('BBA')
  if (!first || !second) problems.push('phone: tapping ▲ / a letter did not edit the initials (expected BAA then BBA)')
  await page.screenshot({ path: path.join(OUT, 'mobile-results-entry.png'), timeout: SHOT_TIMEOUT })
  await tap('.results-initials-ok')
  await page.waitForFunction(() => !document.querySelector('.results-board[data-editing]'), null, { timeout: 10000, polling: 100 }).catch(() => {})
  const stored = await page.evaluate(() => ({
    phase: window.__SC_TEST__.phase(),
    editing: !!document.querySelector('.results-board[data-editing]'),
    top: window.__SC_TEST__.leaderboards().boards.level1?.[0]?.initials ?? null,
  }))
  if (stored.editing) problems.push('phone: OK did not close the initials entry')
  if (stored.phase !== 'results' || stored.top !== 'BBA') problems.push(`phone: after OK phase ${stored.phase}, stored initials ${stored.top}`)

  // The buttons fade in after the reveal; frames take seconds on the phone run.
  await waitVisible(page, '.results-actions', 30000)
  await page.waitForTimeout(1500)
  const buttons = await page.evaluate(() => [...document.querySelectorAll('.results-actions button')].map((b) => b.textContent))
  problems.push(...(await resultsActionsProblems(page, 'phone portrait 390x844')))
  if (!buttons.includes('Share')) problems.push(`phone: results buttons ${JSON.stringify(buttons)} lack Share`)
  await page.screenshot({ path: path.join(OUT, 'mobile-results.png'), timeout: SHOT_TIMEOUT })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(1000)
  problems.push(...(await resultsActionsProblems(page, 'phone landscape 844x390')))
  const landscape = await layout()
  if (!landscape.boardInView) problems.push('phone landscape 844x390: the leaderboard is cut off')
  await page.screenshot({ path: path.join(OUT, 'mobile-results-landscape.png'), timeout: SHOT_TIMEOUT })
  problems.push(...(await shareMenuProblems(page, 'phone landscape 844x390', { shot: 'mobile-share-landscape.png' })).problems)
  for (const [width, height] of SOUND_PHONES) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(500)
    problems.push(...(await soundButtonProblems(page, `phone ${width}x${height}`)))
  }
  await page.setViewportSize(BROWSER_PHONE_SIDE)
  await page.waitForTimeout(1000)
  problems.push(...(await resultsActionsProblems(page, 'phone browser-side 750x342')))
  await page.screenshot({ path: path.join(OUT, 'mobile-results-browser-side.png'), timeout: SHOT_TIMEOUT })
  problems.push(...(await shareMenuProblems(page, 'phone browser-side 750x342', { shot: 'mobile-share-browser-side.png' })).problems)
  // #3327: in a phone's browser the plates are whole before any scrolling, whatever the board lists.
  for (const [width, height] of SAFARI_SIZES) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(500)
    await page.evaluate(() => document.querySelector('.results-screen').scrollTo(0, 0))
    problems.push(...(await resultsActionsProblems(page, `phone browser ${width}x${height}`)))
    await page.screenshot({ path: path.join(OUT, `mobile-results-${width}x${height}.png`), timeout: SHOT_TIMEOUT })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(1000)
  // No share sheet in headless Chromium, so the phone gets the menu too: it must fit 390 px.
  problems.push(...(await shareMenuProblems(page, 'phone portrait 390x844', { shot: 'mobile-share.png' })).problems)
  problems.push(...(await phoneImageShareProblems(page)))
  return { problems, buttons, entry: { initials: stored.top, portrait, landscape } }
}

/** #272: where the sheet takes files (stubbed `canShare` / `share`: headless Chromium has no sheet), Share sends the story card with the line and link.
 * #374: Share is tapped twice while the stubbed sheet stays up until the step closes it: one `share()` call, and no menu over the sheet. */
async function phoneImageShareProblems(page) {
  const problems = []
  await page.evaluate(() => {
    window.__sharedData = null
    window.__shareCalls = 0
    window.__openSheets = []
    const stub = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true, writable: true })
    stub('canShare', (data) => Array.isArray(data?.files) && data.files.every((f) => f.type === 'image/png'))
    stub('share', async (data) => {
      window.__shareCalls++
      window.__sharedData = data
      await new Promise((resolve) => window.__openSheets.push(resolve))
    })
  })
  for (const tap of ['tap', 'second tap']) {
    await page.locator('.results-share').tap({ timeout: 30000 }).catch((e) => problems.push(`phone: ${tap} on Share: ${e.message}`))
  }
  const shared = await page
    .waitForFunction(() => window.__sharedData, null, { timeout: 30000, polling: 100 })
    .then(() => page.evaluate(async () => {
      const d = window.__sharedData
      const file = d.files?.[0]
      const bitmap = file ? await createImageBitmap(file) : null
      return {
        url: d.url, text: d.text, files: d.files?.length ?? 0, name: file?.name, type: file?.type,
        size: bitmap ? `${bitmap.width}x${bitmap.height}` : null,
        score: window.__SC_TEST__.stats().score,
      }
    }), () => null)
  // The second tap's share() (the card is drawn by now) would follow its click within a few frames.
  await page.waitForTimeout(1000)
  const calls = await page.evaluate(() => window.__shareCalls)
  await page.evaluate(() => window.__openSheets.forEach((close) => close()))
  await page.waitForTimeout(500)
  const menu = await page.evaluate(() => !!document.querySelector('.share-menu'))
  await page.evaluate(() => {
    delete navigator.canShare
    delete navigator.share
  })
  if (!shared) return [...problems, 'phone: with canShare({ files }) true, Share never called the share sheet']
  if (shared.files !== 1 || shared.type !== 'image/png') problems.push(`phone: shared ${shared.files} file(s) of type ${shared.type}, expected one PNG`)
  if (shared.size !== '1080x1920') problems.push(`phone: shared a ${shared.size} image, not the 1080x1920 story card`)
  if (shared.name !== `shootercoaster-level1-${shared.score}.png`) problems.push(`phone: shared file named ${shared.name}`)
  if (!shared.url?.includes('utm_campaign=share_image_native')) problems.push(`phone: image share link ${shared.url} lacks utm_campaign=share_image_native`)
  if (!shared.text?.startsWith('I scored ')) problems.push(`phone: image share line ${JSON.stringify(shared.text)}`)
  if (calls !== 1) problems.push(`phone: two taps on Share while its sheet was up called share() ${calls} times, expected once`)
  if (menu) problems.push('phone: the share menu opened although the sheet took the image')
  return problems
}

/** Touch playtest on a phone-sized viewport: real taps through the whole flow. */
const WALL_PHONES = [[390, 664], [360, 640], [390, 844], [844, 390]]
/** From this height an upright phone opens on the next ride's medal ticket (#3327). */
const TICKET_HEIGHT = 800
/** How many rides are starred at each of those sizes (none, all, none, none): one reopening a size, as each costs seconds on a slow runner. */
const WALL_STARS = [0, 1, 0, 0]
/** How much longer than a new save's an upright phone's wall may be with every ride starred (#3145). */
const WALL_GROWTH = 1.15
/** The same phones on their side: in Safari, and full screen (#3363). */
const SIDE_PHONES = [[750, 342], [844, 390]]
/** The least of a ride's picture clear of its switches and name plate on a phone held sideways: 91% and up with the switches over it, 57 to 64% with them on it. */
const PICTURE_CLEAR = 0.85

/** `GUN_FINISHES` in src/combat/gunFinish.ts: the house gun is open from the start, six more by 30 stars, and the last takes a week's stamps. */
const STAR_FINISHES = 7

/**
 * #3016: level select is rides first on a phone. Runs before the run's own page opens: the two share one software GPU
 * process, and a page that starts beside a drawing one sits in its first GL calls for 10-30 s, the wall unmounted.
 */
async function phoneWallProblems(browser, base) {
  const problems = []
  const ctx = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  await page.goto(`${base}/?e2e=1&quality=low`, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const reopen = async (scores, ending, at) => {
    await page.evaluate(([scores, ending]) => {
      window.__SC_TEST__.setSavedScores(scores)
      window.__SC_TEST__.setEndingSeen(ending)
      window.__SC_TEST__.setPhase('title')
    }, [scores, ending])
    await page.waitForFunction(() => !document.querySelector('.level-select'), null, { timeout: 10000 }).catch(() => {})
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    if (await waitVisible(page, '.level-select-back', 15000)) return true
    problems.push(`phone: level select never came back at ${at}`)
    return false
  }
  // The poster lies over the wall until the canvas has drawn.
  if (!(await page.waitForFunction(() => !document.getElementById('poster'), null, { timeout: 60000 }).then(() => true, () => false))) {
    await ctx.close()
    return ['phone: the poster never left, so level select was not checked']
  }
  await page.getByRole('button', { name: 'Settings' }).tap({ timeout: 30000 }).catch((e) => problems.push(`phone: tap the title's Settings: ${e.message.split('\n')[0]}`))
  if (await waitVisible(page, '.settings-card', 30000)) {
    problems.push(...(await phoneBackProblems(page, 'title')))
    await page.locator('.settings-back').tap({ timeout: 30000 }).catch((e) => problems.push(`phone: tap Back to the title: ${e.message.split('\n')[0]}`))
  } else problems.push("phone: the title's Settings never opened")
  const ids = await page.evaluate(() => window.__SC_TEST__.levels().map((l) => l.id))
  const newLengths = {}
  for (const [i, [width, height]] of WALL_PHONES.entries()) {
    await page.setViewportSize({ width, height })
    const starred = Math.round(ids.length * WALL_STARS[i])
    const scores = Object.fromEntries(ids.slice(0, starred).map((id) => [id, { level: id, score: 128450, maxScore: 0, stars: 3, timestamp: 0 }]))
    const at = `${width}x${height} with ${starred} rides starred`
    // A wall that doesn't mount stops the check: every later wait would only cost more time.
    if (!(await reopen(scores, starred === ids.length, at))) break
    // The wall's own next ride: the card it focuses first (`nextLevelIndex`), the one tab stop among the cards.
    const nextCard = '.level-select .level-card[data-level][tabindex="0"]'
    if (!(await waitVisible(page, nextCard))) {
      problems.push(`phone: no next-ride card on the wall at ${at}`)
      continue
    }
    const seen = await page.evaluate(phoneWallFigures, [nextCard, TICKET_HEIGHT])
    if (seen.off.length) problems.push(`phone: the next ride's ${seen.off.join(', ')} not on the first screen at ${at}`)
    if (seen.booth.length) problems.push(`phone: level select opens on ${seen.booth.join(', ')} at ${at}`)
    if (seen.unreachable.length) problems.push(`phone: missing, under 44 px or out of reach at ${at}: ${seen.unreachable.join(', ')}`)
    if (height > width && !starred && !seen.second) problems.push(`phone: the second ride's name is not on the first screen at ${at}`)
    if (seen.sideways) problems.push(`phone: level select scrolls ${seen.sideways} px sideways at ${at}`)
    await page.locator('.gun-finish-plate').tap({ timeout: 5000 }).catch((e) => problems.push(`phone: tap the gun plate: ${e.message.split('\n')[0]}`))
    const guns = await page.evaluate(() =>
      [...document.querySelectorAll('.gun-finish:not(:disabled)')].map((gun) => {
        const r = gun.getBoundingClientRect()
        return r.width >= 44 && r.height >= 44 && gun.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }),
    )
    const open = starred === ids.length ? STAR_FINISHES : 1 // unstarred: only the plain finish is open
    if (guns.length !== open || guns.includes(false)) problems.push(`phone: gun finishes to tap at ${at} ${JSON.stringify(guns)}, expected ${open}`)
    await page.screenshot({ path: path.join(OUT, `mobile-wall-${width}x${height}.png`), timeout: SHOT_TIMEOUT })
    if (width > height || height >= TICKET_HEIGHT) continue
    // Both widths on this one save, every ticket folded: a resize costs far less than reopening the wall.
    for (const [w, h] of WALL_PHONES.slice(0, 2)) {
      await page.setViewportSize({ width: w, height: h })
      await page.waitForFunction((w) => window.innerWidth === w, w, { timeout: 5000 })
      const length = await page.evaluate(() => document.querySelector('.level-select').scrollHeight)
      if (!starred) newLengths[w] = length
      else if (!(length <= newLengths[w] * WALL_GROWTH)) problems.push(`phone: the wall at ${w}x${h} is ${length} px long with every ride starred, ${newLengths[w]} with a new save (at most ${WALL_GROWTH}x)`)
    }
    if (!starred) continue
    await page.setViewportSize({ width, height })
    await page.locator('.gun-finish-plate').tap({ timeout: 5000 }).catch((e) => problems.push(`phone: fold the gun row: ${e.message.split('\n')[0]}`))
    problems.push(...(await medalPlateProblems(page, ids, at)))
    problems.push(...(await modePictureProblems(page, at)))
    for (const [w, h] of [[width, height], ...SIDE_PHONES]) {
      await page.setViewportSize({ width: w, height: h })
      await page.waitForFunction((w) => window.innerWidth === w, w, { timeout: 5000 })
      problems.push(...(await switchProblems(page, ids, `${w}x${h} with every ride starred`)))
    }
  }
  await ctx.close()
  return problems
}

/** #3145: the prize tickets fold (#3327: in a phone's browser the next ride's too); one tap on a ride's Medals plate, or the arrow keys, opens its own. */
async function medalPlateProblems(page, ids, at) {
  const problems = []
  const plate = (id) => `.level-card[data-level="${id}"] ~ .level-medals-plate`
  const tickets = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.level-slot > .level-feats')]
        .filter((t) => [...t.querySelectorAll('.level-feat-line')].filter((l) => l.textContent.trim() && l.offsetHeight > 0).length === 4)
        .map((t) => t.parentElement.querySelector('.level-card').dataset.level),
    )
  const folded = await tickets()
  if (folded.length) problems.push(`phone: medal tickets open at first at ${at}: ${folded.join(', ')}, expected none`)
  const bad = await page.evaluate((plates) => {
    const wall = document.querySelector('.level-select')
    const opened = wall.scrollTop
    const wrong = plates.filter((sel) => {
      const el = document.querySelector(sel)
      if (!el) return true
      el.scrollIntoView({ block: 'center' })
      const r = el.getBoundingClientRect()
      const x = r.x + r.width / 2
      const y = r.y + r.height / 2
      const hit = [[0, -21], [0, 21], [-21, 0], [21, 0]].every(([dx, dy]) => el.contains(document.elementFromPoint(x + dx, y + dy)))
      const medals = [...el.parentElement.querySelectorAll('.level-medal')].map((m) => m.getBoundingClientRect())
      return !hit || medals.length !== 4 || medals.some((m) => m.right > r.left && m.bottom > r.top)
    })
    wall.scrollTop = opened
    return wrong
  }, ids.map(plate))
  if (bad.length) problems.push(`phone: Medals plates missing, under 44 px or over the medals at ${at}: ${bad.join(', ')}`)
  await page.locator(plate(ids[2])).tap({ timeout: 5000 }).catch((e) => problems.push(`phone: tap a Medals plate: ${e.message.split('\n')[0]}`))
  if (!(await tickets()).includes(ids[2])) problems.push(`phone: a tap on ${ids[2]}'s Medals plate did not open its ticket at ${at}`)
  await page.locator(`.level-card[data-level="${ids[0]}"]`).focus()
  await page.keyboard.press('ArrowDown')
  if (!(await tickets()).includes(ids[1])) problems.push(`phone: ArrowDown to ${ids[1]} did not open its medal ticket at ${at}`)
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'levelSelect') problems.push(`phone: reading the medals left level select at ${at}`)
  return problems
}

/** #3363: the Boss Rush and the Grand Tour each show a picture of their own once scrolled to. */
async function modePictureProblems(page, at) {
  const pictures = ['rush', 'tour'].map((kind) => [`.level-card-${kind} .level-postcard-still`, `/worlds/${kind}.webp`])
  await page.locator('.level-card-rush').scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
  await page.locator('.level-card-tour').scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {})
  const shown = (pictures) => pictures.every(([sel, file]) => {
    const img = document.querySelector(sel)
    return img?.naturalWidth > 0 && img.src.endsWith(file)
  })
  const ok = await page.waitForFunction(shown, pictures, { timeout: 10000 }).then(() => true, () => false)
  return ok ? [] : [`phone: the Boss Rush and Grand Tour tickets do not each show their own picture at ${at}`]
}

/** #3363: every ride's switches take a finger 44 px tall, none over another's; held sideways its picture is mostly in sight and the first row whole. */
async function switchProblems(page, ids, at) {
  const seen = await page.evaluate((ids) => {
    const wall = document.querySelector('.level-select')
    wall.scrollTop = 0
    const cards = ids.map((id) => document.querySelector(`.level-card[data-level="${id}"]`))
    const rects = cards.map((c) => c.getBoundingClientRect())
    const cut = ids.filter((_, i) => rects[i].top < rects[0].top + 40 && rects[i].bottom > window.innerHeight)
    const small = []
    const covered = []
    cards.forEach((card, i) => {
      const switches = ['.level-rule', '.level-night'].map((sel) => card.parentElement.querySelector(`:scope > ${sel}`))
      card.querySelector('.level-postcard').scrollIntoView({ block: 'center' })
      const taps = switches.every((el) => {
        if (!el) return false
        const r = el.getBoundingClientRect()
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
        return [[x, y - 21], [x, y + 21], [r.left - 4, y], [r.right + 4, y]].every((p) => el.contains(document.elementFromPoint(...p)))
      })
      if (!taps) small.push(ids[i])
      const picture = card.querySelector('.level-postcard').getBoundingClientRect()
      const over = [...switches, card.querySelector('.level-plate')].filter(Boolean).map((el) => el.getBoundingClientRect())
      let clear = 0
      let all = 0
      for (let x = picture.left + 1; x < picture.right; x += 3) {
        for (let y = picture.top + 1; y < picture.bottom; y += 3) {
          all++
          if (!over.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)) clear++
        }
      }
      covered.push([ids[i], clear / all])
    })
    return { cut, small, covered, sideways: window.innerWidth > window.innerHeight }
  }, ids)
  const problems = []
  if (seen.small.length) problems.push(`phone: a Rule or day / night switch missing, under 44 px tall or under another target at ${at}: ${seen.small.join(', ')}`)
  if (!seen.sideways) return problems
  const hidden = seen.covered.filter(([, clear]) => clear < PICTURE_CLEAR).map(([id, clear]) => `${id} ${Math.round(clear * 100)}%`)
  if (hidden.length) problems.push(`phone: too little of a ride's picture clear at ${at}: ${hidden.join(', ')}`)
  if (seen.cut.length) problems.push(`phone: the first row of rides runs off the screen at ${at}: ${seen.cut.join(', ')}`)
  return problems
}

/** Runs in the page. */
function phoneWallFigures([nextCard, ticketHeight]) {
  const wall = document.querySelector('.level-select')
  const inSight = (el) => {
    const r = el.getBoundingClientRect()
    return r.height > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth
  }
  const onTop = (el, owner = el) => {
    const r = el.getBoundingClientRect()
    return owner.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
  }
  const board = document.querySelector(nextCard)
  const off = Object.entries({ picture: '.level-postcard', name: '.level-plate', stars: '.fair-stars' })
    .filter(([, sel]) => {
      const part = board.querySelector(sel)
      return !inSight(part) || !onTop(part, board)
    })
    .map(([name]) => name)
  const booth = ['.gun-finish:disabled', '.prize-hook'].filter((sel) => [...wall.querySelectorAll(sel)].some(inSight))
  const ways = ['.level-card-daily', '.level-card-rush', '.level-card-tour', '.gun-finish-plate', '.level-select-pass', '.level-select-book', '.level-select-back']
  if (wall.querySelector('.level-rule')) ways.push('.level-select-ending')
  const opened = wall.scrollTop
  const second = inSight(wall.querySelectorAll('.level-card[data-level] .level-plate')[1])
  // Upright in a phone's browser the medals are folded behind their plates (`medalPlateProblems`).
  const folded = window.innerHeight > window.innerWidth && window.innerHeight < ticketHeight
  if (!folded) ways.push('.level-feats')
  const unreachable = [...ways, '.prize-shelf'].filter((sel) => {
    const el = [...wall.querySelectorAll(sel)].find((e) => e.offsetHeight > 0)
    if (!el || el.offsetWidth < 44 || el.offsetHeight < 44) return true
    el.scrollIntoView({ block: 'center' })
    return !onTop(el)
  })
  wall.scrollTop = opened
  return { off, booth, second, unreachable, sideways: wall.scrollWidth - wall.clientWidth }
}

export async function runMobile(browser, base) {
  const started = Date.now()
  const problems = await phoneWallProblems(browser, base)
  const ctx = await browser.newContext(PHONE)
  const page = await ctx.newPage()
  if (LEVEL_CHUNK_DELAY_MS > 0) await delayLevelChunk(page)
  const errors = []
  collectErrors(page, errors)
  const phase = () => page.evaluate(() => window.__SC_TEST__.phase())
  const waitPhase = (p, timeout) =>
    page.waitForFunction((want) => window.__SC_TEST__.phase() === want, p, { timeout }).catch(() => {})
  // ?seed= pins the run seed for real taps on the level card (the URL override path).
  await page.goto(`${base}/?e2e=1&seed=${SEED}`, { waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })

  // Title -> WORLDS (tap); a tap on PLAY is the prod check's phone run (e2e/prod-check.mjs)
  if (!(await waitVisible(page, '.title-screen .worlds-button'))) problems.push('WORLDS button never appeared')
  if (await page.locator('.crosshair-svg:visible').count()) problems.push('phone: the aiming ring shows on the title')
  await tapCentre(page, '.title-screen .worlds-button').catch((e) => problems.push(`tap WORLDS: ${e.message}`))
  await waitPhase('levelSelect', 15000)
  if ((await phase()) !== 'levelSelect') problems.push('tapping WORLDS did not open level select')
  // #3020: a finger has no cursor, so no aiming ring on the menus.
  if (await page.locator('.crosshair-svg:visible').count()) problems.push('phone: the aiming ring shows on level select')

  // Level select -> level 1 (tap)
  const card = `.level-card[data-level="${MOBILE_LEVEL}"]`
  if (!(await waitVisible(page, card))) problems.push('level card never appeared')
  const pictured = page.waitForFunction((sel) => document.querySelector(sel)?.naturalWidth > 0, `${card} .level-postcard-still`, { timeout: 10000 })
  await pictured.catch(() => problems.push(`phone: ${MOBILE_LEVEL}'s card never showed its world's picture`))
  await page.screenshot({ path: path.join(OUT, 'mobile-level-select.png'), timeout: SHOT_TIMEOUT })
  const selectLayout = await page.evaluate(() => {
    const root = document.querySelector('.level-select')
    const cards = [...document.querySelectorAll('.level-card')]
    const tooNarrow = cards.filter((c) => {
      const r = c.getBoundingClientRect()
      return r.left < 0 || r.right > window.innerWidth || r.height < 44
    })
    const open = cards.filter((c) => c.dataset.level && !c.dataset.locked)
    const noFeats = open.filter((c) => !c.parentElement.querySelector('.level-medals-plate, .level-feats'))
    return { hScroll: root ? root.scrollWidth > root.clientWidth : true, bad: tooNarrow.map((c) => c.dataset.level), noFeats: noFeats.map((c) => c.dataset.level) }
  })
  if (selectLayout.hScroll) problems.push('phone level select scrolls sideways')
  // #978: a phone can't hover or focus a card without launching it, so every open board has its medals' ticket or the plate that opens it (#3145).
  if (selectLayout.noFeats.length) problems.push(`phone level cards without their medals: ${selectLayout.noFeats.join(',')}`)
  if (selectLayout.bad.length) problems.push(`phone level cards off screen or under 44 px: ${selectLayout.bad.join(',')}`)
  // Level time is held from before the run starts, as in the desktop level steps (#305): on a slow runner the 60 s run ended before
  // the Pause tap (#464), or while the music and the HUD were waited for (#3132).
  await holdLevel(page)
  await page.locator(card).tap({ timeout: 30000 }).catch((e) => problems.push(`tap level: ${e.message}`))
  await waitPhase('playing', 15000)
  if ((await phase()) !== 'playing') problems.push('tapping the level card did not start the level')
  const music = await musicCrossfade(page)
  problems.push(...music.problems)
  const runSeed = await page.evaluate(() => window.__SC_TEST__.stats().runSeed)
  if (runSeed !== SEED) problems.push(`?seed=${SEED} did not set the run seed (got ${runSeed})`)
  if (!(await levelReady(page))) problems.push(NOT_LOADED(MOBILE_LEVEL))

  if (!(await pollUntil(page, () => waitVisible(page, '.hud-pause-button', 500), { ms: 40000 }))) problems.push('HUD never appeared')
  await playToFirstEnemy(page)

  const portraitAspect = await aspectProblems(page, 'portrait 390x844')
  problems.push(...portraitAspect.problems)

  // Taps, each offset 15-30 px from the nearest enemy the rider can shoot (touch aim assist).
  const portraitTaps = await offsetTapKills(page, 'portrait')
  problems.push(...portraitTaps.problems)
  const { taps = 0, tapShots = 0, tapKills = 0 } = portraitTaps.result ?? {}
  const crosshairScale = await page.evaluate(() => {
    const el = document.querySelector('.crosshair-svg')
    return el ? new DOMMatrixReadOnly(getComputedStyle(el).transform).a : 0
  })
  if (Math.abs(crosshairScale - 1.25) > 0.01) problems.push(`crosshair not in touch mode (scale ${crosshairScale})`)

  // If the taps got no kill (already reported), killNearest(3) still sets up the
  // screenshot / HUD checks below (3 so the combo counter shows in its phone position).
  let fallbackKills = 0
  if (tapKills === 0) {
    const killEventsBefore = await page.evaluate(() => window.__SC_TEST__.combat.kills)
    fallbackKills = await page.evaluate(() => window.__SC_TEST__.killNearest(3))
    // enemy:killed (explosion, HUD enemy count) follows the ~80 ms kill pop, and
    // the pop freezes once game time is frozen below — let it finish first.
    const popDeadline = Date.now() + 20000
    let killEvents = killEventsBefore
    do {
      await waitFrames(page, 1, { maxMs: 5000, pollMs: 30 })
      killEvents = await page.evaluate(() => window.__SC_TEST__.combat.kills)
    } while (Date.now() < popDeadline && killEvents - killEventsBefore < fallbackKills)
    if (fallbackKills > 0 && killEvents === killEventsBefore) problems.push('killNearest hits did not produce an enemy:killed event')
  }
  // The level timer runs on wall-clock time, so on a slow runner the level can
  // time out (HUD unmounts) before the layout + pause checks. Freeze game time
  // now that the touch-input checks are done; pause still works while frozen.
  if ((await phase()) !== 'playing') problems.push(`level left 'playing' (${await phase()}) before the HUD layout checks`)
  // One more real tap with feedback held, so the screenshot shows the weapon's
  // muzzle flash + tracer (#65); then freeze game time with them on screen.
  {
    const vp = page.viewportSize()
    const [pt] = await page.evaluate(() => {
      window.__SC_TEST__.holdFeedback = true
      return window.__SC_TEST__.enemyScreenPoints(1)
    })
    const x = Math.min(Math.max(pt?.x ?? vp.width / 2, 8), vp.width - 8)
    const y = Math.min(Math.max(pt?.y ?? vp.height / 2, 8), vp.height - 80)
    await page.touchscreen.tap(x, y)
    await waitFrames(page, 1, { minMs: 80, maxMs: 4000, pollMs: 40 })
  }
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}.png`), timeout: SHOT_TIMEOUT })
  // PLAY was a real tap, so audio is unlocked here: the SFX kit exists now (it was
  // used by the taps) and its node count must not grow with more shots / kills.
  // Frozen time counts as slow-mo, so the music low-pass must be ducked.
  const audioPortrait = await page.evaluate(() => window.__SC_TEST__.audio())
  if (audioPortrait.ready) {
    if (audioPortrait.sfxNodes === 0) problems.push('audio unlocked but no SFX nodes after shooting')
    if (!audioPortrait.musicDucked) problems.push('music not ducked with game time frozen (slow-mo low-pass)')
  }
  const burstPortrait = await audioBurstProblems(page, 'portrait')
  problems.push(...burstPortrait.problems)
  const weaponPortrait = await weaponProblems(page, 'portrait 390x844')
  problems.push(...weaponPortrait.problems)
  const end = await getStats(page)
  if (end.kills === 0 && end.score <= 0) problems.push('no kill reached')

  const portrait = await hudLayoutProblems(page, 'portrait 390x844')
  problems.push(...portrait.problems)
  problems.push(...(await longChainProblems(page)))
  problems.push(...(await showstopperHudProblems(page, 'phone', [[390, 844], [360, 740], [844, 390], [667, 375], [640, 360], [568, 320]])).problems)
  problems.push(...(await hudCallProblems(page, 'phone', [[390, 844], [360, 640, true]])).problems)
  problems.push(...(await weaponAimSweepProblems(page, 'portrait 390x844')))

  await page.setViewportSize({ width: 844, height: 390 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const landscapeAspect = await aspectProblems(page, 'landscape 844x390 (rotated)')
  problems.push(...landscapeAspect.problems)
  const landscape = await hudLayoutProblems(page, 'landscape 844x390')
  problems.push(...landscape.problems)
  const landscapeTaps = (await phase()) === 'playing'
    ? await offsetTapKills(page, 'landscape')
    : { result: null, problems: [`landscape: level left 'playing' (${await phase()}) before the taps`] }
  problems.push(...landscapeTaps.problems)
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
  await waitFrames(page, 1, { maxMs: 5000, pollMs: 40 })
  await page.screenshot({ path: path.join(OUT, `mobile-${MOBILE_LEVEL}-landscape.png`), timeout: SHOT_TIMEOUT })
  const audioLandscape = await page.evaluate(() => window.__SC_TEST__.audio())
  if (audioPortrait.ready && audioLandscape.sfxNodes !== audioPortrait.sfxNodes)
    problems.push(`SFX nodes grew while playing: ${audioPortrait.sfxNodes} -> ${audioLandscape.sfxNodes} (audio nodes created per shot/kill)`)
  const burstLandscape = await audioBurstProblems(page, 'landscape (rotated)')
  problems.push(...burstLandscape.problems)
  const weaponLandscape = await weaponProblems(page, 'landscape 844x390')
  problems.push(...weaponLandscape.problems)
  const bullets = await page.evaluate(() => window.__SC_TEST__.bullets())
  if (bullets.maxScreenFrac > BULLET_SCREEN_CAP)
    problems.push(`a bullet covered ${(bullets.maxScreenFrac * 100).toFixed(1)}% of the canvas height (cap ${BULLET_SCREEN_CAP * 100}%)`)
  await page.evaluate(() => { window.__SC_TEST__.holdFeedback = false })

  // Back to normal speed: the music low-pass must open again.
  // LevelAudio sets the duck every frame: decided on two rendered frames, not on wall time (#248).
  // A FRENZY or last-kill slow-mo the taps set off still ducks the music, as it should: wait its envelope out
  // (1.5 s of play) so the check sees the game's own timeScale back at 1 (#969).
  await page.evaluate(() => { window.__SC_TEST__.rideRate = null; window.__SC_TEST__.setTimeScale(1) })
  const unducked = await waitFrames(page, 2, { pollMs: 40 })
  const slowMoDeadline = Date.now() + 8000
  while (Date.now() < slowMoDeadline && (await getStats(page)).timeScale < 1) await waitFrames(page, 1, { maxMs: 2000, pollMs: 40 })
  await waitFrames(page, 2, { maxMs: 4000, pollMs: 40 }) // LevelAudio's next frame applies the duck
  const gameTimeScale = (await getStats(page)).timeScale
  if (unducked.frames < 2) problems.push(`only ${unducked.frames} frame(s) in ${unducked.ms} ms after timeScale 1: the music duck went unchecked`)
  else if (gameTimeScale < 1) problems.push(`game timeScale still ${gameTimeScale} 8 s after setTimeScale(1): a slow-mo envelope never ended`)
  else if (audioPortrait.ready && (await page.evaluate(() => window.__SC_TEST__.audio().musicDucked)))
    problems.push('music still ducked at timeScale 1')

  // The on-ride photo's moment, for the phone's results below (#973).
  const photo = await ridePhotoProblems(page, MOBILE_LEVEL)
  problems.push(...photo.problems.map((p) => `phone: ${p}`))

  // Pause is a button (touch has no Escape key).
  if ((await phase()) !== 'playing') problems.push(`level left 'playing' (${await phase()}) before the pause tap`)
  await page.locator('.hud-pause-button').tap({ timeout: 30000 }).catch((e) => problems.push(`tap pause: ${e.message}`))
  await waitPhase('paused', 15000)
  if ((await phase()) !== 'paused') problems.push('tapping Pause did not pause')
  const menus = has('mobileMenus')
  let pauseCards = null
  // Phone frames take seconds under software GL: the HUD fades out before the menu fades in.
  if (menus) {
    if (await waitVisible(page, '.pause-card', 60000)) {
      const landscapeCard = await pauseCardLayout(page)
      problems.push(...landscapeCard.problems.map((p) => `phone landscape 844x390: ${p}`))
      await page.screenshot({ path: path.join(OUT, 'mobile-pause-landscape.png'), timeout: SHOT_TIMEOUT })
      pauseCards = { landscape: landscapeCard.rect }
      problems.push(...(await widestPauseCard(page)))
    } else problems.push('phone: the pause card never showed')
  }

  // Rotate back to portrait: the camera must follow again.
  await page.setViewportSize({ width: 390, height: 844 })
  await waitFrames(page, 2, { minMs: 500, maxMs: 8000 })
  const backAspect = await aspectProblems(page, 'portrait 390x844 (rotated back)')
  problems.push(...backAspect.problems)
  if (pauseCards) {
    const portraitCard = await pauseCardLayout(page)
    problems.push(...portraitCard.problems.map((p) => `phone portrait 390x844: ${p}`))
    await page.screenshot({ path: path.join(OUT, 'mobile-pause.png'), timeout: SHOT_TIMEOUT })
    pauseCards.portrait = portraitCard.rect

    // Settings from the pause menu (#35): fits 390 px, Back returns to the menu (mobile-settings.png).
    await page.getByRole('button', { name: 'Settings' }).tap({ timeout: 30000 }).catch((e) => problems.push(`tap Settings: ${e.message}`))
    if (await waitVisible(page, '.settings-card', 60000)) {
      const settings = await settingsLayout(page, 'phone portrait 390x844')
      problems.push(...settings.problems)
      await page.screenshot({ path: path.join(OUT, 'mobile-settings.png'), timeout: SHOT_TIMEOUT })
      pauseCards.settings = settings.rect
      problems.push(...(await backInSightProblems(page)).map((p) => `touch: ${p}`))
      problems.push(...(await phoneBackProblems(page, 'pause')))
      const aimNote = await page.locator('#settings-aim-label .settings-note').textContent()
      if (!/tap/.test(aimNote)) problems.push(`touch: aim assist tells a finger "${aimNote}"`)
      await page.locator('.settings-back').tap({ timeout: 30000 }).catch((e) => problems.push(`tap settings Back: ${e.message}`))
      if (!(await waitVisible(page, '.pause-card', 60000))) problems.push('phone: Back from settings did not return to the pause menu')
    } else problems.push('phone: Settings in the pause menu never opened')
  }

  const bossHud = menus && (await phase()) === 'paused' ? await mobileBossHud(page) : { problems: [], rects: null }
  problems.push(...bossHud.problems)

  const resultsLayout = menus ? await mobileResults(page) : { problems: [], buttons: null, entry: null }
  problems.push(...resultsLayout.problems)
  const print = photo.result?.taken ? await mobileResultsPhoto(page, { ended: menus }) : { problems: [], print: null }
  problems.push(...print.problems)
  const switches = menus ? await musicSwitches(page) : { problems: [], switches: null }
  problems.push(...switches.problems)

  const hookErrors = await page.evaluate(() => window.__SC_TEST__.errors)
  const allErrors = [...errors, ...hookErrors]
  if (allErrors.length) problems.push(`${allErrors.length} error(s)`)
  await ctx.close()
  return {
    id: `mobile-${MOBILE_LEVEL}`,
    ok: problems.length === 0,
    problems,
    seconds: (Date.now() - started) / 1000,
    mobile: {
      taps, tapShots, tapKills, fallbackKills, crosshairScale,
      portraitTaps: portraitTaps.result, landscapeTaps: landscapeTaps.result,
      audio: { portrait: audioPortrait, landscape: audioLandscape, music: music.result, switches: switches.switches },
      audioBurst: { portrait: burstPortrait.burst, landscape: burstLandscape.burst },
      views: { portrait: portraitAspect.view, landscape: landscapeAspect.view, portraitAgain: backAspect.view },
      bulletMaxScreenFrac: bullets.maxScreenFrac,
      pauseCards,
      resultsButtons: resultsLayout.buttons,
      resultsEntry: resultsLayout.entry,
      ridePhoto: photo.result && { ...photo.result, print: print.print },
    },
    kills: end.kills,
    score: end.score,
    hud: { portrait: portrait.rects, landscape: landscape.rects, boss: bossHud.rects },
    weapon: { portrait: weaponPortrait.box, landscape: weaponLandscape.box },
    errors: allErrors,
  }
}
