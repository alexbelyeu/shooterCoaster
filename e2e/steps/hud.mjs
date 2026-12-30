/** What the HUD and the first-person weapon must hold at every size, plus taps and audio bursts. */
import { getFrames, waitFrames, waitVisible } from '../pageChecks.mjs'
import { boxesTouch } from '../showstopperHud.mjs'
import { getStats } from './level.mjs'
import { FLIGHT_STEP_S, flyOut, frozenEnemyTarget, nearestShootable } from './target.mjs'

/** HUD the first-person weapon must stay clear of (#65). */
const WEAPON_HUD_SELECTORS = '.hud-panel, .hud-combo, .hud-pause-button, .mute-button'
/** Max angle between the barrel and the tracer on screen (#65). */
const WEAPON_MAX_AIM_DEG = 25
/** Camera weight maxima past the caps the game publishes from its source constants (cameraRig.hot.ts, cameraFov.hot.ts). */
export function cameraWeightProblems(w) {
  const caps = w.caps
  if (!caps) return ['cameraWeight.caps missing from the test hook']
  const problems = []
  if (w.maxRoll > caps.roll + 1e-6) problems.push(`camera bank ${w.maxRoll.toFixed(2)}° > ${caps.roll}°`)
  if (w.maxPitch > caps.pitch + 1e-6) problems.push(`camera pitch ${w.maxPitch.toFixed(2)}° > ${caps.pitch}°`)
  if (w.maxFovKick > caps.fovKick + 1e-6) problems.push(`FOV kick ${w.maxFovKick.toFixed(2)}° > ${caps.fovKick}°`)
  return problems
}
/** Chain primed before the first level's kills, so the next kill enters the 5× tier (src/combat/comboTiers.ts). */
export const FRENZY_PRIME = 14
export const HUD_SELECTORS = ['.hud-score', '.hud-kills', '.hud-timer', '.hud-combo', '.hud-pause-button', '.mute-button']

/** Wait until `selector` exists, has a size, and it and its ancestors are fully faded in. */

/**
 * First-person weapon (#65): must be on screen, its muzzle tip inside the
 * viewport, anchored in the lower-right, never covering the screen centre
 * (where the crosshair usually is), and (unless `aim` is false) pointing along
 * the last shot's tracer.
 */
export async function weaponProblems(page, label, { aim = true } = {}) {
  const { box, hud } = await page.evaluate((sels) => {
    const w = window.__SC_TEST__.weapon
    const hud = []
    for (const el of document.querySelectorAll(sels)) {
      if (Number(getComputedStyle(el).opacity) < 0.05) continue // e.g. hidden combo meter
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) hud.push({ sel: el.className, x: r.left, y: r.top, w: r.width, h: r.height })
    }
    return { box: w ? { ...w } : null, hud }
  }, WEAPON_HUD_SELECTORS)
  const problems = []
  if (!box) return { problems: [`${label}: weapon view-model not reported`], box }
  const { width: vw, height: vh } = box
  if (!box.visible) problems.push(`${label}: weapon hidden`)
  if (box.maxX < 0 || box.minX > vw || box.maxY < 0 || box.minY > vh) problems.push(`${label}: weapon off screen`)
  if (box.tipX < 0 || box.tipX > vw || box.tipY < 0 || box.tipY > vh)
    problems.push(`${label}: muzzle tip off screen (${box.tipX.toFixed(0)},${box.tipY.toFixed(0)})`)
  if (box.minX < vw / 2 && box.maxX > vw / 2 && box.minY < vh / 2 && box.maxY > vh / 2)
    problems.push(`${label}: weapon covers the screen centre`)
  if ((box.minX + box.maxX) / 2 < vw / 2 || (box.minY + box.maxY) / 2 < vh / 2)
    problems.push(`${label}: weapon not in the lower-right quadrant`)
  if (aim) {
    const p = weaponAimProblem(box, label)
    if (p) problems.push(p)
  }
  // The projected bounding box is conservative (larger than the silhouette).
  for (const r of hud)
    if (box.minX < r.x + r.w && r.x < box.maxX && box.minY < r.y + r.h && r.y < box.maxY)
      problems.push(`${label}: weapon overlaps HUD .${r.sel.trim().split(/\s+/).join('.')} (gun x ${box.minX.toFixed(0)}-${box.maxX.toFixed(0)} y ${box.minY.toFixed(0)}-${box.maxY.toFixed(0)}, HUD x ${r.x.toFixed(0)}-${(r.x + r.w).toFixed(0)} y ${r.y.toFixed(0)}-${(r.y + r.h).toFixed(0)})`)
  box.hudOverlaps = problems.filter((p) => p.includes('overlaps HUD')).length
  return { problems, box }
}

