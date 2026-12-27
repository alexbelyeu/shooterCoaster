import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import type { DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'

const _at = new THREE.Vector3()

/** The camera shaken by `trauma` ([amount, ms]). */
export function shake(trauma: readonly [number, number]): void {
  eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

/** A boss bursting out of its ground: a cloud of `style`, and the camera shaken by `trauma`. */
export function groundBurst(style: DeathStyle, x: number, y: number, z: number, trauma?: readonly [number, number]): void {
  getExplosionPool()?.explode(_at.set(x, y, z), style)
  if (trauma) shake(trauma)
}
