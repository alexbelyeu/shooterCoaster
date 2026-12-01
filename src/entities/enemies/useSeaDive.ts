import { useThree } from '@react-three/fiber'
import { useCallback, useRef } from 'react'
import type * as THREE from 'three'
import type { EnemyType } from '@/types/level'
import { maxReadableDistance } from './enemyReadability'
import { inRiderSight } from './riderSight'
import { SEA_DIVE, diveProgress } from './seaDive.hot'

/**
 * A sea creature's dive (`seaDive.hot.ts`, #1059) for its `updatePosition`: how far into it the body is at game second
 * `time`. Only a spawned enemy (one that can escape, `onEscape`) dives; the turntable's stay up.
 */
export function useSeaDive(type: EnemyType, escapes: boolean): (mesh: THREE.Object3D, time: number) => number {
  const camera = useThree((s) => s.camera)
  const seenAt = useRef(-1)
  const upAt = useRef(-1)
  const stay = SEA_DIVE.stay[type]
  const near = maxReadableDistance(type)
  return useCallback(
    (mesh: THREE.Object3D, time: number) => {
      if (!escapes || stay === undefined) return 0
      if (seenAt.current < 0) {
        if (upAt.current < 0) upAt.current = time
        // Left unseen `unseenS` after it came up, it goes all the same: a straggler doesn't wait for the track to come back by.
        if (time - upAt.current >= SEA_DIVE.unseenS) seenAt.current = time - stay
        else if (!inRiderSight(mesh.position, camera, near, SEA_DIVE.seenCos)) return 0
        else seenAt.current = time
      }
      return diveProgress(time - seenAt.current, stay)
    },
    [camera, escapes, near, stay],
  )
}
