/** The HUD's two signs that were printed over (#2627): the don't-shoot hint clear of what is up with it, and every boss's "is down!" clear of its bar. */
import { waitFrames } from './pageChecks.mjs'
import { boxesTouch } from './showstopperHud.mjs'

/** Every boss's name (`entities/bosses/bossSpecs.ts`; `hudSigns.test.ts` pins the list). */
export const BOSS_NAMES = [
  'The Golden Blimp', 'The Kraken', 'The Giant Scorpion', 'The Yeti', 'The Magma Titan',
  'Medusa', 'The Helicopter', 'The Kite Fortress', 'The Temple Guardian', 'The Mine Wyrm',
]
/** The gym's widest card. */
const CARD = 'Rats on the Mats!'
/** The sizes both signs are held to, and the narrowest phone, for the bosses' names only (`false`: too short for the hint's neighbours). */
const SIZES = [[960, 540, true], [390, 844, true], [844, 390, true], [320, 568, false]]

/** Runs in the page: the hint with the card, GO!, the meter and a trick call made on it (null without `card`), and each boss's name over its bar, boxed at rest. */
async function signsOnScreen({ card, names }) {
  const t = window.__SC_TEST__
  const $ = (sel) => document.querySelector(sel)
  const until = async (what, find) => {
    const deadline = Date.now() + 15000
    for (;;) {
      const found = find()
      if (found) return found
      if (Date.now() > deadline) throw new Error(`HUD signs: timed out waiting for ${what}`)
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  const box = (name, el) => {
    for (const a of el.getAnimations({ subtree: true })) a.finish()
    const r = el.getBoundingClientRect()
    return { name, x: r.left, y: r.top, w: r.width, h: r.height }
  }
  // The text's own box: a line too long for its block runs out of it.
  const textBox = (name, el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const r = range.getBoundingClientRect()
    return { name, x: r.left, y: r.top, w: r.width, h: r.height }
  }
  const standIn = (html) => {
    const el = document.createElement('div')
    el.innerHTML = html
    $('.hud').append(el)
    return el
  }
  let hint = null
  let others = []
  if (card) {
    const held = t.holdFeedback
    t.holdFeedback = true
    t.primeCombo(138)
    await until('the meter', () => $('.hud-combo-count')?.textContent === '138')
    await until('the wave cards to go', () => !$('.wave-banner'))
    const signs = standIn(
      '<div class="hud-bystander-hint">Climbers are friends. Don\'t shoot them!</div>' +
      '<div class="countdown"><div class="countdown-step countdown-step--go">GO!</div></div>',
    )
    hint = box('the hint', signs.firstChild)
    const before = [...document.querySelectorAll('.score-popup--trick')]
    t.callTrick(hint.x + hint.w / 2, hint.y + hint.h / 2)
    const trick = await until('a trick call', () => [...document.querySelectorAll('.score-popup--trick')].find((el) => !before.includes(el)))
    t.announceWave(card)
    const board = await until(`the card "${card}"`, () => $('.wave-card'))
    box('its hook', board.closest('.wave-banner'))
    others = [
      box(`the wave card "${card}"`, board),
      box('GO!', signs.querySelector('.countdown-step')),
      box('the trick call', trick),
      box('the combo meter', $('.hud-combo')),
      box('the pause button', $('.hud-pause-button')),
      box('the sound button', $('.mute-button')),
      { name: 'the crosshair', x: innerWidth / 2 - 24, y: innerHeight / 2 - 24, w: 48, h: 48 },
    ]
    signs.remove()
    t.holdFeedback = held
  }
  const bosses = names.map((name) => {
    const sign = standIn(
      `<div class="hud-boss"><div class="hud-boss-name">${name} is down!</div>` +
      '<div class="hud-boss-bar"><div class="hud-boss-seg" style="flex-grow:1"></div></div></div>',
    )
    box(name, sign.firstChild)
    const line = sign.querySelector('.hud-boss-name')
    const measured = {
      text: textBox(`"${name} is down!"`, line),
      lines: Math.round(line.offsetHeight / parseFloat(getComputedStyle(line).lineHeight)),
      others: [box('its bar', sign.querySelector('.hud-boss-bar')), ...['.hud-score', '.hud-kills', '.hud-timer'].map((sel) => textBox(sel, $(sel)))],
    }
    sign.remove()
    return measured
  })
  return { hint, others, bosses, vw: innerWidth, vh: innerHeight }
}

const rectText = (r) => `x ${Math.round(r.x)} y ${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)}`

/** At each of the sizes: the hint and each boss's fallen name whole, on screen and clear of what shares it. Game time must be frozen. */
export async function hudSignProblems(page, label) {
  const problems = new Set()
  const viewport = page.viewportSize()
  const { combo } = await page.evaluate(() => window.__SC_TEST__.stats())
  const figures = []
  for (const [width, height, hinted] of SIZES) {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
    await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
    const at = `${label} ${width}x${height}`
    const b = await page.evaluate(signsOnScreen, { card: hinted ? CARD : null, names: BOSS_NAMES })
    // A second line would push the bar down as the boss falls.
    for (const { text, lines } of b.bosses) if (lines > 1) problems.add(`${at}: ${text.name} takes ${lines} lines`)
    const checks = b.bosses.map((s) => [s.text, s.others])
    if (b.hint) checks.push([b.hint, b.others])
    for (const [sign, others] of checks) {
      if (sign.x < 0 || sign.y < 0 || sign.x + sign.w > b.vw || sign.y + sign.h > b.vh) problems.add(`${at}: ${sign.name} is outside the screen (${rectText(sign)})`)
      for (const o of others) if (boxesTouch(sign, o)) problems.add(`${at}: ${sign.name} overlaps ${o.name} (${rectText(sign)} and ${rectText(o)})`)
    }
    figures.push({ at, ...b })
  }
  await page.setViewportSize(viewport)
  await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), combo)
  return { problems: [...problems], figures }
}
