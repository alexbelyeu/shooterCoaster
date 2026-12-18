/**
 * A `merge` wave's flock (#1401): its storm puffs' shared state, made per wave by `EnemySpawner.tsx` and driven by
 * `puffMerge.ts`. Apart from it so the spawner, in the code every level loads, carries none of the merge's rules.
 */
export interface P3 {
  x: number
  y: number
  z: number
}

export interface Three {
  /** Member indices; the first is the host, the one that becomes the thunderhead. */
  members: [number, number, number]
  centre: P3
  /** 0..1 of the drift together; 1 is touching. */
  pull: number
  /** A member was shot (or got away) before they touched: the rest drift on alone. */
  broken: boolean
  /** Game second they touched, -1 before. */
  mergedAt: number
}

export interface Flock {
  ids: string[]
  spawns: P3[]
  /** Each member's three, -1 for none. */
  threeOf: number[]
  threes: Three[]
  firstAt: number
  formed: boolean
  lastT: number
}

export type Role = 'free' | 'pulling' | 'host' | 'eaten'

export function createFlock(): Flock {
  return { ids: [], spawns: [], threeOf: [], threes: [], firstAt: -1, formed: false, lastT: 0 }
}
