import type { Player } from '@/combat/hitFeedback'
import type * as THREE from 'three'
import type { CollisionTarget } from '@/combat/CollisionManager'
import type { WeaponType } from '@/combat/weapons/weaponTypes'
import type { PierceState } from './bulletMotion.hot'

export interface Bullet extends PierceState<CollisionTarget> {
  alive: boolean
  bornAt: number
  position: THREE.Vector3
  /** Position at the start of this frame's step (the swept hit test runs prev → position). */
  prev: THREE.Vector3
  direction: THREE.Vector3
  weapon: WeaponType
  /** Multiplier on target hit radii for this bullet (touch shots get a little slack). */
  hitScale: number
  /** The muzzle, then each target it hits: a `line`'s rope is drawn on from here. */
  lastHit: THREE.Vector3
  /** Drawn position minus hit-test position at birth (muzzle tip − camera). */
  muzzleOffset: THREE.Vector3
  /** The pool sets muzzleOffset on the first frame, once the gun has turned to the shot. */
  muzzlePending: boolean
  travelled: number
  /** Fired while FRENZY was on: its hit counts toward the FRENZY medals by when it was fired, not when it lands (#904). */
  firedInFrenzy: boolean
  /** The trigger pull that fired it (`lastShot.serial`, one for a whole fan). */
  pull: number
  player: Player
  /** Crosswind (#1398): the view's unit right at the shot, and the gust's signed strength then (0: a straight shot). */
  windDir: THREE.Vector3
  wind: number
  /** Whether a gust's kill may pay "Read the Wind!" (false: an assisted shot the tap didn't lead, #1473). */
  windReadable: boolean
  /** `travelled` before this frame's step: the drift is `driftAt` of the two. */
  travelledPrev: number
  /** A miss that has met the ground (#2647): no longer drawn, but it still hits what it would have. */
  landed: boolean
  /** A piece of scenery answered it (#2688): it has counted as a hit. */
  answered: boolean
}

export interface BulletPoolHandle {
  /** Returns true if a bullet left the barrel (false when the pool is full); `fireAtNDC` paces the trigger. */
  fire: (origin: THREE.Vector3, direction: THREE.Vector3, hitScale: number, weapon: WeaponType, windDir: THREE.Vector3, wind: number, windReadable: boolean, player: Player) => boolean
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
