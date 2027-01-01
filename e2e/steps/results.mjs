/** The results screen: its reveal, the leaderboards, the share menu and the frenzy ending. */
import fs from 'node:fs'
import path from 'node:path'
import { arg } from '../../scripts/headless.mjs'
import { standStill, waitFrames } from '../pageChecks.mjs'
import { boxesTouch } from '../showstopperHud.mjs'
import { copyProblems, watchAnswer } from '../shareAnswer.mjs'
import { OUT, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { FRENZY_PRIME } from './hud.mjs'

/** A ride on another world already saved, so this run's results aren't the pared-down first ones (#2969) and show everything it won. */
export async function pastFirstFinish(page, id) {
  const other = id === 'level2' ? 'level3' : 'level2'
  await page.evaluate((level) => window.__SC_TEST__.setSavedScores({ [level]: { level, score: 1, maxScore: 1, stars: 0, timestamp: 0 } }), other)
}

/** Everything a save's first results leave for the second (#2969): what was won, the board and its initials, the wall's own line. */
const NOT_ON_FIRST = ['.results-moment', '.results-medal', '.results-stamp', '.results-record', '.results-board', '.results-message', '.results-opened']
const FIRST_VIEWPORTS = [['desktop', 1280, 720], ['portrait', 390, 844], ['landscape', 844, 390]]

/** A new player's weak first ride (#2969): one star, the second over twice the score away. */
const FIRST_SCORE = 502

/** Ends the page's ride, a save's first, with a star and a medal won: only the star, the score, one line of advice, two stats and the way on, nothing overlapping (`first-results-<size>.png`). */
export async function firstFinishProblems(page, prefix) {
  await page.evaluate((score) => {
    const t = window.__SC_TEST__
    t.primeWorldMedal()
    t.setScore(score)
    t.endLevel()
  }, FIRST_SCORE)
  const shown = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  if (!shown) return [`first results: the reveal never finished (${await revealStall(page)})`]
  const problems = []
  const viewport = page.viewportSize()
  for (const [size, width, height] of FIRST_VIEWPORTS) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(600)
    await standStill(page, '.results-screen')
    const screen = await page.evaluate((extra) => {
      const el = document.querySelector('.results-screen')
      const box = (e) => {
        const r = e.getBoundingClientRect()
        return { name: e.className || e.textContent, x: r.left, y: r.top, w: r.width, h: r.height }
      }
      return {
        extra: extra.filter((s) => el.querySelector(s)),
        line: el.querySelector('.results-next')?.textContent ?? '',
        stars: el.querySelectorAll('.results-stars .earned').length,
        stats: el.querySelectorAll('.results-stat').length,
        buttons: [...el.querySelectorAll('.results-actions button')].map((b) => b.textContent),
        boxes: [...el.querySelectorAll('.fair-title, .results-score, .results-stars, .results-next, .results-stats, .results-actions, .results-keys')].map(box).filter((b) => b.w > 0),
      }
    }, NOT_ON_FIRST)
    if (screen.extra.length) problems.push(`first results (${size}): show ${screen.extra.join(', ')}`)
    if (screen.stars !== 1) problems.push(`first results (${size}): ${screen.stars} stars on ${FIRST_SCORE}, expected 1`)
    if (!ADVICE_LINE.test(screen.line)) problems.push(`first results (${size}): the line reads "${screen.line}"`)
    if (screen.stats !== 2) problems.push(`first results (${size}): ${screen.stats} stats, expected the advice's two`)
    for (const label of ['Next Level', 'Replay'])
      if (!screen.buttons.includes(label)) problems.push(`first results (${size}): buttons ${JSON.stringify(screen.buttons)} lack ${label}`)
    screen.boxes.forEach((a, i) => {
      if (a.x < 0 || a.x + a.w > width) problems.push(`first results (${size}): ${a.name} runs off the side`)
      for (const b of screen.boxes.slice(i + 1)) if (boxesTouch(a, b)) problems.push(`first results (${size}): ${a.name} overlaps ${b.name}`)
    })
    await page.screenshot({ path: path.join(OUT, `${prefix}first-results-${size}.png`), timeout: SHOT_TIMEOUT })
  }
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state?.savedMedals?.level1 ?? [])
  if (saved.length === 0) problems.push("first results: the medal the run won wasn't saved for the shelf")
  await page.setViewportSize(viewport)
  return problems
}

/** How to get a star that is far off (#2969, `runAdvice`). */
const ADVICE_LINE = /^(Only \d+% of your shots hit|You never fired|Your best chain was \d+|You never got a chain going|.+ got away)\. .+\.$/

