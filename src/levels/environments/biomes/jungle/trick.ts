import type { WorldTrick } from '@/combat/trickShots'

/** Radians each jaw stands open, at least: wide, not shutting on a snap. */
const WIDE = 0.7

/** A snapjaw shot down its open mouth. */
export const trick: WorldTrick = { call: 'Open Wide!', earned: (kill) => kill.type === 'snapjaw' && kill.trait > WIDE }
