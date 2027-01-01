/** Menus: level select, the prize wall, settings and controls. */
import path from 'node:path'
import { shiftPageDate, waitDrawsSettled, waitFrames, waitVisible } from '../pageChecks.mjs'
import { OUT, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { NOT_LOADED, levelReady, startLevelReady } from './level.mjs'
import { SPEED_SCAN } from './ride.mjs'

/** Every click, key and resize waits for the scene behind the menu, slow in a software renderer, so it runs undrawn while a step reads the layout (#3182). */
const holdDraws = (page, hold) => page.evaluate((h) => { window.__SC_TEST__.holdDraws = h }, hold)

/** A screenshot (of `target`, or the whole page) with the scene drawn at the page's size, then held again. */
async function drawnShot(page, file, target = page) {
  await holdDraws(page, false)
  await waitFrames(page, 2, { maxMs: 10000, pollMs: 50 })
  await target.screenshot({ path: path.join(OUT, file), timeout: SHOT_TIMEOUT })
  await holdDraws(page, true)
}

/** #2560: at 4 stars, up from the board of `level` to the plate, the tin finish picked by keys (a gamepad sends the same), saved, and back down. */
async function gunFinishProblems(page, level) {
  const problems = []
  const onPlate = () => page.evaluate(() => document.activeElement?.matches('.gun-finish-plate') ?? false)
  for (let i = 0; i < 4 && !(await onPlate()); i++) await page.keyboard.press('ArrowUp')
  if (!(await onPlate())) return ['gun finishes: ArrowUp from the boards never reached the plate']
  for (const key of ['Enter', 'ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key)
  const seen = await page.evaluate(() => ({
    picked: document.querySelector('.gun-finish[aria-checked="true"]')?.dataset.finish,
    saved: JSON.parse(localStorage.getItem('shootercoaster-settings') ?? '{}').state?.gunFinish,
    locked: [...document.querySelectorAll('.gun-finish:disabled')].map((b) => b.textContent.trim()).join(),
  }))
  if (seen.picked !== 'tin' || seen.saved !== 'tin' || seen.locked !== '8,14,20,25,30,five stamps in a week') problems.push(`gun finishes at 4 stars: ${JSON.stringify(seen)}`)
  await drawnShot(page, 'levelSelect-finishes.png')
  // A best week of five opens the Stamp ink, which sits after the still-locked gold: the arrows must step over the disabled ones to it.
  await page.evaluate(() => window.__SC_TEST__.setStampCard({ days: [], best: 5 }))
  for (let i = 0; i < 6 && (await page.evaluate(() => document.activeElement?.dataset?.finish)) !== 'ink'; i++) await page.keyboard.press('ArrowRight')
  const reached = await page.evaluate(() => document.activeElement?.dataset?.finish)
  if (reached !== 'ink') problems.push(`gun finishes: ArrowRight with five stamps stalled on ${reached}, never reached ink`)
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowDown')
  const back = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), focus: document.activeElement?.dataset?.level }))
  if (back.phase !== 'levelSelect' || back.focus !== level) problems.push(`gun finishes: Escape then ArrowDown led to ${JSON.stringify(back)}, expected the board of ${level}`)
  return problems
}

