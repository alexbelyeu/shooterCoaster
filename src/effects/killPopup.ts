import type { EnemyKilledEvent } from '@/combat/hitFeedback'
import { useGameStore } from '@/store/useGameStore'
import type { ScorePopupEvent } from './ScorePopups'

/** A kill's or a bonus's popup. Its word is one of the run's feats every time, which the medals count (#2463), however often the popup says it (`nameOnce`). */
export function killPopup(d: Omit<EnemyKilledEvent, 'position' | 'combo'>): Omit<ScorePopupEvent, 'screenX' | 'screenY'> {
  const { addFeat, firstRide } = useGameStore.getState()
  if (d.label && !d.trick) addFeat(d.label)
  // A first ride's trick (#2966) pays without its call.
  const sign = !d.trick ? { label: d.label } : firstRide ? {} : { trick: d.trick, call: d.label }
  return { multiplier: d.multiplier, score: d.score, big: d.big && (d.bossPart ? 'boss' : 'prize'), ...sign }
}