export async function resultsScreenProblems(page, id, stats, { share }) {
  const screen = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    if (!el) return null
    const rows = Object.fromEntries(
      [...el.querySelectorAll('.results-stat')].map((r) => [r.dataset.stat, r.textContent]),
    )
    const buttons = [...el.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-menu') && b.getBoundingClientRect().width > 0)
      .map((b) => b.textContent)
    const stars = el.querySelectorAll('.results-stars .earned').length
    const b = el.querySelector('.results-board')
    const r = b?.getBoundingClientRect()
    const board = b && {
      rows: b.querySelectorAll('li').length,
      rank: b.dataset.rank ?? null,
      editing: b.dataset.editing === 'true',
      inView: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
    }
    const s = window.__SC_TEST__
    const all = s.levels()
    const level = all.find((l) => l.id === s.stats().currentLevel)
    const next = all.find((l) => l.id === level?.nextLevel)
    return {
      rows, buttons, stars, board, levelName: level?.name ?? null, shareText: s.shareText(),
      nextLevel: next ? { id: next.id, unlocked: next.unlocked } : null,
      keys: el.querySelector('.results-keys')?.textContent ?? '', nextStar: el.querySelector('.results-next')?.textContent ?? '',
      score: el.querySelector('.results-score-value')?.textContent ?? '', text: el.textContent,
      photo: (() => {
        const img = el.querySelector('.results-photo img')
        if (!img) return null
        const p = img.getBoundingClientRect()
        return { loaded: img.complete && img.naturalWidth > 0, inView: p.width > 0 && p.left >= 0 && p.top >= 0 && p.right <= window.innerWidth && p.bottom <= window.innerHeight }
      })(),
      medals: [...el.querySelectorAll('.results-medal')].map((m) => m.dataset.medal), medalsWon: s.medalsWon(),
      killCam: el.querySelector('.results-killcam') !== null,
      moment: (() => {
        const m = el.querySelector('.results-moment')
        if (!m) return null
        const boxes = [...m.children].map((c) => c.getBoundingClientRect())
        const inView = boxes.length > 0 && boxes.every((r) => r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight)
        return { kind: m.dataset.moment, prize: m.querySelector('.prize-hook')?.dataset.prize ?? null, inView }
      })(),
      saved: Object.keys(JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state?.savedMedals ?? {}),
    }
  })
  const problems = []
  if (!screen) return { problems: ['results screen missing'], screen }
  const { text, ...shown } = screen
  problems.push(...(await resultsActionsProblems(page, 'desktop')))
  // #1309: this run never met its boss, so no kill-cam card (and no empty frame for one).
  if (screen.killCam) problems.push('the results show a kill-cam card for a run that never beat its boss')
  // #2206: under three stars the results say how to get the next one; with all three, which medal to go for (#2626), or a bow.
  const nextLine = screen.stars < 3 ? /^[\d,]+ more for the (first|second|third) star$/ : /^(All three stars|Still up for grabs: |.+ went begging by \d+ )/
  if (!nextLine.test(screen.nextStar) && !(screen.stars < 3 && ADVICE_LINE.test(screen.nextStar))) problems.push(`results next-star line "${screen.nextStar}" doesn't fit ${screen.stars} star(s)`)
  // #2250: the fresh save's first ride leads with its first star (or first three) and the prize that star won; without a star, nothing.
  const [kind, prize] = screen.stars >= 3 ? ['firstThree', 'plush'] : screen.stars > 0 ? ['firstStar', 'pennant'] : []
  if (kind ? screen.moment?.kind !== kind || screen.moment.prize !== prize || !screen.moment.inView : screen.moment)
    problems.push(`results moment ${JSON.stringify(screen.moment)}, expected ${kind ? `${kind} with its ${prize} in view` : 'none'} on ${screen.stars} star(s)`)
  // #844: the run's best, kept on the level, leaves a ghost for its next ride.
  if (stats.score > 0 && !(await page.evaluate((lid) => localStorage.getItem(`shootercoaster-ghost:${lid}`), id))) problems.push(`no ghost stored for ${id}'s best run`)
  if (share) {
    // #87: the shared line can't drift from the run (score, stars, level) or lose its campaign link.
    const shareRe = /^I scored ([\d,]+) ([★☆]{3}) on (.+) in ShooterCoaster 🎢 — beat me: (\S+)$/u
    const line = shareRe.exec(screen.shareText ?? '')
    if (!line) problems.push(`share text ${JSON.stringify(screen.shareText)} is not in the share format`)
    else {
      if (line[1] !== screen.score) problems.push(`share score ${line[1]} != results score ${screen.score}`)
      if ((line[2].match(/★/g) ?? []).length !== screen.stars) problems.push(`share stars ${line[2]} != ${screen.stars} earned`)
      if (line[3] !== screen.levelName) problems.push(`share level "${line[3]}" != "${screen.levelName}"`)
      const link = `${SHARE_URL}&dare=${id}.${stats.score}.${stats.runSeed}`
      if (line[4] !== link) problems.push(`share link ${line[4]} != ${link}`)
    }
    // #271: desktop Share opens our menu (headless Chromium has no share sheet anyway); Copy link fills the clipboard.
    const menu = await shareMenuProblems(page, 'desktop', { shot: `${id}-share.png`, expectClipboard: screen.shareText, download: `shootercoaster-${id}-${stats.score}.png` })
    problems.push(...menu.problems)
    shown.shareMenu = menu.targets
    const cards = await scoreCardProblems(page, id, `shootercoaster-${id}-${stats.score}.png`, { photo: true })
    problems.push(...cards.problems)
    shown.scoreCards = cards.sizes
  }
  // #701: the run's on-ride photo as a print beside the score.
  if (!screen.photo) problems.push('results screen shows no on-ride photo')
  else if (!screen.photo.loaded || !screen.photo.inView) problems.push(`results on-ride photo ${screen.photo.loaded ? 'not inside the viewport' : 'not loaded'}`)
  if (/NaN|undefined|Infinity/.test(text)) problems.push(`results screen shows NaN/undefined: "${text}"`)
  // #879: the board shows the medals the run won (the run primed its world medal, so at least one) and saves them.
  if (screen.medals.length === 0) problems.push(`results board shows no medal (the run won ${JSON.stringify(screen.medalsWon)})`)
  if (JSON.stringify(screen.medals) !== JSON.stringify(screen.medalsWon)) problems.push(`results medals ${JSON.stringify(screen.medals)} != won ${JSON.stringify(screen.medalsWon)}`)
  if (screen.medals.length > 0 && !screen.saved.includes(id)) problems.push(`${id}'s medals ${JSON.stringify(screen.medals)} weren't saved`)
  for (const stat of ['hits', 'accuracy', 'combo', 'time']) {
    if (!(stat in screen.rows)) problems.push(`results screen has no "${stat}" line`)
  }
  if (screen.rows.hits && screen.rows.hits !== `${stats.targetsHit} of ${stats.totalEnemies} hit`) problems.push(`results hits "${screen.rows.hits}" != ${stats.targetsHit} of ${stats.totalEnemies}`)
  // #1745: never more hit than the level had.
  if (stats.targetsHit > stats.totalEnemies) problems.push(`results hits ${stats.targetsHit} over the ${stats.totalEnemies} targets`)
  if (stats.shotsFired > 0 && !/^\d+% /.test(screen.rows.accuracy ?? '')) problems.push(`results accuracy "${screen.rows.accuracy}" with ${stats.shotsFired} shots`)
  for (const label of ['Levels', 'Replay', 'Share']) {
    // #254: the portal zip (--base) has no Share, whose scoaster.com link would take its players off the portal.
    if (label === 'Share' && arg('base')) {
      if (screen.buttons.includes(label)) problems.push(`portal build: results buttons ${JSON.stringify(screen.buttons)} offer Share`)
    } else if (!screen.buttons.includes(label)) problems.push(`results buttons ${JSON.stringify(screen.buttons)} lack ${label}`)
  }
  // #162: Next Level only when the unlock rule opens it (a 0★ run on a fresh save leaves it locked); Enter replays instead.
  const nextOffered = screen.buttons.includes('Next Level')
  const nextOpen = screen.nextLevel?.unlocked === true
  if (nextOffered !== nextOpen)
    problems.push(`results ${nextOffered ? 'offer' : 'hide'} Next Level with ${screen.nextLevel?.id ?? 'no next level'} ${nextOpen ? 'unlocked' : 'locked'}`)
  // While the initials entry is open the hint is the entry's own.
  if (screen.nextLevel && !nextOpen && !screen.board?.editing && !/Enter or R rides again/.test(screen.keys)) problems.push(`locked next level, but the keys hint reads "${screen.keys}"`)
  if (screen.score.replace(/,/g, '') !== String(stats.score)) problems.push(`results score "${screen.score}" != ${stats.score}`)
  if (!screen.board) problems.push('results screen has no leaderboard')
  else {
    if (stats.score > 0 && screen.board.rows === 0) problems.push('leaderboard empty after a scoring run')
    if (!screen.board.inView) problems.push('leaderboard not fully inside 1280x720')
  }
  return { problems, screen: shown }
}

