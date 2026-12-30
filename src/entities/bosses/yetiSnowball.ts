import { breakCombo } from '@/combat/comboRuntime.hot'
import { eventBus } from '@/core/EventBus'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import type { LobSide } from './bossProjectiles'

/** A slab chunk that reaches the rider splats and never breaks the chain: he hurls up to four at once, more than a slow player can shoot (#3084). */
export function slabLetBy(side: LobSide): void {
  eventBus.emit(SNOWBALL_SPLAT_EVENT, side)
}

/** The `letBy`th snowball of the fight to reach the rider: each splats, and from the second on breaks the chain. The first only shows what they do (#2261). */
export function snowballLetBy(side: LobSide, letBy: number): void {
  eventBus.emit(SNOWBALL_SPLAT_EVENT, side)
  if (letBy > 1) breakCombo()
}
