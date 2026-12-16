import type * as THREE from 'three'
import { ENEMY_HIT_FLASH_MAT, ENEMY_ICE_MAT, ENEMY_STONE_MAT } from './SharedEnemyAssets'

// Hit flash: swap every mesh under an enemy to the shared flash material and
// back. Module-level callbacks so traverse() allocates nothing.
const ORIGINAL_MATERIAL = '__scOriginalMaterial'
const FLASH_MATERIAL = '__scFlashMaterial'
const UNDER_STONE = '__scUnderStone'

/** A mesh its vertex shader moves (the crow's wings) needs a flash material with the same patch, or it snaps to rest. */
export function setFlashMaterial(mesh: THREE.Mesh, material: THREE.Material) {
  mesh.userData[FLASH_MATERIAL] = material
}

export function flashMesh(o: THREE.Object3D) {
  const m = o as THREE.Mesh
  if (!m.isMesh || m.userData[ORIGINAL_MATERIAL] !== undefined) return
  m.userData[ORIGINAL_MATERIAL] = m.material
  m.material = (m.userData[FLASH_MATERIAL] as THREE.Material | undefined) ?? ENEMY_HIT_FLASH_MAT
}

export function restoreMesh(o: THREE.Object3D) {
  const m = o as THREE.Mesh
  if (!m.isMesh || m.userData[ORIGINAL_MATERIAL] === undefined) return
  m.material = m.userData[ORIGINAL_MATERIAL] as THREE.Material
  delete m.userData[ORIGINAL_MATERIAL]
}

/** Flash Freeze (#1381): the kill stands as ice. For good: a statue unmounts when it shatters or falls, never thawing back. */
export function freezeMesh(o: THREE.Object3D) {
  const m = o as THREE.Mesh
  if (m.isMesh) m.material = ENEMY_ICE_MAT
}

/** The Medusa's gaze (#1892): the pest turned to stone, its own material kept for `unstoneMesh`. A hit flash over it restores the stone. */
export function stoneMesh(o: THREE.Object3D) {
  const m = o as THREE.Mesh
  if (!m.isMesh || m.userData[UNDER_STONE] !== undefined) return
  m.userData[UNDER_STONE] = m.material
  m.material = ENEMY_STONE_MAT
}

/** The stone cracked off: its own material back. */
export function unstoneMesh(o: THREE.Object3D) {
  const m = o as THREE.Mesh
  if (!m.isMesh || m.userData[UNDER_STONE] === undefined) return
  m.material = m.userData[UNDER_STONE] as THREE.Material
  delete m.userData[UNDER_STONE]
}