// R is the replay key and S the mute key outside the entry: both must stay letters in it.
const INITIALS_KEYS = ['ArrowUp', 'r', 'e', 's']

export const ONLINE_ENDPOINT = '/api/leaderboard'
const ONLINE_TOP = Array.from({ length: 10 }, (_, i) => ({ initials: 'WEB', score: 90000 - i * 1000, at: '2026-11-05T12:00:00.000Z' }))

/**
 * The online board's API (#365), stubbed: the smoke never calls the real one. GET answers ONLINE_TOP; POST records the
 * run and places it 2nd; `down` answers everything 503, as before the daily board's migration (#854). A Daily Run's
 * ghost request (`?ghost=1`, #1042) answers `ghost` (none by default) and is counted apart, in `ghostGets`.
 * The results screen uses it only while `__SC_TEST__.onlineBoard(ONLINE_ENDPOINT)` is set.
 */
export async function stubOnlineBoard(page, { down = false, ghost = null } = {}) {
  const posts = []
  const gets = []
  const ghostGets = []
  await page.route((url) => url.pathname === ONLINE_ENDPOINT, (route) => {
    const req = route.request()
    const q = new URL(req.url()).searchParams
    if (req.method() === 'POST') posts.push(req.postDataJSON())
    else if (q.get('ghost') === '1') ghostGets.push(q.get('daily'))
    else gets.push(q.get('level') ?? `daily=${q.get('daily')}`)
    if (down) return route.fulfill({ status: 503, json: { error: 'unavailable' } })
    if (q.get('ghost') === '1') return route.fulfill({ json: { ghost } })
    if (req.method() !== 'POST') return route.fulfill({ json: { top: ONLINE_TOP } })
    const run = posts.at(-1)
    const mine = { initials: run.initials, score: run.score, at: new Date().toISOString() }
    return route.fulfill({ json: { rank: 2, top: [ONLINE_TOP[0], mine, ...ONLINE_TOP.slice(1, 9)] } })
  })
  return { posts, gets, ghostGets }
}

export const readBoard = (page) => page.evaluate(() => {
  const b = document.querySelector('.results-board')
  return {
    source: b?.dataset.source ?? null,
    label: b?.querySelector('.results-board-source')?.textContent ?? null,
    rank: b?.dataset.rank ?? null,
    rows: b?.querySelectorAll('li').length ?? 0,
    mine: b?.querySelector('li.is-new .results-board-initials')?.textContent ?? null,
  }
})

