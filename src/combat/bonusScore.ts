import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import type { KillBonus } from '@/entities/enemies/killPop'
import { BONUS_SCORED_EVENT, type BonusScoredEvent } from './hitFeedback'

/** Points that are no kill (a creeper cut, the volcano uncorked): scored at the combo's multiplier without counting for it; the caller bursts its own effect. */
export function emitBonus(position: BonusScoredEvent['position'], bonus: KillBonus, extra: Pick<BonusScoredEvent, 'sound' | 'big'>): void {
  const store = useGameStore.getState()
  store.addScore(bonus.points)
  const { multiplier } = store.combo
  eventBus.emit(BONUS_SCORED_EVENT, { position, score: Math.round(bonus.points * multiplier), multiplier, label: bonus.label, ...extra } satisfies BonusScoredEvent)
}