/** Level select with saved progress (3★, 1★): cards, locks, star total, 1280x720 fit, keyboard-only start. */
export async function levelSelectCheck(page, levels) {
  const problems = []
  const scores = {}
  const earned = [3, 1]
  levels.slice(0, 2).forEach((l, i) => {
    scores[l.id] = { level: l.id, score: 1000 * (2 - i), maxScore: 0, stars: earned[i], timestamp: 0 }
  })
  const expectStars = earned.slice(0, levels.length).reduce((a, b) => a + b, 0)
  const expectOpen = Math.min(levels.length, 3)
  const champions = ['ACE', 'BOB']
  const boards = Object.fromEntries(
    Object.values(scores).map((e, i) => [e.level, [{ initials: champions[i], score: e.score, stars: e.stars, date: 1 }]]),
  )
  // Reloaded so the cards come back from localStorage.
  // #879: the first level has won two of its four medals (#1304: the fourth its Hidden Gold); #2225: the second its Hidden Gold.
  const firstMedals = 2
  const goldLevel = levels[1]?.id ?? null
  await page.evaluate(([s, b, lid, n, gid]) => {
    window.__SC_TEST__.setSavedScores(s)
    window.__SC_TEST__.setLeaderboards(b)
    window.__SC_TEST__.setSavedMedals({ [lid]: window.__SC_TEST__.levelMedalIds(lid).slice(0, n), ...(gid ? { [gid]: ['hiddenGold'] } : {}) })
  }, [scores, boards, levels[0].id, firstMedals, goldLevel])
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  if (!(await waitVisible(page, '.level-select-back'))) problems.push('level select never appeared')
  await page.waitForTimeout(800) // fade-in
  await waitFrames(page, 2, { maxMs: 10000 })
  // #2249: each open card shows its world's own frame; a boarded one keeps the drawn postcard. (The Daily Run's ticket hides its picture at this size.)
  await page
    .waitForFunction(() => [...document.querySelectorAll('.level-card[data-level] .level-postcard-still')].every((i) => i.complete), null, { timeout: 10000 })
    .catch(() => {})
  const wrongStills = await page.evaluate(() =>
    [...document.querySelectorAll('.level-card[data-level]')].flatMap((c) => {
      const open = c.dataset.locked !== 'true'
      const shown = (c.querySelector('.level-postcard-still')?.naturalWidth ?? 0) > 0
      return open === shown ? [] : [`${c.dataset.level} (${open ? 'open' : 'boarded'}) shows ${shown ? 'one' : 'none'}`]
    }),
  )
  if (wrongStills.length) problems.push(`world pictures: ${wrongStills.join(', ')}`)
  await page.screenshot({ path: path.join(OUT, 'levelSelect.png'), timeout: SHOT_TIMEOUT })
  await holdDraws(page, true)

  const layout = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.level-card')]
    const root = document.querySelector('.level-select')
    const off = cards.filter((c) => {
      const r = c.getBoundingClientRect()
      return r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight
    })
    return {
      cards: cards.length,
      locked: cards.filter((c) => c.dataset.locked === 'true').length,
      total: document.querySelector('.level-select-total')?.dataset.stars ?? null,
      totalText: document.querySelector('.level-select-total')?.textContent ?? '',
      offscreen: off.map((c) => c.dataset.level ?? (c.classList.contains('level-card-daily') ? 'daily' : c.dataset.rush ? 'bossRush' : c.dataset.tour ? 'grandTour' : '?')),
      initials: cards.filter((c) => c.dataset.level).map((c) => c.querySelector('.level-card-initials')?.textContent ?? null),
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      focused: document.activeElement?.dataset?.level ?? null,
      shelf: (() => {
        const shelf = document.querySelector('.prize-shelf')
        const prizes = [...document.querySelectorAll('.prize-hook[data-prize]')].filter((h) => h.getBoundingClientRect().height > 0)
        return {
          won: Number(shelf?.dataset.won ?? -1),
          gold: Number(shelf?.dataset.gold ?? -1),
          hooks: document.querySelectorAll('.prize-hook').length,
          shown: prizes.map((h) => h.dataset.prize),
          line: shelf?.querySelector('.prize-shelf-line')?.textContent ?? '',
        }
      })(),
      medals: cards
        .filter((c) => c.dataset.level)
        .map((c) => [c.querySelectorAll('.level-medal').length, c.querySelectorAll('.level-medal[data-earned="true"]').length]),
    }
  })
  // One card per level plus the Daily Run (#184), Boss Rush (#1011) and Grand Tour (#1299) tickets.
  if (layout.cards !== levels.length + 3) problems.push(`${layout.cards} cards for ${levels.length} levels + Daily + Boss Rush + Grand Tour`)
  if (layout.locked !== levels.length - expectOpen) problems.push(`${layout.locked} locked cards, expected ${levels.length - expectOpen}`)
  if (Number(layout.total) !== expectStars || !layout.totalText.includes(`${expectStars} / ${levels.length * 3}`)) {
    problems.push(`star total "${layout.totalText.trim()}", expected ${expectStars} / ${levels.length * 3}`)
  }
  if (layout.offscreen.length) problems.push(`cards off a 1280x720 screen: ${layout.offscreen.join(',')}`)
  const expectInitials = levels.map((_, i) => champions[i] ?? null)
  if (JSON.stringify(layout.initials) !== JSON.stringify(expectInitials))
    problems.push(`card initials ${JSON.stringify(layout.initials)} after a reload, expected ${JSON.stringify(expectInitials)}`)
  if (layout.hScroll) problems.push('level select scrolls sideways')
  const expectMedals = levels.map((_, i) => (i >= expectOpen ? [0, 0] : [4, i === 0 ? firstMedals : i === 1 ? 1 : 0]))
  // #2225: the prize shelf hangs one prize per star and Hidden Gold in the save, on one hook of four per world.
  const expectGold = goldLevel ? 1 : 0
  const { shelf } = layout
  if (shelf.won !== expectStars + expectGold || shelf.gold !== expectGold || shelf.hooks !== levels.length * 4 || shelf.shown.length !== shelf.won)
    problems.push(`prize shelf ${JSON.stringify(shelf)}, expected ${expectStars} star prizes and ${expectGold} Hidden Gold on ${levels.length * 4} hooks`)
  else if (expectGold && !shelf.shown.includes('duck')) problems.push(`no Hidden Gold duck on the prize shelf: ${shelf.shown.join(',')}`)
  if (JSON.stringify(layout.medals) !== JSON.stringify(expectMedals))
    problems.push(`card medals [shown, won] ${JSON.stringify(layout.medals)} after a reload, expected ${JSON.stringify(expectMedals)}`)

  const focused = () => page.evaluate(() => document.activeElement?.dataset?.level ?? null)
  const target = levels[Math.min(2, levels.length - 1)].id
  problems.push(...featsProblems(await page.evaluate(shownFeats), target, 'at open'))
  if (layout.focused !== target) problems.push(`initial focus on ${layout.focused}, expected ${target}`)
  if (expectStars === 4) problems.push(...(await gunFinishProblems(page, target)))

  // #1057: the bullseye stands in for the hidden pointer, so it draws over the screen.
  const pointer = await page.evaluate(() => {
    const z = (sel) => Number(getComputedStyle(document.querySelector(sel) ?? document.body).zIndex) || 0
    return { crosshair: z('.crosshair-svg'), screen: z('.level-select') }
  })
  if (!(pointer.crosshair > pointer.screen)) problems.push(`the crosshair (z ${pointer.crosshair}) draws under level select (z ${pointer.screen})`)

  // #1057: the 3-star first level's sun/moon switch, on its board's corner, turns that board to night.
  const nightId = levels[0].id
  await page.locator(`[data-night="${nightId}"]`).click({ timeout: 10000 }).catch((e) => problems.push(`Night Ride switch: ${e.message}`))
  const night = await page.evaluate((id) => {
    const sw = document.querySelector(`[data-night="${id}"]`)
    const card = document.querySelector(`.level-card[data-level="${id}"]`)
    const s = sw?.getBoundingClientRect()
    const c = card?.getBoundingClientRect()
    return {
      checked: sw?.getAttribute('aria-checked') ?? null,
      cardNight: !!card?.classList.contains('is-night'),
      postcardNight: !!card?.querySelector('.level-postcard.is-night'),
      onCorner: !!s && !!c && s.left >= c.left - 8 && s.right <= c.right + 8 && s.top >= c.top - 8 && s.top <= c.top + 24 && s.right >= c.right - 24,
      switches: document.querySelectorAll('[data-night]').length,
    }
  }, nightId)
  await drawnShot(page, 'levelSelect-night.png')
  if (night.switches !== 1) problems.push(`${night.switches} Night Ride switches, expected 1 (only ${nightId} has its three stars)`)
  if (night.checked !== 'true' || !night.cardNight || !night.postcardNight || !night.onCorner)
    problems.push(`Night Ride switch on ${nightId} ${JSON.stringify(night)}, expected it checked, on the board's top corner, the board and its postcard at night`)
  const wall = await wallCheck(page, levels)
  problems.push(...wall.problems)
  problems.push(...(await soundButtonProblems(page, levels)))
  await page.locator(`.level-card[data-level="${target}"]`).focus()
  let keyboard = null
  if (levels.length >= 4) {
    await page.keyboard.press('ArrowLeft')
    const left = await focused()
    problems.push(...featsProblems(await page.evaluate(shownFeats), levels[1].id, 'after ArrowLeft'))
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    const locked = await focused()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(700)
    const phaseAfterLocked = await page.evaluate(() => window.__SC_TEST__.phase())
    await page.keyboard.press('ArrowLeft')
    await holdDraws(page, false)
    await page.evaluate(() => {
      window.__sawLaunch = false
      const root = document.querySelector('.level-select')
      new MutationObserver(() => {
        if (root?.classList.contains('is-launching')) window.__sawLaunch = true
      }).observe(root, { attributes: true, attributeFilter: ['class'] })
    })
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 15000 }).catch(() => {})
    const after = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), level: window.__SC_TEST__.stats().currentLevel, sawLaunch: window.__sawLaunch }))
    keyboard = { left, locked, phaseAfterLocked, ...after }
    if (left !== levels[1].id) problems.push(`ArrowLeft focused ${left}, expected ${levels[1].id}`)
    if (locked !== levels[3].id) problems.push(`ArrowRight x2 focused ${locked}, expected ${levels[3].id}`)
    if (phaseAfterLocked !== 'levelSelect') problems.push(`Enter on a locked card left level select (${phaseAfterLocked})`)
    if (!after.sawLaunch) problems.push('no launch transition before the run started')
    if (after.phase !== 'playing' || after.level !== target) problems.push(`Enter started ${after.level} (${after.phase}), expected ${target}`)
  }
  return { id: 'levelSelect', ok: problems.length === 0, problems, levelSelect: { ...layout, keyboard, wall: wall.figures } }
}