/** After the entry closes the run goes online once, and the board turns to the World top 10 with it 2nd (the stub's rank). */
async function onlineSubmitProblems(page, id, online, score) {
  const problems = []
  const world = await page
    .waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'world', null, { timeout: 8000, polling: 50 })
    .then(() => true, () => false)
  const board = await readBoard(page)
  await page.screenshot({ path: path.join(OUT, `${id}-results-world.png`), timeout: SHOT_TIMEOUT })
  await page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const [run, ...extra] = online.posts
  if (!run) return { problems: ['online board: the placing run was never submitted'], result: { board } }
  if (extra.length) problems.push(`online board: ${online.posts.length} submissions, expected 1`)
  if (run.level !== id || run.initials !== 'RES' || run.score !== score) problems.push(`online board: submitted ${JSON.stringify(run)}, expected ${id} RES ${score}`)
  if (!(run.kills > 0) || !(run.accuracy >= 0 && run.accuracy <= 1) || !Number.isInteger(run.seed) || typeof run.version !== 'string')
    problems.push(`online board: submission fields ${JSON.stringify(run)}`)
  if (online.gets.length) problems.push(`online board: a placing run fetched the board (${online.gets.length}×) instead of only submitting`)
  if (!world) problems.push('online board: never switched to the World board after the submission')
  else if (board.label !== "The world's top 10" || board.rank !== '1' || board.mine !== 'RES' || board.rows !== 10)
    problems.push(`online board: shows ${JSON.stringify(board)}, expected World with RES 2nd of 10`)
  else problems.push(...(await worldShareProblems(page, id, 1)))
  return { problems, result: { submitted: run, board } }
}

/**
 * Clicks the middle of `selector` once it is the element there (#1937): a check on the page's state, where Playwright's
 * own click waits for the element to be stable and scrolled into view, both counted in animation frames, which a slow
 * runner's long frames (~540 ms, some over 5 s) ran past the click's timeout. Returns the problem, or null.
 */
export async function clickWhenHit(page, selector, label, timeout, press = ({ x, y }) => page.mouse.click(x, y)) {
  const at = await page
    .waitForFunction((sel) => {
      const el = document.querySelector(sel)
      const r = el?.getBoundingClientRect()
      if (!r || r.width === 0) return null
      const x = r.x + r.width / 2
      const y = r.y + r.height / 2
      return document.elementFromPoint(x, y)?.closest(sel) === el && { x, y }
    }, selector, { timeout, polling: 100 })
    .then((h) => h.jsonValue(), () => null)
  if (!at) return `${label}: ${selector} never came up under its own middle in ${timeout / 1000} s`
  return press(at).then(() => null, (e) => `${label}: ${e.message}`)
}

/** #445: once the World board places the run, Copy link copies the rank line and Save image saves the card with its ribbon (`<id>-card-world.png`). */
async function worldShareProblems(page, id, rank) {
  const problems = []
  const want = await page.evaluate((r) => window.__SC_TEST__.shareText(r), rank)
  if (!want?.startsWith(`I'm #${rank + 1} in the world on `)) problems.push(`world share: shareText(${rank}) is ${JSON.stringify(want)}, not the rank line`)
  const share = await clickWhenHit(page, '.results-share', 'world share: click Share', 30000)
  if (share) return [...problems, share]
  const linkAnswer = await watchAnswer(page, 'copy')
  // Only once the menu is placed (`data-side`).
  const copy = await clickWhenHit(page, '.share-menu[data-side] .share-copy', 'world share: click Copy link', 10000)
  if (copy) problems.push(copy)
  const answer = await linkAnswer(10000)
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
  problems.push(...copyProblems('world share: Copy link', answer, 10000, clip, want))
  const [file] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
    clickWhenHit(page, '.share-menu [data-target="image_download"]', 'world share: click Save image', 10000).then((p) => p && problems.push(p)),
  ])
  if (!file) problems.push('world share: Save image started no download')
  else await file.saveAs(path.join(OUT, `${id}-card-world.png`))
  return problems
}

/** Wide, short and narrow screens the row being signed must fit on (#2362). */
const ENTRY_VIEWPORTS = [[1280, 720], [1920, 1080], [844, 390], [390, 844], [360, 740]]

/** The row being signed (#2362): its rank, letters, stars and a five-figure score never touch, and stay inside the row. */
export async function entryRowProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  for (const [width, height] of ENTRY_VIEWPORTS) {
    await page.setViewportSize({ width, height })
    const boxes = await page.evaluate(() => {
      const row = document.querySelector('.results-board[data-editing] li.is-new')
      const text = row?.querySelector('.results-board-score')?.firstChild
      if (!text) return null
      const score = text.data
      text.data = '88,888'
      const box = (el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        const r = range.getBoundingClientRect()
        return { name: el.className, x: r.left, y: r.top, w: r.width, h: r.height }
      }
      const r = row.getBoundingClientRect()
      const parts = [...row.children].map(box).filter((b) => b.w > 0)
      text.data = score
      return { left: r.left, right: r.right, parts }
    })
    if (!boxes) {
      problems.push(`${width}x${height}: no row to sign on the leaderboard`)
      continue
    }
    boxes.parts.forEach((a, i) => {
      if (a.x < boxes.left || a.x + a.w > boxes.right) problems.push(`${width}x${height}: ${a.name} runs out of the row being signed`)
      for (const b of boxes.parts.slice(i + 1)) if (boxesTouch(a, b)) problems.push(`${width}x${height}: ${a.name} overlaps ${b.name} in the row being signed`)
    })
  }
  await page.setViewportSize(viewport)
  return problems
}

