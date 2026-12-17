import type * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { sfx, placeSound } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { ICE_SHATTER_DEATH_STYLE } from '@/effects/deathStyles'
import { STATUE_SHATTERED_EVENT, type StatueShatteredEvent } from '@/combat/flashFreeze'
import { e2eFreeze, isE2E } from '@/testing/e2eState'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { freezeMesh } from './hitFlash'

/** Whether a kill on this level freezes into a statue (Flash Freeze, #1381; `combat.freeze`). */
export function freezesOn(levelId: string | null): boolean {
  return getLevelConfig(levelId ?? '')?.combat?.freeze === true
}

/** The kill turned to ice where it stands: every mesh in the one shared ice material. */
export function freezeInto(group: THREE.Object3D): void {
  group.traverse(freezeMesh)
  if (!isE2E) return
  e2eFreeze.statues++
  e2eFreeze.standing.add(group)
}

/** The statue has shattered, fallen or unmounted. */
export function statueGone(group: THREE.Object3D | null): void {
  if (isE2E && group) e2eFreeze.standing.delete(group)
}

const shattered: StatueShatteredEvent = { position: { x: 0, y: 0, z: 0 }, score: 0, multiplier: 1 }

/**
 * A statue breaks at `position`: ice shards, a glass crack. `points` > 0 is a shot's shatter (`scoreShatter`); 0 is a dropped
 * statue meeting the snow.
 */
export function breakIce(position: THREE.Vector3, points: number): void {
  getExplosionPool()?.explode(position, ICE_SHATTER_DEATH_STYLE)
  sfx().kill(0, ICE_SHATTER_DEATH_STYLE.sound, placeSound(position))
  scoreShatter(position, points)
}

/** A shot's shatter at `position` (a statue, or a stone pest, #1892): its bonus scored at the combo of the moment and "Shatter!" over it (`STATUE_SHATTERED_EVENT`). */
export function scoreShatter(position: THREE.Vector3, points: number): void {
  if (points <= 0) return
  const store = useGameStore.getState()
  store.addScore(points)
  shattered.position.x = position.x
  shattered.position.y = position.y
  shattered.position.z = position.z
  shattered.multiplier = store.combo.multiplier
  shattered.score = Math.round(points * store.combo.multiplier)
  eventBus.emit(STATUE_SHATTERED_EVENT, shattered)
  if (isE2E) e2eFreeze.shatters++
}