/** The worlds the board wall is built to hold on one 1280x720 screen (#1191). */
const WALL_WORLDS = 10

/** A day whose Daily ticket prints the longest line of any (#2800; `levelSelectModel.test.ts` pins it), so the wall is held to it on every date. */
const LONGEST_DAILY = '2027-01-07'

/** #1191: reopened on `LONGEST_DAILY` with stand-in worlds up to `WALL_WORLDS`, every card fits 1280x720, none overlaps and ArrowRight reaches each one. */
async function wallCheck(page, levels) {
  const problems = []
  const extra = Math.max(0, WALL_WORLDS - levels.length)
  const reopen = async (n) => {
    await page.evaluate((n) => {
      window.__SC_TEST__.setExtraWorlds(n)
      window.__SC_TEST__.setPhase('title')
    }, n)
    await page.waitForFunction(() => !document.querySelector('.level-select'), null, { timeout: 10000 }).catch(() => {})
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    await waitVisible(page, '.level-select-back')
    await page.waitForTimeout(800) // fade-in
  }
  const shift = await page.evaluate((day) => {
    window.__realDate = Date
    return Date.parse(`${day}T12:00:00Z`) - Date.now()
  }, LONGEST_DAILY)
  await page.evaluate(shiftPageDate, shift)
  await reopen(extra)
  const figures = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.level-card')]
    const rects = cards.map((c) => c.getBoundingClientRect())
    const name = (i) => cards[i].dataset.level ?? (cards[i].classList.contains('level-card-daily') ? 'daily' : cards[i].dataset.tour ? 'grandTour' : 'bossRush')
    const overlaps = []
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b, k) => {
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps.push(`${name(i)}/${name(i + 1 + k)}`)
      }),
    )
    const off = rects.flatMap((r, i) => (r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight ? [name(i)] : []))
    return { cards: cards.length, overlaps, off, day: document.querySelector('.level-card-daily')?.dataset.daily }
  })
  await drawnShot(page, 'levelSelect-wall.png')
  if (figures.day !== LONGEST_DAILY) problems.push(`wall: the Daily ticket is for ${figures.day}, expected ${LONGEST_DAILY}`)
  const expectCards = levels.length + extra + 3
  if (figures.cards !== expectCards) problems.push(`wall: ${figures.cards} cards for ${levels.length + extra} worlds + Daily + Boss Rush + Grand Tour`)
  if (figures.off.length) problems.push(`wall: cards off a 1280x720 screen at ${WALL_WORLDS} worlds: ${figures.off.join(',')}`)
  if (figures.overlaps.length) problems.push(`wall: cards overlap at ${WALL_WORLDS} worlds: ${figures.overlaps.join(' ')}`)
  await page.locator('.level-card').first().focus()
  const reached = new Set()
  for (let i = 0; i < expectCards; i++) {
    reached.add(await page.evaluate(() => document.activeElement?.dataset?.level ?? document.activeElement?.className ?? null))
    await page.keyboard.press('ArrowRight')
  }
  figures.reached = reached.size
  if (reached.size !== expectCards) problems.push(`wall: ArrowRight from the first card reached ${reached.size} of ${expectCards} cards`)
  if (extra) await reopen(0)
  problems.push(...(await starredWallProblems(page, levels)))
  await page.evaluate(() => {
    globalThis.Date = window.__realDate
  })
  await reopen(0)
  return { problems, figures }
}

/** A 1280x720 window, 1366x768 and 1280x720 laptops' pages inside their browsers (#3092), iPads on their side and upright (#3076), and big monitors (#3101). */
const STARRED_SIZES = [
  { width: 1280, height: 720 },
  { width: 1366, height: 650 },
  { width: 1366, height: 625 },
  { width: 1280, height: 585 },
  { width: 1180, height: 820 },
  { width: 1133, height: 744 },
  { width: 820, height: 1180 },
  { width: 2560, height: 1440 },
  { width: 2560, height: 1080 },
]

/** Too short for two rows of boards, so the keys have to scroll to the lower one. */
const SHORT_WINDOW = { width: 1366, height: 530 }

const MIN_TEXT_PX = 12
/** #3101: at 2560x1440 the wall spans this much of the width, in type no smaller than this. */
const BIG_WALL = { width: 2560, share: 0.65, textPx: 16 }