/** Local leaderboard (#40): a run seeded to place at `rank` takes initials by keyboard (R and S are letters there) and persists them. */
export async function leaderboardEntryProblems(page, id, rank, online, score) {
  const problems = []
  const read = () => page.evaluate((lid) => {
    const b = document.querySelector('.results-board')
    return {
      rank: b?.dataset.rank ?? null,
      editing: b?.dataset.editing === 'true',
      rows: b?.querySelectorAll('li').length ?? 0,
      initials: b?.querySelector('li.is-new .results-board-initials')?.textContent ?? null,
      phase: window.__SC_TEST__.phase(),
      stored: window.__SC_TEST__.leaderboards().boards[lid] ?? [],
      lastInitials: window.__SC_TEST__.leaderboards().lastInitials,
      persisted: localStorage.getItem('shootercoaster-scores') ?? '',
      muted: document.querySelector('.mute-button')?.getAttribute('aria-label') ?? null,
      shareOpen: document.querySelector('.share-menu') !== null,
    }
  }, id)
  const initialsShown = (text) => page
    .waitForFunction((t) => document.querySelector('.results-board li.is-new .results-board-initials')?.textContent === t, text, { timeout: 5000, polling: 50 })
    .then(() => true, () => false)

  // #357: the entry owns its keys even with a results button focused (Share, as after its menu closes): Enter must confirm, not click it.
  const shareFocused = await page.evaluate(() => {
    const share = document.querySelector('.results-share')
    share?.focus()
    return share !== null && document.activeElement === share
  })
  if (!shareFocused) problems.push('no Share button on the results screen to focus during the initials entry')
  const opened = await read()
  const openedBoard = await readBoard(page)
  if (openedBoard.source !== 'device' || openedBoard.label !== "This device's top 10") problems.push(`leaderboard during the entry: ${openedBoard.source} "${openedBoard.label}", expected this device's`)
  if (opened.rank !== String(rank)) problems.push(`leaderboard: run ranked ${opened.rank}, expected ${rank}`)
  if (opened.rows !== 10) problems.push(`leaderboard shows ${opened.rows} rows, expected 10`)
  if (!opened.editing) problems.push('leaderboard: no initials entry on a placing run')
  if (opened.initials !== 'AAA') problems.push(`initials entry starts at "${opened.initials}", expected the last used (AAA)`)
  await page.keyboard.press(INITIALS_KEYS[0])
  const cycled = await initialsShown('BAA')
  if (!cycled) problems.push('ArrowUp did not cycle the first letter')
  for (const key of INITIALS_KEYS.slice(1)) await page.keyboard.press(key)
  const typed = await initialsShown('RES')
  const afterTyping = await read()
  if (!typed) problems.push(`typing r, e, s gave "${afterTyping.initials}", expected RES`)
  if (opened.muted === null) problems.push('no mute button on the results screen to check S against')
  else if (afterTyping.muted !== opened.muted) problems.push('typing S in the initials toggled mute')
  if (afterTyping.phase !== 'results') problems.push(`typing initials left the results screen (${afterTyping.phase})`)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => !document.querySelector('.results-board[data-editing]'), null, { timeout: 5000, polling: 50 }).catch(() => {})
  const confirmed = await read()
  if (confirmed.editing) problems.push('Enter did not close the initials entry')
  if (confirmed.phase !== 'results') problems.push(`Enter on the entry left the results screen (${confirmed.phase})`)
  if (confirmed.shareOpen) problems.push('Enter on the entry with Share focused opened the share menu')
  if (confirmed.stored[rank]?.initials !== 'RES' || confirmed.lastInitials !== 'RES')
    problems.push(`stored entry ${JSON.stringify(confirmed.stored[rank])}, last initials ${confirmed.lastInitials}`)
  if (!confirmed.persisted.includes('"RES"')) problems.push('leaderboard entry not persisted to localStorage')
  const result = { rank, cycled, initials: confirmed.initials, editing: confirmed.editing, phase: confirmed.phase }
  if (online) {
    const sent = await onlineSubmitProblems(page, id, online, score)
    problems.push(...sent.problems)
    result.online = sent.result
  }
  return { problems, result }
}

/** #162: Enter with focus on a button outside the results (the mute toggle) still plays on: the next level if open, else a replay. */
export async function resultsEnterProblems(page, screen) {
  if (!screen) return []
  const current = await page.evaluate(() => window.__SC_TEST__.stats().currentLevel)
  const target = screen.nextLevel?.unlocked ? screen.nextLevel.id : screen.nextLevel ? current : null
  await page.focus('.mute-button')
  await page.keyboard.press('Enter')
  const after = await page
    .waitForFunction(() => window.__SC_TEST__.phase() !== 'results', null, { timeout: 10000, polling: 100 })
    .then(() => page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), level: window.__SC_TEST__.stats().currentLevel })), () => null)
  if (!after) return ['Enter with the mute button focused left the results screen up']
  const expected = target ? ['playing', target] : ['levelSelect', current]
  if (after.phase !== expected[0] || (target && after.level !== target))
    return [`Enter on the results went to ${after.phase} ${after.level}, expected ${expected.join(' ')}`]
  return []
}