/** Shot points (NDC) that swing the gun furthest: the screen's left edge high, mid and low, and the top right. */
const WEAPON_SWEEP_AIMS = [[-0.95, 0.9], [-0.95, 0], [-0.95, -0.85], [0.95, 0.9]]

/** A chain in the top tier with a two-digit count: the widest live combo meter (src/combat/comboTiers.ts). */
export const COMBO_WIDEST_PRIME = 20

/** The gun's box depends on its aim (#223): weapon checks at each sweep aim, combo meter showing (leaves a live chain of `combo`). */
export async function weaponAimSweepProblems(page, label, combo = 3) {
  await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), combo)
  if (!(await waitVisible(page, '.hud-combo', 15000))) return [`${label}: combo meter never showed for the aim sweep`]
  const problems = []
  for (const [x, y] of WEAPON_SWEEP_AIMS) {
    await page.waitForTimeout(100) // past the trigger interval
    if (!(await page.evaluate(([x, y]) => window.__SC_TEST__.fireShot(x, y), [x, y]))) {
      problems.push(`${label}: aim sweep shot at (${x}, ${y}) did not fire`)
      continue
    }
    await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
    problems.push(...(await weaponProblems(page, `${label} aiming at (${x}, ${y})`)).problems)
  }
  return problems
}

/**
 * The shot must read as leaving the barrel: on a held frame, the tracer
 * (tip → last shot) runs within WEAPON_MAX_AIM_DEG of the barrel (pivot → tip)
 * for any aim point above the muzzle and not right on top of it. Sets
 * `box.aimErrorDeg`. Only meaningful when nothing moved between the shot and the
 * read (game time frozen, feedback held), or the angle is frame-timing noise (#158).
 */
export function weaponAimProblem(box, label) {
  const barrel = Math.atan2(box.tipY - box.pivotY, box.tipX - box.pivotX)
  const shot = Math.atan2(box.shotY - box.tipY, box.shotX - box.tipX)
  box.aimErrorDeg = Math.abs(((shot - barrel + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * (180 / Math.PI)
  const shotFar = Math.hypot(box.shotX - box.tipX, box.shotY - box.tipY) > 0.1 * Math.min(box.width, box.height)
  if (box.shotY < box.tipY && shotFar && box.aimErrorDeg > WEAPON_MAX_AIM_DEG)
    return `${label}: tracer leaves the barrel ${box.aimErrorDeg.toFixed(0)}° off its direction (> ${WEAPON_MAX_AIM_DEG}°)`
  return null
}

/** HUD layout problems: elements missing, outside the viewport, or overlapping each other. */
export async function hudLayoutProblems(page, label, selectors = HUD_SELECTORS) {
  const { rects, vw, vh } = await page.evaluate((sels) => {
    const rects = sels.map((sel) => {
      const el = document.querySelector(sel)
      if (!el) return { sel, missing: true }
      // Text extent, not the block box (a block div spans its whole row).
      let r
      if (el.matches('button')) r = el.getBoundingClientRect()
      else {
        const range = document.createRange()
        range.selectNodeContents(el)
        r = range.getBoundingClientRect()
      }
      return { sel, x: r.left, y: r.top, w: r.width, h: r.height }
    })
    return { rects, vw: window.innerWidth, vh: window.innerHeight }
  }, selectors)
  const problems = []
  for (const r of rects) {
    if (r.missing) {
      problems.push(`${label}: ${r.sel} missing`)
      continue
    }
    if (r.x < 0 || r.y < 0 || r.x + r.w > vw + 0.5 || r.y + r.h > vh + 0.5)
      problems.push(`${label}: ${r.sel} outside viewport (${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)})`)
  }
  const placed = rects.filter((r) => !r.missing)
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i]
      const b = placed[j]
      if (boxesTouch(a, b))
        problems.push(`${label}: ${a.sel} overlaps ${b.sel}`)
    }
  return { problems, rects }
}

/** #3101: on big monitors the HUD is whole, and an ultrawide's score and clock are no further from the middle than a 16:9 window's of its height. Game time must be frozen. */
export async function bigScreenHudProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  for (const [width, height] of [[2560, 1440], [2560, 1080], [3440, 1440]]) {
    await page.setViewportSize({ width, height })
    const at = `desktop ${width}x${height}`
    problems.push(...(await hudLayoutProblems(page, at)).problems)
    const reach = await page.evaluate(() => {
      const [left, right] = ['.hud-panel--left', '.hud-panel--right'].map((sel) => document.querySelector(sel).getBoundingClientRect())
      return Math.max(innerWidth / 2 - left.left, right.right - innerWidth / 2)
    })
    if (reach > (height * 8) / 9) problems.push(`${at}: the score or clock is ${Math.round(reach)} px from the middle, past a 16:9 window's edge`)
  }
  await page.setViewportSize(viewport)
  return problems
}