/** #2940: a board grows once it is starred, so the wall is measured with none, half and all of them won; leaves the save as it found it. */
async function starredWallProblems(page, levels) {
  const problems = []
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shootercoaster-scores')).state)
  const show = (scores, boards, medals) =>
    page.evaluate(([s, b, m]) => {
      window.__SC_TEST__.setSavedScores(s)
      window.__SC_TEST__.setLeaderboards(b)
      window.__SC_TEST__.setSavedMedals(m)
    }, [scores, boards, medals])
  const ids = levels.map((l) => l.id)
  const medalIds = await page.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, window.__SC_TEST__.levelMedalIds(id).slice(0, 2)])), ids)
  for (const starred of new Set([0, Math.ceil(ids.length / 2), ids.length])) {
    const won = ids.slice(0, starred)
    const each = (value) => Object.fromEntries(won.map((id) => [id, value(id)]))
    await show(
      each((id) => ({ level: id, score: 128450, maxScore: 0, stars: 3, timestamp: 0 })),
      each(() => [{ initials: 'WWW', score: 128450, stars: 3, date: 1 }]),
      each((id) => medalIds[id]),
    )
    for (const { width, height } of STARRED_SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      const big = width === BIG_WALL.width && height === 1440
      const minPx = big ? BIG_WALL.textPx : MIN_TEXT_PX
      const seen = await page.evaluate(starredWallFigures, minPx)
      const at = `${width}x${height} with ${starred} rides starred`
      if (seen.boardsOff.length) problems.push(`boards cut off at ${at}: ${seen.boardsOff.join(', ')}`)
      if (seen.spilt.length) problems.push(`boards wider than their place at ${at}: ${seen.spilt.join(', ')}`)
      if (seen.platesOff.length) problems.push(`out of sight at ${at}: ${seen.platesOff.join(', ')}`)
      if (seen.small.length) problems.push(`text under ${minPx} px at ${at}: ${seen.small.join(', ')}`)
      if (big && seen.span < BIG_WALL.share) problems.push(`the wall spans ${(seen.span * 100).toFixed(0)}% of the width at ${at}`)
      if (starred === ids.length) await drawnShot(page, `levelSelect-starred-${width}x${height}.png`)
    }
  }
  // An upright tablet's prize ticket, the narrowest, prints every ride's medals whole (#3092).
  for (const [width, height] of [[820, 1180], [744, 1133]]) {
    await page.setViewportSize({ width, height })
    for (const id of ids) {
      await page.locator(`.level-card[data-level="${id}"]`).focus()
      await page.waitForSelector(`.level-prizes[data-level="${id}"]`, { timeout: 5000 })
      const cut = await page.evaluate(() => [...document.querySelectorAll('.level-prizes .level-feat-line')].filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent))
      if (cut.length) problems.push(`medal text cut at ${width}x${height} on ${id}: ${cut.join(', ')}`)
    }
  }
  await page.setViewportSize(SHORT_WINDOW)
  // A mouse resting on the next column's upper board has that column's lower one under it once the wall scrolls.
  const beside = await page.locator('.level-card').nth(1).boundingBox()
  await page.mouse.move(beside.x + beside.width / 2, beside.y + beside.height - 10)
  await page.locator('.level-card').first().focus()
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(100)
  const picked = await page.evaluate(() => {
    const r = document.activeElement.getBoundingClientRect()
    return { level: document.activeElement.dataset.level, scrolled: document.querySelector('.level-select').scrollTop, whole: r.top >= 0 && r.bottom <= window.innerHeight }
  })
  const below = ids[Math.ceil(ids.length / 2)]
  if (picked.level !== below || !picked.scrolled || !picked.whole)
    problems.push(`ArrowDown at ${SHORT_WINDOW.width}x${SHORT_WINDOW.height} picked ${JSON.stringify(picked)}, expected ${below} scrolled whole into view`)
  await show(saved.savedScores, saved.leaderboards, saved.savedMedals)
  await page.setViewportSize({ width: 1280, height: 720 })
  return problems
}

/** Runs in the page, with the wall scrolled to its top. */
function starredWallFigures(minPx) {
  const wall = document.querySelector('.level-select')
  wall.scrollTop = 0
  const off = (selector, name) =>
    [...wall.querySelectorAll(selector)].flatMap((el) => {
      const r = el.getBoundingClientRect()
      const over = Math.ceil(Math.max(r.bottom - window.innerHeight, -r.top))
      return over > 0 ? [`${name(el)} by ${over} px`] : []
    })
  const lettered = [...wall.querySelectorAll('*')].filter((el) => el.offsetParent && [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()))
  const cards = [...wall.querySelectorAll('.level-card')].map((el) => el.getBoundingClientRect())
  return {
    span: (Math.max(...cards.map((r) => r.right)) - Math.min(...cards.map((r) => r.left))) / window.innerWidth,
    boardsOff: off('.level-card[data-level]', (el) => el.dataset.level),
    platesOff: off('.level-select-pass, .level-booth > .level-card', (el) => (el.querySelector('.level-ticket-title') ?? el.firstChild).textContent.trim()),
    spilt: [...wall.querySelectorAll('.level-card[data-level]')].flatMap((el) => {
      const over = el.querySelector('.fair-board').offsetWidth - el.offsetWidth
      return over > 1 ? [`${el.dataset.level} by ${over} px`] : []
    }),
    small: lettered.filter((el) => parseFloat(getComputedStyle(el).fontSize) < minPx).map((el) => el.className),
  }
}

const SOUND_SIZES = [[1280, 720], [1366, 768], [960, 540], [1920, 1080], [2560, 1440], [1024, 768], [390, 844], [844, 390]]

/**
 * #2773: with every ride locked, some open and all open, at each size and all the way down the scroll, the sound button covers
 * no card, plate, ticket, prize or text, and the prize count keeps to one line. Leaves the save as it found it.
 */
