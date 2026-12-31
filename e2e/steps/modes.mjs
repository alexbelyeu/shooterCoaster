/** Modes: the ending and its house rules, the daily, Boss Rush, the Grand Tour. */
import path from 'node:path'
import { offScreen, waitFrames, waitVisible } from '../pageChecks.mjs'
import { OUT, SHOT_TIMEOUT } from '../smokeConfig.mjs'
import { NOT_LOADED, nextSpawnDigest, pollUntil, startLevelReady } from './level.mjs'
import { GHOST_AT, ghostAimingAt, ghostSeenProblems, readGhost } from './play.mjs'
import { ONLINE_ENDPOINT, readBoard, resultsActionsProblems, revealStall, scoreCardProblems, stubOnlineBoard } from './results.mjs'
import { FLIGHT_STEP_S, flyOut } from './target.mjs'

/** Most level seconds a frame may take of a ride to a held second: 4 frames a second of it, however slow the runner. */
const LEVEL_STEP_S = 0.25

/**
 * #2486, in a context whose save has seen the ending: Back before a held level core arrives stays on the title; the reload
 * for a failed park chunk waits for the ending to close; Enter held since the plate doesn't click the focused Levels button.
 */
async function endingLoadsCheck(ctx) {
  const problems = []
  const page = await ctx.newPage()
  let release
  const held = new Promise((r) => (release = r))
  await page.route(/\/LevelScene-[^/]*\.js$/, async (route) => {
    await held
    await route.continue()
  })
  await page.route(/\/world-themePark-[^/]*\.js$/, (route) => route.abort())
  const pageCheck = page.waitForResponse((r) => new URL(r.url()).pathname === '/' && r.request().resourceType() === 'fetch', { timeout: 60000 }).catch(() => null)
  await page.goto(page.context().pages()[0].url())
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const toWall = () => page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))

  await toWall()
  await page.locator('.level-select-ending').click({ timeout: 30000 })
  await page.locator('.level-select-back').click({ timeout: 30000 })
  const core = page.waitForResponse(/\/LevelScene-/, { timeout: 30000 })
  release()
  await (await core).finished()
  await page.waitForTimeout(1000)
  const late = await page.evaluate(() => ({ phase: window.__SC_TEST__.phase(), ending: !!document.querySelector('.ending') }))
  if (late.phase !== 'title' || late.ending) return [`the level core arriving after Back opened the ending: ${JSON.stringify(late)}`]

  await toWall()
  await page.locator('.level-select-ending').focus({ timeout: 30000 })
  await page.keyboard.down('Enter')
  await page.waitForSelector('.ending[data-open="true"]', { timeout: 30000 }).catch(() => problems.push('the ending never opened without its park chunk'))
  const focused = await page.evaluate(() => document.activeElement?.className ?? '')
  if (!focused.includes('ending-levels')) problems.push(`the open ending's focus is on "${focused}", not Levels`)
  await page.keyboard.down('Enter')
  if (!(await pageCheck)) problems.push('the failed park chunk never had the page checked')
  await page.waitForTimeout(1000)
  if (!(await page.locator('.ending').count())) problems.push('a held Enter closed the ending, or the page reloaded over it')
  await page.keyboard.up('Enter')
  const reloaded = page.waitForEvent('load', { timeout: 30000 }).catch(() => problems.push('the page never reloaded once the ending closed'))
  await page.keyboard.press('Escape')
  await reloaded
  return problems
}

/**
 * The campaign's ending (#2464), reopened from the level select of a save that has seen it (`ending-<page>-<size>.png`): on a
 * desktop to its own end, on an upright phone left by a tap, a key and, on the reduced-motion still page, a tap.
 */
