import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { ENEMY_HIT_FLASH_MS, KILL_POP_SCALE, shooter, type EnemyKilledEvent, type Player } from '@/combat/hitFeedback'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { isE2E, runTally } from '@/testing/e2eState'
import type { DeathStyle } from '@/effects/deathStyles'
import { flashMesh, restoreMesh } from './hitFlash'

/**
 * The one kill sequence (#220), shared by `EnemyBase` and `BossBase`'s weak points: scored on the hit, then a
 * white flash at `KILL_POP_SCALE` for `ENEMY_HIT_FLASH_MS` of game time, then `enemy:killed` and the death style's
 * burst. A pop holds one kill; `points` is its base score, before the combo multiplier.
 */
export interface KillPop {
  active: boolean
  ms: number
  frames: number
  points: number
  /** The combo multiplier `points` were scored at on the hit, which the kill's `enemy:killed` reports (#2011). */
  multiplier: number
  /** Whose kill it is (#2693). */
  by: Player | null
  /** The target's own scale, which the pop swells and then restores (an enemy drawn small, `EnemyBase`). */
  scale: number
  /** Its popup's label (a bonus's, `KillBonus`). */
  label?: string
  /** Of `points`, a trick shot's (#2459). */
  trick?: number
}

/** Points a kill earns over its type's and the label its popup shows for them. */
export interface KillBonus {
  points: number
  label: string
}

/** What a kill adds to its `enemy:killed` payload beyond the score (see `EnemyKilledEvent`). */
export interface KillExtras {
  bossPart?: string
  big?: true
  label?: string
  trick?: number
}

export function createKillPop(): KillPop {
  return { active: false, ms: 0, frames: 0, points: 0, multiplier: 1, by: null, scale: 1 }
}

/** Counts the kill for the combo and adds its base points; the multiplier they were scored at. */
export function scoreKill(points: number): number {
  const store = useGameStore.getState()
  if (shooter.now !== null) shooter.kills[shooter.now]++
  store.registerKill()
  store.addScore(points)
  return useGameStore.getState().combo.multiplier
}

/** The hit: scored at once, `target` flashed white and popped. */
export function startKillPop(pop: KillPop, target: THREE.Object3D | null | undefined, points: number): void {
  pop.multiplier = scoreKill(points)
  pop.by = shooter.now
  pop.active = true
  pop.ms = ENEMY_HIT_FLASH_MS
  pop.frames = 0
  pop.points = points
  if (pop.trick) useGameStore.getState().countTrick()
  if (isE2E) runTally.midPop += points * pop.multiplier
  if (target) {
    target.traverse(flashMesh)
    target.scale.setScalar(pop.scale * KILL_POP_SCALE)
  }
}

/**
 * Ages the pop by `dt` s of game time; true when it is over. It needs a second tick too: the hit can land earlier
 * in the same frame (the bullet pool runs first), so the pop is always rendered at least once, even at very low
 * frame rates.
 */
export function tickKillPop(pop: KillPop, dt: number): boolean {
  if (!pop.active) return false
  pop.ms -= dt * 1000
  pop.frames += 1
  return pop.ms <= 0 && pop.frames >= 2
}

/** The pop's end: `target` restored, then the kill's event and burst at `position`. */
export function finishKillPop(
  pop: KillPop,
  target: THREE.Object3D | null | undefined,
  position: THREE.Vector3,
  style: DeathStyle,
  extras?: KillExtras,
): void {
  pop.active = false
  if (isE2E) runTally.midPop -= pop.points * pop.multiplier
  if (target) {
    target.traverse(restoreMesh)
    target.scale.setScalar(pop.scale)
  }
  shooter.now = pop.by
  emitKill(position, pop.points, style, { label: pop.label, trick: pop.trick, ...extras }, pop.multiplier)
  shooter.now = null
}

/**
 * `enemy:killed` and `style`'s burst, for a kill already scored (`scoreKill`) at `multiplier` (the combo's of the moment
 * by default): the event reports the points the kill paid, even when the combo has moved on since the hit (#2011).
 */
export function emitKill(position: THREE.Vector3, points: number, style: DeathStyle, extras?: KillExtras, multiplier = useGameStore.getState().combo.multiplier): void {
  const { combo } = useGameStore.getState()
  const event: EnemyKilledEvent = {
    position,
    combo: combo.count,
    multiplier,
    score: Math.round(points * multiplier),
    sound: style.sound,
    ...extras,
  }
  eventBus.emit('enemy:killed', event)
  getExplosionPool()?.explode(position, style, true)
}