async function soundButtonProblems(page, levels) {
  const problems = []
  const ids = levels.map((l) => l.id)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shootercoaster-scores')).state)
  const show = (scores, medals, ending) =>
    page.evaluate(([s, m, e]) => {
      window.__SC_TEST__.setSavedScores(s)
      window.__SC_TEST__.setSavedMedals(m)
      window.__SC_TEST__.setEndingSeen(e)
    }, [scores, medals, ending])
  const threeStars = Object.fromEntries(ids.map((id) => [id, { level: id, score: 123450, maxScore: 0, stars: 3, timestamp: 0 }]))
  const gold = Object.fromEntries(ids.map((id) => [id, ['hiddenGold']]))
  const states = [
    ['all locked', {}, {}, false],
    ['some open', saved.savedScores, saved.savedMedals, false],
    ['all open', threeStars, gold, true],
  ]
  for (const [state, ...save] of states) {
    await show(...save)
    for (const [width, height] of SOUND_SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(100)
      const seen = await page.evaluate(soundButtonFigures)
      const at = `${width}x${height}, ${state}`
      if (seen.buttons !== 1) problems.push(`${seen.buttons} sound buttons on level select at ${at}, expected 1`)
      if (seen.covers.length) problems.push(`the sound button covers ${seen.covers.join(', ')} at ${at}`)
      if (state !== 'all locked' && seen.countLines !== 1) problems.push(`the prize count takes ${seen.countLines} lines at ${at}`)
    }
  }
  await show(saved.savedScores, saved.savedMedals, saved.endingSeen)
  await page.setViewportSize({ width: 1280, height: 720 })
  return problems
}

function soundButtonFigures() {
  const root = document.querySelector('.level-select')
  const buttons = [...document.querySelectorAll('.mute-button, .level-select-sound')].filter((b) => b.offsetWidth > 0)
  const line = document.querySelector('.prize-shelf > .prize-shelf-line')
  const countLines = Math.round(line.offsetHeight / parseFloat(getComputedStyle(line).lineHeight))
  const [button] = buttons
  if (!button) return { buttons: 0, covers: [], countLines }
  const visible = (el) => !button.contains(el) && el.checkVisibility({ visibilityProperty: true })
  const things = [...root.querySelectorAll('.level-card, .fair-plate, .level-night, .level-rule, .level-prizes, .level-select-total, .prize-hook')]
    .filter(visible)
    .map((el) => [el.className, el])
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    if (!text.data.trim() || !visible(text.parentElement)) continue
    const range = document.createRange()
    range.selectNodeContents(text)
    things.push([`"${text.data.trim()}"`, range])
  }
  const covers = new Set()
  const end = root.scrollHeight - root.clientHeight
  for (let y = 0; ; y = Math.min(end, y + 40)) {
    root.scrollTop = y
    const b = button.getBoundingClientRect()
    for (const [name, thing] of things) {
      const r = thing.getBoundingClientRect()
      if (r.width > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) covers.add(name)
    }
    if (y >= end) break
  }
  root.scrollTop = 0
  return { buttons: buttons.length, covers: [...covers].slice(0, 6), countLines }
}

/**
 * The level select's medal tickets on screen (#978): each shown one's level, feat count, whether it stays in the viewport,
 * and the cards and switches it covers (#1057: none, the one ticket sits over the grid).
 */
function shownFeats() {
  return [...document.querySelectorAll('.level-feats')]
    .filter((t) => t.getBoundingClientRect().height > 0 && getComputedStyle(t).visibility !== 'hidden')
    .map((t) => {
      const r = t.getBoundingClientRect()
      const covers = [...document.querySelectorAll('.level-card, .level-night, .level-select-back')].filter((c) => {
        const q = c.getBoundingClientRect()
        return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top
      })
      return {
        level: t.dataset.level ?? null,
        feats: [...t.querySelectorAll('.level-feat-line')].filter((l) => l.textContent.trim()).length,
        inView: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
        covers: covers.map((c) => c.dataset.level ?? c.dataset.night ?? c.className),
      }
    })
}

/** One ticket out, the focused card's, with its three feats on screen, covering no card or control. */
function featsProblems(shown, level, when) {
  if (shown.length !== 1 || shown[0].level !== level) return [`medal tickets ${when} ${JSON.stringify(shown)}, expected only ${level}'s`]
  const [t] = shown
  return t.feats === 4 && t.inView && t.covers.length === 0
    ? []
    : [`${level}'s medal ticket ${when} ${JSON.stringify(t)}, expected 4 feats on screen covering nothing`]
}

/** The settings card (#35): inside the viewport, no sideways scroll, every control there and ≥ 44 px tall. */
export async function settingsLayout(page, label, { fromTitle = false } = {}) {
  const r = await page.evaluate(() => {
    const card = document.querySelector('.settings-card')
    const root = document.querySelector('.settings-screen')
    const b = card?.getBoundingClientRect()
    const targets = [...document.querySelectorAll('.settings-card button, .settings-card .settings-row')]
    return {
      rect: b ? { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) } : null,
      vw: window.innerWidth,
      vh: window.innerHeight,
      hScroll: root ? root.scrollWidth > root.clientWidth : true,
      quality: [...document.querySelectorAll('[aria-labelledby="settings-quality-label"] [role="radio"]')].map((el) => el.textContent),
      aimAssist: [...document.querySelectorAll('[aria-labelledby="settings-aim-label"] [role="radio"]')].map((el) => el.textContent),
      sliders: document.querySelectorAll('.settings-card input[type="range"]').length,
      switches: document.querySelectorAll('.settings-card input[role="switch"]').length,
      // The Vibration toggle (#995) shows only on a touch-first device that can vibrate (the phone run).
      vibration: typeof navigator.vibrate === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches,
      smallTargets: targets.filter((el) => el.getBoundingClientRect().height < 44).length,
    }
  })
  const problems = []
  if (!r.rect) problems.push('no settings card')
  else if (r.rect.left < 0 || r.rect.top < 0 || r.rect.right > r.vw || r.rect.bottom > r.vh)
    problems.push(`the settings card (${r.rect.left},${r.rect.top})-(${r.rect.right},${r.rect.bottom}) leaves the ${r.vw}x${r.vh} viewport`)
  if (r.hScroll) problems.push('settings scroll sideways')
  if (r.quality.length !== 4) problems.push(`${r.quality.length} quality options (${r.quality.join('/')}), expected Auto / Low / Med / High`)
  if (r.aimAssist.join('/') !== 'Off/Normal/Strong') problems.push(`aim assist options ${r.aimAssist.join('/') || 'missing'}, expected Off / Normal / Strong (#1286)`)
  if (r.sliders !== 2) problems.push(`${r.sliders} volume sliders, expected music + effects`)
  const switches = 6 + (r.vibration ? 1 : 0) + (fromTitle ? 1 : 0)
  if (r.switches !== switches)
    problems.push(`${r.switches} switches, expected show FPS + ghost + large crosshair + stand-out targets + reduced camera motion + reduced motion${r.vibration ? ' + vibration' : ''}${fromTitle ? ' + internal device' : ''}`)
  if (r.smallTargets) problems.push(`${r.smallTargets} settings control(s) under the 44 px touch target`)
  return { ...r, problems: problems.map((p) => `${label}: ${p}`) }
}

