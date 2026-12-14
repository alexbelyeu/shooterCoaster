/** Level 10's Singing Geode (#1413, `biomes/mine/singingGeode.ts`): its crystal, and when it sang. */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { GEODE_TARGET_ID } from '@/levels/environments/biomes/mine/singingGeode'
import { e2eGeode } from '../e2eState'
import { _aim, onScreenNDC, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Level 10's Singing Geode: null unless mounted; whether its crystal is a target in the view now, and the level second it sang. */
    geode: () => { crystalOnScreen: boolean; sangAt: number | null } | null
    /** Hit the crystal through processHit, as a bullet would; false when it isn't a target (off the straight, or sung). */
    singGeode: () => boolean
  }
}

const crystal = () => getCollisionTargets().find((t) => t.id === GEODE_TARGET_ID)

export default defineHook({
  install: () => ({
    geode: () => {
      if (!e2eGeode.mounted) return null
      const t = crystal()
      return { crystalOnScreen: !!t && !!probe.camera && onScreenNDC(t, probe.camera, _aim), sangAt: e2eGeode.sangAt }
    },
    singGeode: () => {
      const t = crystal()
      if (t) processHit(t)
      return !!t
    },
  }),
})
