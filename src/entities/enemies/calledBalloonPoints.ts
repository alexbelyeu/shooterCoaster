import { useCallback } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { RUN_SECONDS } from '@/levels/pacing'
import { balloonPoints } from '@/levels/barkerCall'

/** A balloon's base points at the hit (`EnemyBase`'s `pointsAtHit`): doubled while the barker calls its colour (#1367). */
export function useCalledBalloonPoints(colour: number, scoreValue: number) {
  return useCallback(() => {
    const { barkerCalls, timeRemaining } = useGameStore.getState()
    return barkerCalls ? balloonPoints(barkerCalls, colour, RUN_SECONDS - timeRemaining) : scoreValue
  }, [colour, scoreValue])
}