export async function endingCheck(newPage, levels) {
  const problems = []
  const savedScores = Object.fromEntries(levels.map((l, i) => [l.id, { level: l.id, score: 9000 + i * 750, maxScore: 1, stars: 1 + (i % 3), timestamp: 0 }]))
  const stars = Object.values(savedScores).reduce((sum, s) => sum + s.stars, 0)
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  // The pages turn on their own clock and a slow runner's screenshot can outlast one: each is noted in the page as it comes up.
  const open = async () => {
    await page.evaluate(() => {
      const seen = (window.__endingSeen = {})
      const note = () => {
        const at = document.querySelector('.ending[data-open="true"]')?.dataset.page
        if (!at) return
        // A page counts as seen when it opens; its total is kept once it is on the page, so a note taken a frame early never stands for it.
        seen[at] ??= ''
        seen[at] ||= document.querySelector('.ending-total')?.textContent ?? ''
      }
      window.__endingWatch?.disconnect()
      window.__endingWatch = new MutationObserver(note)
      window.__endingWatch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-page', 'data-open'] })
    })
    await page.locator('.level-select-ending').click({ timeout: 30000 }).catch((e) => problems.push(`the ending's plate: ${e.message}`))
    await page.waitForFunction(() => Object.keys(window.__endingSeen).length > 0, null, { timeout: 30000 }).catch(() => problems.push('the ending never opened'))
  }
  const shot = async (at, size, settleMs) => {
    await page.waitForFunction((p) => p in window.__endingSeen, at, { timeout: 30000 }).catch(() => problems.push(`${size}: no ${at} page`))
    await page.waitForTimeout(settleMs)
    await page.screenshot({ path: path.join(OUT, `ending-${at}-${size}.png`), timeout: SHOT_TIMEOUT })
  }
  const total = async (at) => {
    const text = await page.evaluate((p) => window.__endingSeen[p] ?? '', at)
    if (!text.startsWith(`${stars} of ${levels.length * 3} stars`)) problems.push(`the ${at} page counts "${text}", the save has ${stars} stars`)
    return text
  }
  const closed = async (how) => {
    await page.waitForSelector('.level-select', { timeout: 30000 }).catch(() => problems.push(`${how} did not end on the level select`))
    const phase = await page.evaluate(() => window.__SC_TEST__.phase())
    if (phase !== 'levelSelect') problems.push(`${how} went on to ${phase}`)
  }

  await page.evaluate((state) => localStorage.setItem('shootercoaster-scores', JSON.stringify({ state, version: 0 })), { savedScores, endingSeen: true })
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  await open()
  await shot('goodnight', 'desktop', 1200)
  await shot('worlds', 'desktop', 3500)
  await shot('left', 'desktop', 1200)
  const figures = await total('left')
  await closed('the last page')
  const wall = await page.evaluate(() => {
    const bottom = () => Math.max(...[...document.querySelectorAll('.level-card')].map((c) => c.getBoundingClientRect().bottom))
    const plate = document.querySelector('.level-select-ending')
    const withPlate = bottom()
    plate.style.display = 'none'
    const without = bottom()
    plate.style.display = ''
    return { withPlate, without }
  })
  if (Math.abs(wall.withPlate - wall.without) > 1) problems.push(`the ending's plate moves the 1280x720 wall: ${JSON.stringify(wall)}`)
  for (const width of [744, 960, 1024, 1180, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    const hook = await page.evaluate(() => document.querySelector('.prize-hook').getBoundingClientRect().width)
    if (hook < 13) problems.push(`the ending's plate squeezes the prize shelf at ${width} px: a hook is ${hook.toFixed(1)} px wide, expected 13`)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await open()
  await shot('goodnight', 'phone', 1200)
  await page.mouse.click(195, 300)
  await closed('a tap')
  await open()
  await page.keyboard.press('Escape')
  await closed('Escape')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open()
  await shot('still', 'phone', 1200)
  await total('still')
  await page.mouse.click(195, 300)
  await closed('a tap on the still page')

  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  problems.push(...(await endingLoadsCheck(ctx)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'ending', ok: problems.length === 0, problems, errors, ending: { figures, wall } }
}

/**
 * A shared link's dare (#2559, `dare-*.png` at 960x540, 390x844 and 844x390) on a world the visitor hasn't opened: the title says it, PLAY
 * rides it with the sender's seed, the HUD and results answer it, Replay keeps it, Levels drops it and the save stays as it was.
 * Then the way past it, and a broken link's ordinary title. `problems` comes from `runStep`, which keeps them if a later line throws.
 */
export async function dareCheck(newPage, levels, problems = []) {
  const { id, name } = levels[4]
  const { page, ctx, errors } = await newPage(`e2e=1&quality=low&dare=${id}.9000.4242`)
  const both = async (shot) => {
    for (const [size, width, height] of [['phone', 390, 844], ['landscape', 844, 390], ['desktop', 960, 540]]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      const spill = await offScreen(page, '.title-screen > *, .results-dare, .results-panel, .hud-best')
      if (spill.length) problems.push(`${shot} at ${width}x${height}: ${spill.join(', ')} off the screen`)
      await page.screenshot({ path: path.join(OUT, `dare-${shot}-${size}.png`), timeout: SHOT_TIMEOUT })
    }
  }
  const says = async (sel, want) => {
    const text = await page.locator(sel).first().textContent({ timeout: 30000 }).catch(() => null)
    if (!text?.includes(want)) problems.push(`${sel} says ${JSON.stringify(text)}, expected "${want}"`)
  }
  const kept = () =>
    page.evaluate(() => {
      const { savedScores, savedMedals, leaderboards, lastLevel } = JSON.parse(localStorage.getItem('shootercoaster-scores')).state
      return JSON.stringify({ savedScores, savedMedals, leaderboards, lastLevel })
    })
  // Under the hook a Replay is `playing` at once, with the last results still fading out over it: ending the run then reads and
  // clicks those, and a results screen already left ignores its Levels (#2645).
  const ride = async (what) => {
    await page
      .waitForFunction(() => window.__SC_TEST__.phase() === 'playing' && !document.querySelector('.results-screen'), null, { timeout: 90000, polling: 100 })
      .catch(async () => problems.push(`${what}: never playing with the last results gone (${await revealStall(page)})`))
    const run = await page.evaluate(() => ({ ...window.__SC_TEST__.stats(), mode: window.__SC_TEST__.daily().runMode }))
    if (run.currentLevel !== id || run.runSeed !== 4242 || run.mode.beat !== 9000 || !run.mode.guest) problems.push(`${what} rode ${run.currentLevel} seed ${run.runSeed} ${JSON.stringify(run.mode)}`)
  }
  const finish = async (score) => {
    await page.evaluate((s) => {
      window.__SC_TEST__.setScore(s)
      window.__SC_TEST__.endLevel()
    }, score)
    await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the results never settled'))
  }

  await page.waitForSelector('.title-skip-dare', { timeout: 30000 }).catch(() => problems.push('the title offers no way past the dare'))
  await page.waitForTimeout(2500)
  await says('.title-tagline', `Beat 9,000 on ${name}.`)
  await both('title')
  await page.keyboard.press('Enter')
  await ride('Enter on the title')
  await says('.hud-best', '9,000 to beat')
  await both('hud')
  await finish(8680)
  await says('.results-dare', '9,000 still stands. You were 320 short.')
  await both('results')
  await page.locator('.results-actions button', { hasText: 'Replay' }).click()
  await ride('Replay')
  await finish(9100)
  await says('.results-dare', 'You beat 9,000 by 100.')
  const save = await kept()
  if (save !== '{"savedScores":{},"savedMedals":{},"leaderboards":{},"lastLevel":null}') problems.push(`a guest ride saved ${save}`)
  await page.locator('.results-actions button', { hasText: 'Levels' }).click()
  const card = await page.waitForSelector(`.level-card[data-level="${id}"]`, { timeout: 30000 }).catch(() => null)
  if (!card) problems.push(`Levels never opened the level select (${await revealStall(page)})`)
  else if (!(await card.isDisabled())) problems.push(`the dare opened ${id}`)
  await page.evaluate(() => window.__SC_TEST__.setPhase('title'))
  await page.waitForSelector('.title-screen', { timeout: 30000 })
  if (await page.locator('.title-skip-dare').count()) problems.push('the title still offers the dare after the level select')

  await page.reload({ waitUntil: 'load' })
  await page.locator('.title-skip-dare').click({ timeout: 30000 }).catch((e) => problems.push(`Skip the Dare: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__?.phase() === 'playing', null, { timeout: 90000, polling: 100 }).catch(() => problems.push('Skip the Dare started nothing'))
  const own = await page.evaluate(() => ({ level: window.__SC_TEST__.stats().currentLevel, mode: window.__SC_TEST__.daily().runMode }))
  if (own.level !== levels[0].id || 'beat' in own.mode) problems.push(`Skip the Dare rode ${JSON.stringify(own)}`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()

  const broken = await newPage(`e2e=1&quality=low&dare=${encodeURIComponent(`${id}.999999.1<img src=x>`)}`)
  await broken.page.waitForSelector('.title-play', { timeout: 30000 })
  if (await broken.page.locator('.title-skip-dare').count()) problems.push('a broken link offers a dare')
  errors.push(...broken.errors, ...(await broken.page.evaluate(() => window.__SC_TEST__.errors)))
  await broken.ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'dare', ok: problems.length === 0, problems, errors, dare: `${id} rode as a guest, beaten on the replay` }
}

/**
 * Pass the gun (#2623, `pass-*.png` at 390x844, 844x390 and 960x540): set up from the level wall by keyboard, a two-player round to the board
 * (the next turn by gamepad), the same seed for both, the save untouched, Again turned round on a new seed, and a reload that leaves nothing.
 */
export async function passGunCheck(newPage) {
  const problems = []
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  // A ride done, so there is a save to leave alone and a second world to pick.
  await page.evaluate(() => {
    const savedScores = { level1: { level: 'level1', score: 900, maxScore: 1, stars: 1, timestamp: 0 } }
    localStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { savedScores }, version: 0 }))
  })
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  const shots = async (name) => {
    for (const [size, width, height] of [['phone', 390, 844], ['landscape', 844, 390], ['desktop', 960, 540]]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(300)
      const spill = await offScreen(page, '.results-panel, .results-panel button, .results-panel input')
      if (spill.length) problems.push(`${name} at ${width}x${height}: ${spill.join(', ')} off the screen`)
      await page.screenshot({ path: path.join(OUT, `pass-${name}-${size}.png`), timeout: SHOT_TIMEOUT })
    }
  }
  const save = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k.startsWith('shootercoaster-')).sort()))
  const playing = async (what) => {
    await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 90000, polling: 100 }).catch(() => problems.push(`${what}: never playing`))
    return page.evaluate(() => ({ seed: window.__SC_TEST__.stats().runSeed, level: window.__SC_TEST__.stats().currentLevel, mode: window.__SC_TEST__.daily().runMode }))
  }
  const finish = async (score, kind) => {
    await page.evaluate((s) => {
      window.__SC_TEST__.setScore(s)
      window.__SC_TEST__.endLevel()
    }, score)
    await page.waitForSelector(`[data-pass="${kind}"][data-ready="true"]`, { timeout: 60000 }).catch(() => problems.push(`no ${kind} after ${score}`))
  }
  const title = async (want) => {
    const text = await page.locator('#results-title').textContent({ timeout: 30000 }).catch(() => null)
    if (text !== want) problems.push(`the board says ${JSON.stringify(text)}, expected "${want}"`)
  }

  await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
  await page.waitForSelector('.level-select-pass', { timeout: 30000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: path.join(OUT, 'pass-wall.png'), timeout: SHOT_TIMEOUT })
  await page.locator('.level-select-pass:not(.level-select-book)').focus()
  await page.screenshot({ path: path.join(OUT, 'pass-way-in.png'), timeout: SHOT_TIMEOUT })
  await page.keyboard.press('Enter')
  await page.locator('.pass-count button', { hasText: '4' }).click({ timeout: 30000 })
  await page.waitForTimeout(600)
  await shots('setup')
  const world = () => page.locator('.pass-world p').getAttribute('data-world')
  const opened = await world()
  await page.locator('.pass-world button').last().click()
  if ((await world()) === opened) problems.push('the world arrow turned nothing')
  await page.locator('.pass-world button').first().click()
  await page.locator('.pass-count button', { hasText: '2' }).click()
  await page.locator('.pass-names input').first().focus()
  // The mute key (S) typed into a name box is a letter, not a mute.
  await page.keyboard.type('s')
  await page.keyboard.press('Backspace')
  if ((await page.locator('.mute-button').getAttribute('aria-label')) !== 'Mute') problems.push('typing an S in a name box muted the game')
  await page.keyboard.type('ace')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  const names = await page.evaluate(() => [...document.querySelectorAll('.pass-names input')].map((i) => i.value))
  if (names.join() !== 'ACE,BAA') problems.push(`the name boxes hold ${names}`)
  await page.locator('.pass-setup .fair-go').click()

  const first = await playing('the first turn')
  const before = await save()
  if (!before.includes('level1')) problems.push('there is no save to leave alone')
  if (first.level !== opened) problems.push(`the round rode ${first.level}, the board said ${opened}`)
  if (first.mode.names?.join() !== 'ACE,BAA') problems.push(`the round started as ${JSON.stringify(first.mode)}`)
  await finish(8680, 'card')
  await title("BAA, You're Up")
  await shots('card')
  if ((await page.evaluate(() => window.__SC_TEST__.phase())) !== 'results') problems.push('the next turn started on its own')
  await page.evaluate(() => {
    window.__pad = { connected: true, mapping: 'standard', index: 0, id: 'pad', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad] })
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  await waitFrames(page, 3, { maxMs: 20000 })
  await page.evaluate(() => (window.__pad.buttons[0] = { pressed: true, touched: true, value: 1 }))
  await waitFrames(page, 3, { maxMs: 20000 })
  await page.evaluate(() => (window.__pad.connected = false))

  const second = await playing('the second turn')
  if (second.seed !== first.seed || second.level !== first.level || second.mode.beat !== 8680) problems.push(`turn two rode ${JSON.stringify(second)}, turn one ${JSON.stringify(first)}`)
  const beat = await page.locator('.hud-best').textContent({ timeout: 30000 }).catch(() => null)
  if (!beat?.includes('8,680')) problems.push(`the HUD's score to beat is ${JSON.stringify(beat)}`)
  await finish(9100, 'board')
  await title('BAA Wins!')
  await shots('board')
  const rows = await page.locator('.pass-board li').allTextContents()
  if (rows.join() !== '1BAA9,100,2ACE8,680') problems.push(`the board reads ${rows}`)
  if ((await save()) !== before) problems.push('the round changed the save')

  await page.keyboard.press('Enter')
  const again = await playing('Again')
  if (again.seed === first.seed || again.mode.order?.join() !== '1,0' || again.mode.scores?.length) problems.push(`Again rode ${JSON.stringify(again)}`)
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('.title-play', { timeout: 30000 }).catch(() => problems.push('a reload mid-round did not come back on the title'))
  if ((await save()) !== before) problems.push('a reload mid-round left something in the save')

  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'passGun', ok: problems.length === 0, problems, errors, passGun: 'two players, one seed, the save untouched' }
}

/**
 * A house rule called on a finished ride (#2516, `rule-*.png`): no switch before the ending, then by gamepad from the board to a ride
 * under the rule, whose results leave the campaign's save, boards and ghosts as they were; Replay keeps it, Levels drops it.
 */
export async function calledRuleCheck(newPage, levels) {
  const problems = []
  const savedScores = Object.fromEntries(levels.map((l, i) => [l.id, { level: l.id, score: 9000, maxScore: 1, stars: 1 + (i % 3), timestamp: 0 }]))
  const { page, ctx, errors } = await newPage('e2e=1&quality=low&countdown=1&seed=1337')
  const shot = (name) => page.screenshot({ path: path.join(OUT, `rule-${name}.png`), timeout: SHOT_TIMEOUT })
  const wall = async (state) => {
    await page.evaluate((s) => localStorage.setItem('shootercoaster-scores', JSON.stringify({ state: s, version: 0 })), state)
    await page.reload({ waitUntil: 'load' })
    await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    await page.waitForSelector('.level-card', { timeout: 30000 })
    return page.locator('.level-rule').count()
  }
  const kept = () =>
    page.evaluate(() => {
      const { savedRuleScores, lastLevel, ...rest } = JSON.parse(localStorage.getItem('shootercoaster-scores')).state
      return JSON.stringify([rest, Object.keys(localStorage).filter((k) => k.startsWith('shootercoaster-ghost'))])
    })
  const tap = async (button) => {
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: true, touched: true, value: 1 }), button)
    await waitFrames(page, 3, { maxMs: 20000 })
    await page.evaluate((b) => (window.__pad.buttons[b] = { pressed: false, touched: false, value: 0 }), button)
    await waitFrames(page, 3, { maxMs: 20000 })
  }
  const PAD = { a: 0, up: 12, down: 13, right: 15 }
  const phaseIs = (phase) => page.waitForFunction((p) => window.__SC_TEST__.phase() === p, phase, { timeout: 90000, polling: 100 }).catch(() => problems.push(`called rule: never reached ${phase}`))
  const mode = () => page.evaluate(() => window.__SC_TEST__.daily().runMode)

  await page.setViewportSize({ width: 960, height: 540 })
  const before = await wall({ savedScores, endingSeen: false })
  if (before !== 0) problems.push(`${before} house rule switches before the ending, expected none`)
  const open = await wall({ savedScores, endingSeen: true })
  const finished = Object.keys(savedScores).length
  if (open !== finished) problems.push(`${open} house rule switches after the ending, expected ${finished}`)

  await page.evaluate(() => {
    const off = () => ({ pressed: false, touched: false, value: 0 })
    window.__pad = { id: 'stub', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, off) }
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [window.__pad] })
    window.dispatchEvent(new Event('gamepadconnected'))
  })
  await page.locator('.gun-finish-plate').focus()
  await tap(PAD.right)
  if (!(await page.evaluate(() => document.activeElement?.matches('.level-select-ending')))) problems.push('the gamepad never got from the gun plate to the ending')
  const card = page.locator('.level-card[data-level="level1"]')
  await card.focus()
  await tap(PAD.up)
  await tap(PAD.a)
  const called = await card.getAttribute('aria-label')
  if (!called?.includes('House rule: a Showstopper every 25')) problems.push(`the gamepad called no rule on level1: ${called}`)
  await shot('select-desktop')
  await page.setViewportSize({ width: 844, height: 390 })
  await shot('select-landscape')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('select-phone')
  await tap(PAD.down)
  const save = await kept()
  await tap(PAD.a)
  await page.waitForSelector('.house-rule', { timeout: 90000 }).catch(() => problems.push('no house rule over the start'))
  await shot('start-phone')
  await page.setViewportSize({ width: 960, height: 540 })
  await shot('start-desktop')
  const run = await mode()
  if (run?.mode !== 'campaign' || run.rule?.id !== 'showstopper') problems.push(`the board started ${JSON.stringify(run)}, expected level1 under the showstopper rule`)
  await phaseIs('playing')
  await page.evaluate(() => {
    window.__SC_TEST__.setScore(12345)
    window.__SC_TEST__.endLevel()
  })
  await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the ruled results never settled'))
  await page.waitForTimeout(500)
  await shot('results-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('results-phone')
  const text = (await page.locator('.results-screen').textContent()) ?? ''
  for (const line of ['House rule: a Showstopper every 25', 'Prizes and boards stay put', '12,345 is your best under this rule on this device'])
    if (!text.includes(line)) problems.push(`the ruled results don't say "${line}"`)
  if (await page.locator('.results-board').count()) problems.push('the ruled results show a board')
  if ((await kept()) !== save) problems.push(`a ruled ride changed the campaign's save: ${await kept()}`)
  await page.locator('.results-actions button', { hasText: 'Replay' }).click()
  await phaseIs('playing')
  if ((await mode())?.rule?.id !== 'showstopper') problems.push('Replay dropped the house rule')
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  await page.waitForFunction(() => document.querySelector('.results-actions')?.dataset.shown === 'true', null, { timeout: 60000, polling: 250 }).catch(() => {})
  await page.locator('.results-actions button', { hasText: 'Levels' }).click()
  await page.waitForSelector('.level-rule', { timeout: 30000 }).catch(() => {})
  if (await page.locator('.level-rule:not([data-rule="none"])').count()) problems.push('Levels kept the house rule')
  const picked = () => page.locator('.level-slot:has([data-level="level1"]) .level-rule').getAttribute('data-rule')
  await page.locator('.level-slot:has([data-level="level1"]) .level-rule').click()
  if ((await picked()) !== 'showstopper') problems.push(`a click called ${await picked()}, expected showstopper`)
  await card.focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  if ((await picked()) !== 'spread') problems.push(`the keyboard called ${await picked()}, expected spread`)
  // One Chain (#2566), four presses on: a chain of the test's own lapses, and the ride ends itself, on its results.
  await page.setViewportSize({ width: 960, height: 540 })
  for (let i = 0; i < 4; i++) await page.locator('.level-slot:has([data-level="level1"]) .level-rule').click()
  if ((await picked()) !== 'oneChain') problems.push(`six presses called ${await picked()}, expected oneChain`)
  await shot('chain-select')
  await card.click()
  await page.waitForSelector('.house-rule', { timeout: 90000 }).catch(() => problems.push('no house rule over a One Chain start'))
  await shot('chain-start')
  await phaseIs('playing')
  await page.evaluate(() => window.__SC_TEST__.autoFire(true, 4))
  await page.waitForFunction(() => window.__SC_TEST__.stats().combo >= 4, null, { timeout: 90000, polling: 100 }).catch(() => problems.push('One Chain: no ×2 chain'))
  await page.evaluate(() => window.__SC_TEST__.autoFire(false))
  await phaseIs('results')
  await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the One Chain results never settled'))
  await page.waitForTimeout(500)
  await shot('chain-results')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('chain-results-phone')
  const lasted = await page.locator('.results-next').textContent()
  if (!/You lasted \d+ seconds/.test(lasted ?? '')) problems.push(`the One Chain results say "${lasted}", not how long it lasted`)
  // The Mirror Ride (#2652), eight presses on: a mouse on an enemy where the flipped picture shows it hits it.
  await page.setViewportSize({ width: 960, height: 540 })
  await page.locator('.results-actions button', { hasText: 'Levels' }).click()
  await page.waitForSelector('.level-rule', { timeout: 30000 }).catch(() => {})
  for (let i = 0; i < 8; i++) await page.locator('.level-slot:has([data-level="level1"]) .level-rule').click()
  if ((await picked()) !== 'mirror') problems.push(`eight presses called ${await picked()}, expected mirror`)
  const mirrored = await mirrorTellingShot(page, 3, async () => {
    await card.click()
    await phaseIs('playing')
  }, (x, y) => page.mouse.click(x, y))
  await shot('mirror-ride')
  if (!mirrored.hits) problems.push(`Mirror Ride: a click on an enemy hit nothing (${JSON.stringify(mirrored)})`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'calledRule', ok: problems.length === 0, problems, errors, calledRule: { run: run?.rule?.id ?? null, switches: open } }
}

