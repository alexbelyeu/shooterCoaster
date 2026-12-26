import * as THREE from 'three'
import { unregisterCollisionTarget } from '@/combat/CollisionManager'
import type { DeathStyle } from '@/effects/deathStyles'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'

/** A beaten boss's prize flying out (level 1's balloons, #2256; the encore's, #2686): a bonus target, shot once for `score`. */
export function prizeTarget(id: string, radius: number, score: number, style: DeathStyle, drawnBy: () => THREE.Object3D | null) {
  const prize = {
    id,
    kind: 'bonus' as const,
    drawnBy,
    at: new THREE.Vector3(),
    from: new THREE.Vector3(),
    /** The level second it left; -1 once shot. */
    leftAt: -1,
    getPosition: () => prize.at,
    radiusSq: radius ** 2,
    // Unregistered at once, so never hit twice. No `leftAt` check here: Rollup takes the -1 above for constant and drops the handler.
    onHit: () => {
      prize.leftAt = -1
      unregisterCollisionTarget(id)
      scoreKill(score)
      emitKill(prize.at, score, style)
    },
  }
  return prize
}
