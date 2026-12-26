import type { WorldTrick } from '@/combat/trickShots'

let colour = -1
let at = 0

/** A balloon of the colour of the one popped just before it. */
export const trick: WorldTrick = {
  call: 'Snap!',
  earned: (kill, now) => {
    const shown = kill.type === 'balloon' ? kill.colour : -1
    // A clock gone back is a new run's.
    const pair = shown >= 0 && shown === colour && now >= at
    // A pair is done: the next balloon starts another.
    colour = pair ? -1 : shown
    at = now
    return pair
  },
}
