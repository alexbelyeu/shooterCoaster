import { useCallback, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { inRiderSight } from './riderSight'
import { slipStep, type SlipAway, type SlipClock } from './slipAway.hot'
import { useGameStore } from '@/store/useGameStore'

/**
 * An enemy's slip away (`slipAway.hot.ts`): call it each frame from `updatePosition` with where it is; it returns how far
 * it has gone, or -1 once it is gone (return 'escaped'). Without `s` it always returns 0: it stays. While `hold` (a crow
 * down at a kill, #1366) its clock stops and it stays. A `scatters` one goes when the boss falls.
 */
export function useSlipAway(s: SlipAway | undefined): (position: THREE.Vector3, time: number, hold?: boolean) => number {
  const camera = useThree((st) => st.camera)
  const clock = useRef<SlipClock>({ seenAt: -1, lastAt: 0 }).current
  return useCallback(
    (position: THREE.Vector3, time: number, hold = false) => {
      if (!s) return 0
      const sighted = clock.seenAt < 0 && !hold && inRiderSight(position, camera, s.near, s.seenCos)
      return slipStep(s, clock, time, sighted, useGameStore.getState().bossSeconds !== null, hold)
    },
    [camera, s, clock],
  )
}
