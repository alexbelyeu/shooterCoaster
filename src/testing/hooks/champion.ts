/** The world's champion (#2648, `canvas/ChampionFight.tsx`): how its fight goes; and a shot at its sight (`canvas/NightSights.tsx`). */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { e2eChampion } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** The champion's fight: seconds since it became a target (below 0 before), share of its hits still to land, whether it fell; null on a level without one. */
    champion: () => { age: number; left: number; beaten: boolean } | null
    /** Shoots the night sight or rare visitor out now (through processHit, as a bullet would): whether there was one. */
    hitSight: () => boolean
  }
}

export default defineHook({
  install: () => ({
    champion: () => e2eChampion.state && { age: e2eChampion.state.age, left: e2eChampion.state.left, beaten: e2eChampion.state.beaten },
    hitSight: () => {
      const target = getCollisionTargets().find((t) => t.id.startsWith('night-sight-'))
      if (target) processHit(target)
      return !!target
    },
  }),
})
