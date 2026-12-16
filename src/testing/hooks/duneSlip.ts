/** Level 2's dune slip (#1364). */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { DUNE_SLIP_CRACK_ID } from '@/levels/scoring'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Hit level 2's dune slip crack through processHit (no accuracy counted), setting the slide off; false when it isn't up (outside its window, or hit). */
    slipDune: () => boolean
  }
}

export default defineHook({
  install: () => ({
    slipDune: () => {
      const crack = getCollisionTargets().find((t) => t.id === DUNE_SLIP_CRACK_ID)
      if (crack) processHit(crack, false)
      return !!crack
    },
  }),
})