/**
 * Race your best (#2944, `race-*.png` at 960x540 and 390x844): level 1 ridden against a saved best and its timeline. The line
 * under the score reads behind, then the moment in front, then ahead, holds through points and a pause until the next
 * second, and moves nothing under reduced motion, which the page's class must follow on and off (#3238); a pause inside the moment doesn't drop it in again (#2958), a second
 * lead does; the results name the stretch that decided it and save the new
 * timeline; a damaged one leaves the plain best.
 */
export async function raceCheck(newPage) {
  const problems = []
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  const id = 'level1'
  const key = `shootercoaster-ghost:pace:${id}`
  // 3,000 points at second 3, the last 99 at the end.
  const best = Array.from({ length: 61 }, (_, s) => (s < 3 ? 0 : s < 60 ? 3000 : 3099))
  const line = () => page.locator('.hud-best').textContent({ timeout: 30000 }).catch(() => null)
  const says = async (want, when) => {
    const text = await line()
    if (text !== want) problems.push(`${when} the line reads "${text}", expected "${want}"`)
  }
  const setScore = (score) => page.evaluate((s) => window.__SC_TEST__.setScore(s), score)
  // With no shot fired, the score is what `setScore` makes it.
  const rideTo = async (at) => {
    await page.evaluate(([t, step]) => Object.assign(window.__SC_TEST__, { timerStepMax: step, stopAtLevelTime: t }), [at, LEVEL_STEP_S])
    await page
      .waitForFunction((t) => window.__SC_TEST__.rideLevelTime() >= t, at, { timeout: 60000, polling: 50 })
      .catch(() => problems.push(`the ride never reached second ${at}`))
    await waitFrames(page, 2, { maxMs: 8000 })
  }
  const pauseAndResume = async () => {
    await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
    await page.waitForSelector('.pause-card', { timeout: 30000 })
    await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
    await page.waitForFunction(() => !document.querySelector('.pause-card'), null, { timeout: 30000 }).catch(() => {})
  }
  const shots = async (name) => {
    for (const [size, width, height] of [['phone', 390, 844], ['desktop', 960, 540]]) {
      await page.setViewportSize({ width, height })
      await waitFrames(page, 3, { maxMs: 8000 })
      await page.waitForTimeout(500)
      await page.screenshot({ path: path.join(OUT, `race-${name}-${size}.png`), timeout: SHOT_TIMEOUT })
      const spill = await offScreen(page, '.hud-best, .results-panel')
      if (spill.length) problems.push(`${name} ${size}: ${JSON.stringify(spill)} off the screen`)
    }
  }

  // Waits for the page's own class too: it follows a render after the media query's change event (#3069).
  const setReducedMotion = async (on) => {
    const from = await page.evaluate(() => window.__SC_TEST__.frames)
    await page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' })
    const followed = await page
      .waitForFunction((want) => document.documentElement.classList.contains('reduce-motion') === want, on, { timeout: 30000, polling: 50 })
      .then(() => true, () => false)
    if (followed) return
    const seen = await page.evaluate((f) => ({
      mediaQuery: matchMedia('(prefers-reduced-motion: reduce)').matches,
      setting: JSON.parse(localStorage.getItem('shootercoaster-settings'))?.state.reducedMotion ?? null,
      class: document.documentElement.className,
      framesSince: window.__SC_TEST__.frames - f,
    }), from)
    problems.push(`reduced motion never ${on ? 'went on' : 'came off'}: ${JSON.stringify(seen)}`)
  }

  await page.setViewportSize({ width: 960, height: 540 })
  await page.evaluate(([lid, k, pace]) => {
    window.__SC_TEST__.setSavedScores({ [lid]: { level: lid, score: 3099, maxScore: 1, stars: 1, timestamp: 0 } })
    localStorage.setItem(k, JSON.stringify(pace))
    window.__SC_TEST__.stopAtLevelTime = 0.5
  }, [id, key, best])
  if (!(await startLevelReady(page, id))) problems.push(NOT_LOADED(id))
  await rideTo(0.5)
  await says('Best 3,099', 'before either run scores')
  await setScore(1000)
  await rideTo(5.5)
  await says('2,000 behind your best', 'at second 5')
  await shots('behind')
  await setScore(3120)
  await waitFrames(page, 3, { maxMs: 8000 })
  await says('2,000 behind your best', 'on points scored within the second')
  await setReducedMotion(true)
  await rideTo(6.5)
  await says("You're in front by 120!", 'on taking the lead')
  const style = (prop) => page.evaluate((p) => getComputedStyle(document.querySelector('.hud-best'))[p], prop)
  const motion = () => style('animationName')
  const still = await motion()
  if (still !== 'none') problems.push(`the lead plays ${still} under reduced motion`)
  await setReducedMotion(false)
  const moving = await motion()
  if (moving !== 'fair-hook-drop') problems.push(`the lead plays "${moving}", expected fair-hook-drop`)
  await shots('front')
  const gilt = await style('color')
  await pauseAndResume()
  await says("You're in front by 120!", 'after a pause inside the moment')
  const replayed = await motion()
  if (replayed !== 'none') problems.push(`a pause inside the moment plays ${replayed} again`)
  const resumedIn = await style('color')
  if (resumedIn !== gilt) problems.push(`a pause inside the moment turns the line from ${gilt} to ${resumedIn}`)
  await setScore(2900)
  await rideTo(7.5)
  await says('100 behind your best', 'on losing the lead')
  await setScore(3120)
  await rideTo(8.5)
  await says("You're in front by 120!", 'on taking the lead back')
  const again = await motion()
  if (again !== 'fair-hook-drop') problems.push(`the second lead plays "${again}", expected fair-hook-drop`)
  await rideTo(11.5)
  await says('120 ahead of your best', 'at second 11')
  await shots('ahead')
  await pauseAndResume()
  await says('120 ahead of your best', 'after a pause')

  const finish = async (score) => {
    await setScore(score)
    await page.evaluate(() => window.__SC_TEST__.endLevel())
    await page.waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 }).catch(() => problems.push('the results never settled'))
    return page.locator('[data-race]').textContent({ timeout: 5000 }).catch(() => null)
  }
  const won = await finish(3200)
  if (!/^You won it with \d+ seconds to go: [\d,]+ in the next ten$/.test(won ?? '')) problems.push(`the results say "${won}" of a race won`)
  await shots('won')
  const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  if (kept?.at(-1) !== 3200 || kept.length !== 13) problems.push(`the new best left the timeline ${JSON.stringify(kept)}`)

  await page.evaluate((k) => {
    window.__SC_TEST__.stopAtLevelTime = 2.5
    localStorage.setItem(k, localStorage.getItem(k).slice(0, 12))
  }, key)
  await startLevelReady(page, id)
  await page.waitForFunction(() => !document.querySelector('.results-screen'), null, { timeout: 30000 }).catch(() => {})
  await setScore(50)
  await rideTo(2.5)
  await says('Best 3,200', 'over a damaged timeline')
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'race', ok: problems.length === 0, problems, errors, race: won }
}

