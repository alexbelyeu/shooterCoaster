import { useCallback, useEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { BELAY } from '@/combat/belay'
import { claimClimber, releaseHunt, shootHunt, steerHunt, type Hunt } from '@/combat/belayBoard'

export type HuntStep = 'free' | 'hunting' | 'over'

export interface BelayHunter {
  /**
   * Call each frame from `updatePosition` with where its own motion put it. `ready`: it has landed (it may claim a climber
   * in its first `BELAY.claimWindowS` from then). While it hunts, or once its hunt is over, `position` is moved to its place
   * on the approach: 'free' leaves it to its own motion.
   */
  step: (position: THREE.Vector3, time: number, ready: boolean) => HuntStep
  /** Pass as `EnemyBase`'s `onHit`: a hunter shot in time saves its climber. */
  shot: () => void
}

/** A pest's belay duty (#1391, `combat/belay.ts`): on `wall` (null on the floor), it goes for a climber in reach as it lands. */
export function useBelayHunt(id: string, wall: unknown): BelayHunter {
  const landedAt = useRef(-1)
  const lastTime = useRef(0)
  const hunt = useRef<Hunt | null>(null)
  useEffect(() => () => releaseHunt(id), [id])

  const step = useCallback(
    (position: THREE.Vector3, time: number, ready: boolean): HuntStep => {
      lastTime.current = time
      if (!hunt.current) {
        if (!ready) return 'free'
        if (landedAt.current < 0) landedAt.current = time
        if (time - landedAt.current > BELAY.claimWindowS) return 'free'
        hunt.current = claimClimber(id, position, wall, time)
        if (!hunt.current) return 'free'
      }
      const h = hunt.current
      steerHunt(h, time)
      position.set(h.x, h.y, h.z)
      return h.over ? 'over' : 'hunting'
    },
    [id, wall],
  )
  const shot = useCallback(() => shootHunt(id, lastTime.current), [id])
  return useMemo(() => ({ step, shot }), [step, shot])
}
