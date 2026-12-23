/**
 * Ocean's Rogue Wave (#1375), frame by frame: its cross-section, where its crest is and the sharks riding its face. The
 * site it plays on comes from `rogueWave.ts` (`rogueWaveSite`), on ride distance, so it plays the same every run.
 */
import { MathUtils } from 'three'
import type { Vec3 } from '@/utils/vec3'

export const ROGUE_WAVE = {
  /** Seconds before the crest the swell starts to rise, and after it that it has broken flat behind the car. */
  riseSeconds: 5.5,
  breakSeconds: 2.8,
  /** Units a second it rolls at the ride. */
  speed: 75,
  /** The crest under the rails where the car tops it. */
  clearance: 14,
  /** Half its length along the crest; full height over the middle `fullSpan` of that. */
  halfSpan: 760,
  fullSpan: 0.4,
  /** Rolling in it stands this many times its height under the rails; its middle then breaks open for the car, its shoulders still up. */
  tower: 2,
  /** Half the width of that opening, and the seconds from the crest it falls open over. */
  gap: 130,
  openFrom: -1.6,
  openTo: -0.3,
  /** Its ends lag this far behind the middle, a crescent round the ride. */
  bow: 170,
  /** Back slope, face and the lip's throw, in crest heights. */
  back: 2.6,
  front: 1.15,
  lip: 0.45,
} as const

/** Sharks ride this far into the face (behind its glass, under the lip) and let go once the crest is this far past the car. */
export const SURF_INSIDE = 3
export const SURF_RELEASE = 0.6
/** Where in the cross-section a surfing shark rides: between the lip's underside and the face's middle. */
const SURF_SECTION = 5.6 / 7

export interface RogueWaveSite {
  /** Where the crest passes under the car, in plan, and the way it rolls (back along the ride's heading there). */
  x: number
  z: number
  dirX: number
  dirZ: number
  /** Its crest at full height: the rails' height there less `clearance`. */
  height: number
  /** Level seconds of the crest, and the ridden distance every `MARK_STEP` s from `riseSeconds` before it. */
  crestSeconds: number
  marks: Float64Array
}

export const MARK_STEP = 0.25

/** Control points of the cross-section (s forward, y up), back foot to face foot through the crest and the lip. */
const CONTROL = 8
export const SECTION_SAMPLES = (CONTROL - 1) * 8 + 1

export interface WaveShape {
  /** Seconds from the crest (negative: still rolling in). */
  tau: number
  /** The crest's world point at sea level, and its height. */
  x: number
  z: number
  height: number
  /** The section's samples, s forward of the crest and y, at full length. */
  s: Float64Array
  y: Float64Array
  ctrl: Float64Array
}

export function createWaveShape(): WaveShape {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once for the module's wave, once per surfing line's placement
  return { tau: -Infinity, x: 0, z: 0, height: 0, s: new Float64Array(SECTION_SAMPLES), y: new Float64Array(SECTION_SAMPLES), ctrl: new Float64Array(CONTROL * 2) }
}

/** Seconds from the crest at `ridden`, on the ride's own pace; out of the wave's window it is past either end. */
export function waveSeconds(site: RogueWaveSite, ridden: number): number {
  const m = site.marks
  const start = -ROGUE_WAVE.riseSeconds
  if (ridden <= m[0]) return start - 1
  for (let k = 1; k < m.length; k++) {
    if (ridden <= m[k]) {
      const span = m[k] - m[k - 1]
      const frac = span > 0 ? (ridden - m[k - 1]) / span : 1
      return start + (k - 1 + frac) * MARK_STEP
    }
  }
  return ROGUE_WAVE.breakSeconds + 1
}

export function waveVisible(tau: number): boolean {
  return tau > -ROGUE_WAVE.riseSeconds && tau < ROGUE_WAVE.breakSeconds
}

/** Its height, 0–1 of full: it stands up as it rolls in and is flat again `breakSeconds` after the crest. */
export function waveRise(tau: number): number {
  return MathUtils.smoothstep(tau, -ROGUE_WAVE.riseSeconds, -0.6) * (1 - MathUtils.smoothstep(tau, 0.3, ROGUE_WAVE.breakSeconds))
}

/** The lip's curl, 0–1: it grows as the face steepens and falls in as the wave breaks. */
export function waveCurl(tau: number): number {
  return MathUtils.smoothstep(tau, -3.5, -0.5) * (1 - MathUtils.smoothstep(tau, 0.8, 2.2))
}