/** #3092: a laptop's page inside its browser, and one too narrow for the Controls' third column. */
const BACK_SIZES = [[1366, 625], [1280, 585], [1024, 768]]
/** #3327: an iPhone 13 to 15 in Safari with its bars on, a small iPhone's, and a small Android's. */
export const SAFARI_SIZES = [[390, 664], [375, 553], [360, 640]]
/** #3337: full-screen phones, a browser's bars gone; the screen still stops over the sound button. */
const FULL_PHONE_SIZES = [[390, 844], [412, 915]]
/** Big monitors (#3101). */
const BIG_SIZES = [[2560, 1440], [2560, 1080]]

/** At `sizes` the open Settings show the whole Back plate before any scrolling, and nothing scrolls sideways. */
export async function backInSightProblems(page, sizes = BACK_SIZES) {
  const problems = []
  const viewport = page.viewportSize()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await waitFrames(page, 2, { minMs: 100, maxMs: 5000 })
    const seen = await page.evaluate(() => {
      const root = document.querySelector('.settings-screen')
      root.scrollTop = 0
      const { top, bottom } = root.querySelector('.settings-back').getBoundingClientRect()
      const foot = root.getBoundingClientRect().top + root.clientTop + root.clientHeight // a phone's screen stops over the sound button
      return { top: Math.round(top), bottom: Math.round(bottom), whole: top >= 0 && bottom <= foot, hScroll: root.scrollWidth > root.clientWidth }
    })
    if (!seen.whole) problems.push(`Settings' Back (${seen.top} to ${seen.bottom}) is not whole at ${width}x${height}`)
    if (seen.hScroll) problems.push(`settings scroll sideways at ${width}x${height}`)
  }
  await page.setViewportSize(viewport)
  return problems
}

/** Back is on screen on a phone, in its browser (#3327) or full screen (#3337); in the browser "More below" stands at the board's foot until its last row is reached. */
export async function phoneBackProblems(page, from) {
  const problems = await backInSightProblems(page, [...SAFARI_SIZES, ...FULL_PHONE_SIZES])
  const viewport = page.viewportSize()
  const [width, height] = SAFARI_SIZES[0]
  await page.setViewportSize({ width, height })
  await waitFrames(page, 2, { minMs: 100, maxMs: 5000 })
  const cue = await page.evaluate(() => {
    const root = document.querySelector('.settings-screen')
    const card = root.querySelector('.settings-card')
    const last = root.querySelector('.settings-group:last-child > .settings-row:last-child')
    const { content, position } = getComputedStyle(card, '::after')
    const foot = root.getBoundingClientRect().top + root.clientTop + root.clientHeight
    root.scrollTop = 0
    const below = last.getBoundingClientRect().top > foot
    root.scrollTop = root.scrollHeight
    const r = last.getBoundingClientRect()
    const reached = r.bottom <= foot && last.contains(document.elementFromPoint(r.x + 4, r.bottom - 8))
    root.scrollTop = 0
    return { content, position, below, reached }
  })
  if (!/More below/.test(cue.content) || cue.position !== 'sticky' || !cue.below || !cue.reached)
    problems.push(`Settings do not say the board goes on at ${width}x${height}: ${JSON.stringify(cue)}`)
  await page.screenshot({ path: path.join(OUT, `mobile-settings-${from}-${width}x${height}.png`), timeout: SHOT_TIMEOUT })
  await page.setViewportSize(viewport)
  return problems.map((p) => `phone, from the ${from}: ${p}`)
}

const savedPauseKey = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('shootercoaster-bindings') ?? 'null')?.keys.pause ?? 'Escape')

/** Rebind pause to `key` in the open Settings' Controls (#998); null clicks Reset. */
export async function rebindPause(page, key) {
  if (key === null) await page.getByRole('button', { name: 'Reset', exact: true }).click({ timeout: 30000 })
  else {
    await page.getByRole('button', { name: /^Pause key:/ }).click({ timeout: 30000 })
    await page.keyboard.press(key)
  }
}

/** Settings' Controls (#998): the key prompt, binding and Reset, then the card at 390 px wide (no touch, so the list shows). */
async function controlsProblems(page) {
  const problems = []
  await page.getByRole('button', { name: /^Pause key:/ }).click({ timeout: 30000 })
  await drawnShot(page, 'settings-controls.png')
  await page.keyboard.press('Escape')
  await waitFrames(page, 2, { maxMs: 5000 })
  if (!(await page.locator('.settings-card').isVisible())) return ['Esc in the Controls key prompt closed Settings']
  await rebindPause(page, 'p')
  if ((await savedPauseKey(page)) !== 'p') problems.push(`pause bound to P saved as "${await savedPauseKey(page)}"`)
  await rebindPause(page, null)
  if ((await savedPauseKey(page)) !== 'Escape') problems.push('Reset left pause off Esc')
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await waitFrames(page, 2, { minMs: 300, maxMs: 5000 })
  const phone = await page.evaluate(() => {
    const root = document.querySelector('.settings-screen')
    const card = document.querySelector('.settings-card')?.getBoundingClientRect()
    return { controls: !!document.querySelector('.settings-binds'), hScroll: root ? root.scrollWidth > root.clientWidth : true, right: card?.right ?? 0 }
  })
  await drawnShot(page, 'settings-phone.png')
  if (!phone.controls) problems.push('no Controls list in Settings on a desktop browser')
  if (phone.hScroll || phone.right > 390) problems.push('Settings with Controls scroll sideways at 390 px')
  await page.setViewportSize(viewport)
  return problems
}

/** The most a Reduced camera motion ride may tilt the horizon (degrees): float error, not a lean. */
const STEADY_ROLL_MAX = 0.5
/** The seat tilt (degrees) a scanned point needs to count as banked. */
const STEADY_BANK_MIN = 5

