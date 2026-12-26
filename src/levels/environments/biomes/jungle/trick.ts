import type { WorldTrick } from '@/combat/trickShots'
import { SNAPJAW } from '@/entities/enemies/snapjawMotion.hot'

/** Radians each jaw stands open, at least: wide, not shutting on a snap. */
const WIDE = SNAPJAW.open * 0.875

/** A snapjaw shot down its open mouth. */
export const trick: WorldTrick = { call: 'Open Wide!', earned: (kill) => kill.type === 'snapjaw' && kill.trait > WIDE }
