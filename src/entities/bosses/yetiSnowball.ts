import { breakCombo } from '@/combat/comboRuntime.hot'
import { eventBus } from '@/core/EventBus'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import type { LobSide } from './bossProjectiles'

/** Any chunk of his slab is up, in his hands or in the air (`Yeti.tsx` sets it): up to four at once, more than a slow player can shoot. */
export const SLAB_UP = { value: false }

/** The `letBy`th snowball of the fight to reach the rider: each splats, and from the second on breaks the chain, unless his slab is up (#3084). The first only shows what they do (#2261). Slab chunks land here too. */
export function snowballLetBy(side: LobSide, letBy: number): void {
  eventBus.emit(SNOWBALL_SPLAT_EVENT, side)
  if (letBy > 1 && !SLAB_UP.value) breakCombo()
}
