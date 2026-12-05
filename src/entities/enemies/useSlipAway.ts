import { useCallback, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { inRiderSight } from './riderSight'
import { scatterSeenAt, slipOffset, slipped, type SlipAway } from './slipAway.hot'
import { useGameStore } from '@/store/useGameStore'

/**
 * An enemy's slip away (`slipAway.hot.ts`): call it each frame from `updatePosition` with where it is; it returns how far
 * it has gone, or -1 once it is gone (return 'escaped'). Without `s` it always returns 0: it stays. While `hold` (a crow
 * down at a kill, #1366) its clock stops and it stays. A `scatters` one goes when the boss falls.
 */
export function useSlipAway(s: SlipAway | undefined): (position: THREE.Vector3, time: number, hold?: boolean) => number {
  const camera = useThree((st) => st.camera)
  const seenAt = useRef(-1)
  const lastAt = useRef(0)
  return useCallback(
    (position: THREE.Vector3, time: number, hold = false) => {
      if (!s) return 0
      const held = time - lastAt.current
      lastAt.current = time
      if (hold) {
        if (seenAt.current >= 0) seenAt.current += held
        return 0
      }
      seenAt.current = scatterSeenAt(s, seenAt.current, time, useGameStore.getState().bossSeconds !== null)
      if (seenAt.current < 0) {
        if (!inRiderSight(position, camera, s.near, s.seenCos)) return 0
        seenAt.current = time
      }
      const seen = time - seenAt.current
      return slipped(s, seen) ? -1 : slipOffset(s, seen)
    },
    [camera, s],
  )
}