/** 1 over the middle of the crest, falling to 0 at its ends. */
export function crestTaper(v: number): number {
  const a = Math.abs(v)
  return 1 - MathUtils.smoothstep(a, ROGUE_WAVE.fullSpan * ROGUE_WAVE.halfSpan, ROGUE_WAVE.halfSpan)
}

/** How many times `WaveShape.height` the wave stands at `v`: `tower` all along as it rolls in, 1 under the rails as the car tops it. */
export function crestPeak(tau: number, v: number): number {
  const open = MathUtils.smoothstep(tau, ROGUE_WAVE.openFrom, ROGUE_WAVE.openTo) * (1 - MathUtils.smoothstep(Math.abs(v), 0.3 * ROGUE_WAVE.gap, ROGUE_WAVE.gap))
  return ROGUE_WAVE.tower + (1 - ROGUE_WAVE.tower) * open
}

/** How far the crest at `v` lags behind its middle. */
export function crestBow(v: number): number {
  const k = v / ROGUE_WAVE.halfSpan
  return -ROGUE_WAVE.bow * k * k
}

function setCtrl(c: Float64Array, i: number, s: number, y: number) {
  c[i * 2] = s
  c[i * 2 + 1] = y
}

/** The wave at `tau`: where its crest is and its cross-section's samples. */
export function shapeWave(site: RogueWaveSite, tau: number, out: WaveShape): WaveShape {
  const full = site.height
  const h = full * waveRise(tau)
  const curl = waveCurl(tau)
  const along = ROGUE_WAVE.speed * tau
  out.tau = tau
  out.x = site.x + site.dirX * along
  out.z = site.z + site.dirZ * along
  out.height = h
  const back = ROGUE_WAVE.back * full
  const front = ROGUE_WAVE.front * full
  const lip = ROGUE_WAVE.lip * full * curl
  const c = out.ctrl
  setCtrl(c, 0, -back, 0)
  setCtrl(c, 1, -0.5 * back, 0.42 * h)
  setCtrl(c, 2, -0.15 * back, 0.93 * h)
  setCtrl(c, 3, 0, h)
  setCtrl(c, 4, lip, h * (1 - 0.1 * curl))
  setCtrl(c, 5, 0.5 * lip + 0.12 * front, h * (1 - 0.22 * curl))
  setCtrl(c, 6, 0.6 * front, 0.28 * h)
  setCtrl(c, 7, front, 0)
  for (let i = 0; i < SECTION_SAMPLES; i++) {
    const u = (i / (SECTION_SAMPLES - 1)) * (CONTROL - 1)
    const k = Math.min(CONTROL - 2, Math.floor(u))
    out.s[i] = catmullRom(c, k, u - k, 0)
    out.y[i] = Math.max(0, catmullRom(c, k, u - k, 1))
  }
  return out
}

function catmullRom(c: Float64Array, k: number, t: number, axis: 0 | 1): number {
  const p0 = c[Math.max(0, k - 1) * 2 + axis]
  const p1 = c[k * 2 + axis]
  const p2 = c[(k + 1) * 2 + axis]
  const p3 = c[Math.min(CONTROL - 1, k + 2) * 2 + axis]
  const t2 = t * t
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t2 * t)
}

/** The world point of section sample `i` at `v` along the crest (the wave's mesh vertex). */
export function wavePoint(site: RogueWaveSite, shape: WaveShape, i: number, v: number, out: Vec3): Vec3 {
  return sectionPoint(site, shape, shape.s[i], shape.y[i], v, out)
}

function sectionPoint(site: RogueWaveSite, shape: WaveShape, s: number, y: number, v: number, out: Vec3): Vec3 {
  const tall = crestTaper(v) * crestPeak(shape.tau, v)
  const forward = s + crestBow(v)
  out.x = shape.x + site.dirX * forward - site.dirZ * v
  out.z = shape.z + site.dirZ * forward + site.dirX * v
  out.y = y * tall
  return out
}

/** A surfing shark's point: in the face at `v` along the crest, `SURF_INSIDE` behind its glass, never under the sea. */
export function surfPoint(site: RogueWaveSite, shape: WaveShape, v: number, out: Vec3): Vec3 {
  const u = SURF_SECTION * (CONTROL - 1)
  const k = Math.floor(u)
  const s = catmullRom(shape.ctrl, k, u - k, 0) - SURF_INSIDE
  const y = catmullRom(shape.ctrl, k, u - k, 1)
  sectionPoint(site, shape, s, y, v, out)
  out.y = Math.max(2, out.y)
  return out
}

/** The wave the level is playing (its Features set it while mounted), for the sharks riding it. */
export const rogueWaveNow: { site: RogueWaveSite | null; shape: WaveShape } = { site: null, shape: createWaveShape() }
