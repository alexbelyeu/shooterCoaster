/** Overgrowth (#1415). */
import { rideDragLost } from '@/track/rideDrag.hot'
import { overgrowthTally } from '../e2eDefaults'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** This run's creepers (level 8): grown, cut at the knot, snagged (the car tore through), and the seconds of ride the snags cost. Reset with `runTally`. */
    overgrowth: () => { grown: number; cut: number; snagged: number; lostSeconds: number }
  }
}

export default defineHook({
  install: () => ({ overgrowth: () => ({ ...overgrowthTally, lostSeconds: rideDragLost() }) }),
})
