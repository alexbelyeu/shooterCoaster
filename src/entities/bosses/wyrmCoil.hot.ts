import { clamp01, smooth } from './bossCycle.hot'
import type { Point3 } from './bossProjectile.hot'
import { COIL_STEP, WYRM_COIL, type WyrmCoil } from './wyrmCoil'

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
 */
export const COIL_HEAD = { behind: 2.1 * 95 * WYRM_COIL.headGirth, under: 220, riseS: 0.45 } as const

/** The heart pulses every `every` s from `first` s after the coil closes; the coils clench through the `tellS` before each. */
export const COIL_PULSE = { first: COIL_RISE.riseS, every: 2.6, tellS: 0.8 } as const

/**
 * Slack: over `seconds` the coils loosen by `loosen` and fall `away` from the helix and `sink` into the rock, the loops
 * widening by more than they move, so none crosses the car's rails as it rides out.
 */
export const COIL_SLACK = { seconds: 2.4, loosen: 420, away: 240, sink: 320 } as const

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
    out.down += COIL_SLACK.sink * k * k
  }
  return out
}

/** How far under its place its head is `sinceCoil` s after it closed: rising behind the heart, then sinking with the slack. */
export function headDrop(sinceCoil: number, sinceDefeat: number): number {
  const rise = COIL_HEAD.under * (1 - smooth(clamp01(sinceCoil / COIL_HEAD.riseS)))
  return rise + (sinceDefeat < 0 ? 0 : COIL_SLACK.sink * smooth(clamp01(sinceDefeat / COIL_SLACK.seconds)))
}

/** Pushes `p` straight out from the eye `cam` to at least `WYRM_COIL.clearEye` from it. */
export function keepClear(p: Point3, cam: Point3): Point3 {
  const dx = p.x - cam.x
  const dy = p.y - cam.y
  const dz = p.z - cam.z
  const d = Math.hypot(dx, dy, dz)
  if (d >= WYRM_COIL.clearEye || d < 1e-3) return p
  const k = WYRM_COIL.clearEye / d
  p.x = cam.x + dx * k
  p.y = cam.y + dy * k
  p.z = cam.z + dz * k
  return p
}

/** The spiral's angle at track distance `s`, sliding back along the rails as it turns. */
export function coilAngle(coil: WyrmCoil, s: number, sinceCoil: number): number {
  return 2 * Math.PI * ((s - coil.from) / WYRM_COIL.pitch + WYRM_COIL.slide * sinceCoil)
}

/** Track distance of segment `i` (0 behind its head at the span's end, the last at its start). */
export function coilSegmentS(coil: WyrmCoil, i: number): number {
  return coil.to - ((i + 0.5) / WYRM_COIL.segments) * (coil.to - coil.from)
}


/** One of the coil's frames, between its samples (see `WyrmCoil`). */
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

function lerpAt(a: Float32Array, i: number, k: number): number {
  return a[i] + (a[i + 1] - a[i]) * k
}

export function coilFrame(out: CoilFrame, coil: WyrmCoil, s: number): CoilFrame {
  const u = Math.min(coil.count - 1, Math.max(0, (s - coil.start) / COIL_STEP))
  const i = Math.min(coil.count - 2, Math.floor(u))
  const k = u - i
  out.cx = lerpAt(coil.cx, i, k)
  out.cy = lerpAt(coil.cy, i, k)
  out.cz = lerpAt(coil.cz, i, k)
  out.nx = lerpAt(coil.nx, i, k)
  out.nz = lerpAt(coil.nz, i, k)
  out.bx = lerpAt(coil.bx, i, k)
  out.by = lerpAt(coil.by, i, k)
  out.bz = lerpAt(coil.bz, i, k)
  out.inner = coil.inner[k < 0.5 ? i : i + 1]
  out.half = lerpAt(coil.half, i, k)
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