/**
 * A long chain on an upright phone (#2362): 138 with its rosette and each of the meter's longest words (written in, no boss
 * needs to fall) stays clear of pause and of the sound button at its widest, with its key hint. Game time must be frozen.
 * Then on a phone held sideways: the same chain clear of the middle of the view and of its neighbours, and lost, against the gun.
 */
export async function longChainProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  const { combo } = await getStats(page)
  await page.evaluate(() => {
    // Neither the last tap's shot nor the sideways ones below may add a kill to the chain (#3132).
    window.__SC_TEST__.bulletsHitOnly = 'none:'
    window.__SC_TEST__.primeCombo(138)
  })
  const shown = await page.waitForFunction(() => {
    const meter = document.querySelector('.hud-combo.is-dressed')
    return meter?.querySelector('.hud-combo-count').textContent === '138' && meter.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')
  }, null, { timeout: 15000, polling: 100 }).then(() => true, () => false)
  if (!shown) problems.push('phone: the combo meter never showed a chain of 138')
  else for (const [width, height] of [[390, 844], [360, 740]]) {
    await page.setViewportSize({ width, height })
    const { meter, buttons } = await page.evaluate(() => {
      const box = (sel) => {
        const r = document.querySelector(sel).getBoundingClientRect()
        return { name: sel, x: r.left, y: r.top, w: r.width, h: r.height }
      }
      const word = document.querySelector('.hud-combo-word').firstChild
      const hint = document.querySelector('.mute-key-hint')
      const was = word.data
      hint.style.display = 'inline'
      const meter = ['in the bag', 'combo lost'].flatMap((w) => {
        word.data = w
        return ['.hud-combo-rosette', '.hud-combo-label'].map((sel) => ({ ...box(sel), word: w }))
      })
      const buttons = ['.hud-pause-button', '.mute-button'].map(box)
      word.data = was
      hint.style.display = ''
      return { meter, buttons }
    })
    for (const m of meter) for (const b of buttons) if (boxesTouch(m, b)) problems.push(`phone ${width}x${height}: ${m.name} ("${m.word}", 138) overlaps ${b.name}`)
  }
  if (shown) for (const [width, height] of SIDEWAYS_PHONES) {
    await page.setViewportSize({ width, height })
    const meter = await sidewaysMeterProblems(page, width, height)
    problems.push(...meter.problems, ...(await sidewaysGunProblems(page, width, height, meter)))
  }
  await page.setViewportSize(viewport)
  await page.evaluate((n) => {
    window.__SC_TEST__.bulletsHitOnly = null
    window.__SC_TEST__.primeCombo(n)
  }, combo)
  return problems
}

/** Phones held sideways, down to the shortest. */
const SIDEWAYS_PHONES = [[844, 390], [667, 375], [568, 320]]
/** From the crosshair's rest place, the middle of the screen, down to the meter as painted (px). */
const METER_UNDER_CROSSHAIR = 80

