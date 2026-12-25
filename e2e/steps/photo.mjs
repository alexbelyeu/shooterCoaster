/** The ride photo and the falls shot, taken during level play. */
import path from 'node:path'
import { imageStats, looksBlank, waitFrames } from '../pageChecks.mjs'
import { OUT, SHOT_TIMEOUT } from '../smokeConfig.mjs'

/** Track fraction short of the photo marker the ride is put at: it must then ride past it (#701). */
const PHOTO_APPROACH = 0.03
/** Frames the ride is held frozen after the jump, so the jumped-to place has drawn before it moves on. */
const PHOTO_SETTLE_FRAMES = 5
/**
 * Most ride seconds a frame rides past the marker, whatever the runner's frame time (#1725): on the frame time a ~1.5 s
 * CI frame rode ~0.04 of the track, near the 0.05 step `passedPhoto` reads as a jump, never a pass.
 */
const PHOTO_RIDE_STEP = 0.2
/**
 * The ride after the jump stops waiting once the car is this far past the marker (the photo was missed) or after
 * PHOTO_RIDE_FRAMES frames. A frame count alone failed level 9 (7 Dec, #1760): its ride is slow at the marker, and 30
 * frames at the 0.2 s step covered 0.026 of the 0.03 approach.
 */
const PHOTO_PAST_MARKER = 0.01
/** Most frames ridden after the jump: enough for the slowest ride to cover the approach at the step, several times. */
const PHOTO_RIDE_FRAMES = 150
/** No frame drawn in this long is a stalled page, not a slow runner: the photo step stops waiting. */
const PHOTO_STALL_MS = 60000
/**
 * Most scene objects and enemy parts writing the photo's moment may visit on the marker's frame (#701, #2610): a count,
 * as one write's ms include whatever else the machine runs. Rides nobody shoots in visit at most 842 anywhere (level 6),
 * 564 at a marker (level 10). `ridePhotoPose.test.ts` pins that each object is visited once.
 */
const PHOTO_POSE_MAX_VISITS = 1000

/** Polls `read` (in the page: `{ done, frames }`) until done or `frames` more frames are drawn; the last read, with `drawn`. */
async function waitPhotoFrames(page, read, frames) {
  let last = await page.evaluate(read)
  const f0 = last.frames
  let drawnAt = Date.now()
  while (!last.done && last.frames - f0 < frames && Date.now() - drawnAt <= PHOTO_STALL_MS) {
    await page.waitForTimeout(100)
    const now = await page.evaluate(read)
    if (now.frames !== last.frames) drawnAt = Date.now()
    last = now
  }
  return { ...last, drawn: last.frames - f0 }
}

/**
 * The on-ride photo's moment (#701): unless the ride already passed the level's marker, put it just short and let it
 * ride past. The flash must show and writing the moment visit at most `PHOTO_POSE_MAX_VISITS` objects; the photo itself is the results
 * screen's (`ridePhotoDeveloped`).
 */
export async function ridePhotoProblems(page, id) {
  // Jumped frozen, so `RidePhoto` sees the car short of the marker before it passes: one frame doing both reads as a jump.
  const start = await page.evaluate((approach) => {
    const s = window.__SC_TEST__
    if (s.ridePhoto.at == null) return null
    const taken = s.ridePhoto.taken
    if (!taken) {
      s.ridePhoto.flashed = false
      s.setTimeScale(0)
      s.rideTo = Math.max(0, s.ridePhoto.at - approach)
    }
    return { taken, rideRate: s.rideRate, timerStepMax: s.timerStepMax }
  }, PHOTO_APPROACH)
  if (!start) return { problems: ['on-ride photo: no marker (RidePhoto not mounted)'], result: null }
  let jumpedTo = null
  let ride = null
  if (!start.taken) {
    await waitPhotoFrames(page, () => ({ done: false, frames: window.__SC_TEST__.frames }), PHOTO_SETTLE_FRAMES)
    jumpedTo = await page.evaluate((step) => {
      const s = window.__SC_TEST__
      s.rideRate = 1
      s.timerStepMax = step
      s.setTimeScale(1)
      return s.rideProgress
    }, PHOTO_RIDE_STEP)
    ride = await waitPhotoFrames(
      page,
      new Function(`const s = window.__SC_TEST__; return { done: s.ridePhoto.taken || s.rideProgress > s.ridePhoto.at + ${PHOTO_PAST_MARKER}, frames: s.frames }`),
      PHOTO_RIDE_FRAMES,
    )
    await page.evaluate(({ rideRate, timerStepMax }) => {
      window.__SC_TEST__.rideRate = rideRate
      window.__SC_TEST__.timerStepMax = timerStepMax
    }, start)
  }
  const flashed = start.taken
    ? null
    : (await waitPhotoFrames(page, () => ({ done: window.__SC_TEST__.ridePhoto.flashed, frames: window.__SC_TEST__.frames }), PHOTO_SETTLE_FRAMES)).done
  const result = await page.evaluate(() => ({ ...window.__SC_TEST__.ridePhoto, avgFrameMs: window.__SC_TEST__.avgFrameMs }))
  const problems = []
  if (!result.taken) {
    const now = await page.evaluate(() => window.__SC_TEST__.rideProgress)
    problems.push(`on-ride photo not taken (marker at track ${result.at?.toFixed(4)}, ride at ${now.toFixed(4)}; jumped to ${jumpedTo?.toFixed(4)}, ${ride?.drawn} frames ridden)`)
  } else {
    if (flashed === false) problems.push('on-ride photo: no flash on screen')
    if (!(result.visits <= PHOTO_POSE_MAX_VISITS)) problems.push(`on-ride photo: writing its moment visited ${result.visits} objects, over ${PHOTO_POSE_MAX_VISITS} (${result.parts} enemy parts kept)`)
  }
  return { problems, result: { ...result, flash: flashed, id } }
}

