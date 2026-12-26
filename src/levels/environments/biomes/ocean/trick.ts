import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import type { WorldTrick } from '@/combat/trickShots'

/** World units clear of the water that is a leap to the eye, no fish bobbing in the swell. */
const CLEAR = 6

/** A flying fish shot in the air. */
export const trick: WorldTrick = { call: 'Mid-Leap!', earned: (kill) => kill.type === 'flyingFish' && kill.at.y > WATER_Y + CLEAR }
