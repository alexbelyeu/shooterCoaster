import type { WorldTrick } from '@/combat/trickShots'

/** A dust bunny shot as it squashes on the floor, between two bounces. */
export const trick: WorldTrick = { call: 'Squashed!', earned: (kill) => kill.type === 'dustBunny' && kill.trait > 0 }