/** Where `<id>-falls*.png` look from: the car behind the curtain's chord, the shrine's back wall ahead (#1416). */
const FALLS_SHOT_AT = 0.476
/** Where the car is held while the gate's glyph is shot: inside its window (`sluice.ts` `GATE_WINDOW`). */
const FALLS_GATE_AT = 0.3

/**
 * Shut the falls (#1416), on a level with a sluice gate: from behind the curtain with the gate open, the sheet must
 * still run (`<id>-falls-open.png`); shot shut, it must run dry and the shrine's masks wake on screen (`<id>-falls.png`).
 */
export async function fallsShot(page, id) {
  if (!(await page.evaluate(() => window.__SC_TEST__.sluice()))) return { problems: [], result: null }
  const problems = []
  const freezeAt = async (t) => {
    await page.evaluate((f) => { window.__SC_TEST__.setTimeScale(0); window.__SC_TEST__.rideTo = f }, t)
    await waitFrames(page, 4, { maxMs: 20000, pollMs: 100 })
  }
  const shoot = async (name) => imageStats(page, await page.screenshot({ path: path.join(OUT, `${id}-${name}.png`), timeout: SHOT_TIMEOUT }))
  await freezeAt(FALLS_SHOT_AT)
  const open = { ...(await page.evaluate(() => window.__SC_TEST__.sluice())), image: await shoot('falls-open') }
  if (open.shutAt !== null || open.dryFront > 0) problems.push(`falls: the sheet is not running with the gate open (${JSON.stringify(open)})`)
  if (looksBlank(open.image)) problems.push('falls: the open shot looks blank')
  await freezeAt(FALLS_GATE_AT)
  const shut = await page.evaluate(() => window.__SC_TEST__.shutFalls())
  if (!shut) problems.push(`falls: the gate didn't shut at track ${FALLS_GATE_AT}`)
  // The sheet dries over level time (`DRY_S`): release the held timer, stopped exactly at `dryAt` (the masks' wake), then
  // go behind it. Waiting on the sheet's front instead held the timer wherever the poll caught it: on a slow runner
  // that was the first frame past front 1, short of `dryAt` (#1700). The shrine publishes `dryAt` on its next frame.
  await page.waitForFunction(() => window.__SC_TEST__.sluice().dryAt !== null, null, { timeout: 20000, polling: 100 }).catch(() => {})
  await page.evaluate(() => {
    const s = window.__SC_TEST__
    s.stopAtLevelTime = s.sluice().dryAt
    s.holdLevelTime = false
    s.setTimeScale(1)
  })
  await page.waitForFunction(() => { const f = window.__SC_TEST__.sluice(); return f.dryAt !== null && f.levelTime >= f.dryAt }, null, { timeout: 30000, polling: 100 }).catch(() => {})
  await page.evaluate(() => { window.__SC_TEST__.holdLevelTime = true; window.__SC_TEST__.stopAtLevelTime = null })
  await freezeAt(FALLS_SHOT_AT)
  const dry = { ...(await page.evaluate(() => window.__SC_TEST__.sluice())), image: await shoot('falls') }
  await page.evaluate(() => window.__SC_TEST__.setTimeScale(1))
  if (dry.dryFront < 1) problems.push(`falls: the sheet didn't run dry (front ${dry.dryFront.toFixed(2)})`)
  if (!dry.masksLive || dry.masksOnScreen < 4) problems.push(`falls: the shrine's masks aren't up behind the dry falls (live ${dry.masksLive}, ${dry.masksOnScreen} on screen)`)
  if (looksBlank(dry.image)) problems.push('falls: the dry shot looks blank')
  return { problems, result: { open, dry } }
}

/** The run's photo, developed behind the results (#701): its JPEG must arrive, at most 1280 px on its longer side. */
export async function ridePhotoDeveloped(page) {
  const developed = await page
    .waitForFunction(() => window.__SC_TEST__.ridePhoto.bytes != null, null, { timeout: 30000, polling: 100 })
    .then(() => true, () => false)
  const p = await page.evaluate(() => window.__SC_TEST__.ridePhoto)
  const photo = { width: p.width, height: p.height, bytes: p.bytes }
  if (!developed) return { problems: [`on-ride photo not developed behind the results (moment taken: ${p.taken})`], photo }
  if (Math.max(p.width, p.height) > 1280 || p.bytes < 5000) return { problems: [`on-ride photo is ${p.width}x${p.height}, ${p.bytes} bytes`], photo }
  return { problems: [], photo }
}
