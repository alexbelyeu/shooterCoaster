/** Repair drones rebuilding downed billboard bots (#1613, `botRepair.hot.ts`). */
import { type CollisionTarget, getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { gameTime } from '@/core/gameClock'
import { enemyRegistry } from '../e2eDefaults'
import { _aim, _fwd, _v, isMounted, onScreenNDC, probe } from './shared'
import { readSight } from './sight'
import { defineHook } from './defineHook'

/** Hits a bot may take before it counts as not going down. */
const MAX_HITS = 8

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * The repair crew (#1613) at game `time`: drones mounted, posted and down, free (posted, kits left, no job), on a job,
     * mending now (`mendingAt`: the NDC of a mended wreck in view, else null), those whose latest job rebuilt its bot, and
     * how many different drones this has reported on so far (`met`).
     */
    repairs: () => {
      crew: number; posted: number; down: number; time: number; free: number
      onJob: number; mending: number; mendingAt: { x: number; y: number } | null; rebuilt: number; met: number
    }
    /**
     * Shoots down (through processHit) the nearest billboard bot that `sight()` counts shootable (on screen, not hidden) and a
     * free repair drone would answer, one `repairs()` met after its first `after`: its id and whether a drone took the job, or null when there is none.
     */
    downRepairableBot: (after?: number) => { id: string; called: boolean } | null
  }
}

/** The drones in the order `repairs()` first saw them. */
const met = new Map<object, number>()

const _pose = { x: 0, y: 0, z: 0 }

/**
 * `botRepair.hot.ts`, as `RepairDrone.tsx` (level 7's world chunk) publishes it on mount. Imported here it would split out
 * of that chunk into one every level downloads (#1613, the shared JS budget); before level 7 loads there is no crew.
 */
type Kit = typeof import('@/entities/enemies/botRepair.hot')
const NONE = { CREW: [], REPAIR_CREW: { reach: 0, over: 0 }, REPAIR_STAGE: { mend: 2 }, busy: () => false, repairPose: () => 0 } as unknown as Kit
const kit = (): Kit => (globalThis as { __scRepair?: Kit }).__scRepair ?? NONE

function free(time: number) {
  const { CREW, busy } = kit()
  return CREW.filter((r) => r.posted && !r.down && r.kits > 0 && !busy(r, time))
}

/** In view at (`x`, `y`, `z`), its NDC left in `_aim`. */
function onScreen(x: number, y: number, z: number): boolean {
  const camera = probe.camera
  if (!camera) return false
  camera.getWorldDirection(_fwd)
  if (_v.set(x, y, z).sub(camera.position).dot(_fwd) <= 0) return false
  _aim.set(x, y, z).project(camera)
  return _aim.z < 1 && Math.abs(_aim.x) <= 1 && Math.abs(_aim.y) <= 1
}

/** Well inside the frame: the drone hovers `REPAIR_CREW.over` above its wreck, so a bot at the very edge mends out of the shot. */
function inFrame(x: number, y: number): boolean {
  return Math.abs(x) <= 0.7 && y >= -0.7 && y <= 0.3
}

export default defineHook({
  install: () => ({
    repairs: () => {
      const { CREW, REPAIR_CREW, REPAIR_STAGE, busy, repairPose } = kit()
      const time = gameTime()
      let onJob = 0
      let mending = 0
      let mendingAt: { x: number; y: number } | null = null
      let rebuilt = 0
      for (const r of CREW) {
        if (!met.has(r)) met.set(r, met.size)
        if (r.rebuilt) rebuilt++
        if (!busy(r, time)) continue
        onJob++
        if (repairPose(r, time, _pose) !== REPAIR_STAGE.mend) continue
        mending++
        if (!mendingAt && onScreen(r.wreck.x, r.wreck.y + REPAIR_CREW.over / 2, r.wreck.z)) mendingAt = { x: _aim.x, y: _aim.y }
      }
      const posted = CREW.filter((r) => r.posted).length
      const down = CREW.filter((r) => r.down).length
      return { crew: CREW.length, posted, down, time, free: free(time).length, onJob, mending, mendingAt, rebuilt, met: met.size }
    },
    downRepairableBot: (after = 0) => {
      const { CREW, REPAIR_CREW, busy } = kit()
      const time = gameTime()
      const crew = free(time).filter((r) => (met.get(r) ?? Infinity) >= after)
      const camera = probe.camera
      if (!camera) return null
      const near = getCollisionTargets().filter((t) => {
        if (enemyRegistry.get(t.id)?.type !== 'billboardBot' || !isMounted(t) || !onScreenNDC(t, camera, _aim) || !inFrame(_aim.x, _aim.y)) return false
        const p = t.getPosition()
        return crew.some((r) => Math.hypot(r.x - p.x, r.z - p.z) <= REPAIR_CREW.reach)
      })
      if (!near.length) return null
      const seen = new Set(readSight().ids)
      let bot: CollisionTarget | null = null
      let best = Infinity
      for (const t of near) {
        const d = t.getPosition().distanceTo(camera.position)
        if (seen.has(t.id) && d < best) {
          best = d
          bot = t
        }
      }
      if (!bot) return null
      const jobs = CREW.filter((r) => busy(r, time)).length
      for (let hits = 0; hits < MAX_HITS && getCollisionTargets().includes(bot); hits++) processHit(bot)
      return { id: bot.id, called: CREW.filter((r) => busy(r, time)).length > jobs }
    },
  }),
})
