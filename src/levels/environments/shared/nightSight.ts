import * as THREE from 'three'
import type { GoldenTargetSpot } from '@/types/level'
import type { KillSound } from '@/audio/sfxDesign'
import type { DeathStyle } from '@/effects/deathStyles'
import { mergePainted, painted } from './paintedParts'

/** One coming of a Night Ride's sight: `from` level seconds, where it stands (`goldenTargetPosition`). */
export interface NightVisit extends GoldenTargetSpot {
  from: number
}

/** What comes out in a world only on its Night Ride (#2510), `World.nightSight` in its chunk; `canvas/NightSights.tsx` runs it. */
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
  /** A hit from `from` (0..1) of the visit on also takes up to `targets` enemies within `reach` half screen heights of it. */
  blast?: { from: number; reach: number; targets: number }
  sound?: KillSound
  /** What the player sees of a hit: a burst, or `'firework'`, the park's own (`effects/Fireworks.tsx`), which flies with a rocket's sound and goes off at the end of a visit nobody shot too. */
  burst: DeathStyle | 'firework'
  /** Its sound as a visit starts. */
  call?(at: THREE.Vector3): void
}

/** A burning head (radius `head`) and the tail under it, `length` long and `radius` wide at the head: a firework's shell, a falling star. */
export function buildComet(head: number, headColor: string, radius: number, length: number, tailColor: string): THREE.BufferGeometry {
  return mergePainted([
    painted(new THREE.IcosahedronGeometry(head, 1), headColor),
    painted(new THREE.ConeGeometry(radius, length, 8), tailColor, [0, -3 - length / 2, 0], [Math.PI, 0, 0]),
  ])
}

/** How far through its visit from `from` the sight is at level second `t`: below 0 before it, 1 and up once it is over. */
export function visitShare(t: number, from: number, seconds: number): number {
  return (t - from) / seconds
}

/** Whether a run has its world's sight out: a campaign Night Ride's alone (the Daily's `night` rule rides the same dark without it). */
export function nightSightOut(mode: string, night: boolean): boolean {
  return mode === 'campaign' && night
}
