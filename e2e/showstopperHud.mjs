/** The Showstopper's place on the HUD (#2410): its rocket clear of the combo meter, its how-to line clear of everything that shares the screen with it; and the showman's calls clear of both (#2513). */

/** Two boxes `{ x, y, w, h }` sharing any area. */
export const boxesTouch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Levels 2 and 3's cards, where the first Showstopper met one, and the longest name a wave has. */
export const LONGEST_CARD = 'Something Stirs Beneath!'
const CARDS = ['In the Tomb!', 'Sharks!', LONGEST_CARD]
const TOUCH_TARGET = 44

/** Runs in the page: loads the first Showstopper ever under a wave card and the longest meter, and boxes what is on screen. */
async function boxesOnScreen(card) {
  const t = window.__SC_TEST__
  const $ = (sel) => document.querySelector(sel)
  const until = async (what, ok) => {
    const deadline = Date.now() + 15000
    while (!ok()) {
      if (Date.now() > deadline) throw new Error(`Showstopper HUD: timed out waiting for ${what} (phase ${t.stats().phase}, chain ${t.stats().combo}, meter "${$('.hud-combo')?.className}" at ${$('.hud-combo-count')?.textContent}, rocket ${t.showstopper ? 'loaded' : 'not loaded'} and ${$('.hud-showstopper') ? 'up' : 'gone'}, card "${$('.wave-card')?.textContent}")`)
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  t.firstRide = false
  t.showstopper = false
  t.showstopperHintSeen = false
  t.primeCombo(138)
  await until('the rocket to go', () => !$('.hud-showstopper') && $('.hud-combo.is-dressed .hud-combo-count')?.textContent === '138')
  t.showstopper = true
  t.announceWave(card)
  await until(`the hint and the card "${card}"`, () => $('.hud-showstopper-hint:not(.is-waiting)') && $('.wave-card')?.textContent === card)
  // No await below: the card and the hint are on timers and would leave before they are measured.
  const box = (name, el) => {
    const r = el.getBoundingClientRect()
    return { name, x: r.left, y: r.top, w: r.width, h: r.height }
  }
  const settled = (el) => {
    // The whole page, not just the box: the meter and the HUD round it move too, and a slow runner measures them mid-flight.
    for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish()
    return el
  }
  const banner = settled($('.wave-banner'))
  // What only a boss, a pickup or a bystander brings, written in with its own classes.
  const standIns = document.createElement('div')
  standIns.innerHTML =
    '<div class="hud-boss"><div class="hud-boss-name">The Golden Blimp</div><div class="hud-boss-bar"><div class="hud-boss-seg" style="flex-grow:1"></div></div></div>' +
    '<div class="hud-weapon is-visible"><div class="hud-weapon-ring"><svg width="52" height="52"></svg></div><span class="hud-weapon-label">Piercing</span></div>' +
    '<div class="hud-bystander-hint">Penguins are friends. Don\'t shoot them!</div>'
  $('.hud').append(standIns)
  const [boss, weapon, bystander] = [...standIns.children].map(settled)
  const hint = box('the hint', $('.hud-showstopper-hint'))
  const rocket = box('the rocket', settled($('.hud-showstopper')))
  const others = [
    box(`the wave card "${card}"`, banner.querySelector('.wave-card')),
    box('the boss bar', boss),
    box('the pickup badge', weapon),
    box('the bystander hint', bystander),
    box('the timer', $('.hud-timer')),
    box('the score', $('.hud-score')),
    box('the pause button', $('.hud-pause-button')),
    box('the sound button', $('.mute-button')),
    { name: 'the crosshair', x: innerWidth / 2 - 32, y: innerHeight / 2 - 32, w: 64, h: 64 },
  ]
  // The boss is beaten: "in the bag", at rest and at the stamp's widest, its first frame.
  const combo = $('.hud-combo')
  const word = $('.hud-combo-word').firstChild
  const was = word.data
  const meter = (when) => ['.hud-combo-rosette', '.hud-combo-label'].map((sel) => box(`${sel} ${when}`, $(sel)))
  word.data = 'in the bag'
  settled(combo)
  const atRest = meter('at rest')
  combo.classList.add('is-won')
  for (const a of combo.getAnimations()) {
    a.pause()
    a.currentTime = 0
  }
  const stamped = meter('as it is stamped')
  combo.classList.remove('is-won')
  word.data = was
  standIns.remove()
  return { hint, rocket, others, atRest, stamped, vw: innerWidth, vh: innerHeight }
}

/**
 * At each viewport (`[width, height, cards]`, all of them by default) and wave card: the hint in view and clear of everything else, the rocket clear of a won chain of 138.
 * `stamp`: also while the meter is stamped, which on a phone's short bottom row it may reach for a moment. Game time must be frozen.
 */
export async function showstopperHudProblems(page, label, viewports, { stamp = false } = {}) {
  const problems = new Set()
  const viewport = page.viewportSize()
  const { combo } = await page.evaluate(() => window.__SC_TEST__.stats())
  const figures = []
  for (const [width, height, cards = CARDS] of viewports) {
    await page.setViewportSize({ width, height })
    for (const card of cards) {
      const at = `${label} ${width}x${height}`
      const b = await page.evaluate(boxesOnScreen, card)
      const meter = stamp ? [...b.atRest, ...b.stamped] : b.atRest
      for (const o of [...b.others, ...meter, b.rocket]) if (boxesTouch(b.hint, o)) problems.add(`${at}: the Showstopper's hint overlaps ${o.name}`)
      for (const o of meter) if (boxesTouch(b.rocket, o)) problems.add(`${at}: the Showstopper's rocket overlaps ${o.name}`)
      for (const o of [b.hint, b.rocket]) if (o.x < 0 || o.y < 0 || o.x + o.w > b.vw || o.y + o.h > b.vh) problems.add(`${at}: ${o.name} is outside the screen`)
      if (Math.min(b.rocket.w, b.rocket.h) < TOUCH_TARGET) problems.add(`${at}: the rocket is under ${TOUCH_TARGET} px`)
      figures.push({ at, card, ...b })
    }
  }
  await page.setViewportSize(viewport)
  await page.evaluate((n) => {
    window.__SC_TEST__.showstopper = false
    window.__SC_TEST__.showstopperHintSeen = true
    window.__SC_TEST__.primeCombo(n)
  }, combo)
  return { problems: [...problems], figures }
}

/** Runs in the page: the four milestone calls and what they share the bottom row with, a trick call a wave card is hung over, then ones on the hint and the crosshair, boxed at rest. */
async function callsOnScreen(want) {
  const t = window.__SC_TEST__
  t.firstRide = false
  const $ = (sel) => document.querySelector(sel)
  const until = async (what, find) => {
    const deadline = Date.now() + 15000
    for (;;) {
      const found = find()
      if (found) return found
      if (Date.now() > deadline) throw new Error(`HUD calls: timed out waiting for ${what}`)
      await new Promise((r) => setTimeout(r, 10))
    }
  }
  // The page must report the size asked for before anything is boxed: a slow runner lags behind setViewportSize.
  await until(`the page at ${want.width}x${want.height}`, () => innerWidth === want.width && innerHeight === want.height)
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const box = (name, el) => {
    for (const a of el.getAnimations({ subtree: true })) a.finish()
    const r = el.getBoundingClientRect()
    return { name, x: r.left, y: r.top, w: r.width, h: r.height }
  }
  // Mid-screen, not where the ride's last shot left it: a trick call keeps off the crosshair, and just above the middle of a small screen that leaves it no place, so it is dropped (#3130).
  const ring = $('.crosshair-svg')
  const aimedAt = ring.style.transform
  ring.style.transform = aimedAt.replace(/translate\([^)]*\)/, `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`)
  /** Trick calls made at once on `spots` (`[name, x, y]`): their boxes, call by call, whenever asked. */
  const tricksOn = async (...spots) => {
    const drawn = () => [...document.querySelectorAll('.score-popup--trick')]
    const before = drawn()
    for (const [, x, y] of spots) t.callTrick(x, y)
    // A call that can't be placed clear of a sign is dropped on purpose (#2941): on a timeout say which one and what was up, so a red run names its cause.
    const where = spots.map(([name, x, y]) => `${name} at ${Math.round(x)},${Math.round(y)}`).join(' and ')
    const aim = ring.getBoundingClientRect()
    const popups = await until(`a trick call on ${where} in ${innerWidth}x${innerHeight} (crosshair at ${Math.round(aim.x + aim.width / 2)},${Math.round(aim.y + aim.height / 2)}; up: ${[...document.querySelectorAll('.hud-combo-call, .hud-frenzy, .hud-combo.is-visible, .hud-showstopper-hint:not(.is-waiting), .wave-banner')].map((el) => el.className.split(' ')[0]).join(' ') || 'nothing'}; ${before.length} trick calls already up)`, () => {
      const landed = drawn().filter((el) => !before.includes(el))
      return landed.length === spots.length && landed
    })
    return () => popups.map((popup, i) => [popup, ...popup.children].map((el) => box(`the trick call "${popup.textContent}" on ${spots[i][0]}`, el)))
  }
  // A Frenzy the shots before this set off is frozen on screen, and a milestone gives way to its card (#2999).
  t.endSlowMo()
  await until('the Frenzy card to go', () => !$('.hud-frenzy'))
  const held = t.holdFeedback
  t.holdFeedback = true
  t.showstopperHintSeen = true
  t.showstopper = true
  const milestones = []
  for (const n of [25, 50, 75, 100]) {
    t.primeCombo(n)
    await until(`a chain of ${n}`, () => $('.hud-combo-count')?.textContent === String(n))
    // Primed and called again if a stalled frame let the chain or the call run out before it was seen (a slow runner broke both).
    const call = await until(`the call at ${n}`, () => {
      if ($('.hud-combo-count')?.textContent !== String(n)) t.primeCombo(n)
      const words = t.callMilestone(n)
      return [$('.hud-combo-call')].find((el) => el?.textContent === words)
    })
    milestones.push({
      call: box(`"${call.textContent}"`, call),
      others: ['.hud-combo-rosette', '.hud-combo-label', '.hud-showstopper', '.hud-pause-button', '.mute-button'].map((sel) => box(sel, $(sel))),
    })
  }
  // Points already where the next call goes up, then new ones landing on it (#2941).
  const callBox = milestones[milestones.length - 1].call
  const onCall = [callBox.x + callBox.w / 2, callBox.y + callBox.h / 2]
  await until('the last call to go', () => !$('.hud-combo-call'))
  const early = await tricksOn(['a call to come', ...onCall])
  const [[wasOnCall]] = early()
  await until('the call over points', () => {
    const words = t.callMilestone(100)
    return $('.hud-combo-call')?.textContent === words
  })
  // Boxed before the points are drawn: the call is on a timer, and may have gone by then on a slow page.
  const signs = ['.hud-combo-call', '.hud-combo-ring', '.hud-combo-label'].map((sel) => box(sel, $(sel)))
  // `elementFromPoint` skips what takes no pointer.
  const [popupLayer, call] = [$('.score-popups-container'), $('.hud-combo-call')]
  popupLayer.style.pointerEvents = call.style.pointerEvents = 'auto'
  const callOnTop = document.elementFromPoint(...onCall) === call
  popupLayer.style.pointerEvents = call.style.pointerEvents = ''
  const late = await tricksOn(['a call', ...onCall])
  const called = { callOnTop, was: wasOnCall, points: [...early(), ...late()].flat(), signs }
  // No card may be up as the call goes, or it starts clear of it.
  await until('the wave cards to go', () => !$('.wave-banner'))
  // Nor any points: held ones (the calls above, the ride's last tap) can leave a phone no place clear of the card, or keep the call out from under it (#3135).
  t.holdFeedback = false
  await until('the points before to go', () => !$('.score-popup'))
  t.holdFeedback = true
  const covered = await tricksOn(['a card to come', innerWidth / 2, innerHeight * 0.2])
  const [[was]] = covered()
  t.announceWave('In the Tomb!')
  const banner = await until('the wave card', () => $('.wave-banner'))
  box('its hook', banner)
  const card = box('the wave card', banner.querySelector('.wave-card'))
  // The call steps clear of the card in the commit after the card hangs (ScorePopups' `cardsHung`): give it that frame, so a slow runner isn't read as a call left under it.
  // A call that never clears still times out here and is measured, and reported, where it sits.
  const clearOfCard = () => {
    const [[a]] = covered()
    return a.x + a.w <= card.x || card.x + card.w <= a.x || a.y + a.h <= card.y || card.y + card.h <= a.y
  }
  await until('the call to clear the card', clearOfCard).catch(() => {})
  const moved = { was, calls: covered().flat(), card }
  t.showstopperHintSeen = false
  const hint = box('the hint', await until('the hint', () => $('.hud-showstopper-hint:not(.is-waiting)')))
  const aim = box('the crosshair', ring)
  const crosshair = { name: "a crosshair's width of the crosshair", x: aim.x - aim.w, y: aim.y - aim.h, w: 3 * aim.w, h: 3 * aim.h }
  // Both at once: the hint is on a timer, and a call placed after it has gone may take its place.
  const boxTricks = await tricksOn(...[hint, aim].map(({ name, x, y, w, h }) => [name, x + w / 2, y + h / 2]))
  const tricks = boxTricks()
  ring.style.transform = aimedAt
  t.holdFeedback = held
  return { milestones, called, moved, tricks, hint, crosshair, vw: innerWidth, vh: innerHeight }
}

const rectText = (r) => `x ${Math.round(r.x)} y ${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)}`

/** At each viewport: the milestone calls whole and clear of the bottom row, and points up before or landing on one clear of it; except on a `small` screen, which has no room for all of it, a trick call whole and clear of the Showstopper's hint, the crosshair and a wave card. */
export async function hudCallProblems(page, label, viewports) {
  const problems = new Set()
  const viewport = page.viewportSize()
  const { combo } = await page.evaluate(() => window.__SC_TEST__.stats())
  const figures = []
  for (const [width, height, small] of viewports) {
    await page.setViewportSize({ width, height })
    // Let the HUD re-lay out at the new size before anything is measured (a slow runner needs more than one frame).
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 100)))))
    const at = `${label} ${width}x${height}`
    const b = await page.evaluate(callsOnScreen, { width, height })
    const checks = b.milestones.map((m) => [m.call, m.others])
    checks.push(...b.called.points.map((c) => [c, b.called.signs]))
    if (!b.called.callOnTop) problems.add(`${at}: points are painted over the milestone call`)
    if (!small) checks.push(...b.moved.calls.map((c) => [c, [b.moved.card, b.crosshair]]), ...b.tricks.flat().map((c) => [c, [b.hint, b.crosshair]]))
    for (const [call, others] of checks) {
      if (call.x < 0 || call.y < 0 || call.x + call.w > b.vw || call.y + call.h > b.vh) problems.add(`${at}: ${call.name} is outside the screen (${rectText(call)} in ${b.vw}x${b.vh})`)
      for (const o of others) if (boxesTouch(call, o)) problems.add(`${at}: ${call.name} overlaps ${o.name} (${rectText(call)} and ${rectText(o)})`)
    }
    figures.push({ at, ...b })
  }
  await page.setViewportSize(viewport)
  await page.evaluate((n) => {
    window.__SC_TEST__.showstopper = false
    window.__SC_TEST__.showstopperHintSeen = true
    window.__SC_TEST__.primeCombo(n)
  }, combo)
  return { problems: [...problems], figures }
}
