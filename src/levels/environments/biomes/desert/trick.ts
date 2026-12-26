import type { WorldTrick } from '@/combat/trickShots'

/** A crow coming down to a shot scorpion, or at its meal. */
export const trick: WorldTrick = { call: 'No Supper!', earned: (kill) => kill.type === 'crow' && kill.trait > 0 }