/**
 * Freezes the ride at level second `at` (set before the start, or a slow page rides past it) and `press`es, where the flipped
 * picture shows it, on the near enemy the rider can shoot whose place turned left for right is furthest from any other. The
 * bullet is flown out by the frame; a miss says how big the enemy was, when, and how many frames were drawn (#1203).
 */
export async function mirrorTellingShot(page, at, start, press) {
  await page.evaluate(([t, step]) => Object.assign(window.__SC_TEST__, { rideRate: 1, timerStepMax: step, stopAtLevelTime: t }), [at, LEVEL_STEP_S])
  await start()
  // `sight().levelTime` still holds the last ride's seconds until this one's first frame (#3069).
  await page.waitForFunction((t) => window.__SC_TEST__.rideLevelTime() >= t, at, { timeout: 90000, polling: 100 }).catch(() => {})
  await page.evaluate((s) => {
    window.__SC_TEST__.setTimeScale(0)
    window.__SC_TEST__.bulletStep = s
  }, FLIGHT_STEP_S)
  await waitFrames(page, 3, { maxMs: 8000 })
  const { before, levelTime, point } = await page.evaluate(() => {
    const s = window.__SC_TEST__
    // `shootablePoints` are the camera's, before the picture is flipped.
    const all = s.shootablePoints(50).map((p) => ({ ...p, x: innerWidth - p.x }))
    const room = (p) => Math.min(...all.map((q) => Math.hypot(innerWidth - p.x - q.x, p.y - q.y)))
    return { before: s.combat.hits, levelTime: s.sight().levelTime, point: all.slice(0, 10).sort((a, b) => room(b) - room(a))[0] ?? null }
  })
  if (point) await press(point.x, point.y)
  return { point, levelTime, ...(await flyOut(page, before)) }
}

