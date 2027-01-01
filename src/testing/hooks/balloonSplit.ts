/** Level 1's balloon animals popping into loose balloons (#1608, #1635): the smoke's `split` step. */
import { getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { gameTime } from '@/core/gameClock'
import { BALLOON_SPLIT } from '@/levels/balloonSplit'
import { enemyRegistry } from '../e2eDefaults'
import { _aim, isMounted, onScreenNDC, probe } from './shared'
import { readSight } from './sight'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * Pops (through processHit) the nearest balloon animal `sight()` counts shootable and well inside the frame: its id,
     * or null when there is none.
     */
    popBalloonAnimal: () => string | null
    /** The latest popped animal's loose balloons: `of` it lets go (`BALLOON_SPLIT.loose`), `out`, mounted and let go; `inView` of them on screen (`at`, their NDC); game seconds `since` the pop (null before one). */
    looseBalloons: () => { of: number; out: number; inView: number; at: { x: number; y: number }[]; since: number | null }
  }
}

let popped: { id: string; at: number } | null = null

export default defineHook({
  install: () => ({
    popBalloonAnimal: () => {
      const camera = probe.camera
      if (!camera) return null
      const seen = new Set(readSight().ids)
      let best = Infinity
      let animal = null
      for (const t of getCollisionTargets()) {
        if (enemyRegistry.get(t.id)?.type !== 'balloonAnimal' || !seen.has(t.id) || !isMounted(t)) continue
        if (!onScreenNDC(t, camera, _aim) || Math.abs(_aim.x) > 0.6 || Math.abs(_aim.y) > 0.6) continue
        const d = t.getPosition().distanceTo(camera.position)
        if (d < best) {
          best = d
          animal = t
        }
      }
      if (!animal) return null
      popped = { id: animal.id, at: gameTime() }
      processHit(animal)
      return animal.id
    },
    looseBalloons: () => {
      const camera = probe.camera
      const at: { x: number; y: number }[] = []
      let out = 0
      if (popped && camera) {
        // `BalloonAnimal.tsx` names them `<animal id>-loose<i>`.
        const prefix = `${popped.id}-loose`
        for (const t of getCollisionTargets()) {
          if (!t.id.startsWith(prefix) || !isMounted(t)) continue
          out++
          if (onScreenNDC(t, camera, _aim)) at.push({ x: _aim.x, y: _aim.y })
        }
      }
      return { of: BALLOON_SPLIT.loose, out, inView: at.length, at, since: popped ? gameTime() - popped.at : null }
    },
  }),
})
