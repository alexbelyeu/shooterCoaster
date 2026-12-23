import type { ArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { clamp01, smooth } from './bossCycle.hot'

/**
 * The Coil (#1414): the Mine Wyrm's last phase wraps its body round the track's `coil` span (`TrackParams.coil`, level 10's
 * helix's last turns) as a spiral about the car's path, so the car rides through its coils. The span's turns sit right over
 * the helix's earlier ones, so where the track runs under itself the spiral wraps both: its axis drops halfway down to the
 * lower rails and it widens by as much, keeping `radius` from each (`buildCoil`).
 *
 * - `radius`: the spiral from the car's path; `axisUp` the car's middle over the rails.
 * - `pitch`: track distance per wrap; `slide`: wraps a second the coils slide back along the rails towards the car.
 * - `girth`: its segments' scale (its hunting body's is 1); `segments` laid evenly along the span.
 * - `heartAhead`: how far along the rider's look the heart holds, following it over `heartTau` s (`heartInView`, #2028), so it
 *   stays in front of the rider before, through and past the span (a late kill); off the rails' frame it stood at the top
 *   edge of the view, out of sight most of its window.
 * - `clench`: how much tighter the coils draw on a pulse's tell.
 * - `neck`: segments from its head, held behind the heart in front of the rider (#2074), back to the spiral at the span's end;
 *   `headGirth` its head's scale there, big enough that its eyes and jaw reach past the heart's star round it (#2132).
 * - `clearEye`: no segment comes nearer the rider's eye than this: a coil passing the car at the spiral's radius filled the
 *   view with its plates.
 */
export const WYRM_COIL = {
  radius: 170,
  axisUp: 4,
  pitch: 340,
  slide: 0.3,
  girth: 0.55,
  segments: 40,
  heartAhead: 230,
  heartTau: 0.18,
  clench: 22,
  neck: 10,
  headGirth: 0.95,
  clearEye: 250,
} as const

/** How far its parts reach round their centres at the coil's girth: a segment (its plates and back crystals), the heart. */
export const COIL_REACH = { segment: 1.3 * 95 * WYRM_COIL.girth, heart: 75 } as const

/** The car's half-size round its middle, and the room its coils keep from it: at least `gap`, at most `nearMiss` (a near miss). */
export const COIL_CAR = { radius: 10, gap: 60, nearMiss: 150 } as const

/** Track below the span within `near` across (fully) to `far` (not at all), and at most `deep` under it, is wrapped with it. */
const UNDER = { near: 40, far: 160, deep: 300, skip: 300 } as const

/** Track distance between the coil's precomputed frames. */
export const COIL_STEP = 10

/**
 * One of the coil's frames: the spiral's centre (`cx`…, the car's middle, dropped by `half` where the track runs under itself),
 * its plane (`n` the rails' right, horizontal, and `b` their up), the helix's inner side (`inner`, ±1 along `n`) and `half`,
 * the spiral's widening.
 */
export interface CoilFrame {
  cx: number
  cy: number
  cz: number
  nx: number
  nz: number
  bx: number
  by: number
  bz: number
  inner: number
  half: number
}

/** The frames every `COIL_STEP` along the track from `start` (`before` the span) to the track's end. */
export interface WyrmCoil {
  from: number
  to: number
  start: number
  frames: CoilFrame[]
}

/** Frames this far before the span: the heart holds ahead of the car on the helix's first turn too, should it get there early. */
const BEFORE = 2000

/** The track's `coil` span as the spiral's frames, or null on a track without one. */
export function buildCoil(t: ArcTable): WyrmCoil | null {
  if (!t.coil) return null
  const from = t.s[t.coil.from]
  const to = t.s[t.coil.to]
  const start = Math.max(0, from - BEFORE)
  const count = Math.floor((t.length - start) / COIL_STEP) + 1
  const frames: CoilFrame[] = []
  for (let k = 0; k < count; k++) {
    const s = start + k * COIL_STEP
    const i = sampleAtOrAfter(t, s)
    const a = sampleAtOrAfter(t, s - 20)
    const z = sampleAtOrAfter(t, s + 20)
    let tx = t.x[z] - t.x[a]
    let ty = t.y[z] - t.y[a]
    let tz = t.z[z] - t.z[a]
    const tl = Math.hypot(tx, ty, tz) || 1
    tx /= tl
    ty /= tl
    tz /= tl
    // Right of the rails, level (T × up)
    const hl = Math.hypot(tx, tz) || 1
    const nx = -tz / hl
    const nz = tx / hl
    // The helix's inner side: the way the track bends
    const bend = (t.x[a] + t.x[z] - 2 * t.x[i]) * nx + (t.z[a] + t.z[z] - 2 * t.z[i]) * nz
    // Track ridden earlier that runs under this point: the spiral wraps both
    let under = 0
    let gap = 0
    let best = Infinity
    for (let j = sampleAtOrAfter(t, start - BEFORE); j < t.count && t.s[j] < s - UNDER.skip; j++) {
      const g = t.y[i] - t.y[j]
      if (g <= 0 || g > UNDER.deep) continue
      const h = Math.hypot(t.x[j] - t.x[i], t.z[j] - t.z[i])
      if (h < best) {
        best = h
        gap = g
      }
    }
    if (best < UNDER.far) under = 1 - smooth(clamp01((best - UNDER.near) / (UNDER.far - UNDER.near)))
    const half = (under * gap) / 2
    // `b`, the rails' up, is N × T
    frames.push({
      cx: t.x[i], cy: t.y[i] + WYRM_COIL.axisUp - half, cz: t.z[i],
      nx, nz, bx: -nz * ty, by: nz * tx - nx * tz, bz: nx * ty,
      inner: bend >= 0 ? 1 : -1, half,
    })
  }
  return { from, to, start, frames }
}