/** Click the level select's Daily card (#184) and return the run it started and its spawnDigest(). */
async function startDailyFromCard(page, savedScores) {
  await page.evaluate((s) => {
    window.__SC_TEST__.setSavedScores(s)
    window.__SC_TEST__.setPhase('levelSelect')
  }, savedScores)
  if (!(await waitVisible(page, '.level-card-daily'))) return { run: null, digest: null }
  const ticket = await page.locator('.level-card-daily').textContent()
  await page.locator('.level-card-daily').click({ timeout: 30000 })
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const run = await page.evaluate(() => {
    const s = window.__SC_TEST__
    return { ...s.daily(), phase: s.phase(), runSeed: s.stats().runSeed, currentLevel: s.stats().currentLevel }
  })
  return { run, ticket, digest: await nextSpawnDigest(page, null) }
}

/**
 * Kill up to three of the nearest enemies, again every half second until the run has a score (at most `timeoutMs`), so a
 * run ended next is a New best. The daily's level opens with nothing in reach on a slow runner sometimes; a 0 score is
 * no record and sends nothing (the 2026-11-26 nightly's `record null, 0 submission(s)`, #1074). Returns the score.
 */
async function scoreSomething(page, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs
  for (;;) {
    const score = await page.evaluate(() => {
      const s = window.__SC_TEST__
      if (s.stats().score <= 0) s.killNearest(3)
      return s.stats().score
    })
    if (score > 0 || Date.now() > until) return score
    await page.waitForTimeout(500)
  }
}

/**
 * Daily Run (#184): the card starts today's level on today's seed in daily mode, two loads spawn the same,
 * the results say Daily Run / New best with no Next Level, Replay keeps the seed, and campaign saves stay as they were.
 */
