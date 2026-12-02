import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { clearOfKeepOff, type KeepOff } from './spawnPlacement'

/**
 * Level 2's sand wakes (#1361): a scorpion that travels under the sand, all the rider sees a furrow ploughing across the
 * dunes towards the track with dust at its head. Shot at the head it is blown out of the ground (`unearths`: its kill
 * plus `scoring.ts` `UNEARTHED`); missed, it surfaces at its trackside slot and scuttles like any scorpion.
 *
 * A wake runs straight from `from` to its surfacing slot `to` at `SAND_WAKE.speed`, picked at placement so no point of it
 * comes near the rails or a landmark, over the drawn ground (`createTerrainSurface`): its height sampled every `STEP` at
 * placement, which is linear between its grid vertices tens of units apart, so the frame's lookup is two reads. Pure: no
 * React, no three.
 */
export interface SandWake {
  fromX: number
  fromZ: number
  toX: number
  toZ: number
  /** Unit direction of travel, in plan. */
  ux: number
  uz: number
  length: number
  /** Seconds under the sand, from the wake's start to its surfacing. */
  seconds: number
  /** The drawn ground's height every `STEP` along the path, from its start to the slot. */
  ground: readonly number[]
}

export const SAND_WAKE = {
  /** Units of furrow from where it starts to the surfacing slot: ~4 s of ploughing. */
  length: 200,
  /** Units a second under the sand: a moving line to lead, slower than a crow. */
  speed: 50,
  /** Seconds it takes to rise out of the sand at its slot. */
  surfaceSeconds: 0.6,
  /** Seconds its furrow takes to settle once it is up. */
  settleSeconds: 1.5,
  /** Every point of the path keeps this far (in plan) from the rails: trackside slots stand at least 60 off them. */
  clearance: 45,
  /** The head's centre over the drawn ground: what a shot aims at. */
  headLift: 5,
} as const

/** Turns off "straight away from the rider" tried in turn, so the furrow crosses the view, not only towards it. */
const TURNS = [0.8, 1.1, 0.5, 1.4, 0.2, 0]
/** Furrow lengths tried, longest first: a slot hemmed in by the rails gets a shorter run in. */
const LENGTHS = [SAND_WAKE.length, 0.7 * SAND_WAKE.length]
/** Path samples, in units: checked against the rails and landmarks, and the ground's height there. */
const STEP = 5

export interface WakeWorld {
  index: TrackIndex
  keepOff: readonly KeepOff[]
  /** The terrain as drawn. */
  groundFn: HeightFunction
}

/**
 * A wake ending at the surfacing slot `to`, coming from beyond it as seen from `camera` (the rider at the wave's
 * placement), turned off that line either way. Null when no heading keeps the whole furrow clear of the rails and the
 * landmarks: that scorpion walks on the surface.
 */
export function planWake(to: Vec3, camera: Vec3, world: WakeWorld, rng: Rng): SandWake | null {
  // A slot may stand inside a landmark's generous circle (a dune's foot): its furrow keeps out of the others.
  const keepOff = world.keepOff.filter((c) => clearOfKeepOff(to, [c], 0))
  const away = Math.atan2(to.z - camera.z, to.x - camera.x)
  const sign = rng() < 0.5 ? -1 : 1
  for (const length of LENGTHS) {
    for (const turn of TURNS) {
      for (const side of [sign, -sign]) {
        const heading = away + side * turn
        // Travelling towards the slot: the start lies back along -u.
        const ux = -Math.cos(heading)
        const uz = -Math.sin(heading)
        const wake: SandWake = {
          fromX: to.x - ux * length,
          fromZ: to.z - uz * length,
          toX: to.x,
          toZ: to.z,
          ux,
          uz,
          length,
          seconds: length / SAND_WAKE.speed,
          ground: [],
        }
        if (!wakeClear(wake, world.index, keepOff)) continue
        const ground: number[] = []
        for (let d = 0; d <= length; d += STEP) ground.push(world.groundFn(wake.fromX + ux * d, wake.fromZ + uz * d))
        return { ...wake, ground }
      }
    }
  }
  return null
}

/** Every `STEP` of the path, slot included, clear of the rails and outside every landmark. */
export function wakeClear(wake: SandWake, index: TrackIndex, keepOff: readonly KeepOff[]): boolean {
  const p = { x: 0, y: 0, z: 0 }
  for (let d = 0; d <= wake.length; d += STEP) {
    p.x = wake.fromX + wake.ux * d
    p.z = wake.fromZ + wake.uz * d
    if (index.near(p.x, p.z, SAND_WAKE.clearance)) return false
    if (!clearOfKeepOff(p, keepOff, 0)) return false
  }
  return true
}

/** How far along its path the head is, `t` s after the wake starts: 0 at its start, `length` at the slot. */
export function wakeDistance(wake: SandWake, t: number): number {
  return Math.min(wake.length, Math.max(0, t) * SAND_WAKE.speed)
}

/** The point `d` along the path on the drawn ground, `lift` above it, into `out`. Allocation-free: called every frame. */
export function wakePoint(wake: SandWake, d: number, lift: number, out: { x: number; y: number; z: number }): void {
  out.x = wake.fromX + wake.ux * d
  out.z = wake.fromZ + wake.uz * d
  const { ground } = wake
  const at = Math.min(ground.length - 1, Math.max(0, d / STEP))
  const i = Math.min(ground.length - 2, Math.floor(at))
  out.y = ground[i] + (ground[i + 1] - ground[i]) * (at - i) + lift
}

/** Under the sand: the window in which a shot on the head unearths it (`UNEARTHED`). */
export function unearths(wake: SandWake, t: number): boolean {
  return t < wake.seconds
}

/** 0 under the sand, rising to 1 as it surfaces at its slot. */
export function surfaced(wake: SandWake, t: number): number {
  return Math.min(1, Math.max(0, (t - wake.seconds) / SAND_WAKE.surfaceSeconds))
}
