import { smooth } from './bossCycle.hot'
import type { Point3 } from '@/utils/vec3'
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

/** A place in the rider's view: across (NDC, at its own depth), up, ahead. */
type InView = readonly [across: number, up: number, ahead: number]

/**
 * The coil's beats, in the order of its weak points' phases after the first (#2331): its heart square on, a lunge across the
 * view, the heart from the other side, another lunge, the heart hung from above. His head never leaves the view (#2854).
 * - `heart`: where it opens off the view's centre, across in NDC, on the side the lunge did not go, so a phone's narrow view
 *   holds it; up in units, over the rails, whose trestle hid it on a phone. Null on a lunge.
 * - `lunge`: where its head ends, and on the other side the middle of its neck, its back turned to the rider. One is low and
 *   one high, or both are the same picture.
 * - `back`: the way its neck runs from its jaws, in the rider's view (right, up, ahead).
 */
type CoilBeat = { back: readonly [number, number, number] } & (
  | { heart: readonly [number, number]; lunge?: undefined }
  | { heart: null; lunge: { to: InView; neck: InView } }
)
const LUNGE_BACK = [0.4, 0.4, 0.82] as const
export const COIL_BEATS: readonly CoilBeat[] = [
  { heart: [0, 0], back: [0, 0, 1] },
  { heart: null, lunge: { to: [0.42, -60, 620], neck: [-0.3, 180, 620] }, back: LUNGE_BACK },
  { heart: [0.36, 50], back: [0.4, 0.1, 0.91] },
  { heart: null, lunge: { to: [0.42, 230, 620], neck: [-0.3, 90, 620] }, back: LUNGE_BACK },
  { heart: [0, 36], back: [0, 0.5, 0.87] },
]

/**
 * Between beats its head moves over `moveS`, swinging in at the rider by `via`, and the next weak points open `openS` in.
 */
export const COIL_LUNGE = { moveS: 0.6, openS: 0.3, via: [0, 30, 340] } as const

/** `place` in the rider's view for a lunge to `side` (±1); `fit` is the view's half-width at the heart. */
export function placeInView<T extends Point3>(out: T, place: InView, side: number, fit: number): T {
  out.x = (side * place[0] * fit * place[2]) / WYRM_COIL.heartAhead
  out.y = place[1]
  out.z = place[2]
  return out
}

/** Whether beat `beat`'s weak points are open `since` s into it. */
export function beatOpen(beat: number, since: number): boolean {
  return since >= (beat === 0 ? COIL_RISE.heartOpenS : COIL_LUNGE.openS)
}

/** From `fromS` into the Coil a shot takes `harm` off it: a rider at two hits a second has beaten it by then, and a beginner at one hit a second still has three of its beats to break (#3359). */
export const COIL_TIRES = { fromS: 9.5, harm: 2 } as const

/** What a shot takes off it `sinceCoil` s after it closed. */
export function coilHarm(sinceCoil: number): number {
  return sinceCoil < COIL_TIRES.fromS ? 1 : COIL_TIRES.harm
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
 * Its head `since` s into `beat`, moving from where the last beat left it (`from`). `side` is where the last lunge went
 * (±1); `fit` is the view's half-width at the heart. Returns how far it is into a lunge, 0..1.
 */
export function headPose(out: HeadPose, from: HeadPose, beat: number, since: number, side: number, fit: number): number {
  const { heart, lunge, back } = COIL_BEATS[beat]
  const k = beat === 0 ? 1 : smooth(since / COIL_LUNGE.moveS)
  placeInView(_via, COIL_LUNGE.via, side, fit)
  _way.x = -side * back[0]
  _way.y = back[1]
  _way.z = back[2]
  if (heart) {
    _to.x = -side * heart[0] * fit + _way.x * COIL_HEAD.behind
    _to.y = heart[1] + _way.y * COIL_HEAD.behind
    _to.z = WYRM_COIL.heartAhead + _way.z * COIL_HEAD.behind
  } else placeInView(_to, lunge.to, side, fit)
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
  const rise = 1 - smooth(sinceCoil / COIL_RISE.riseS)
  out.radius = WYRM_COIL.radius - WYRM_COIL.clench * clench + COIL_RISE.burst * rise
  out.away = 0
  out.down = COIL_RISE.under * rise
  if (sinceDefeat >= 0) {
    const k = smooth(sinceDefeat / COIL_SLACK.seconds)
    out.radius += COIL_SLACK.loosen * k
    out.away = COIL_SLACK.away * k * k
    out.down += COIL_SLACK.sink * k
  }
  return out
}

/** How far under its place its head is `sinceCoil` s after it closed, rising behind the heart (it sinks with the coil's slack). */
export function headDrop(sinceCoil: number): number {
  return COIL_HEAD.under * (1 - smooth(sinceCoil / COIL_HEAD.riseS))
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
