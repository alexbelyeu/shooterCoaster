/**
 * The picture standing still (#2418, `rideReview.mjs`): the longest stretch in which every frame looks like every other, on the
 * flicker probe's small greyscale copies of the scene canvas, without the HUD or the gun.
 * It judges the whole composition: a boss who moves about before a backdrop that holds still reads as a still picture.
 */
import { FLICKER_PROBE, probesEvery } from './flicker.mjs'

/** Side of the square cells a frame is averaged into, in probe pixels: enemies and texture blur away, the composition stays. */
const CELL = 6
const COLS = FLICKER_PROBE.width / CELL
const ROWS = FLICKER_PROBE.height / CELL
/** Each cell is its median over this many seconds either side, so a flash or a passing enemy doesn't end a stretch. */
const MEDIAN_S = 1
/** Two frames are the same picture under this difference (1 - correlation, so a change of exposure alone is none). */
export const SAME_PICTURE = 0.35

/** The gun's corner, bottom right. The probe leaves the gun out (#3068); the mask stays so every review's figures compare. */
const masked = (col, row) => col >= COLS * 0.62 && row >= ROWS * 0.66

function cells(luma) {
  const out = []
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (masked(col, row)) continue
      let sum = 0
      for (let y = row * CELL; y < (row + 1) * CELL; y++) {
        for (let x = col * CELL; x < (col + 1) * CELL; x++) sum += luma[y * FLICKER_PROBE.width + x]
      }
      out.push(sum / CELL ** 2)
    }
  }
  return out
}

function median(values) {
  return values.sort((a, b) => a - b)[values.length >> 1]
}

/** All 0 for a flat frame. */
function normalised(frame) {
  const mean = frame.reduce((a, b) => a + b, 0) / frame.length
  const off = frame.map((v) => v - mean)
  const length = Math.hypot(...off)
  return off.map((v) => (length > 1e-6 ? v / length : 0))
}

/** 0 for the same picture, 1 for unrelated ones, up to 2. */
function difference(a, b) {
  if ([...a, ...b].every((v) => v === 0)) return 0
  return 1 - a.reduce((sum, v, i) => sum + v * b[i], 0)
}

/**
 * The run's pictures, ready to compare: every probe, as one in two read up to 1.4 s longer or shorter by which one came first (#3378).
 * @param {{ t: number, luma: string }[]} probes `__SC_TEST__.sceneLuma()` in time order ('' before the first draw)
 */
export function pictures(probes) {
  const frames = probesEvery(probes, 0).map((p) => ({ t: p.t, cells: cells(p.luma) }))
  return frames.map(({ t, cells: own }) => {
    const near = frames.filter((f) => Math.abs(f.t - t) <= MEDIAN_S + 1e-3)
    return { t, picture: normalised(own.map((_, i) => median(near.map((f) => f.cells[i])))) }
  })
}

/**
 * The longest stretch from `from` to `to` (level seconds) in which all pictures are the same one; the first of equals, null without a picture.
 * @param {ReturnType<typeof pictures>} all
 */
export function longestStill(all, from = -Infinity, to = Infinity) {
  const shown = all.filter((p) => p.t >= from - 1e-3 && p.t <= to + 1e-3)
  let best = null
  let first = 0
  for (let last = 0; last < shown.length; last++) {
    for (let i = last - 1; i >= first; i--) {
      if (difference(shown[i].picture, shown[last].picture) >= SAME_PICTURE) {
        first = i + 1
        break
      }
    }
    const seconds = shown[last].t - shown[first].t
    if (!best || seconds > best.seconds + 1e-3) best = { start: shown[first].t, end: shown[last].t, seconds }
  }
  return best
}

/**
 * The review's figures: the longest still picture of the ride and of the boss's fight, and the share of the fight's steps with
 * at most one thing to shoot. The fight's are null when the boss never fought.
 * @param {{ t: number | null, bossStage: string | null, targets: number }[]} samples
 * @param {{ t: number, luma: string }[]} probes
 */
export function stillMetrics(samples, probes) {
  const all = pictures(probes)
  const fight = samples.filter((s) => s.t !== null && s.bossStage === 'active')
  return {
    ride: longestStill(all),
    fight: fight.length ? longestStill(all, fight[0].t, fight.at(-1).t) : null,
    fightThinShare: fight.length ? fight.filter((s) => s.targets <= 1).length / fight.length : null,
  }
}

const span = (still) => (still ? `${still.seconds.toFixed(1)} s, ${still.start.toFixed(1)}-${still.end.toFixed(1)} s` : 'no picture')

export function stillLines({ ride, fight, fightThinShare }) {
  const lines = [`same picture longest: ${span(ride)}`]
  if (fightThinShare === null) return lines
  return [...lines, `same picture longest in the boss fight: ${span(fight)}`, `boss fight with at most one thing to shoot: ${(fightThinShare * 100).toFixed(0)}%`]
}
