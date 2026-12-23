import { clamp01, smooth } from './bossCycle.hot'
import type { Point3 } from './bossProjectile.hot'
import { COIL_STEP, WYRM_COIL, type CoilFrame, type WyrmCoil } from './wyrmCoil'
import { bodyPoint } from './wyrmMotion.hot'

/** The Coil's per-frame rules (#1414); `wyrmCoil.ts` lays its frames along the track. */

/**
 * It bursts out of the rock in loops `burst` wider than it ends, `under` below, drawing in over `riseS`: they widen by more
 * than they sink, so the loops never come nearer the car than the coil does. Its heart opens `heartOpenS` in, as its head
 * comes up behind it (#2038: shut through all of the rise, the dive and the rise left nothing to shoot for 2 s; #2074: half
 * way through, still 1.4 s out of sight).
 */
export const COIL_RISE = { riseS: 1.2, burst: 300, under: 250, heartOpenS: 0.1 } as const

/**
 * Its head in the coil (#2074): `behind` the heart along the rider's look, so the heart sits in its jaws, rising from `under`
 * below over `riseS`. Off the rails' frame at the span's end it was out of the view the whole fight, the heart a lone blob.
 * It looks at a point `lift` over the rider's eye, its nose raised, so its hung jaw shows under its mouth (#2132: facing the
 * rider square on, the snout's ring hid the jaw behind it).
 */
export const COIL_HEAD = { behind: 2.1 * 95 * WYRM_COIL.headGirth, under: 220, riseS: 0.45, lift: 120 } as const

/**
 * The coil's beats, in the order of its weak points' phases after the first (#2331): its heart square on, a lunge past the car,
 * the heart from the other side, another lunge, the heart hung from above. On a heart beat `heart` is where it opens off the
 * view's centre (across in NDC, on the side the lunge did not pass, so a phone's narrow view holds it; up in units) and `back` the way its neck runs from its jaws, in the
 * rider's view (right, up, ahead); a lunge's `heart` is null.
 */
export interface CoilBeat {
  heart: readonly [number, number] | null
  back: readonly [number, number, number]
}
const PASS_BACK = [0.25, 0, 0.97] as const
export const COIL_BEATS: readonly CoilBeat[] = [
  { heart: [0, 0], back: [0, 0, 1] },
  { heart: null, back: PASS_BACK },
  { heart: [0.36, 10], back: [0.75, 0.15, 0.64] },
  { heart: null, back: PASS_BACK },
  { heart: [0, 36], back: [0, 0.75, 0.66] },
]

/**
 * Between beats its head moves over `moveS` and the next weak points open `openS` in. It lunges by `via` to `past`, beside and
 * behind the rider; it comes round behind them by `round`, or over them by `over`, to open again (all in the view: across,
 * up, ahead). Lunging, the middle of its neck crosses the view at `neck`, its back turned to the rider.
 */
export const COIL_LUNGE = {
  moveS: 0.8, openS: 0.6, via: [360, 40, 330], past: [430, 60, -260], round: [700, 60, -500], over: [0, 700, -300], neck: [0, 60, 400],
} as const

/** Whether beat `beat`'s weak points are open `since` s into it. */
export function beatOpen(beat: number, since: number): boolean {
  return since >= (beat === 0 ? COIL_RISE.heartOpenS : COIL_LUNGE.openS)
}

const _via = { x: 0, y: 0, z: 0 }
const _way = { x: 0, y: 0, z: 0 }
const _to = { x: 0, y: 0, z: 0 }

/** Its head in the rider's view (x right, y up, z ahead) and the way its neck runs back from it. */
export interface HeadPose {
  at: Point3
  back: Point3
}

/**
 * Its head `since` s into `beat`, moving from where the last beat left it (`from`). `side` is where the last lunge passed
 * (±1); `fit` is the view's half-width at the heart. Returns how far it is into a lunge, 0..1.
 */
export function headPose(out: HeadPose, from: HeadPose, beat: number, since: number, side: number, fit: number): number {
  const { heart, back } = COIL_BEATS[beat]
  const k = beat === 0 ? 1 : smooth(clamp01(since / COIL_LUNGE.moveS))
  const across = heart ? -side : side
  const [vx, vy, vz] = !heart ? COIL_LUNGE.via : heart[0] ? COIL_LUNGE.round : COIL_LUNGE.over
  const [px, py, pz] = COIL_LUNGE.past
  const reach = COIL_HEAD.behind
  _via.x = across * vx
  _via.y = vy
  _via.z = vz
  _way.x = -side * back[0]
  _way.y = back[1]
  _way.z = back[2]
  _to.x = heart ? across * heart[0] * fit + _way.x * reach : across * px
  _to.y = heart ? heart[1] + _way.y * reach : py
  _to.z = heart ? WYRM_COIL.heartAhead + _way.z * reach : pz
  bodyPoint(out.at, from.at, _via, _via, _to, k)
  bodyPoint(out.back, from.back, from.back, _way, _way, k)
  return heart ? (beat === 0 ? 0 : 1 - k) : k
}

