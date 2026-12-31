import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'
import { mayClaim } from '@/combat/belay'
import { claimClimber, releaseHunt, shootHunt, steerHunt, type Hunt } from '@/combat/belayBoard'
import { levelStepped } from '@/testing/e2eState'

export interface BelayHunter {
  /**
   * Whether it hunts. Call each frame from `updatePosition` with where its own motion put it. `ready`: it has landed (it may claim a climber
   * in its first `BELAY.claimWindowS` from then). While it hunts, `position` is moved to its place on the approach; once its
   * hunt is over (a whipper, or its climber gone) it is free again: its own motion, shifted by where the hunt left it.
   */
  step: (position: Vector3, time: number, ready: boolean) => boolean
  /** Pass as `EnemyBase`'s `onHit`: a hunter shot in time saves its climber. */
  shot: () => void
}

/** A pest's belay duty (#1391, `combat/belay.ts`): on `wall` (null on the floor), it goes for a climber in reach as it lands. */
export function useBelayHunt(id: string, wall: unknown): BelayHunter {
  const landedAt = useRef(-1)
  const lastTime = useRef(Number.NaN)
  const hunt = useRef<Hunt | null>(null)
  const ended = useRef(false)
  const offset = useRef(new Vector3()).current
  useEffect(() => () => releaseHunt(id), [id])

  const step = useCallback(
    (position: Vector3, time: number, ready: boolean): boolean => {
      const last = lastTime.current
      lastTime.current = time
      if (!hunt.current) {
        if (!ready) return false
        if (landedAt.current < 0) landedAt.current = time
        if (!mayClaim(landedAt.current, time, last, levelStepped())) return false
        hunt.current = claimClimber(id, position, wall, time)
        if (!hunt.current) return false
      }
      const h = hunt.current
      if (h.over) {
        // Its own motion again, carried on from where the hunt left it.
        if (!ended.current) {
          ended.current = true
          offset.set(h.x - position.x, h.y - position.y, h.z - position.z)
        }
        position.add(offset)
        return false
      }
      steerHunt(h, time)
      position.set(h.x, h.y, h.z)
      return true
    },
    [id, wall],
  )
  const shot = useCallback(() => shootHunt(id, lastTime.current), [id])
  return useMemo(() => ({ step, shot }), [step, shot])
}