/** Why a results reveal didn't finish (#367): every mounted results screen and its state, so a CI-only stall says what it was. */
export async function revealStall(page) {
  return page.evaluate(() => {
    const s = window.__SC_TEST__
    const screens = [...document.querySelectorAll('.results-screen')].map((e) => `${e.getAttribute('data-sequence')}/${e.getAttribute('data-mode')}`)
    const board = document.querySelector('.results-board') ? 'shown' : 'none'
    return `phase ${s.phase()}, level ${s.stats().currentLevel}, results screens [${screens.join(', ') || 'none'}], board ${board}, page ${document.visibilityState}`
  }).catch((e) => `state unreadable: ${e.message}`)
}

/** The level timer running out mid-FRENZY (#195): holdFeedback keeps the slow-mo deep while one huge timerStep ends the run. */
export async function frenzyEndProblems(page, id, online) {
  // A full board out of reach (#317): this run must miss it and open no initials entry. It shows the (stubbed) World board.
  await page.evaluate(([lid, seed, endpoint]) => {
    const s = window.__SC_TEST__
    if (endpoint) s.onlineBoard(endpoint)
    s.setLeaderboards({ [lid]: Array.from({ length: 10 }, (_, i) => ({ initials: 'TOP', score: 1e9 - i, stars: 3, date: i })) })
    s.startLevel(lid, seed)
  }, [id, SEED, online ? ONLINE_ENDPOINT : null])
  await waitFrames(page, 2, { maxMs: 20000 })
  await page.evaluate((count) => {
    const s = window.__SC_TEST__
    s.holdFeedback = true
    s.primeCombo(count)
  }, FRENZY_PRIME + 1)
  const slowed = await page
    .waitForFunction(() => window.__SC_TEST__.stats().timeScale < 0.5, null, { timeout: 20000, polling: 50 })
    .then(() => true, () => false)
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1e4 })
  const ended = await page
    .waitForFunction(() => window.__SC_TEST__.phase() === 'results', null, { timeout: 20000, polling: 50 })
    .then(() => true, () => false)
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.timerStep = null
    s.holdFeedback = false
  })
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  const after = await page.evaluate(() => ({ timeScale: window.__SC_TEST__.stats().timeScale, ducked: window.__SC_TEST__.audio().musicDucked }))
  // The results fade in behind AnimatePresence and reveal on timers (~3.5 s): 90 s only fails a stalled screen (#367).
  const revealed = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 90000, polling: 100 })
    .then(() => true, () => false)
  if (online) await page.waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'world', null, { timeout: 8000, polling: 50 }).catch(() => {})
  const board = await page.evaluate(() => {
    const b = document.querySelector('.results-board')
    return { shown: !!b, rank: b?.dataset.rank ?? null, editing: !!b?.dataset.editing, source: b?.dataset.source ?? null, top: b?.querySelector('li .results-board-initials')?.textContent ?? null }
  })
  if (online) await page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const result = { slowed, ended, ...after, board }
  if (!slowed) return { result, problems: ['frenzy end: a primed 5× chain never slowed time'] }
  if (!ended) return { result, problems: ['frenzy end: the level timer never ended the run'] }
  const problems = []
  if (after.timeScale !== 1) problems.push(`frenzy end: results screen at timeScale ${after.timeScale.toFixed(2)}, not 1`)
  if (after.ducked) problems.push('frenzy end: music still ducked on the results screen')
  if (!revealed) {
    problems.push(`frenzy end: the results screen never finished its reveal (90 s; ${await revealStall(page)})`)
    await page.screenshot({ path: path.join(OUT, `${id}-frenzy-end.png`), timeout: SHOT_TIMEOUT }).catch(() => {})
  } else if (!board.shown) problems.push('frenzy end: no leaderboard on the results screen')
  if (board.rank !== null || board.editing) problems.push(`a run that misses the board ranked ${board.rank} with initials entry ${board.editing ? 'open' : 'closed'}`)
  if (online && (board.source !== 'world' || board.top !== 'WEB' || online.gets.at(-1) !== id || online.posts.length !== 1))
    problems.push(`frenzy end: a run off the local board should show the World board (${board.source}, top ${board.top}, fetched ${online.gets.join(',') || 'nothing'}) and submit nothing (${online.posts.length} submissions in all)`)
  return { result, problems }
}

/** The results-screen share link (#87, src/ui/share.ts), before its dare (#2559). */
const SHARE_URL = 'https://scoaster.com/go/share?utm_source=share&utm_medium=organic&utm_campaign=share_copy'
/** Menu items in order (#271; the image ones #272). Copy image needs ClipboardItem, which headless Chromium has. */
const SHARE_TARGETS = ['image_download', 'image_copy', 'copy', 'x', 'reddit', 'bluesky', 'threads', 'whatsapp', 'facebook', 'linkedin', 'email']
const SHARE_BUTTONS = new Set(['image_download', 'image_copy', 'copy'])

/** #272: the share image at both sizes, drawn through the hook as the menu draws it; saved as `<prefix>-card.png` / `<prefix>-card-story.png`. */
const CARD_SIZES = { feed: { width: 1200, height: 630, shot: 'card' }, story: { width: 1080, height: 1920, shot: 'card-story' } }
// A blank or text-only card compresses to a few KB; the art alone is far more.
const CARD_MIN_BYTES = 20000

