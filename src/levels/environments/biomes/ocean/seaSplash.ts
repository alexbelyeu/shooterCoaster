import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import type { DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'

/** Spray at `at`, a camera kick (amount, ms) and, unless `quiet`, the splash's sound. */
export function seaSplash(at: THREE.Vector3, style: DeathStyle, trauma: readonly [number, number], quiet = false) {
  getExplosionPool()?.explode(at, style)
  eventBus.emit(CAMERA_TRAUMA_EVENT, ...trauma)
  if (!quiet) sfx().kill(1, 'splash', placeSound(at))
}
