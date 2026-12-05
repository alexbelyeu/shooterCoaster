import * as THREE from 'three'
import { placedParts } from '@/levels/environments/shared/paintedParts'
import type { Warmable } from './warmable'

// Theme Park's own enemy geometry (#1608), in its world's chunk. It is drawn in the core's balloon materials
// (`SharedEnemyAssets.ts` `BALLOON_BODY_MATS`, rimmed and warmed there), so it lists nothing to warm.

/** A twisted sausage balloon `length` long between its rounded ends, standing along y. */
const sausage = (radius: number, length: number) => new THREE.CapsuleGeometry(radius, length, 3, 8)

/**
 * The balloon dog (#1608): seven sausages twisted out of one balloon (body, neck, snout, four splayed legs), two ear
 * bubbles and a tail, as one geometry so an animal is one draw call. Head towards +x, its side to +z; centred on its
 * middle, where the hit sphere is.
 */
export const BALLOON_ANIMAL_GEO = placedParts([
  [sausage(13, 58), [0, 0, 0], [0, 0, Math.PI / 2]],
  [sausage(12, 30), [44, 30, 0], [0, 0, -0.32]],
  [sausage(11, 30), [72, 56, 0], [0, 0, Math.PI / 2 - 0.12]],
  [sausage(9, 14), [48, 70, 9], [0.3, 0, 0.45]],
  [sausage(9, 14), [48, 70, -9], [-0.3, 0, 0.45]],
  [sausage(11, 36), [36, -32, 11], [-0.22, 0, 0.12]],
  [sausage(11, 36), [36, -32, -11], [0.22, 0, 0.12]],
  [sausage(11, 36), [-36, -32, 11], [-0.22, 0, -0.12]],
  [sausage(11, 36), [-36, -32, -11], [0.22, 0, -0.12]],
  [sausage(8, 18), [-50, 22, 0], [0, 0, 0.55]],
]).center()

export const PARK_ENEMY_WARMUP: readonly Warmable[] = []
