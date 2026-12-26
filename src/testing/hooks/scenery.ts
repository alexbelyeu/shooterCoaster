/** Scenery that answers a shot (#2688, `combat/scenery.hot.ts`): what the rider sees of each of the world's spots, and which were hit. */
import { scenery } from '@/combat/scenery.hot'
import { type SightVerdict, judgeTarget } from '../lineOfSight'
import { _aim, _v, probe } from './shared'
import { occludersFor } from './sight'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Each spot in the world's order: how the rider sees it, where (NDC), how far off, and the level second it was hit (-1 while it waits). Raycasts the scene, as `sight()` does. */
    scenery: () => { verdict: SightVerdict; x: number; y: number; distance: number; hitAt: number }[]
  }
}

export default defineHook({
  install: () => ({
    scenery: () => {
      const { camera, scene } = probe
      if (!camera || !scene) return []
      const occluders = occludersFor(scene, camera)
      return scenery.spots.map(({ at, r, hitAt }, i) => {
        const position = _v.set(at.x, at.y, at.z).clone()
        const verdict = judgeTarget({ id: `scenery:${i}`, kind: 'setPiece', position, size: 2 * r, radius: r }, camera, occluders)
        _aim.copy(position).project(camera)
        return { verdict, x: _aim.x, y: _aim.y, distance: position.distanceTo(camera.position), hitAt }
      })
    },
  }),
})
