import type { WorldTrick } from '@/combat/trickShots'

/** The last balloon's, -1 when the next starts a pair. */
let colour = -1

/** A balloon of the colour of the one popped just before it. */
export const trick: WorldTrick = {
  call: 'Snap!',
  earned: (kill) => {
    const shown = kill.type === 'balloon' ? kill.colour : -1
    const pair = shown >= 0 && shown === colour
    // A pair is done: the next balloon starts another.
    colour = pair ? -1 : shown
    return pair
  },
  reset: () => {
    colour = -1
  },
}
