import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { DeathStyle } from '@/effects/deathStyles'
import type { SightBlast } from '@/combat/sightBlast'
import { indexAhead, trackView } from '@/entities/spawning/riderView'
import { CHAMPION_ENTER, CHAMPION_EXIT, PATH_STEP, takesHit, tickFight } from './champion.hot'
import { vec } from './paintedParts'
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
  /** What its idle motion runs on, accumulated in `tick` so a hit quickens it without a jump (`Champion.tempo`). */
  phase: number
  /** A hit's jolt, 1 as it lands down to 0. */
  jolt: number
  /** Seconds each target has been out, below 0 while it stands. */
  out: number[]
  /** Seconds since it fell (`beaten`) or left; below 0 while it fights. */
  end: number
  /** Seconds since it fell; 0 until it does. */
  fall: number
  /** How far off it is as it arrives or leaves unbeaten: 1 (gone) to 0 (here). */
  away: number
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
  /** Seconds it takes to go down or leave, `CHAMPION_EXIT` if it doesn't say. */
  exit?: number
  /** World units ahead of the rider, and over his line of sight. */
  ahead: number
  up: number
  /** At least this far over the ground, `CLEARANCE` if it doesn't say: less keeps one that goes on foot low in the view. */
  clear?: number
  /** How much faster `ChampionState.phase` runs as its hits land: 1 + `tempo` times as fast once it is nearly down. */
  tempo: number
  targets: readonly ChampionTarget[]
  /** Which of its meshes is a light: drawn unlit, so it stays the brightest part. */
  glow?: number
  /** Its meshes' geometries, coloured per vertex, drawn in one frame that faces the rider (+z). */
  build(): THREE.BufferGeometry[]
  /** Moves `body` (its children are the meshes) for the frame. Allocates nothing. */
  pose(body: THREE.Object3D, state: ChampionState): void
  /** False while it takes no hits: a shot glances off. */
  open?(age: number): boolean
  /** Its fall also takes the `targets` enemies nearest it on screen, within `reach` half screen heights. */
  blast?: SightBlast
  /** Its fall's lights, and its sound. */
  burst: DeathStyle
}

/** How many of its path's points either side each is averaged over: the car's swerves don't throw it about. */
const SMOOTH = 8
const CLEARANCE = 120

/** The level seconds it is on screen, from its arrival to the end of its exit: no other sight, nor the golden target, may fall in it. */
export const championWindow = ({ from, seconds, exit = CHAMPION_EXIT }: Pick<Champion, 'from' | 'seconds' | 'exit'>): readonly [number, number] =>
  [from - CHAMPION_ENTER, from + seconds + exit]

/** A fight's rules, pure: which hits count, when it falls and when it leaves. */
export function createFight(champion: Pick<Champion, 'targets' | 'seconds' | 'exit' | 'tempo' | 'open'>) {
  const hp = champion.targets.map((t) => t.hits)
  const total = hp.reduce((n, h) => n + h, 0)
  const state: ChampionState = { age: -CHAMPION_ENTER, left: 1, phase: -CHAMPION_ENTER, jolt: 0, out: hp.map(() => -1), end: -1, fall: 0, away: 1, beaten: false }
  return {
    state,
    /** Whether target `i` takes a hit now; `false` for a shield, undefined for no target at all. */
    takes: (i: number): boolean | undefined => takesHit(champion, hp, state, i),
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
    tick: (age: number): void => tickFight(champion, hp, state, age),
  }
}

/** Where the champion rides from its arrival to its exit, a point a `PATH_STEP`: ahead of the rider's look, clear of the ground. */
export function championPath(
  { from, seconds, exit = CHAMPION_EXIT, ahead, up, clear = CLEARANCE }: Pick<Champion, 'from' | 'seconds' | 'exit' | 'ahead' | 'up' | 'clear'>,
  table: ArcTable, profile: Float64Array, trackScale: number, ground: HeightFunction,
): THREE.Vector3[] {
  const count = Math.ceil((CHAMPION_ENTER + seconds + exit) / PATH_STEP) + 2
  const raw = Array.from({ length: count + 2 * SMOOTH }, (_, k) => {
    const ridden = riddenAt(profile, from - CHAMPION_ENTER + (k - SMOOTH) * PATH_STEP) % table.length
    const { eye, dir } = trackView(table, indexAhead(table, 0, ridden), trackScale)
    const at = vec(eye).addScaledVector(vec(dir), ahead)
    at.y = Math.max(at.y + up, ground(at.x, at.z) + clear)
    return at
  })
  return Array.from({ length: count }, (_, i) =>
    raw.slice(i, i + 2 * SMOOTH + 1).reduce((sum, p) => sum.addScaledVector(p, 1 / (2 * SMOOTH + 1)), new THREE.Vector3()))
}
