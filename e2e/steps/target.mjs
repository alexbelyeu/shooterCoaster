/** Finding an enemy to aim at with game time frozen, and flying bullets to it by the frame. */
import { waitFrames } from '../pageChecks.mjs'

/** The nearest enemy the rider can shoot now whose screen point `within` accepts, with its `hitPx`. */
export async function nearestShootable(page, within = () => true) {
  return (await page.evaluate(() => window.__SC_TEST__.shootablePoints(50))).find(within)
}

/**
 * Holds the level timer and parks the car with it. Held alone, the car rides on on the frame time: a slow runner had it 38 s
 * or more past the held wave by the phone's sideways taps, with nothing to shoot when the timer ran again (#3122).
 */
export async function holdLevel(page) {
  await page.evaluate(() => { Object.assign(window.__SC_TEST__, { holdLevelTime: true, rideRate: 0 }) })
}

/** Level seconds `playToFirstEnemy` plays at most, half the 60 s run, and the most one frame adds. */
const FIRST_ENEMY_S = 30
const FIRST_ENEMY_STEP_S = 0.5

/**
 * Plays a level held from its start until an enemy is on screen, then holds it again in that same frame. It gives up on level time:
 * left to run while the page was waited on, a slow runner's run was over before the first check (#3132).
 */
export async function playToFirstEnemy(page) {
  await page.evaluate((step) => {
    Object.assign(window.__SC_TEST__, { holdLevelTime: false, rideRate: 1, timerStepMax: step })
  }, FIRST_ENEMY_STEP_S)
  await page
    .waitForFunction((limit) => {
      const t = window.__SC_TEST__
      if (t.stats().onScreenEnemies === 0 && t.rideLevelTime() < limit) return false
      Object.assign(t, { holdLevelTime: true, rideRate: 0 })
      return true
    }, FIRST_ENEMY_S, { timeout: 90000, polling: 'raf' })
    .catch(() => {})
  await holdLevel(page)
  await page.evaluate(() => { window.__SC_TEST__.timerStepMax = null })
}

/** Game seconds `frozenEnemyTarget` plays on, whatever the wall clock says, before it reports no enemy. */
const SEARCH_GAME_S = 8

/**
 * The nearest on-screen enemy with game time frozen, or null. A slow runner (#919: 21 frames in 8.6 s) can freeze
 * the ride between waves with nothing on screen, so game time runs until an enemy shows (up to 20 s wall clock),
 * then freezes and reads it again once the frozen frame has rendered. The combat checks hold the level timer, so no
 * wave comes due: when they have shot every enemy in view, the search lets the level timer run too (#1028: on a slow
 * runner it found nothing for 20 s at a held 11 s of level1), and holds it again as it returns. Level 1's balloons slip
 * away a few game seconds after they are seen (#1059), so on a slow runner the screen can be empty until the next wave:
 * past 20 s the search goes on (up to 90 s) while that wave is not yet in and a few seconds old.
 * A car parked with the timer (`holdLevel`) rides as it runs, a level second a second.
 * `shootable`: only an enemy the rider can shoot (`shootablePoints`: not tiny, not behind the world), with its `hitPx`.
 * `within`: a `shootable` one whose point it accepts.
 */
export async function frozenEnemyTarget(page, { shootable = false, within = () => true } = {}) {
  const start = Date.now()
  const [held, rideRate] = await page.evaluate(() => [window.__SC_TEST__.holdLevelTime, window.__SC_TEST__.rideRate])
  let waitFor = null
  let firstLevelTime = null
  try {
    for (;;) {
      await page.evaluate(() => window.__SC_TEST__.setTimeScale(0))
      await waitFrames(page, 2, { maxMs: 8000, pollMs: 40 })
      const target = shootable
        ? await nearestShootable(page, within)
        : (await page.evaluate(() => window.__SC_TEST__.enemyScreenPoints(1)))[0]
      if (target || (await page.evaluate(() => window.__SC_TEST__.phase())) !== 'playing') return target ?? null
      const wave = await page.evaluate(() => window.__SC_TEST__.nextWave())
      waitFor ??= wave?.due ?? null
      const waveDue = waitFor !== null && wave !== null && wave.levelTime < waitFor + 4
      firstLevelTime ??= wave?.levelTime ?? null
      // Wall time alone gives up too soon on a loaded runner (#1912: 44 frames in 25 s, the first 10 s of level 1 never
      // showed a shootable balloon): the search also needs `SEARCH_GAME_S` of game time to have passed.
      const playedS = firstLevelTime !== null && wave !== null ? wave.levelTime - firstLevelTime : Infinity
      if (Date.now() - start > (waveDue ? 90000 : 20000) && (playedS >= SEARCH_GAME_S || Date.now() - start > 90000)) return null
      await page.evaluate((rate) => {
        Object.assign(window.__SC_TEST__, { holdLevelTime: false, rideRate: rate })
        window.__SC_TEST__.setTimeScale(1)
      }, rideRate === 0 ? 1 : rideRate)
      await waitFrames(page, 2, { minMs: 250, maxMs: 4000, pollMs: 40 })
    }
  } finally {
    await page.evaluate(([h, rate]) => { Object.assign(window.__SC_TEST__, { holdLevelTime: h, rideRate: rate }) }, [held, rideRate])
  }
}

/** The longest step a bullet takes in a frame (`MAX_BULLET_STEP_SEC`), and the frames of it that make up its 5 s life. */
export const FLIGHT_STEP_S = 0.5
const FLIGHT_FRAMES = 10

/**
 * Waits, in frames, for a hit since `hitsBefore` or the end of the bullets' life; set `bulletStep` to `FLIGHT_STEP_S` first.
 * `stalled`: the page drew no frame in 8 s.
 */
export async function flyOut(page, hitsBefore) {
  const hitsNow = async () => (await page.evaluate(() => window.__SC_TEST__.combat.hits)) - hitsBefore
  let hits = await hitsNow()
  let flown = 0
  while (flown < FLIGHT_FRAMES && hits === 0) {
    const { frames } = await waitFrames(page, 1, { maxMs: 8000, pollMs: 60 })
    if (frames === 0) return { hits, frames: flown, stalled: true }
    flown += frames
    hits = await hitsNow()
  }
  return { hits, frames: flown, stalled: false }
}
