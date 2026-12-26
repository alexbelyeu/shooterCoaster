import type { WorldTrick } from '@/combat/trickShots'
import { rideBackwards } from '@/track/rideProgress.hot'

/** Anything shot while the ride runs backwards. */
export const trick: WorldTrick = { call: 'Backwards!', earned: rideBackwards }
