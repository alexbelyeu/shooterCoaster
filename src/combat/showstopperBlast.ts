/** Fires a loaded Showstopper (#2353): one blast round the aim, every hit an ordinary one through `processHit`. The rules are `showstopper.ts`'s. */
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { FIGURE_RADIUS } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { FIREWORK_BURST_EVENT } from '@/effects/fireworkEvents'
import { getCollisionTargets, processHit, type CollisionTarget } from './CollisionManager'
import { CAMERA_TRAUMA_EVENT } from './screenShake.hot'
import { BLAST_RADIUS, blastHits, inBlast } from './showstopper'

const TRAUMA = 0.7
const TRAUMA_MS = 320
/** How far ahead the blast opens: at the nearest target hit, within these. */
const NEAREST = 90
const FARTHEST = 260

const _p = new THREE.Vector3()

/** The targets a blast at NDC (x, y) would hit, now: on screen, and touching it. */
export function blastTargets(x: number, y: number, camera: THREE.Camera): CollisionTarget[] {
  const e = camera.projectionMatrix.elements
  return getCollisionTargets().filter((t) => {
    if (blastHits(t) === 0) return false
    const depth = -_p.copy(t.getPosition()).applyMatrix4(camera.matrixWorldInverse).z
    if (depth <= 0) return false
    _p.applyMatrix4(camera.projectionMatrix)
    if (Math.abs(_p.x) > 1 || Math.abs(_p.y) > 1) return false
    // The projection's y scale over its x scale is the screen's aspect.
    return inBlast((_p.x - x) * (e[5] / e[0]), _p.y - y, (Math.sqrt(t.radiusSq) * e[5]) / depth)
  })
}

/** Spends the loaded Showstopper on a blast at NDC (x, y). False when none is loaded or the ride isn't on. */
export function fireShowstopper(x: number, y: number, camera: THREE.Camera): boolean {
  const { phase, showstopper } = useGameStore.getState()
  if (phase !== 'playing' || !showstopper) return false
  // Before its hits, which can load the next one.
  useGameStore.setState({ showstopper: false })

  const targets = blastTargets(x, y, camera)
  const distance = Math.max(NEAREST, Math.min(FARTHEST, ...targets.map((t) => t.getPosition().distanceTo(camera.position))))
  const at = new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position).setLength(distance).add(camera.position)
  // Its figure fills the blast's circle on screen.
  getExplosionPool()?.showstopper(at, (distance * BLAST_RADIUS) / camera.projectionMatrix.elements[5] / FIGURE_RADIUS)
  eventBus.emit(FIREWORK_BURST_EVENT)
  eventBus.emit(CAMERA_TRAUMA_EVENT, TRAUMA, TRAUMA_MS)

  // Not a shot: it counts for nothing in accuracy. A boss part that opens as another breaks isn't in `targets`, so it takes nothing.
  for (const t of targets) {
    for (let n = blastHits(t); n > 0 && getCollisionTargets().includes(t); n--) processHit(t, false)
  }
  return true
}
