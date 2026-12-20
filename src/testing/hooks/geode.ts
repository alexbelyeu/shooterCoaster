/** Level 10's Singing Geode (#1413, `biomes/mine/singingGeode.ts`): its crystal, and when it sang. */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { GEODE_TARGET_ID } from '@/levels/scoring'
import { e2eGeode } from '../e2eState'
import { _aim, _fwd, _v, onScreenNDC, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * Level 10's Singing Geode: null unless mounted; whether its crystal is a target in the view now, whether it is framed
     * (its hit point in the middle `FRAMED` of the view, a target yet or not, #2030), and the level second it sang.
     */
    geode: () => { crystalOnScreen: boolean; crystalFramed: boolean; sangAt: number | null } | null
    /** Hit the crystal through processHit, as a bullet would; false when it isn't a target (off the straight, or sung). */
    singGeode: () => boolean
  }
}

const crystal = () => getCollisionTargets().find((t) => t.id === GEODE_TARGET_ID)

/** The share of the view's half width and height a framed crystal sits inside. */
const FRAMED = 0.8

function framed(): boolean {
  const camera = probe.camera
  if (!camera || !e2eGeode.at) return false
  camera.getWorldDirection(_fwd)
  if (_v.copy(e2eGeode.at).sub(camera.position).dot(_fwd) <= 0) return false
  _aim.copy(e2eGeode.at).project(camera)
  return _aim.z < 1 && Math.abs(_aim.x) <= FRAMED && Math.abs(_aim.y) <= FRAMED
}

export default defineHook({
  install: () => ({
    geode: () => {
      if (!e2eGeode.mounted) return null
      const t = crystal()
      return { crystalOnScreen: !!t && !!probe.camera && onScreenNDC(t, probe.camera, _aim), crystalFramed: framed(), sangAt: e2eGeode.sangAt }
    },
    singGeode: () => {
      const t = crystal()
      if (t) processHit(t)
      return !!t
    },
  }),
})
