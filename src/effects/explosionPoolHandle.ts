import type * as THREE from 'three'
import type { DeathStyle } from './deathStyles'

export interface ExplosionPoolHandle {
  /** `kill`: this burst is an enemy kill's own (`emitKill`); the e2e hook reports its style apart from ambient bursts. */
  explode: (position: THREE.Vector3, style: DeathStyle, kill?: boolean) => void
  /** A miss's puff (#2647), `scale` × its style's size: never in a kill's slot, so none when the pool is full of them. */
  puff: (position: THREE.Vector3, style: DeathStyle, scale: number) => void
  /** The world's own Showstopper (`World.showstopper`), carried along `ahead` of the rider, `scale` × `FIGURE_RADIUS` from its centre to its edge. */
  showstopper: (ahead: THREE.Vector3, scale: number) => void
}

let poolHandle: ExplosionPoolHandle | null = null

export function setExplosionPool(handle: ExplosionPoolHandle | null): void {
  poolHandle = handle
}

export function getExplosionPool(): ExplosionPoolHandle | null {
  return poolHandle
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    poolHandle = null
  })
}
