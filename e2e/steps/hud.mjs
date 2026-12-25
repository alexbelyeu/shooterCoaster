/** What the HUD and the first-person weapon must hold at every size, plus taps and audio bursts. */
import { waitFrames, waitVisible } from '../pageChecks.mjs'
import { boxesTouch } from '../showstopperHud.mjs'
import { getStats } from './level.mjs'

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
      problems.push(`${label}: weapon overlaps HUD .${String(r.sel).split(' ')[0]}`)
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

/**
 * A long chain on an upright phone (#2362): 138 with its rosette and each of the meter's longest words (written in, no boss
 * needs to fall) stays clear of pause and of the sound button at its widest, with its key hint. Game time must be frozen.
 */
export async function longChainProblems(page) {
  const problems = []
  const viewport = page.viewportSize()
  const { combo } = await getStats(page)
  await page.evaluate(() => window.__SC_TEST__.primeCombo(138))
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
  await page.setViewportSize(viewport)
  await page.evaluate((n) => window.__SC_TEST__.primeCombo(n), combo)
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

/**
 * Tap TAP_COUNT times near the nearest on-screen enemy, each tap deliberately
 * offset 15-30 px from its centre (a fingertip is not a crosshair), and require
 * kills. Game time is frozen while tapping so the check measures aim + touch
 * assist rather than how far a target moves during one ~1 fps software frame;
 * bullets still fly (they run on real time). Time is resumed afterwards so the
 * kill pops finish. Leaves time running (scale 1).
 */
export async function offsetTapKills(page, label) {
  const freezeAndSettle = async () => {
    await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
    await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
  }
  await freezeAndSettle()
  const vp = page.viewportSize()
  const before = await getStats(page)
  const hitsBefore = await page.evaluate(() => window.__SC_TEST__.combat.hits)
  let tapsOnEnemies = 0
  let maxOffset = 0
  for (let i = 0; i < TAP_COUNT; i++) {
    const [pt] = await page.evaluate(() => window.__SC_TEST__.enemyScreenPoints(1))
    let x = vp.width / 2
    let y = vp.height / 2
    if (pt) {
      tapsOnEnemies++
      const r = TAP_MAX_OFFSET * (0.5 + 0.25 * (i % 3)) // 15, 22.5, 30 px
      const a = i * 2.39996 // golden angle: offsets all around the target
      x = pt.x + r * Math.cos(a)
      y = pt.y + r * Math.sin(a)
      maxOffset = Math.max(maxOffset, r)
    }
    // Keep taps on the canvas, off the HUD buttons in the bottom corners.
    x = Math.min(Math.max(x, 8), vp.width - 8)
    y = Math.min(Math.max(y, 8), vp.height - 80)
    await page.touchscreen.tap(x, y)
    await waitFrames(page, 1, { minMs: 80, maxMs: 4000, pollMs: 40 })
  }
  const afterTaps = await getStats(page)
  // The freeze must hold through the taps: a slow-mo writer that undid it would let targets move off the bullets (#500).
  const frozenTimeScale = afterTaps.timeScale
  // Bullets need a few frames to reach the (frozen) targets.
  const hitDeadline = Date.now() + 15000
  let hits = hitsBefore
  while (Date.now() < hitDeadline) {
    await waitFrames(page, 1, { maxMs: 4000, pollMs: 60 })
    hits = await page.evaluate(() => window.__SC_TEST__.combat.hits)
    if (hits - hitsBefore >= Math.min(3, tapsOnEnemies)) break
  }
  // Resume time so the hit enemies finish their kill pop (enemy:killed).
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  const killDeadline = Date.now() + 15000
  let s = await getStats(page)
  while (Date.now() < killDeadline && hits > hitsBefore && s.kills === before.kills && s.phase === 'playing') {
    await waitFrames(page, 1, { maxMs: 4000, pollMs: 60 })
    s = await getStats(page)
  }
  const result = {
    taps: TAP_COUNT,
    tapsOnEnemies,
    maxOffsetPx: maxOffset,
    tapShots: afterTaps.shotsFired - before.shotsFired,
    tapHits: hits - hitsBefore,
    tapKills: s.kills - before.kills,
    frozenTimeScale,
  }
  const problems = []
  if (frozenTimeScale !== 0) problems.push(`${label}: game time not frozen during the taps (timeScale ${frozenTimeScale})`)
  if (result.tapShots === 0) problems.push(`${label}: ${TAP_COUNT} taps fired no shots (touch input broken?)`)
  else if (tapsOnEnemies > 0 && result.tapKills === 0)
    problems.push(`${label}: ${TAP_COUNT} taps up to ${TAP_MAX_OFFSET} px off enemies got no kills (${result.tapHits} hits)`)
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
