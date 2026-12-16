import type * as THREE from 'three'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { PETRIFY, PETRIFY_BREAK } from '@/effects/petrify'
import { inStone } from '@/combat/stoneGaze'
import { e2eFreeze, isE2E } from '@/testing/e2eState'
import { stoneMesh, unstoneMesh } from './hitFlash'

/** Whether this level's pests can turn to stone: the Medusa's (#1892), whose gaze sets `PETRIFY`. */
export function petrifiesOn(levelId: string | null): boolean {
  return getLevelConfig(levelId ?? '')?.boss?.type === 'medusa'
}

/** Whether the gaze holds `p` this frame. */
export function stoneAt(p: THREE.Vector3): boolean {
  const g = PETRIFY.value
  if (g.w <= 0) return false
  return inStone(Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z), g.w, PETRIFY_BREAK.value)
}

/** The pest turned to stone, or the stone cracked off it. */
export function setStone(group: THREE.Object3D, stone: boolean): void {
  group.traverse(stone ? stoneMesh : unstoneMesh)
  if (isE2E && stone) e2eFreeze.petrified++
}
