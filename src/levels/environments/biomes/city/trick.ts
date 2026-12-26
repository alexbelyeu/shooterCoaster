import type { WorldTrick } from '@/combat/trickShots'

/** A squad's spotter shot before its lamp finds the car. */
export const trick: WorldTrick = { call: 'Lamp Out!', earned: (kill) => kill.type === 'hoverDrone' && kill.trait > 0 }
