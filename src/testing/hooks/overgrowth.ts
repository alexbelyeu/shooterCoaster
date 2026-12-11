/** Overgrowth (#1415). */
import { eventBus } from '@/core/EventBus'
import { OVERGROWTH_EVENT } from '@/levels/scoring'
import { rideDragLost } from '@/track/rideDrag.hot'
import { overgrowthTally } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** This run's creepers (level 8): grown, cut at the knot, snagged (the car tore through), and the seconds of ride the snags cost. Reset with `runTally`. */
    overgrowth: () => { grown: number; cut: number; snagged: number; lostSeconds: number }
  }
}

export default defineHook({
  install: () => {
    eventBus.on(OVERGROWTH_EVENT, (kind: unknown) => {
      if (kind === 'grow') overgrowthTally.grown += 1
      else if (kind === 'cut') overgrowthTally.cut += 1
      else if (kind === 'snag') overgrowthTally.snagged += 1
    })
    return { overgrowth: () => ({ ...overgrowthTally, lostSeconds: rideDragLost() }) }
  },
})