/** The heart pulses every `every` s from `first` s after the coil closes; the coils clench through the `tellS` before each. */
export const COIL_PULSE = { first: COIL_RISE.riseS, every: 2.6, tellS: 0.8 } as const

/**
 * Slack: over `seconds` the coils loosen by `loosen` and fall `away` from the helix and `sink` into the rock, the loops
 * widening by more than they move, so none crosses the car's rails as it rides out.
 */
export const COIL_SLACK = { seconds: 1.6, loosen: 420, away: 240, sink: 320 } as const

/** How it lies this frame: the spiral's widening, and how far it is pushed off the helix and down. */
export interface CoilPose {
  radius: number
  away: number
  down: number
}

function pulseIndex(sinceCoil: number): number {
  return sinceCoil < COIL_PULSE.first ? -1 : Math.floor((sinceCoil - COIL_PULSE.first) / COIL_PULSE.every)
}

/** The tell before the next pulse, 0..1: the coils clench and the heart swells. */
export function pulseTell(sinceCoil: number): number {
  if (sinceCoil < COIL_PULSE.first) return 0
  const into = (sinceCoil - COIL_PULSE.first) % COIL_PULSE.every
  const from = COIL_PULSE.every - COIL_PULSE.tellS
  return into < from ? 0 : smooth((into - from) / COIL_PULSE.tellS)
}

/** True on the frame a pulse fires (the view shakes and the heart throws a shard). */
export function pulseBetween(prevSince: number, sinceCoil: number): boolean {
  const n = pulseIndex(sinceCoil)
  return n >= 1 && n > pulseIndex(prevSince)
}

/** Its pose `sinceCoil` s after it closed round the rails (`sinceDefeat` -1 while it fights) with the tell `clench` 0..1. */
export function coilPose(out: CoilPose, sinceCoil: number, sinceDefeat: number, clench: number): CoilPose {
  const rise = 1 - smooth(clamp01(sinceCoil / COIL_RISE.riseS))
  out.radius = WYRM_COIL.radius - WYRM_COIL.clench * clench + COIL_RISE.burst * rise
  out.away = 0
  out.down = COIL_RISE.under * rise
  if (sinceDefeat >= 0) {
    const k = smooth(clamp01(sinceDefeat / COIL_SLACK.seconds))
    out.radius += COIL_SLACK.loosen * k
    out.away = COIL_SLACK.away * k * k
    out.down += COIL_SLACK.sink * k
  }
  return out
}

/** How far under its place its head is `sinceCoil` s after it closed, rising behind the heart (it sinks with the coil's slack). */
export function headDrop(sinceCoil: number): number {
  return COIL_HEAD.under * (1 - smooth(clamp01(sinceCoil / COIL_HEAD.riseS)))
}

/** The spiral's angle at track distance `s`, sliding back along the rails as it turns. */
export function coilAngle(coil: WyrmCoil, s: number, sinceCoil: number): number {
  return 2 * Math.PI * ((s - coil.from) / WYRM_COIL.pitch + WYRM_COIL.slide * sinceCoil)
}

/** Track distance of segment `i` (0 behind its head at the span's end, the last at its start). */
export function coilSegmentS(coil: WyrmCoil, i: number): number {
  return coil.to - ((i + 0.5) / WYRM_COIL.segments) * (coil.to - coil.from)
}

/** The coil's frame at track distance `s`, between its two nearest. */
export function coilFrame(out: CoilFrame, { start, frames }: WyrmCoil, s: number): CoilFrame {
  const u = Math.min(frames.length - 1.001, Math.max(0, (s - start) / COIL_STEP))
  const i = Math.floor(u)
  const a = frames[i]
  const b = frames[i + 1]
  let key: keyof CoilFrame
  for (key in out) out[key] = a[key] + (b[key] - a[key]) * (u - i)
  return out
}

/** The spiral's point at angle `angle` round frame `f` in pose `p`. */
export function coilPoint(out: Point3, f: CoilFrame, angle: number, p: CoilPose): Point3 {
  const r = p.radius + f.half
  const c = Math.cos(angle) * r - p.away * f.inner
  const s = Math.sin(angle) * r
  out.x = f.cx + c * f.nx + s * f.bx
  out.y = f.cy + s * f.by - p.down
  out.z = f.cz + c * f.nz + s * f.bz
  return out
}

/**
 * Moves the heart `out` towards `heartAhead` along the rider's unit look `look` from the eye `cam`, over `heartTau` s
 * (`snap` puts it there): the view's shake on a pulse moves the cavern round it, not the heart with the view.
 */
export function heartInView(out: Point3, cam: Point3, look: Point3, dt: number, snap: boolean): Point3 {
  const k = snap ? 1 : 1 - Math.exp(-dt / WYRM_COIL.heartTau)
  out.x += (cam.x + look.x * WYRM_COIL.heartAhead - out.x) * k
  out.y += (cam.y + look.y * WYRM_COIL.heartAhead - out.y) * k
  out.z += (cam.z + look.z * WYRM_COIL.heartAhead - out.z) * k
  return out
}