/**
 * Reduced camera motion on (#1823): ride level 1, jump through `SPEED_SCAN`'s points and require a level horizon
 * (`cameraPose().roll`) and no FOV kick at every one, then shoot the most banked (`settings-steady-ride.png`).
 */
async function steadyRideCheck(page) {
  if (!(await startLevelReady(page, 'level1'))) return { problems: [NOT_LOADED('level1')], result: null }
  await waitFrames(page, 2, { minMs: 1000, maxMs: 30000 })
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true })
  const problems = []
  const read = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 3, { maxMs: 20000, pollMs: 100 })
    return page.evaluate(() => {
      const s = window.__SC_TEST__
      return { roll: s.cameraPose()?.roll ?? NaN, tilt: s.cameraWeight.seatTilt, fovKick: s.cameraWeight.fovKick }
    })
  }
  await holdDraws(page, true)
  try {
    let best = null
    let worstRoll = 0
    for (const t of SPEED_SCAN) {
      const r = await read(t)
      if (!(Math.abs(r.roll) <= STEADY_ROLL_MAX)) problems.push(`horizon tilted ${r.roll.toFixed(2)}° at ${t} with Reduced camera motion on (seat ${r.tilt.toFixed(1)}°)`)
      if (r.fovKick > 0.01) problems.push(`FOV kick ${r.fovKick.toFixed(2)}° at ${t} with Reduced camera motion on`)
      worstRoll = Math.max(worstRoll, Math.abs(r.roll))
      if (!best || r.tilt > best.tilt) best = { t, ...r }
    }
    if (best.tilt < STEADY_BANK_MIN) problems.push(`no banked stretch in level 1's scan (most ${best.tilt.toFixed(1)}°)`)
    const shot = await read(best.t)
    await drawnShot(page, 'settings-steady-ride.png')
    return { problems, result: { at: best.t, seatTilt: shot.tilt, roll: shot.roll, worstRoll } }
  } finally {
    await page.evaluate(() => { Object.assign(window.__SC_TEST__, { holdLevelTime: false, holdDraws: false }) })
  }
}

/** Settings from the title: the card's layout, what is picked there kept after a reload, then a Reduced camera motion ride (`e2e/README.md`). */
export async function settingsCheck(page) {
  const problems = []
  if (!(await waitVisible(page, '.settings-button'))) return { id: 'settings', problems: ['no settings button on the title'] }
  await page.locator('.settings-button').click({ timeout: 30000 })
  if (!(await waitVisible(page, '.settings-card', 30000))) return { id: 'settings', problems: ['the settings card never showed'] }
  await waitFrames(page, 1, { minMs: 400, maxMs: 8000 })
  const layout = await settingsLayout(page, 'desktop 1280x720', { fromTitle: true })
  problems.push(...layout.problems)
  await page.screenshot({ path: path.join(OUT, 'settings.png'), timeout: SHOT_TIMEOUT })
  problems.push(...(await backInSightProblems(page)))
  // Low first (#1327): the title's scene behind the card renders at its cheapest for the rest of the step.
  const before = await page.evaluate(() => window.__SC_TEST__.graphics().quality)
  if (before !== 'auto') problems.push(`quality "${before}" by default, expected auto`)
  await page.getByRole('radio', { name: 'Low', exact: true }).click({ timeout: 30000 })
  await page.waitForFunction(() => window.__SC_TEST__.graphics().quality === 'low', null, { timeout: 5000 }).catch(() => {})
  const picked = await page.evaluate(() => window.__SC_TEST__.graphics().quality)
  await waitFrames(page, 2, { maxMs: 8000 })
  await holdDraws(page, true)
  await page.locator('.settings-card input[type="range"]').first().fill('0.3')
  problems.push(...(await backInSightProblems(page, BIG_SIZES)))
  if (picked !== 'low') problems.push(`clicking Low set the quality to "${picked}"`)
  const aimDefault = await page.locator('[aria-labelledby="settings-aim-label"] [aria-checked="true"]').textContent()
  if (aimDefault !== 'Normal') problems.push(`aim assist "${aimDefault}" by default, expected Normal`)
  const aimNote = () => page.locator('#settings-aim-label .settings-note').textContent()
  if (!/not a mouse/.test(await aimNote())) problems.push(`aim assist tells a mouse "${await aimNote()}"`)
  await page.getByRole('radio', { name: 'Strong', exact: true }).click({ timeout: 30000 })
  if (/tap|finger/.test(await aimNote())) problems.push(`aim assist Strong tells a mouse "${await aimNote()}"`)
  await page.getByRole('switch', { name: /^Large crosshair/ }).click({ timeout: 30000 })
  const standOutSwitch = page.getByRole('switch', { name: /^Stand-out targets/ })
  if (await standOutSwitch.isChecked({ timeout: 30000 })) problems.push('Stand-out targets is on in a fresh browser')
  await standOutSwitch.click({ timeout: 30000 })
  const steadySwitch = page.getByRole('switch', { name: /^Reduced camera motion/ })
  if (await steadySwitch.isChecked({ timeout: 30000 })) problems.push('Reduced camera motion is on in a fresh browser')
  await steadySwitch.click({ timeout: 30000 })
  const comfort = page.locator('.settings-group', { has: page.locator('h3', { hasText: 'Comfort' }) })
  await comfort.scrollIntoViewIfNeeded()
  await drawnShot(page, 'settings-comfort.png', comfort)
  problems.push(...(await controlsProblems(page)))
  const internalSwitch = page.locator('.settings-card input[role="switch"]').last()
  const lastRow = await internalSwitch.evaluate((el) => {
    const rows = [...document.querySelectorAll('.settings-card .settings-row')]
    return rows.at(-1)?.contains(el) ? rows.at(-1).textContent : null
  })
  if (!lastRow?.startsWith('Internal device')) problems.push(`the card's last row is not the internal-device toggle (${lastRow})`)
  if (await internalSwitch.isChecked()) problems.push('the internal-device toggle is on in a fresh browser')
  await internalSwitch.click({ timeout: 30000 })

  // Every preset change rebuilds the post composer (its MSAA): the old one's render targets must be freed (#249).
  const cycleQuality = async (rounds) => {
    for (let i = 0; i < rounds; i++) {
      for (const name of ['Med', 'High', 'Low']) {
        await page.getByRole('radio', { name, exact: true }).click({ timeout: 30000 })
        await waitFrames(page, 2, { maxMs: 8000 })
      }
    }
    return page.evaluate(() => window.__SC_TEST__.gpuMemory().textures)
  }
  await holdDraws(page, false)
  const texturesAfterOne = await cycleQuality(1)
  // Undrawn frames still make the composer's targets.
  await holdDraws(page, true)
  const texturesAfterThree = await cycleQuality(2)
  if (texturesAfterThree > texturesAfterOne)
    problems.push(`GPU textures grew ${texturesAfterOne} -> ${texturesAfterThree} over 6 more quality changes (old composer render targets not freed?)`)
  await page.keyboard.press('Escape')
  const closed = await page
    .waitForSelector('.settings-card', { state: 'detached', timeout: 10000 })
    .then(() => true, () => false)
  if (!closed) problems.push('Esc did not close settings')
  if (!(await waitVisible(page, '.title-screen .title-play', 30000))) problems.push('the title did not come back after settings')

  await page.reload({ waitUntil: 'load' })
  // The hook is installed before React mounts; the reticle comes with its first commit (#2965).
  await page.waitForFunction(() => !!window.__SC_TEST__ && !!document.querySelector('.crosshair-svg'), null, { timeout: 30000 })
  const reloaded = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('shootercoaster-settings') ?? '{}').state ?? {}
    const reticle = document.querySelector('.crosshair-svg').getBoundingClientRect()
    return {
      quality: window.__SC_TEST__.graphics().quality, musicVolume: saved.musicVolume,
      aimAssist: saved.aimAssist, largeCrosshair: saved.largeCrosshair, standOutTargets: saved.standOutTargets, reducedCameraMotion: saved.reducedCameraMotion, reticleWidth: Math.round(reticle.width),
    }
  })
  if (reloaded.quality !== 'low') problems.push(`quality "${reloaded.quality}" after a reload, expected low`)
  if (reloaded.musicVolume !== 0.3) problems.push(`music volume ${reloaded.musicVolume} after a reload, expected 0.3`)
  if (reloaded.aimAssist !== 'strong') problems.push(`aim assist "${reloaded.aimAssist}" after a reload, expected strong`)
  if (reloaded.largeCrosshair !== true) problems.push('Large crosshair off after a reload')
  if (reloaded.standOutTargets !== true) problems.push('Stand-out targets off after a reload')
  if (reloaded.reducedCameraMotion !== true) problems.push('Reduced camera motion off after a reload')
  // 48 px at normal size, ×1.6 large (reticleDom.ts LARGE_CROSSHAIR_SCALE).
  if (reloaded.reticleWidth < 70) problems.push(`the title's reticle is ${reloaded.reticleWidth} px wide with Large crosshair on, expected ~77`)
  if (!(await waitVisible(page, '.internal-marker', 30000))) problems.push('no "not tracked" marker after turning on the internal-device toggle and reloading')
  const steady = await steadyRideCheck(page)
  problems.push(...steady.problems)
  return {
    id: 'settings',
    problems,
    settings: {
      steady: steady.result,
      card: layout.rect, quality: [before, picked, reloaded.quality], musicVolume: reloaded.musicVolume,
      aimAssist: [aimDefault, reloaded.aimAssist], largeCrosshair: reloaded.largeCrosshair, reticleWidth: reloaded.reticleWidth,
      textures: [texturesAfterOne, texturesAfterThree],
    },
  }
}

