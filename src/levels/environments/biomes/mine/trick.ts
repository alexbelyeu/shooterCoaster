import type { WorldTrick } from '@/combat/trickShots'

/** A bat in the dark that no echo shows. */
export const trick: WorldTrick = { call: 'Blind Shot!', earned: (kill) => kill.type === 'bat' && kill.trait > 0 }
