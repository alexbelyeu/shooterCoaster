import type { EnemyKilledEvent } from '@/combat/hitFeedback'
import { useGameStore } from '@/store/useGameStore'
import type { ScorePopupEvent } from './ScorePopups'

/** A kill's or a bonus's popup. Its word is one of the run's feats every time, which the medals count (#2463), however often the popup says it (`nameOnce`). */
export function killPopup(d: Omit<EnemyKilledEvent, 'position' | 'combo'>): Omit<ScorePopupEvent, 'screenX' | 'screenY'> {
  if (d.label && !d.trick) useGameStore.getState().addFeat(d.label)
  return { multiplier: d.multiplier, score: d.score, big: d.big && (d.bossPart ? 'boss' : 'prize'), trick: d.trick, [d.trick ? 'call' : 'label']: d.label }
}
