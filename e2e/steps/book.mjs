/** The spotter's book (#2656), from the foot of the level wall. */
import path from 'node:path'
import { OUT, SEED, SHOT_TIMEOUT } from '../smokeConfig.mjs'

const SIZES = [['phone', 390, 844], ['landscape', 844, 390], ['desktop', 960, 540]]

/** Opens the book on a save from before it, finds level 1's fireworks on a real Night Ride, and reads them back after a reload. */
export async function bookCheck(newPage) {
  const problems = []
  const { page, ctx, errors } = await newPage('e2e=1&quality=low')
  await page.evaluate(() => {
    const savedScores = { level1: { level: 'level1', score: 900, maxScore: 1, stars: 1, timestamp: 0 } }
    localStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { savedScores, savedMedals: { level1: ['hiddenGold'] }, lastLevel: 'level1' }, version: 0 }))
  })
  const reload = async () => {
    await page.reload({ waitUntil: 'load' })
    await page.waitForFunction(() => !!window.__SC_TEST__, null, { timeout: 30000 })
  }
  const wall = async () => {
    await page.evaluate(() => window.__SC_TEST__.setPhase('levelSelect'))
    await page.waitForSelector('.level-select-book', { timeout: 30000 })
    await page.waitForTimeout(800) // fade-in
  }
  const found = () => page.evaluate(() => [...document.querySelectorAll('.book-spot[data-found="true"]')].map((e) => e.dataset.spot).join())
  const world = () => page.locator('.book [data-world]').getAttribute('data-world')
  const expect = (what, got, want) => got !== want && problems.push(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`)
  const shots = async (name) => {
    for (const [size, width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(400)
      const spill = await page.evaluate(() => [...document.querySelectorAll('.book, .book button, .book-spot')].filter((e) => {
        const r = e.getBoundingClientRect()
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
      }).map((e) => e.className))
      if (spill.length) problems.push(`${name} at ${width}x${height}: ${spill.join(', ')} off the screen`)
      await page.screenshot({ path: path.join(OUT, `book-${name}-${size}.png`), timeout: SHOT_TIMEOUT })
    }
  }
  const open = async () => {
    await page.locator('.level-select-book').focus()
    await page.keyboard.press('Enter')
    await page.waitForSelector('.book', { timeout: 30000 })
  }

  await reload()
  await wall()
  await page.screenshot({ path: path.join(OUT, 'book-wall.png'), timeout: SHOT_TIMEOUT })
  await page.locator('.level-select-book').scrollIntoViewIfNeeded()
  await page.screenshot({ path: path.join(OUT, 'book-way-in.png'), timeout: SHOT_TIMEOUT })
  await open()
  expect('the book, on the next world to ride', `${await world()} ${await found()}`, 'level2 ')
  await shots('empty')
  // The gamepad sends the arrow and steps focus too unless the book prevents it.
  const prevented = await page.evaluate(() => {
    const ev = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })
    ;(document.activeElement ?? document.body).dispatchEvent(ev)
    return ev.defaultPrevented
  })
  expect('ArrowRight is default-prevented (a pad must not also move focus)', String(prevented), 'true')
  expect('ArrowRight', await world(), 'level3')
  await page.keyboard.press('ArrowLeft')
  await page.locator('.book .pass-world button').first().click()
  expect("an old save's Hidden Gold", `${await world()} ${await found()}`, 'level1 hiddenGold')
  await page.keyboard.press('Escape')
  await page.waitForSelector('.level-select-book', { timeout: 10000 }).catch(() => problems.push('Escape did not close the book onto the wall'))
  await page.waitForFunction(() => document.activeElement?.matches('.level-select-book'), null, { timeout: 5000 }).catch(() => problems.push('the wall did not take the focus back to the book'))

  await page.evaluate((seed) => window.__SC_TEST__.startLevel('level1', seed, 'night'), SEED)
  await page.waitForFunction(() => window.__SC_TEST__.phase() === 'playing' && window.__SC_TEST__.hitSight(), null, { timeout: 120000, polling: 50 }).catch(() => problems.push('no fireworks to shoot'))
  await page.evaluate(() => window.__SC_TEST__.endLevel())
  const line = await page.locator('.results-stamp[data-found]').textContent({ timeout: 60000 }).catch(() => null)
  expect('the results', line, "Your first hit on the night sight! It's in your spotter's book.")
  await page.waitForSelector('.results-stamp[data-found][data-shown="true"]', { timeout: 30000 }).catch(() => problems.push('the results never showed the line'))
  await page.waitForTimeout(600)
  await page.screenshot({ path: path.join(OUT, 'book-results.png'), timeout: SHOT_TIMEOUT })

  await reload()
  await wall()
  await open()
  await page.keyboard.press('ArrowLeft')
  expect('after a reload', await found(), 'hiddenGold,nightSight')
  await shots('half')
  await page.evaluate(() => window.__SC_TEST__.setSavedMedals({ level1: ['rareSight', 'hiddenGold', 'nightSight', 'champion'] }))
  await shots('full')
  await page.locator('.book-back').click()
  await page.waitForSelector('.level-select-book', { timeout: 10000 }).catch(() => problems.push('Back did not close the book'))

  errors.push(...(await page.evaluate(() => window.__SC_TEST__.errors)))
  await ctx.close()
  if (errors.length) problems.push(`${errors.length} error(s)`)
  return { id: 'book', ok: problems.length === 0, problems, errors, book: 'the fireworks shot, saved and in the book' }
}