/** The meter with its rosette as painted, on a phone held sideways (#3051): low enough to leave the rails in view, on screen, and clear of what is beside it. The pickup badge there is clear of the radar and pause too (#3059). */
async function sidewaysMeterProblems(page, width, height) {
  const label = `phone ${width}x${height}`
  await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
  const { meter, others, hint, bare, call } = await page.evaluate(() => {
    const box = (name, el, grow = 0) => {
      const r = el.getBoundingClientRect()
      return { name, x: r.left - grow, y: r.top - grow, w: r.width + 2 * grow, h: r.height + 2 * grow }
    }
    const $ = (sel) => document.querySelector(sel)
    // What only a pickup, a Showstopper or a bystander brings, written in with its own classes.
    const standIns = document.createElement('div')
    standIns.innerHTML =
      '<div class="hud-weapon is-visible"><div class="hud-weapon-ring"><svg width="52" height="52"></svg></div><span class="hud-weapon-label">Piercing</span></div>' +
      '<div class="hud-showstopper"></div><div class="hud-showstopper-hint">You\'ve earned a Showstopper! Tap the rocket.</div>' +
      '<div class="hud-bystander-hint">Penguins are friends. Don\'t shoot them!</div>'
    $('.hud').append(standIns)
    const others = [
      // The radar is only drawn on levels with a track map, so it may be absent.
      ...['.hud-pause-button', '.mute-button', '.hud-radar'].filter((sel) => $(sel)).map((sel) => box(sel, $(sel))),
      ...['the pickup badge', 'the rocket', "the Showstopper's hint"].map((name, i) => box(name, standIns.children[i])),
    ]
    // Gone 3 s into the ride, before a chain can earn a rosette: held to the bare meter.
    const hint = box('the bystander hint', standIns.lastChild)
    const bare = ['.hud-combo-ring', '.hud-combo-label'].map((sel) => box(sel, $(sel)))
    standIns.remove()
    // A shape's box leaves its stroke out.
    const px = $('.hud-combo-ring svg').getBoundingClientRect().width / 64
    const meter = [...document.querySelectorAll('.hud-combo-rosette :is(circle, path)')].map((el) => box('the rosette', el, (parseFloat(getComputedStyle(el).strokeWidth) / 2) * px))
    const word = $('.hud-combo-word').firstChild
    const was = word.data
    for (const w of ['in the bag', 'combo lost']) {
      word.data = w
      meter.push(box(`the meter's label ("${w}")`, $('.hud-combo-label')))
    }
    word.data = was
    const words = document.createElement('span')
    words.className = 'hud-combo-call'
    words.textContent = 'The full 100!'
    $('.hud-combo').append(words)
    for (const a of words.getAnimations()) a.finish()
    const call = box('"The full 100!"', words)
    words.remove()
    return { meter, others, hint, bare, call }
  })
  const problems = new Set()
  const top = Math.min(...meter.map((m) => m.y))
  if (top < height / 2 + METER_UNDER_CROSSHAIR) problems.add(`${label}: the combo meter starts ${(top - height / 2).toFixed(1)} px under the crosshair's rest place (< ${METER_UNDER_CROSSHAIR})`)
  for (const m of [...meter, call]) {
    if (m.x < 0 || m.x + m.w > width || m.y + m.h > height) problems.add(`${label}: ${m.name} is outside the screen`)
    for (const o of others) if (boxesTouch(m, o)) problems.add(`${label}: ${m.name} overlaps ${o.name}`)
  }
  const badge = others.find((o) => o.name === 'the pickup badge')
  for (const o of others) if (o !== badge && boxesTouch(badge, o)) problems.add(`${label}: ${badge.name} overlaps ${o.name}`)
  for (const b of bare) if (boxesTouch(hint, b)) problems.add(`${label}: ${b.name} overlaps ${hint.name}`)
  return { problems: [...problems], call, badge }
}

/** A shot point (NDC) that brings the gun nearest the combo meter on a phone held sideways. */
const GUN_NEAR_METER_AIM = [-0.6, 0.6]