/** `photo`: the run took its on-ride photo, so the cards must carry it (#701). */
export async function scoreCardProblems(page, prefix, fileName, { photo = false } = {}) {
  const problems = []
  const sizes = {}
  for (const [size, want] of Object.entries(CARD_SIZES)) {
    const card = await page.evaluate((s) => window.__SC_TEST__.scoreCard(s), size).catch((e) => ({ error: e.message }))
    if (!card?.png) {
      problems.push(`score card ${size}: ${card?.error ?? 'none drawn'}`)
      continue
    }
    const png = Buffer.from(card.png.replace(/^data:image\/png;base64,/, ''), 'base64')
    fs.writeFileSync(path.join(OUT, `${prefix}-${want.shot}.png`), png)
    // The IHDR chunk: width and height right after the 8-byte signature and the chunk header.
    const dims = png.toString('ascii', 1, 4) === 'PNG' ? [png.readUInt32BE(16), png.readUInt32BE(20)] : null
    if (!dims || dims[0] !== want.width || dims[1] !== want.height || card.width !== want.width || card.height !== want.height)
      problems.push(`score card ${size} is ${dims?.join('x') ?? 'not a PNG'} (bitmap ${card.width}x${card.height}), expected ${want.width}x${want.height}`)
    if (png.length < CARD_MIN_BYTES) problems.push(`score card ${size} is only ${png.length} bytes: blank?`)
    if (card.fileName !== fileName) problems.push(`score card ${size} file name ${card.fileName}, expected ${fileName}`)
    if (photo && !card.photo) problems.push(`score card ${size} has the postcard, not the run's on-ride photo`)
    sizes[size] = { bytes: png.length }
  }
  return { problems, sizes }
}

/** #271: the share menu (every target, in the viewport, off the other buttons, keyboard); never clicks a network link,
 *  since a local run fails on other-origin requests. Pass `expectClipboard` only where clipboard-read is granted (it also
 *  checks Copy image), `download` (the expected file name) to click Save image. */
export async function shareMenuProblems(page, label, { shot, expectClipboard, download }) {
  const problems = []
  // Clicks on page state, not Playwright's frame-counted actionability waits (#1937): a slow runner's long frames let a
  // results-screen Copy link click land without "Copied!" (nightly level7, 18 Dec).
  const share = await clickWhenHit(page, '.results-share', `${label}: click Share`, 30000)
  if (share) return { problems: [...problems, share], targets: null }
  const opened = await page
    .waitForFunction(() => document.querySelector('.share-menu')?.getAttribute('data-side'), null, { timeout: 10000, polling: 100 })
    .then(() => true, () => false)
  if (!opened) return { problems: [...problems, `${label}: clicking Share did not open the share menu`], targets: null }
  const m = await page.evaluate(() => {
    const menu = document.querySelector('.share-menu')
    const r = menu.getBoundingClientRect()
    const others = [...document.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-anchor') && b.getBoundingClientRect().width > 0)
      .map((b) => ({ name: b.textContent, r: b.getBoundingClientRect().toJSON() }))
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      box: r.toJSON(),
      others,
      side: menu.getAttribute('data-side'),
      focused: document.activeElement?.getAttribute('data-target') ?? null,
      items: [...menu.querySelectorAll('[role="menuitem"]')].map((i) => ({
        target: i.getAttribute('data-target'),
        href: i.getAttribute('href'),
        tall: i.getBoundingClientRect().height,
      })),
    }
  })
  const targets = m.items.map((i) => i.target)
  if (JSON.stringify(targets) !== JSON.stringify(SHARE_TARGETS)) problems.push(`${label}: share menu lists ${JSON.stringify(targets)}, expected ${JSON.stringify(SHARE_TARGETS)}`)
  if (m.focused !== SHARE_TARGETS[0]) problems.push(`${label}: opening the share menu focused ${m.focused}, not ${SHARE_TARGETS[0]}`)
  const b = m.box
  if (b.left < 0 || b.top < 0 || b.right > m.vw || b.bottom > m.vh) problems.push(`${label}: share menu ${JSON.stringify(b)} leaves the ${m.vw}x${m.vh} viewport`)
  for (const o of m.others) {
    if (b.left < o.r.right && o.r.left < b.right && b.top < o.r.bottom && o.r.top < b.bottom) problems.push(`${label}: share menu covers ${o.name}`)
  }
  for (const i of m.items) {
    if (i.tall < 44) problems.push(`${label}: share item ${i.target} under the 44 px touch target`)
    if (SHARE_BUTTONS.has(i.target)) continue
    if (!i.href || !i.href.includes(encodeURIComponent(`utm_campaign=share_${i.target}`))) problems.push(`${label}: ${i.target} link ${i.href} lacks utm_campaign=share_${i.target}`)
  }
  if (shot) await page.screenshot({ path: path.join(OUT, shot), timeout: SHOT_TIMEOUT })
  if (expectClipboard !== undefined) {
    const imageAnswer = await watchAnswer(page, 'image_copy')
    const imageClick = await clickWhenHit(page, '.share-menu[data-side] [data-target="image_copy"]', `${label}: click Copy image`, 10000)
    if (imageClick) problems.push(imageClick)
    const imageShown = await imageAnswer(20000)
    const image = await page.evaluate(async () => {
      const item = (await navigator.clipboard.read()).find((i) => i.types.includes('image/png'))
      if (!item) return null
      const bitmap = await createImageBitmap(await item.getType('image/png'))
      return `${bitmap.width}x${bitmap.height}`
    }).catch((e) => `error ${e.message}`)
    const imageProblems = copyProblems(`${label}: Copy image`, imageShown, 20000)
    if (imageProblems.length) problems.push(...imageProblems)
    else if (image !== '1200x630') problems.push(`${label}: Copy image put ${image} on the clipboard, not the 1200x630 card`)
    const linkAnswer = await watchAnswer(page, 'copy')
    const linkClick = await clickWhenHit(page, '.share-menu[data-side] .share-copy', `${label}: click Copy link`, 10000)
    if (linkClick) problems.push(linkClick)
    const linkShown = await linkAnswer(10000)
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null)
    problems.push(...copyProblems(`${label}: Copy link`, linkShown, 10000, clip, expectClipboard))
  }
  // The copy clicks leave focus on Copy link.
  const from = await page.evaluate(() => document.activeElement?.getAttribute('data-target'))
  const expected = SHARE_TARGETS[SHARE_TARGETS.indexOf(from) + 1]
  await page.keyboard.press('ArrowDown')
  const moved = await page.evaluate(() => document.activeElement?.getAttribute('data-target'))
  if (moved !== expected) problems.push(`${label}: ArrowDown in the share menu moved focus from ${from} to ${moved}, not ${expected}`)
  await page.keyboard.press('Escape')
  const closed = await page.evaluate(() => ({
    open: !!document.querySelector('.share-menu'),
    focusOnShare: document.activeElement?.classList.contains('results-share') ?? false,
    phase: window.__SC_TEST__.phase(),
  }))
  if (closed.open) problems.push(`${label}: Esc left the share menu open`)
  if (!closed.focusOnShare) problems.push(`${label}: Esc did not return focus to Share`)
  if (closed.phase !== 'results') problems.push(`${label}: the share menu keys left the results screen (${closed.phase})`)
  if (download) {
    const reopen = await clickWhenHit(page, '.results-share', `${label}: reopen Share`, 30000)
    if (reopen) problems.push(reopen)
    const [file] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }).catch(() => null),
      clickWhenHit(page, '.share-menu[data-side] [data-target="image_download"]', `${label}: click Save image`, 10000).then((p) => p && problems.push(p)),
    ])
    if (!file) problems.push(`${label}: Save image started no download`)
    else if (file.suggestedFilename() !== download) problems.push(`${label}: Save image saved ${file.suggestedFilename()}, not ${download}`)
    const after = await page.waitForFunction(() => !document.querySelector('.share-menu'), null, { timeout: 5000, polling: 100 }).then(() => true, () => false)
    if (!after) problems.push(`${label}: the share menu stayed open after Save image`)
  }
  return { problems, targets: { side: m.side, box: m.box, targets } }
}

