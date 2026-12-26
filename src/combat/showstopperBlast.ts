/** Fires a loaded Showstopper (#2353): one blast round the aim, every hit an ordinary one through `processHit`. The rules are `showstopper.ts`'s. */
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { FIGURE_RADIUS } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { getCollisionTargets, processHit, type CollisionTarget } from './CollisionManager'
import { screenSpot, type ScreenSpot } from './splash.hot'
import { CAMERA_TRAUMA_EVENT } from './screenShake.hot'
import type { Player } from './hitFeedback'
import { BLAST_RADIUS, SHOWSTOPPER_FIRED_EVENT, blastHits, inBlast } from './showstopper'

const TRAUMA = 0.7
const TRAUMA_MS = 320
/** How far ahead its figure hangs: nearer than what it hits, so scenery, a tunnel's walls and its own kills' bursts don't cover it (#2447). */
const FIGURE_AHEAD = 15
/** Its figure's radius in half screen heights: half as wide again as what the blast hits, to be read round a wave card. */
const FIGURE_REACH = BLAST_RADIUS * 1.5

const _spot: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }

/** The targets a blast at NDC (x, y) would hit, now: on screen, and touching it. */
export function blastTargets(x: number, y: number, camera: THREE.Camera): CollisionTarget[] {
  const e = camera.projectionMatrix.elements
  // The projection's y scale over its x scale is the screen's aspect.
  const aimX = (x * e[5]) / e[0]
  return getCollisionTargets().filter((t) => blastHits(t) > 0 && screenSpot(t, camera, _spot) && inBlast(_spot.x - aimX, _spot.y - y, _spot.r))
}

/** Spends the loaded Showstopper on `player`'s blast at NDC (x, y). False when none is loaded or the ride isn't on. */
export function fireShowstopper(x: number, y: number, camera: THREE.Camera, player: Player = 0): boolean {
  const { phase, showstopper } = useGameStore.getState()
  if (phase !== 'playing' || !showstopper) return false
  // Before its hits, which can load the next one.
  useGameStore.setState({ showstopper: false })

  const targets = blastTargets(x, y, camera)
  const { clamp } = THREE.MathUtils
  const e = camera.projectionMatrix.elements
  const aspect = e[5] / e[0]
  const reach = Math.min(FIGURE_REACH, aspect)
  // Whole on screen, wherever the aim.
  const inX = 1 - reach / aspect
  const inY = 1 - reach
  const ahead = new THREE.Vector3(clamp(x, -inX, inX) / e[0], clamp(y, -inY, inY) / e[5], -1).multiplyScalar(FIGURE_AHEAD).applyQuaternion(camera.quaternion)
  getExplosionPool()?.showstopper(ahead, (FIGURE_AHEAD * reach) / e[5] / FIGURE_RADIUS)
  eventBus.emit(SHOWSTOPPER_FIRED_EVENT)
  eventBus.emit(CAMERA_TRAUMA_EVENT, TRAUMA, TRAUMA_MS)

  // Not a shot: it counts for nothing in accuracy. A boss part that opens as another breaks isn't in `targets`, so it takes nothing.
  for (const t of targets) {
    for (let n = blastHits(t); n > 0 && getCollisionTargets().includes(t); n--) processHit(t, false, undefined, false, null, player)
  }
  return true
}
