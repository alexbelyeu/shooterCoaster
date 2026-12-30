import { hazardHit } from '@/combat/comboRuntime.hot'
import { eventBus } from '@/core/EventBus'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import type { LobSide } from './bossProjectiles'

/** Any chunk of his slab is up, in his hands or in the air (`Yeti.tsx` sets it): up to four at once, more than a slow player can shoot. */
export const SLAB_UP = { value: false }

/** A snowball or slab chunk reached the rider: each splats, and from the ride's second on breaks the chain (`hazardHit`, #2261). While his slab is up it neither breaks it nor counts (#3084). */
export function snowballLetBy(side: LobSide): void {
  eventBus.emit(SNOWBALL_SPLAT_EVENT, side)
  if (!SLAB_UP.value) hazardHit('snowball')
}
