import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { NO_KILL_SCORE_EVENT, type EnemyKilledEvent } from '@/combat/hitFeedback'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import type { DeathStyle } from '@/effects/deathStyles'
import type { KillBonus } from '@/entities/enemies/killPop'

/** Points that are no kill (`NO_KILL_SCORE_EVENT`; here in the jungle's chunk, only `Creepers.tsx` scores one): added at the combo's multiplier without counting for it, popped with `bonus.label`, `style`'s burst and sound. */
export function emitBonus(position: THREE.Vector3, bonus: KillBonus, style: DeathStyle): void {
  const store = useGameStore.getState()
  store.addScore(bonus.points)
  const { combo } = store
  const event: EnemyKilledEvent = {
    position,
    combo: combo.count,
    multiplier: combo.multiplier,
    score: Math.round(bonus.points * combo.multiplier),
    sound: style.sound,
    label: bonus.label,
  }
  eventBus.emit(NO_KILL_SCORE_EVENT, event)
  getExplosionPool()?.explode(position, style)
}
