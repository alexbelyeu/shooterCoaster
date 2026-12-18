import type * as THREE from 'three'
import { PETRIFY, PETRIFY_BREAK } from '@/effects/petrify'
import { inStone } from '@/combat/stoneGaze'
import { toggleStone } from './hitFlash'

/** Whether the gaze holds `p` this frame: never on a level without the Medusa (#1892), whose gaze alone sets `PETRIFY`. */
export function stoneAt(p: THREE.Vector3): boolean {
  const g = PETRIFY.value
  if (g.w <= 0) return false
  return inStone(Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z), g.w, PETRIFY_BREAK.value)
}

/** The pest turned to stone, or the stone cracked off it: called only on a change. */
export function setStone(group: THREE.Object3D): void {
  group.traverse(toggleStone)
}