/** The longest milestone call and the pickup badge as boxed, and the lost chain's meter at every moment of its swing, against the gun on a phone held sideways (#2761). */
async function sidewaysGunProblems(page, width, height, { call, badge }) {
  const label = `phone ${width}x${height}`
  await page.waitForTimeout(100) // past the trigger interval
  if (!(await page.evaluate(([x, y]) => window.__SC_TEST__.fireShot(x, y), GUN_NEAR_METER_AIM))) return [`${label}: the shot beside the combo meter did not fire`]
  await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  const { gun, swing } = await page.evaluate(() => {
    const meter = document.querySelector('.hud-combo')
    const word = meter.querySelector('.hud-combo-word').firstChild
    const was = word.data
    word.data = 'combo lost'
    meter.classList.add('is-lost')
    const swing = []
    for (const a of meter.getAnimations().filter((a) => a.animationName === 'hud-combo-shake')) {
      a.pause()
      for (let t = 0; t < a.effect.getTiming().duration; t += 15) {
        a.currentTime = t
        const r = meter.getBoundingClientRect()
        swing.push({ x: r.left, y: r.top, w: r.width, h: r.height })
      }
    }
    meter.classList.remove('is-lost')
    word.data = was
    return { gun: { ...window.__SC_TEST__.weapon }, swing }
  })
  if (gun.width !== width) return [`${label}: the gun was not drawn at this size (${gun.width}x${gun.height})`]
  if (!swing.length) return [`${label}: the lost combo meter did not swing`]
  const gunBox = { x: gun.minX, y: gun.minY, w: gun.maxX - gun.minX, h: gun.maxY - gun.minY }
  const right = Math.max(...swing.map((r) => r.x + r.w))
  const problems = []
  if (swing.some((r) => boxesTouch(r, gunBox))) problems.push(`${label}: the lost combo meter swings into the gun (${right.toFixed(0)} px, gun from ${gun.minX.toFixed(0)})`)
  if (boxesTouch(call, gunBox)) problems.push(`${label}: "The full 100!" runs into the gun (${(call.x + call.w).toFixed(0)} px, gun from ${gun.minX.toFixed(0)})`)
  if (boxesTouch(badge, gunBox)) problems.push(`${label}: the pickup badge runs into the gun (${(badge.x + badge.w).toFixed(0)} px, gun from ${gun.minX.toFixed(0)})`)
  return problems
}

// ── Camera aspect + offset touch taps (issue #66) ──

/** Camera aspect must match the canvas on screen (±0.01), or the world is squashed. */
export async function aspectProblems(page, label) {
  const view = await page.evaluate(() => window.__SC_TEST__.view?.() ?? null)
  if (!view || view.cameraAspect == null) return { view, problems: [`${label}: camera view unavailable`] }
  const off = Math.abs(view.cameraAspect - view.canvasAspect)
  return {
    view,
    problems: off > 0.01
      ? [`${label}: camera aspect ${view.cameraAspect.toFixed(3)} != canvas ${view.canvasAspect.toFixed(3)} (world squashed)`]
      : [],
  }
}

const TAP_COUNT = 10
const TAP_MAX_OFFSET = 30
/** Taps that may miss: healthy aim missed none in five runs, aim 100 px out missed 4 of 5 and 4 of 6. */
const TAP_MAX_MISSES = 3
/** Frames the hit enemies get to finish their kill pop (~80 ms of game time) once time runs again. */
const KILL_FRAMES = 40

/** Where tap `i` lands: 15, 22.5 or 30 px off `pt`, on a side where no neighbour is nearer, as the assist snaps to the nearest. */
function offsetTap(pt, i, enemies, clamp) {
  const r = TAP_MAX_OFFSET * (0.5 + 0.25 * (i % 3))
  const off = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)
  const taps = Array.from({ length: 12 }, (_, turn) => {
    const a = (i + turn) * 2.39996
    return clamp({ x: pt.x + r * Math.cos(a), y: pt.y + r * Math.sin(a) })
  })
  return taps.find((t) => enemies.every((e) => off(e, pt) < 1 || off(e, t) > off(pt, t))) ?? taps[0]
}

/**
 * Taps up to TAP_COUNT times beside the nearest enemy the rider can shoot, game time frozen, and requires kills. A bullet
 * can hit only the enemy its tap was for (in a crowd, taps 100 px off still hit somebody) and flies FLIGHT_STEP_S a frame:
 * on real time it expires in 5 s, two or three of a slow runner's frames, short of a far balloon (#2685).
 */
