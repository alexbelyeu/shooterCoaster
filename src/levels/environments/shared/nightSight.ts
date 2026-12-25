import type * as THREE from 'three'
import type { GoldenTargetSpot } from '@/types/level'
import type { KillSound } from '@/audio/sfxDesign'
import { createRng } from '@/utils/rng'
import type { World } from '../worlds'
import { layer, type DeathLayer, type DeathStyle } from '@/effects/deathStyles'

/** One coming of a Night Ride's sight: `from` level seconds, where it stands (`goldenTargetPosition`). */
export interface NightVisit extends GoldenTargetSpot {
  from: number
}

/** What comes out in a world only on its Night Ride (#2510, `World.nightSight`), or only on some rides (#2561, `World.rareSight`), in its chunk; `canvas/NightSights.tsx` runs it. */
export interface NightSight {
  /** The fair's sign over a hit. */
  label: string
  /** How long each visit lasts, game seconds. */
  seconds: number
  visits: readonly NightVisit[]
  /** The hit sphere's radius, world units. */
  radius: number
  /** Its mesh, coloured per vertex and unlit. */
  build(): THREE.BufferGeometry
  /** Moves the mesh `k` (0..1) of the way through a visit: +x is the rider's right, +y up, +z back toward the rider, the visit's spot at 0. Allocates nothing. */
  pose(mesh: THREE.Object3D, k: number): void
  /** A hit also takes up to `targets` enemies within `reach` half screen heights of it; before `from` (0..1) of the visit, only the nearest one. */
  blast?: { from?: number; reach: number; targets: number }
  sound?: KillSound
  /** What the player sees of a hit, unless its `end` shows it. */
  burst?: DeathStyle
  /** The rider's shot landed on it at `at`. */
  hit?(at: THREE.Vector3): void
  /** A visit is over at `at`, shot or not. */
  end?(at: THREE.Vector3): void
  /** Its sound as a visit starts. */
  call(at: THREE.Vector3): void
}

/** A hit sight going up in `colors`: 48 lights, moved by `more`. */
export const nightBurst = (colors: readonly string[], sound: KillSound, more?: Partial<DeathLayer>): DeathStyle => ({
  layers: [layer({ shape: 'mote', count: 48, colors, glow: 1.3, speed: [30, 80], drag: 1.2, size: 4, hold: 0.5, ...more })],
  lifetime: 2.6, scale: 3, sound,
})

/** How far through its visit from `from` the sight is at level second `t`: below 0 before it, 1 and up once it is over. */
export function visitShare(t: number, from: number, seconds: number): number {
  return (t - from) / seconds
}

/** Whether a run has its world's sight out: a campaign Night Ride's alone (the Daily's `night` rule rides the same dark without it). */
export function nightSightOut(mode: string, night: boolean): boolean {
  return mode === 'campaign' && night
}

/**
 * Whether a run has its world's rare visitor out (#2561): a campaign run on one seed in four (the Daily is one board for
 * everyone), once the world has been `ridden` to its results. `~seed`: a draw of its own, not the spawner's first.
 */
export function rareSightOut(mode: string, seed: number, ridden: boolean): boolean {
  return mode === 'campaign' && ridden && createRng(~seed)() < 0.25
}

/** The one sight a run mounts, and whether it comes: a Night Ride's own, or the rare visitor, never both. */
export function runSight(world: Pick<World, 'nightSight' | 'rareSight'>, mode: string, night: boolean, rareOut: boolean): { sight?: NightSight; out: boolean } {
  return nightSightOut(mode, night) ? { sight: world.nightSight, out: true } : { sight: world.rareSight, out: rareOut }
}
