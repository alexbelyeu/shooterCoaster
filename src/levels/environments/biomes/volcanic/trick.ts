import type { WorldTrick } from '@/combat/trickShots'

/** Anything shot while the ride runs backwards. */
export const trick: WorldTrick = { call: 'Backwards!', earned: (kill) => kill.backing > 2 }
