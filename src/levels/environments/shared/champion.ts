import type * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { KillSound } from '@/audio/sfxDesign'
import type { DeathStyle } from '@/effects/deathStyles'
import type { NightSight } from './nightSight'
import { indexAhead, trackView } from '@/entities/spawning/spawnPlacement'
import { riddenAt } from '@/track/ridePhysics.hot'

/** One of a champion's targets, in its own frame (`Champion.pose` moves the frame): `hits` shots put it out. */
export interface ChampionTarget {
  x: number
  y: number
  radius: number
  hits: number
}

/** The champion a frame: what `Champion.pose` draws from. One object, updated in place. */
export interface ChampionState {
  /** Seconds since it became a target (below 0 as it arrives). */
  age: number
  /** Share of its hits still to land, 1 to 0. */
  left: number
  /** A hit's jolt, 1 as it lands down to 0. */
  jolt: number
  /** Seconds each target has been out, below 0 while it stands. */
  out: number[]
  /** Seconds since it fell (`beaten`) or left; below 0 while it fights. */
  end: number
  beaten: boolean
}

/**
 * A world's champion (#2648, `World.champion`): one oversized character halfway round the ride that takes a few seconds of
 * steady fire, keeping ahead of the car. No boss: no bar, no phases, no stop. `canvas/ChampionFight.tsx` runs it.
 */
export interface Champion {
  /** The fair's sign over its fall. */
  label: string
  /** Level seconds it becomes a target, and for how long. */
  from: number
  seconds: number
  /** World units ahead of the rider, and over his line of sight. */
  ahead: number
  up: number
  targets: readonly ChampionTarget[]
  /** Its meshes' geometries, coloured per vertex and unlit, drawn in one frame that faces the rider (+z). */
  build(): THREE.BufferGeometry[]
  /** Moves `body` (its children are the meshes) for the frame. Allocates nothing. */
  pose(body: THREE.Object3D, state: ChampionState): void
  /** False while it takes no hits: a shot glances off. */
  open?(age: number): boolean
  /** Its fall also takes the `targets` enemies nearest it on screen, within `reach` half screen heights. */
  blast?: NightSight['blast']
  sound: KillSound
  burst: DeathStyle
}

/** Seconds it takes to arrive, and to go down or leave. */
export const CHAMPION_ENTER = 0.7
export const CHAMPION_EXIT = 1.6
const JOLT = 0.25
/** Its path's points, seconds apart, and how many either side each is averaged over: the car's swerves don't throw it about. */
const STEP = 0.1
const SMOOTH = 8

/** How far into its arrival or its leaving it is, 0 (away) to 1 (here). */
export const arrived = ({ age, end, beaten }: ChampionState): number =>
  end >= 0 && !beaten ? 1 - Math.min(1, end / CHAMPION_EXIT) : Math.min(1, 1 + age / CHAMPION_ENTER)

export const totalHits = ({ targets }: Pick<Champion, 'targets'>): number => targets.reduce((n, t) => n + t.hits, 0)

/** A fight's rules, pure: which hits count, when it falls and when it leaves. `hp` is each target's hits left. */
export function createFight(champion: Pick<Champion, 'targets' | 'seconds' | 'open'>) {
  const hp = champion.targets.map((t) => t.hits)
  const total = totalHits(champion)
  const state: ChampionState = { age: -CHAMPION_ENTER, left: 1, jolt: 0, out: hp.map(() => -1), end: -1, beaten: false }
  return {
    state,
    hp,
    /** Whether target `i` takes a hit now; `false` for a shield, undefined for no target at all. */
    takes: (i: number): boolean | undefined =>
      state.age < 0 || state.end >= 0 || hp[i] <= 0 ? undefined : (champion.open?.(state.age) ?? true),
    hit(i: number): void {
      hp[i]--
      state.left -= 1 / total
      state.jolt = 1
      if (hp[i] <= 0) state.out[i] = 0
      if (hp.every((h) => h <= 0)) {
        state.end = 0
        state.beaten = true
      }
    },
    /** On to `age`. */
    tick(age: number): void {
      const dt = age - state.age
      state.age = age
      state.jolt = Math.max(0, state.jolt - dt / JOLT)
      for (let i = 0; i < hp.length; i++) if (state.out[i] >= 0) state.out[i] += dt
      if (state.end >= 0) state.end += dt
      else if (age >= champion.seconds) state.end = 0
    },
  }
}

/** Where the champion rides from its arrival to its exit, x y z a `STEP`: ahead of the rider's look, over the ground by `clear`. */
export function championPath(
  { from, seconds, ahead, up }: Pick<Champion, 'from' | 'seconds' | 'ahead' | 'up'>,
  table: ArcTable, profile: Float64Array, trackScale: number, ground: HeightFunction, clear = 120,
): Float32Array {
  const count = Math.ceil((CHAMPION_ENTER + seconds + CHAMPION_EXIT) / STEP) + 2
  const raw = Array.from({ length: count + 2 * SMOOTH }, (_, k) => {
    const ridden = riddenAt(profile, from - CHAMPION_ENTER + (k - SMOOTH) * STEP) % table.length
    const { eye, dir } = trackView(table, indexAhead(table, 0, ridden), trackScale)
    const x = eye.x + dir.x * ahead
    const z = eye.z + dir.z * ahead
    return [x, Math.max(eye.y + dir.y * ahead + up, ground(x, z) + clear), z]
  })
  return Float32Array.from({ length: count * 3 }, (_, i) => {
    const k = Math.floor(i / 3)
    let sum = 0
    for (let j = 0; j <= 2 * SMOOTH; j++) sum += raw[k + j][i % 3]
    return sum / (2 * SMOOTH + 1)
  })
}

/** The path's point at fight second `age`. */
export function pathAt(path: Float32Array, age: number, out: THREE.Vector3): THREE.Vector3 {
  const f = Math.min(path.length / 3 - 1.001, Math.max(0, (age + CHAMPION_ENTER) / STEP))
  const i = Math.floor(f) * 3
  const k = f % 1
  return out.set(path[i] + (path[i + 3] - path[i]) * k, path[i + 1] + (path[i + 4] - path[i + 1]) * k, path[i + 2] + (path[i + 5] - path[i + 2]) * k)
}