export async function dailyCheck(newPage) {
  const problems = []
  const campaign = { level1: { level: 'level1', score: 1000, maxScore: 0, stars: 3, timestamp: 0 } }
  const first = await newPage()
  // #1042: the run starts by fetching the day's World best ghost from the (stubbed) board, which then rides with it.
  const online = await stubOnlineBoard(first.page, { ghost: ghostAimingAt(GHOST_AT) })
  await first.page.evaluate((endpoint) => window.__SC_TEST__.onlineBoard(endpoint), ONLINE_ENDPOINT)
  const a = await startDailyFromCard(first.page, campaign)
  const { run } = a
  if (!run) problems.push('no Daily card on the level select')
  else {
    if (run.phase !== 'playing') problems.push(`the Daily card left the game in "${run.phase}"`)
    if (run.runMode?.mode !== 'daily' || run.runMode.dateKey !== run.dateKey) problems.push(`run mode ${JSON.stringify(run.runMode)}, expected daily ${run.dateKey}`)
    if (run.runSeed !== run.seed) problems.push(`daily run seed ${run.runSeed}, expected dailySeed(${run.dateKey}) = ${run.seed}`)
    if (run.currentLevel !== run.level) problems.push(`daily started ${run.currentLevel}, expected ${run.level}`)
  }
  // #2417: from 2027 the ticket and the results say the day's house rule, and the run is under it.
  const rule = run?.runMode?.rule?.line
  if (run && !!rule !== run.dateKey >= '2027-01-01') problems.push(`the daily of ${run.dateKey} runs under ${JSON.stringify(rule)}`)
  if (rule && !a.ticket?.includes(rule)) problems.push(`the Daily ticket says ${JSON.stringify(a.ticket)}, not the house rule "${rule}"`)
  if (!a.digest) problems.push('spawnDigest() never reported the daily spawns')
  await first.page.waitForFunction(() => document.querySelector('.ghost-crosshair')?.hidden === false, null, { timeout: 8000, polling: 50 }).catch(() => {})
  const worldGhost = await readGhost(first.page)
  await first.page.screenshot({ path: path.join(OUT, 'daily-ghost.png'), timeout: SHOT_TIMEOUT })
  problems.push(...ghostSeenProblems(worldGhost, "the day's World best ghost"))
  if (online.ghostGets.length !== 1 || online.ghostGets[0] !== run?.dateKey)
    problems.push(`daily ghost: fetched for ${JSON.stringify(online.ghostGets)}, expected once for ${run?.dateKey}`)

  // Score something so the day's first result is a new best, then end the run: it goes on the (stubbed) day's World board (#854).
  await first.page.evaluate(() => window.__SC_TEST__.setLeaderboards({}, 'DAY'))
  const firstScore = await scoreSomething(first.page)
  if (!(firstScore > 0)) problems.push(`the daily's first run scored nothing in 20 s (killNearest found no enemy), so its results can't be a New best`)
  await waitFrames(first.page, 2, { maxMs: 20000 })
  await first.page.evaluate(() => window.__SC_TEST__.endLevel())
  const resultsShown = await first.page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await first.page.waitForFunction(() => document.querySelector('.results-board')?.dataset.source === 'today', null, { timeout: 8000, polling: 50 }).catch(() => {})
  await first.page.waitForTimeout(1000)
  await first.page.screenshot({ path: path.join(OUT, 'daily-results.png'), timeout: SHOT_TIMEOUT })
  const world = await readBoard(first.page)
  await first.page.evaluate(() => window.__SC_TEST__.onlineBoard(null))
  const results = await first.page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const s = window.__SC_TEST__
    return {
      mode: el?.dataset.mode ?? null,
      badge: el?.querySelector('.results-badge')?.textContent ?? null,
      message: el?.querySelector('.results-message')?.textContent ?? null,
      record: el?.querySelector('.results-record')?.textContent ?? null,
      stamp: el?.querySelector('.results-stamp')?.textContent ?? null,
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      entry: !!el?.querySelector('.results-initials-ok, .results-board[data-editing]'),
      boards: s.leaderboards().boards,
      score: s.stats().score,
      daily: s.daily(),
      savedScores: JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state?.savedScores ?? null,
    }
  })
  const savedDay = run ? results.daily.savedDaily[run.dateKey] : undefined
  if (!resultsShown) problems.push(`daily results screen never finished its reveal (${await revealStall(first.page)})`)
  if (results.mode !== 'daily' || !results.badge) problems.push(`daily results lack the Daily badge (mode ${results.mode})`)
  if (rule && !results.message?.includes(rule)) problems.push(`daily results say "${results.message}", not the house rule "${rule}"`)
  if (results.score > 0 && results.record !== 'New best') problems.push(`first daily result shows "${results.record}", expected New best`)
  if (results.buttons.includes('Next Level')) problems.push('daily results offer Next Level')
  // #317: a daily never enters the campaign leaderboard and opens no initials entry; #854: its new best goes up once
  // under the last initials, and the board shown is the day's World board.
  if (results.entry) problems.push('daily results open an initials entry')
  const [sent, ...extraPosts] = online.posts
  if (!sent || extraPosts.length || online.gets.length) problems.push(`daily World board: ${online.posts.length} submission(s) and ${online.gets.length} fetch(es), expected 1 submission`)
  else if (sent.daily !== run?.dateKey || sent.level !== run?.level || sent.initials !== 'DAY' || sent.score !== Math.round(results.score))
    problems.push(`daily World board: submitted ${JSON.stringify(sent)}, expected ${run?.level} DAY ${Math.round(results.score)} daily ${run?.dateKey}`)
  else if (typeof sent.ghost !== 'string' || !/^1;\d+;[A-Za-z0-9+/]{4,}$/.test(sent.ghost)) problems.push(`daily World board: submitted no ghost with the run (${String(sent.ghost).slice(0, 40)})`)
  if (world.source !== 'today' || world.rows !== 10 || world.rank !== '1' || world.label !== "The world's top 10 today")
    problems.push(`daily World board not shown from the stub: ${JSON.stringify(world)}`)
  if (Object.keys(results.boards).length) problems.push(`a daily run entered the campaign leaderboards: ${JSON.stringify(results.boards)}`)
  if (!savedDay || savedDay.score !== Math.round(results.score)) problems.push(`today's daily best ${JSON.stringify(savedDay)}, expected score ${Math.round(results.score)}`)
  if (results.daily.streak.count !== 1 || results.daily.streak.lastKey !== run?.dateKey) problems.push(`daily streak ${JSON.stringify(results.daily.streak)}, expected 1 day`)
  // #2625: the finished day is stamped on the week's card and the results say so.
  if (results.daily.stampCard.days.join() !== run?.dateKey || results.stamp !== 'Stamped! 1 of 7 this week.')
    problems.push(`stamp card ${JSON.stringify(results.daily.stampCard)}, results say "${results.stamp}", expected ${run?.dateKey} stamped, 1 of 7`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(campaign)) problems.push(`a daily run changed the campaign saves: ${JSON.stringify(results.savedScores)}`)
  // #272: the daily's share image carries the Daily badge and date (daily-card.png, daily-card-story.png).
  if (run) problems.push(...(await scoreCardProblems(first.page, 'daily', `shootercoaster-${run.level}-${Math.round(results.score)}.png`)).problems)

  // Replay replays the same seed in daily mode.
  await first.page.locator('.results-actions button', { hasText: 'Replay' }).click({ timeout: 10000 }).catch((e) => problems.push(`click Replay: ${e.message}`))
  await first.page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const replay = await first.page.evaluate(() => ({ runSeed: window.__SC_TEST__.stats().runSeed, mode: window.__SC_TEST__.daily().runMode.mode }))
  if (run && (replay.runSeed !== run.seed || replay.mode !== 'daily')) problems.push(`Replay ran seed ${replay.runSeed} (${replay.mode}), expected the daily seed ${run.seed}`)
  const errors = [...first.errors, ...(await first.page.evaluate(() => window.__SC_TEST__.errors))]
  await first.ctx.close()

  // A second load on the same date spawns the same enemies; with the board's API down its new best keeps the local record alone.
  const second = await newPage()
  const down = await stubOnlineBoard(second.page, { down: true })
  await second.page.evaluate((endpoint) => window.__SC_TEST__.onlineBoard(endpoint), ONLINE_ENDPOINT)
  const b = await startDailyFromCard(second.page, {})
  // No ghost from a board that's down, and nothing errors.
  const noGhost = await readGhost(second.page)
  if (noGhost.shown || down.ghostGets.length !== 1) problems.push(`daily ghost with the board's API down: ${down.ghostGets.length} fetch(es), ring ${noGhost.shown ? 'shown' : 'hidden'}; expected 1, hidden`)
  const secondScore = await scoreSomething(second.page)
  if (!(secondScore > 0)) problems.push(`the daily's second load scored nothing in 20 s (killNearest found no enemy), so its results can't be a New best`)
  await waitFrames(second.page, 2, { maxMs: 20000 })
  await second.page.evaluate(() => window.__SC_TEST__.endLevel())
  await second.page
    .waitForFunction(() => document.querySelector('.results-screen')?.getAttribute('data-sequence') === 'done', null, { timeout: 60000, polling: 250 })
    .catch(() => {})
  await second.page.waitForTimeout(1000)
  const offline = await second.page.evaluate(() => ({
    board: !!document.querySelector('.results-board'),
    record: document.querySelector('.results-record')?.textContent ?? null,
    saved: Object.keys(window.__SC_TEST__.daily().savedDaily).length,
  }))
  await second.page.screenshot({ path: path.join(OUT, 'daily-results-offline.png'), timeout: SHOT_TIMEOUT })
  errors.push(...second.errors, ...(await second.page.evaluate(() => window.__SC_TEST__.errors)))
  await second.ctx.close()
  if (down.posts.length !== 1 || offline.board || offline.record !== 'New best' || offline.saved !== 1)
    problems.push(`daily with the board's API down (503): ${down.posts.length} submission(s), ${JSON.stringify(offline)}; expected 1, no board, New best, the local record saved`)
  if (b.run?.runSeed !== run?.seed) problems.push(`second load ran seed ${b.run?.runSeed}, expected ${run?.seed}`)
  if (b.digest !== a.digest) problems.push(`two loads of today's daily spawned differently (${a.digest} vs ${b.digest})`)
  if (errors.length) problems.push(`${errors.length} error(s)`)

  return {
    id: 'daily',
    ok: problems.length === 0,
    problems,
    errors,
    daily: { dateKey: run?.dateKey, level: run?.level, seed: run?.seed, digest: a.digest, digestAgain: b.digest, record: results.record, replaySeed: replay.runSeed, world, offline, worldGhost },
  }
}

/**
 * The run that opens the modes (#2356): with two stars on every ride but one, the Boss Rush ticket names that ride; two stars
 * there open both modes at once (the fullest results), a line for each at desktop and phone size (`modeOpens-*.png`), and the
 * Boss Rush's plate starts it. `bossRushCheck` has a star everywhere open the rush alone.
 */