/** Results buttons inside the viewport, none overlapping another, each at least the 44 px touch target. */
export async function resultsActionsProblems(page, label) {
  const r = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.results-actions button')]
      .filter((b) => !b.closest('.share-menu'))
      .map((b) => ({ name: b.textContent, r: b.getBoundingClientRect() }))
      .filter((b) => b.r.width > 0)
    const screen = document.querySelector('.results-screen')
    return {
      vw: window.innerWidth,
      vh: screen ? screen.getBoundingClientRect().top + screen.clientTop + screen.clientHeight : window.innerHeight, // a phone's screen stops over the sound button
      hScroll: screen ? screen.scrollWidth > screen.clientWidth : true,
      boxes: boxes.map((b) => ({ name: b.name, left: b.r.left, top: b.r.top, right: b.r.right, bottom: b.r.bottom })),
    }
  })
  const problems = []
  if (r.hScroll) problems.push(`${label}: the results screen scrolls sideways`)
  for (const [i, a] of r.boxes.entries()) {
    if (a.left < 0 || a.top < 0 || a.right > r.vw || a.bottom > r.vh)
      problems.push(`${label}: results button ${a.name} leaves the ${r.vw}x${r.vh} viewport`)
    if (a.bottom - a.top < 44) problems.push(`${label}: results button ${a.name} under the 44 px touch target`)
    for (const b of r.boxes.slice(i + 1)) {
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
        problems.push(`${label}: results buttons ${a.name} and ${b.name} overlap`)
    }
  }
  return problems
}

/** The corner's sound button (#3020) is up, and covers no button on the results at any scroll position; what the screen's own edge clips isn't covered. */
export async function soundButtonProblems(page, label) {
  const covered = await page.evaluate(() => {
    const screen = document.querySelector('.results-screen')
    const sound = document.querySelector('.mute-button').getBoundingClientRect()
    if (sound.width < 44 || sound.bottom > window.innerHeight || sound.right > window.innerWidth) return ['nothing: it is off screen or under 44 px']
    const from = screen.scrollTop
    const end = screen.scrollHeight - screen.clientHeight
    const names = new Set()
    for (let y = 0; y < end + 10; y += 10) {
      screen.scrollTop = y
      const edge = screen.getBoundingClientRect()
      for (const b of screen.querySelectorAll('button')) {
        const r = b.getBoundingClientRect()
        const right = Math.min(r.right, edge.left + screen.clientWidth)
        const bottom = Math.min(r.bottom, edge.top + screen.clientHeight)
        if (r.left < sound.right && sound.left < right && r.top < sound.bottom && sound.top < bottom) names.add(b.textContent || b.getAttribute('aria-label'))
      }
    }
    screen.scrollTop = from
    return [...names]
  })
  return covered.length ? [`${label}: the sound button covers ${covered.join(', ')} on the results`] : []
}
