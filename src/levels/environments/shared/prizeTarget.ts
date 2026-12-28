import * as THREE from 'three'
import { unregisterCollisionTarget, type TargetSpec } from '@/combat/CollisionManager'
import type { DeathStyle } from '@/effects/deathStyles'
import { emitKill, scoreKill, type KillExtras } from '@/entities/enemies/killPop'

/** A beaten boss's prize flying out (level 1's balloons, #2256; the encore's, #2686): a bonus target, shot once for `score`; its popup is a plain kill's unless `extras` says `big`. */
export function prizeTarget(id: string, radius: number, score: number, style: DeathStyle, drawnBy: () => THREE.Object3D | null, extras?: KillExtras) {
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
      emitKill(prize.at, score, style, extras)
    },
  }
  return prize
}

type Prop = Extract<TargetSpec, { kind: 'prop' }>

/** A set piece's target, `radius` round `at` (read each frame, so it can move); `onHit` says whether the hit worked it. */
export const propTarget = (id: string, radius: number, at: THREE.Vector3, drawnBy: Prop['drawnBy'], onHit: Prop['onHit']): Prop =>
  ({ id, kind: 'prop', drawnBy, getPosition: () => at, radiusSq: radius ** 2, onHit })