export async function modeOpensCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  const first = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const [first, ...rest] = s.levels()
    s.setSavedScores(Object.fromEntries(rest.map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 2, timestamp: 0 }])))
    s.setPhase('levelSelect')
    return { id: first.id, name: first.name }
  })
  await waitVisible(page, '.level-card-rush')
  const hint = await page.locator('.level-card-rush .level-card-locked-hint').textContent({ timeout: 10000 }).catch(() => null)
  if (hint !== `Opens with a star on ${first.name}`) problems.push(`the locked Boss Rush ticket reads "${hint}", expected it to name ${first.name}`)
  await page.screenshot({ path: path.join(OUT, 'modeOpens-tickets.png'), timeout: SHOT_TIMEOUT })
  await page.locator(`.level-card[data-level="${first.id}"]`).click({ timeout: 30000 }).catch((e) => problems.push(`click ${first.id}: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  await page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  await page.evaluate(() => {
    window.__SC_TEST__.setScore(12000)
    window.__SC_TEST__.endLevel()
  })
  await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.sequence === 'done', null, { timeout: 60000, polling: 250 })
    .catch(() => problems.push('the results never finished their reveal'))
  await page.keyboard.press('Enter') // signs the board entry
  const desktop = page.viewportSize()
  for (const [name, size] of [['desktop', desktop], ['phone', { width: 390, height: 844 }], ['phone-landscape', { width: 844, height: 390 }]]) {
    await page.setViewportSize(size)
    await page.waitForTimeout(1000)
    await page.locator('.results-opened').first().scrollIntoViewIfNeeded({ timeout: 10000 }).catch(() => {})
    problems.push(...(await resultsActionsProblems(page, `${name} ${size.width}x${size.height}`)))
    await page.screenshot({ path: path.join(OUT, `modeOpens-${name}.png`), timeout: SHOT_TIMEOUT })
  }
  await page.setViewportSize(desktop)
  const opened = await page.evaluate(() => [...document.querySelectorAll('.results-opened')].map((el) => el.dataset.opened))
  if (opened.join() !== 'bossRush,grandTour') problems.push(`the results say ${JSON.stringify(opened)} opened, expected the Boss Rush and the Grand Tour`)
  await page.locator('[data-opened="bossRush"] button').click({ timeout: 30000 }).catch((e) => problems.push(`click the opened Boss Rush: ${e.message}`))
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  const mode = await page.evaluate(() => window.__SC_TEST__.daily().runMode)
  if (mode?.mode !== 'bossRush' || mode.stage !== 0) problems.push(`the results' plate started ${JSON.stringify(mode)}, expected Boss Rush stage 0`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'bossRush-opens', ok: problems.length === 0, problems, errors, modeOpens: { hint, opened } }
}

/**
 * Boss Rush (#1011): with a star on every level its ticket opens and the Grand Tour's stays shut (#2356); the first stage starts near its boss with no waves, beating
 * the boss moves on to the next level's stage with the death-effect pool kept (#2395), the timer running out there ends the rush on its results (`bossrush-results.png`),
 * and nothing reaches the campaign saves or boards.
 */
export async function bossRushCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  // Each world chunk's first request, in order (#1204): stage 2's must go out while stage 1 plays, not after its boss falls.
  const worldRequests = []
  page.on('request', (req) => {
    const biome = /\/world-(\w+)-[^/]*\.js$/.exec(req.url())?.[1]
    if (biome && !worldRequests.some((w) => w.biome === biome)) worldRequests.push({ biome, at: Date.now() })
  })
  const stars = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const saved = Object.fromEntries(s.levels().map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 1, timestamp: 0 }]))
    s.setSavedScores(saved)
    s.setPhase('levelSelect')
    return saved
  })
  if (!(await waitVisible(page, '.level-card-rush[data-rush="open"]'))) problems.push('no open Boss Rush ticket with a star on every level')
  if (!(await page.locator('.level-card-tour[data-tour="locked"]').count())) problems.push('a star on every level opened the Grand Tour too')
  await page.locator('.level-card-rush').click({ timeout: 30000 }).catch((e) => problems.push(`click Boss Rush: ${e.message}`))
  const run = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    const stats = s.stats()
    return { phase: s.phase(), mode: s.daily().runMode, level: stats.currentLevel, enemies: s.enemyScreenPoints(50).length, strip: document.querySelector('[data-rush-stage]')?.textContent ?? null, line: document.querySelector('.hud-best')?.textContent ?? null }
  })
  const ready = () => page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 30000 }).catch(() => {})
  await ready()
  const first = await run()
  if (first.mode?.mode !== 'bossRush' || first.mode.stage !== 0) problems.push(`the ticket started ${JSON.stringify(first.mode)}, expected Boss Rush stage 0`)
  if (!/^\d+:\d\d on the clock$/.test(first.line ?? '')) problems.push(`the line under the score reads "${first.line}", expected the rush's time (#3021)`)
  const disposedBefore = await page.evaluate(() => window.__SC_TEST__.deaths().disposed)
  if (first.enemies !== 0) problems.push(`a rush stage shows ${first.enemies} wave enemies, expected the boss alone`)
  await page.evaluate(() => window.__SC_TEST__.summonBoss())
  const fell = await pollUntil(page, async () => {
    await page.evaluate(() => window.__SC_TEST__.bossHit(20))
    return (await page.evaluate(() => window.__SC_TEST__.bossEvents.defeated)) > 0
  }, { ms: 60000, frames: 2, pollMs: 300 })
  if (!fell) problems.push(`stage 1 (${first.level}): the boss never fell`)
  const fellAt = Date.now()
  const moved = await pollUntil(page, async () => (await run()).mode?.stage === 1, { ms: 60000, frames: 2, pollMs: 300 })
  const movedAt = Date.now()
  await ready()
  const switchMs = Date.now() - movedAt
  const preloaded = worldRequests.length > 1 && worldRequests[1].at < fellAt
  if (!preloaded) problems.push(`stage 2's world chunk was not requested while stage 1 played: ${JSON.stringify(worldRequests.map((w) => w.biome))}`)
  await waitFrames(page, 3, { maxMs: 20000 })
  const second = await run()
  if (!moved || second.level === first.level) problems.push(`beating the boss did not move on to stage 2: ${JSON.stringify(second)}`)
  const deaths = await page.evaluate(() => window.__SC_TEST__.deaths())
  if (!deaths.mounted || deaths.disposed !== disposedBefore) problems.push(`the move to stage 2's world disposed ${deaths.disposed - disposedBefore} death-effect meshes still in the scene (pool mounted: ${deaths.mounted})`)
  if (!(second.mode?.seconds > 0)) problems.push(`stage 2 carries no time from stage 1: ${JSON.stringify(second.mode)}`)
  if (!second.strip?.startsWith('Boss 2 of')) problems.push(`the HUD's stage strip reads "${second.strip}", expected "Boss 2 of …"`)
  if (!/^\d+:\d\d on the clock$/.test(second.line ?? '')) problems.push(`stage 2's line under the score reads "${second.line}", expected the rush's time (#3021)`)
  // The timer runs out on stage 2: the rush ends there.
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1 })
  const ended = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.mode === 'bossRush', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await page.evaluate(() => { window.__SC_TEST__.timerStep = null })
  await page.waitForTimeout(800)
  await page.screenshot({ path: path.join(OUT, 'bossrush-results.png'), timeout: SHOT_TIMEOUT })
  const results = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const saved = JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state ?? {}
    return {
      bosses: el?.querySelector('[data-stat="bosses"]')?.textContent ?? null,
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      savedScores: saved.savedScores ?? null,
      boards: window.__SC_TEST__.leaderboards().boards,
      best: saved.bossRushBest ?? null,
    }
  })
  if (!ended) problems.push('the rush never reached its results when the timer ran out on stage 2')
  else if (!results.bosses?.startsWith('1 of')) problems.push(`rush results read "${results.bosses}", expected 1 boss beaten`)
  if (ended && !results.buttons.includes('Replay')) problems.push(`rush results offer ${JSON.stringify(results.buttons)}, no Replay`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(stars)) problems.push('a Boss Rush changed the campaign saves')
  if (Object.keys(results.boards).length) problems.push(`a Boss Rush entered the leaderboards: ${JSON.stringify(results.boards)}`)
  if (results.best !== null) problems.push(`a lost rush saved a best time (${results.best})`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'bossRush', ok: problems.length === 0, problems, errors, bossRush: { stages: [first.level, second.level], seconds: second.mode?.seconds ?? null, switchMs } }
}

