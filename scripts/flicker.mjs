/**
 * Flicker spikes (#925, `rideReview.mjs`): a screen region whose brightness jumps for one step and comes straight back.
 * The camera moves smoothly, so a region that does that is a light popping on and off, z-fighting or a sprite blinking
 * (the gym's Training Area ceiling, Alex's playtest of 23 Nov), not the ride.
 * The pacing gate and the ride review count it one way, `sceneFlicker` (#2079).
 */

/** Regions across and down the screen. */
export const FLICKER_GRID = { cols: 8, rows: 6 }
/** Luma (0-255) a region must jump to count, and how near its step-before value it must come back. */
export const FLICKER_JUMP = 18
export const FLICKER_RETURN = 6
/** One run in two Chrome versions puts a region's luma up to 0.4 apart (#3298), so a spike this near either line counts in one and not the other. */
export const FLICKER_EDGE = 0.5

/** The scene canvas (no HUD, no gun) drawn down to this, enough to see a region of the grid light up. */
export const FLICKER_PROBE = { width: 96, height: 54 }
/** Level seconds between counted probes: the pacing step's settled step, which every `flickerSpikesMax` was set on. */
export const FLICKER_STEP_S = 0.5

const ROW_NAMES = ['top', 'upper', 'high-mid', 'low-mid', 'lower', 'bottom']

/** Mean luma of each grid region of one probe frame. */
export function regionMeans({ width, height, luma }, grid = FLICKER_GRID) {
  const sums = new Float64Array(grid.cols * grid.rows)
  const counts = new Uint32Array(grid.cols * grid.rows)
  for (let y = 0; y < height; y++) {
    const r = Math.min(grid.rows - 1, Math.floor((y * grid.rows) / height))
    for (let x = 0; x < width; x++) {
      const c = Math.min(grid.cols - 1, Math.floor((x * grid.cols) / width))
      sums[r * grid.cols + c] += luma[y * width + x]
      counts[r * grid.cols + c]++
    }
  }
  return Array.from(sums, (s, i) => (counts[i] ? s / counts[i] : 0))
}

/**
 * Regions that spiked, most spikes first: `{ region, count, most, first, peak, times }`, `most` what another browser could count (`FLICKER_EDGE`).
 * @param {{ t: number, width: number, height: number, luma: Float32Array }[]} probes in time order
 */
export function flickerSpikes(probes, grid = FLICKER_GRID) {
  const means = probes.map((p) => regionMeans(p, grid))
  const found = new Map()
  const most = new Array(grid.cols * grid.rows).fill(0)
  for (let i = 1; i + 1 < means.length; i++) {
    for (let k = 0; k < means[i].length; k++) {
      const before = means[i - 1][k]
      const jump = Math.abs(means[i][k] - before)
      const back = Math.abs(means[i + 1][k] - before)
      if (jump < FLICKER_JUMP - FLICKER_EDGE || back > FLICKER_RETURN + FLICKER_EDGE) continue
      most[k]++
      if (jump < FLICKER_JUMP || back > FLICKER_RETURN) continue
      const r = Math.floor(k / grid.cols)
      const region = `${ROW_NAMES[r] ?? `row ${r}`} ${k % grid.cols + 1}/${grid.cols}`
      const f = found.get(region) ?? { region, k, count: 0, first: probes[i].t, peak: 0, times: [] }
      f.count++
      f.peak = Math.max(f.peak, jump)
      if (f.times.length < 20) f.times.push(Number(probes[i].t.toFixed(2)))
      found.set(region, f)
    }
  }
  return [...found.values()].map(({ k, ...f }) => ({ ...f, most: most[k] })).sort((a, b) => b.count - a.count)
}

/**
 * Regions over the level's `budgets.json` `pacing.flickerSpikesMax` (#2035, RIDE-KIT rule 8), each named with its first three
 * spike times. A level without a ceiling has nothing to fail.
 * @param {ReturnType<typeof flickerSpikes>} spikes
 * @param {{ flickerSpikesMax?: number } | undefined} budget
 */
export function flickerProblems(level, spikes, budget) {
  const max = budget?.flickerSpikesMax
  if (max == null) return []
  return spikes
    .filter((s) => s.count > max)
    .map((s) => `${level} flicker: ${s.region} ${s.count} spikes over budget ${max} (at ${s.times.slice(0, 3).map((t) => `${t} s`).join(', ')})`)
}

/** `flickerKnownOver: "#<open issue>"` (its own key, so it never excuses a pacing ceiling) warns until that issue lands. */
export function flickerGate(budget, problems) {
  return budget?.flickerKnownOver ? { fail: [], warn: problems } : { fail: problems, warn: [] }
}

/**
 * A run's `__SC_TEST__.sceneLuma()` probes decoded, one every `step` of level time.
 * @param {{ t: number, luma: string }[]} probes in time order ('' before the first draw)
 */
export function probesEvery(probes, step) {
  const kept = []
  let next = -Infinity
  for (const p of probes) {
    if (!p.luma || p.t < next - 1e-3) continue // 0.1 s steps sum to 0.4999…
    kept.push({ t: p.t, ...FLICKER_PROBE, luma: Buffer.from(p.luma, 'base64') })
    next = p.t + step
  }
  return kept
}

/** Spikes on `sceneLuma()` probes, one counted every `step` of level time, so the review's 0.1 s steps meet the gate's frames. */
export function sceneFlicker(probes, step = FLICKER_STEP_S) {
  return flickerSpikes(probesEvery(probes, step))
}

/**
 * The pacing step's and the review's line: `level8 flicker: worst 27 / ceiling 9 — over (bottom 5/8, first at 12.5 s)`. Under
 * the ceiling it names a region another browser could read over it: `; another Chrome could read 10 (top 2/8)`.
 */
export function flickerSummary(level, spikes, budget) {
  const worst = spikes[0]
  const max = budget?.flickerSpikesMax
  const count = worst?.count ?? 0
  const verdict = max == null ? ', no ceiling' : ` / ceiling ${max}${count > max ? ` — over${budget.flickerKnownOver ? ` (known, ${budget.flickerKnownOver})` : ''}` : ''}`
  const where = worst ? ` (${worst.region}, first at ${worst.first.toFixed(1)} s)` : ''
  const risky = max == null || count > max ? undefined : spikes.find((s) => s.most > max)
  return `${level} flicker: worst ${count}${verdict}${where}${risky ? `; another Chrome could read ${risky.most} (${risky.region})` : ''}`
}
