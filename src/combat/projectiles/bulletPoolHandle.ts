import type * as THREE from 'three'
import type { CollisionTarget } from '@/combat/CollisionManager'
import type { PierceState } from './bulletMotion.hot'

export interface Bullet extends PierceState<CollisionTarget> {
  alive: boolean
  bornAt: number
  position: THREE.Vector3
  /** Position at the start of this frame's step (the swept hit test runs prev → position). */
  prev: THREE.Vector3
  direction: THREE.Vector3
  /** World units per second. */
  speed: number
  /** Multiplier on target hit radii for this bullet (touch shots get a little slack). */
  hitScale: number
  /** Drawn position minus hit-test position at birth (muzzle tip − camera). */
  muzzleOffset: THREE.Vector3
  /** The pool sets muzzleOffset on the first frame, once the gun has turned to the shot. */
  muzzlePending: boolean
  travelled: number
  /** Fired while FRENZY was on: its hit counts toward the FRENZY medals by when it was fired, not when it lands (#904). */
  firedInFrenzy: boolean
  /** Crosswind (#1398): the unit drift direction across the view at the shot, and the gust's strength then (0: a straight shot). */
  windDir: THREE.Vector3
  wind: number
  /** Distance flown along `direction`, before this frame's step and after it: the drift is `bendAt` of it. */
  alongPrev: number
  along: number
}

export interface BulletPoolHandle {
  /** Returns true if a bullet left the barrel (false when the pool is full); `fireAtNDC` paces the trigger. */
  fire: (origin: THREE.Vector3, direction: THREE.Vector3, hitScale?: number, pierce?: number, windDir?: THREE.Vector3, wind?: number) => boolean
  getLiveBullets: () => Bullet[]
  getLiveBulletCount: () => number
}

let poolHandle: BulletPoolHandle | null = null

export function setBulletPool(handle: BulletPoolHandle | null): void {
  poolHandle = handle
}

export function getBulletPool(): BulletPoolHandle | null {
  return poolHandle
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    poolHandle = null
  })
}