/** `?quality=low` (#35) against the default on the same level, seed and frozen track point, both at device dpr 2. */
export async function qualityCheck(newPage, levelId) {
  const sample = async (query, png) => {
    const { ctx, page, errors } = await newPage(query, { deviceScaleFactor: 2 })
    // Held at its start from its first frame (level timer, game clock and ride at 0, as `tourShots`): however long a
    // runner takes to load the level, no enemy flies in and no effect ages before the count (#972: 77 vs 91 draws).
    await page.evaluate(([lid, seed]) => {
      const t = window.__SC_TEST__
      t.timerStep = 0
      t.rideRate = 0
      t.startLevel(lid, seed)
    }, [levelId, SEED])
    const ready = await levelReady(page)
    await page.evaluate(() => {
      window.__SC_TEST__.setTimeScale(0)
      window.__SC_TEST__.rideTo = 0.1
    })
    await waitDrawsSettled(page)
    const s = await page.evaluate(() => {
      const t = window.__SC_TEST__
      return { drawCalls: t.drawCalls, dpr: t.view()?.dpr, graphics: t.graphics(), shadows: !!t.sceneStats().byName['contact-shadows'], errors: t.errors }
    })
    s.ready = ready
    if (png) await page.screenshot({ path: path.join(OUT, png), timeout: SHOT_TIMEOUT })
    await ctx.close()
    return { ...s, errors: [...errors, ...s.errors] }
  }
  const high = await sample('e2e=1')
  const low = await sample('e2e=1&quality=low', `${levelId}-low.png`)
  const problems = [high, low].flatMap((s, i) => (s.ready ? [] : [`${['default', 'low'][i]}: ${NOT_LOADED(levelId)}`]))
  if (high.graphics.quality !== 'auto' || high.dpr !== 2) problems.push(`default: quality ${high.graphics.quality} at dpr ${high.dpr}, expected auto at 2`)
  if (low.graphics.quality !== 'low') problems.push(`?quality=low set the quality to "${low.graphics.quality}"`)
  if (low.dpr !== 1) problems.push(`low quality renders at dpr ${low.dpr}, expected 1`)
  if (!high.shadows) problems.push('no contact shadows on the default quality')
  if (low.shadows) problems.push('contact shadows still drawn on low quality')
  if (!(low.drawCalls < high.drawCalls)) problems.push(`low quality draws ${low.drawCalls} calls, not fewer than the default's ${high.drawCalls}`)
  return { id: 'quality', problems, errors: [...high.errors, ...low.errors], quality: { level: levelId, drawCalls: [high.drawCalls, low.drawCalls], dpr: [high.dpr, low.dpr] } }
}