/**
 * Grand Tour (#1299): with 2 stars on every level its ticket opens; the first world rides with its waves and no boss to the
 * timer's end, then the next world takes the score on (its chunk requested while the first played); the hook jumps to the
 * last world (`grandTour-stage.png`: its HUD stage and the carried score), whose boss's defeat ends the tour on its results
 * (`grandTour-results.png`) with the score saved as the best, and nothing reaches the campaign saves or boards.
 */
export async function grandTourCheck(newPage) {
  const problems = []
  const { page, errors, ctx } = await newPage()
  const worldRequests = []
  page.on('request', (req) => {
    const biome = /\/world-(\w+)-[^/]*\.js$/.exec(req.url())?.[1]
    if (biome && !worldRequests.some((w) => w.biome === biome)) worldRequests.push({ biome, at: Date.now() })
  })
  const stars = await page.evaluate(() => {
    const s = window.__SC_TEST__
    const saved = Object.fromEntries(s.levels().map((l) => [l.id, { level: l.id, score: 1, maxScore: 1, stars: 2, timestamp: 0 }]))
    s.setSavedScores(saved)
    s.setPhase('levelSelect')
    return saved
  })
  const worlds = Object.keys(stars).length
  if (!(await waitVisible(page, '.level-card-tour[data-tour="open"]'))) problems.push('no open Grand Tour ticket with 2 stars on every level')
  await page.locator('.level-card-tour').click({ timeout: 30000 }).catch((e) => problems.push(`click Grand Tour: ${e.message}`))
  const run = () => page.evaluate(() => {
    const s = window.__SC_TEST__
    const stats = s.stats()
    return { phase: s.phase(), mode: s.daily().runMode, level: stats.currentLevel, score: stats.score, bossSpawns: s.bossEvents.spawn, strip: document.querySelector('[data-tour-stage]')?.textContent ?? null }
  })
  const ready = () => page.waitForFunction(() => window.__SC_TEST__.levelReady(), null, { timeout: 120000 }).catch(() => {})
  const playing = () => page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing', null, { timeout: 120000 }).catch(() => {})
  await playing()
  await ready()
  const first = await run()
  if (first.mode?.mode !== 'grandTour' || first.mode.stage !== 0) problems.push(`the ticket started ${JSON.stringify(first.mode)}, expected Grand Tour stage 0`)
  // Waves on: the model player scores on the first world before its timer is run out.
  await page.evaluate(() => window.__SC_TEST__.autoFire(true))
  const scored = await pollUntil(page, async () => (await run()).score > 0, { ms: 60000, frames: 2, pollMs: 300 })
  if (!scored) problems.push('the first world scored nothing in a minute of play: no waves?')
  await page.evaluate(() => { window.__SC_TEST__.timerStep = 1 })
  let endOfFirst = null
  const moved = await pollUntil(page, async () => {
    const r = await run()
    if (r.mode?.stage === 0) endOfFirst = r
    return r.mode?.stage === 1
  }, { ms: 90000, frames: 2, pollMs: 100 })
  const movedAt = Date.now()
  await page.evaluate(() => {
    window.__SC_TEST__.timerStep = null
    window.__SC_TEST__.autoFire(false)
  })
  await ready()
  const switchMs = Date.now() - movedAt
  await waitFrames(page, 3, { maxMs: 20000 })
  const second = await run()
  if (!moved || second.level === first.level) problems.push(`the first world's end did not move on to the second: ${JSON.stringify(second)}`)
  if (endOfFirst?.bossSpawns) problems.push(`the first world brought its boss out (${endOfFirst.bossSpawns} spawns), expected none before the last world`)
  if (!(second.mode?.score > 0) || second.score < second.mode.score) problems.push(`the second world did not carry the score on: ${JSON.stringify(second)}`)
  const preloaded = worldRequests.length > 1 && worldRequests[1].at < movedAt
  if (!preloaded) problems.push(`the second world's chunk was not requested while the first played: ${JSON.stringify(worldRequests.map((w) => w.biome))}`)
  // A whole tour is ~15 minutes: the hook jumps to the last world with the score so far.
  const carried = second.score
  await page.evaluate(([stage, score]) => window.__SC_TEST__.startTourStage(stage, score), [worlds - 1, carried])
  await playing()
  await ready()
  await waitFrames(page, 3, { maxMs: 20000 })
  const last = await run()
  if (last.mode?.stage !== worlds - 1 || last.score !== carried) problems.push(`the last world started as ${JSON.stringify(last)}, expected stage ${worlds - 1} carrying ${carried}`)
  if (!last.strip?.startsWith(`World ${worlds} of ${worlds}`)) problems.push(`the HUD's stage strip reads "${last.strip}", expected "World ${worlds} of ${worlds}, …"`)
  await page.screenshot({ path: path.join(OUT, 'grandTour-stage.png'), timeout: SHOT_TIMEOUT })
  // The pause card shows the stage line, not stars: the carried score is the tour's, not this world's.
  await page.evaluate(() => window.__SC_TEST__.setPhase('paused'))
  if (!(await waitVisible(page, '.pause-card', 30000))) problems.push('the pause card never showed on the last world')
  else {
    const card = await page.evaluate(() => ({
      stage: document.querySelector('.pause-card .pause-stage')?.textContent ?? null,
      stars: document.querySelector('.pause-card .fair-stars') !== null,
    }))
    if (card.stars || !card.stage?.startsWith(`World ${worlds} of ${worlds}`)) problems.push(`the pause card reads ${JSON.stringify(card)}, expected the stage line and no stars`)
    await page.screenshot({ path: path.join(OUT, 'grandTour-pause.png'), timeout: SHOT_TIMEOUT })
  }
  await page.evaluate(() => window.__SC_TEST__.setPhase('playing'))
  await playing()
  await page.evaluate(() => window.__SC_TEST__.summonBoss())
  const fell = await pollUntil(page, async () => {
    await page.evaluate(() => window.__SC_TEST__.bossHit(20))
    return (await page.evaluate(() => window.__SC_TEST__.bossEvents.defeated)) > 0
  }, { ms: 60000, frames: 2, pollMs: 300 })
  if (!fell) problems.push(`the last world's (${last.level}) boss never fell`)
  const ended = await page
    .waitForFunction(() => document.querySelector('.results-screen')?.dataset.mode === 'grandTour', null, { timeout: 60000, polling: 250 })
    .then(() => true, () => false)
  await page.waitForTimeout(800)
  await page.screenshot({ path: path.join(OUT, 'grandTour-results.png'), timeout: SHOT_TIMEOUT })
  const results = await page.evaluate(() => {
    const el = document.querySelector('.results-screen')
    const saved = JSON.parse(localStorage.getItem('shootercoaster-scores') ?? '{}').state ?? {}
    return {
      score: Number(el?.querySelector('[data-score]')?.dataset.score ?? NaN),
      buttons: [...(el?.querySelectorAll('.results-actions button') ?? [])].map((b) => b.textContent),
      savedScores: saved.savedScores ?? null,
      boards: window.__SC_TEST__.leaderboards().boards,
      best: saved.grandTourBest ?? null,
    }
  })
  if (!ended) problems.push('the tour never reached its results when the last boss fell')
  else if (!(results.score >= carried)) problems.push(`tour results show ${results.score}, expected at least the carried ${carried}`)
  if (ended && !results.buttons.includes('Replay')) problems.push(`tour results offer ${JSON.stringify(results.buttons)}, no Replay`)
  if (ended && results.best?.score !== results.score) problems.push(`the tour's score was not saved as the best: ${JSON.stringify(results.best)}`)
  if (JSON.stringify(results.savedScores) !== JSON.stringify(stars)) problems.push('a Grand Tour changed the campaign saves')
  if (Object.keys(results.boards).length) problems.push(`a Grand Tour entered the leaderboards: ${JSON.stringify(results.boards)}`)
  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'grandTour', ok: problems.length === 0, problems, errors, grandTour: { stages: [first.level, second.level, last.level], carried, score: results.score, switchMs } }
}
