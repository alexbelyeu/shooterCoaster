/** The Big Screen and its feed drones (#1409). */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { e2eBigScreen } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 7's Big Screen: null unless mounted; the drone on air, what the screen shows, feed pictures drawn and cuts. */
    bigScreen: () => E2EBigScreen | null
    /** Hit the drone on air through processHit, as a bullet would; false when no drone carries the feed. */
    shootFeedDrone: () => boolean
  }
}

export interface E2EBigScreen {
  droneId: string | null
  mode: 'live' | 'static' | 'card'
  /** A drone films the car with the screen in view: `mode` is live then, but on the low tier, which shows the card (#2008). */
  onAir: boolean
  inView: boolean
  renders: number
  cuts: number
  kills: number
}

export default defineHook({
  install: () => ({
    bigScreen: () => {
      return e2eBigScreen.read?.() ?? null
    },
    shootFeedDrone: () => {
      const drone = getCollisionTargets().find((t) => t.id === e2eBigScreen.read?.().droneId)
      if (drone) processHit(drone)
      return !!drone
    },
  }),
})