export async function offsetTapKills(page, label) {
  const vp = page.viewportSize()
  // Off the HUD buttons in the bottom corners.
  const maxX = vp.width - 8
  const maxY = vp.height - 80
  const clamp = ({ x, y }) => ({ x: Math.min(Math.max(x, 8), maxX), y: Math.min(Math.max(y, 8), maxY) })
  const tappable = (p) => p.x >= 8 && p.x <= maxX && p.y >= 8 && p.y <= maxY
  let pt = await frozenEnemyTarget(page, { shootable: true, within: tappable })
  if (!pt) {
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
    return { result: null, problems: [`${label}: no enemy the rider can shoot came into view to tap`] }
  }
  const before = await getStats(page)
  const framesBefore = await getFrames(page)
  const aimedAt = []
  let hits = 0
  let stalled = false
  while (pt && aimedAt.length < TAP_COUNT && aimedAt.length - hits <= TAP_MAX_MISSES && !stalled) {
    const tap = offsetTap(pt, aimedAt.length, await page.evaluate(() => window.__SC_TEST__.enemyScreenPoints(100)), clamp)
    const hitsBefore = await page.evaluate(([step, id]) => {
      window.__SC_TEST__.bulletStep = step
      window.__SC_TEST__.bulletsHitOnly = id
      return window.__SC_TEST__.combat.hits
    }, [FLIGHT_STEP_S, pt.id])
    await page.touchscreen.tap(tap.x, tap.y)
    await waitFrames(page, 1, { minMs: 80, maxMs: 8000, pollMs: 40 })
    const flight = await flyOut(page, hitsBefore)
    hits += flight.hits
    stalled = flight.stalled
    aimedAt.push(`${pt.id} at ${pt.x.toFixed(0)},${pt.y.toFixed(0)} hit radius ${pt.hitPx.toFixed(0)} px`)
    pt = await nearestShootable(page, tappable)
  }
  const afterTaps = await getStats(page)
  const tapFrames = (await getFrames(page)) - framesBefore
  // The freeze must hold through the taps: a slow-mo writer that undid it would let targets move off the bullets (#500).
  const frozenTimeScale = afterTaps.timeScale
  await page.evaluate(() => {
    window.__SC_TEST__.bulletStep = null
    window.__SC_TEST__.bulletsHitOnly = null
    window.__SC_TEST__.setTimeScale(1)
  })
  let s = await getStats(page)
  for (let drawn = 0; drawn < KILL_FRAMES && hits > 0 && s.kills === before.kills && s.phase === 'playing';) {
    const { frames } = await waitFrames(page, 1, { maxMs: 8000, pollMs: 60 })
    if (frames === 0) break
    drawn += frames
    s = await getStats(page)
  }
  const result = {
    taps: aimedAt.length,
    tapShots: afterTaps.shotsFired - before.shotsFired,
    tapHits: hits,
    tapKills: s.kills - before.kills,
    tapFrames,
    frozenTimeScale,
  }
  const problems = []
  if (frozenTimeScale !== 0) problems.push(`${label}: game time not frozen during the taps (timeScale ${frozenTimeScale})`)
  if (result.tapShots === 0) problems.push(`${label}: ${result.taps} taps fired no shots (touch input broken?)`)
  else if (result.tapKills === 0 || result.taps - hits > TAP_MAX_MISSES)
    problems.push(`${label}: ${result.taps} taps up to ${TAP_MAX_OFFSET} px off enemies got ${result.tapKills} kills (${result.tapShots} shots, ${hits} hits, at most ${TAP_MAX_MISSES} may miss; ${tapFrames} frames drawn${stalled ? ', then none in 8 s' : ''}; aimed at ${[...new Set(aimedAt)].join('; ')})`)
  return { result, problems }
}

/** audioBurst(shots, kills) of every level and the phone run. */
export const BURST = [20, 10]

/** SFX stress (#115) + every kill reaching the SFX engine (#109); page errors are counted by the caller. */
export async function audioBurstProblems(page, label) {
  const burst = await page.evaluate(([shots, kills]) => window.__SC_TEST__.audioBurst(shots, kills), BURST)
  const problems = []
  if (burst.ready && burst.killsPlayed !== BURST[1])
    problems.push(`${label}: ${burst.killsPlayed}/${BURST[1]} audioBurst kills reached the SFX engine (throttled or dropped)`)
  if (burst.dropped > 0)
    problems.push(`${label}: ${burst.dropped} sound(s) dropped by an audio error (${burst.lastDrop?.split('\n')[0]})`)
  return { burst, problems }
}
