/** The Showstopper's trigger (#2353), shared by every device that pulls it; whether one is loaded is `combat/showstopperBlast.ts`'s to say. */

import { eventBus } from '@/core/EventBus'

export const SHOWSTOPPER_PULL_EVENT = 'showstopper:pull'

export function pullShowstopper() {
  eventBus.emit(SHOWSTOPPER_PULL_EVENT)
}
