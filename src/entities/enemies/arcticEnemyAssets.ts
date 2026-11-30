import * as THREE from 'three'
import { placedParts } from '@/levels/environments/shared/paintedParts'
import { withRim } from './enemyRim'
import type { Warmable } from './warmable'

type Vec3 = [number, number, number]

// ── Snowman (shared across normal, scout, brute) ───────────────────
export const SNOWMAN_BODY_GEO = placedParts([
  [new THREE.SphereGeometry(20, 12, 12), [0, 0, 0]],
  [new THREE.SphereGeometry(14, 12, 12), [0, 25, 0]],
  [new THREE.SphereGeometry(10, 12, 12), [0, 42, 0]],
])
// Snow-white by design, so snowmen read by luminance: the blue emissive lift keeps them brighter than the shaded snow.
const SNOW_RIM = { color: '#dceaff', intensity: 0.55, power: 2.2 }
export const SNOWMAN_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#f6f9ff',
  emissive: '#8094c8',
  emissiveIntensity: 1.4,
  specular: '#ffffff',
  shininess: 40,
  flatShading: true,
}), SNOW_RIM)

// Accessories shared across snowman variants — glossy coal (its sky reflection
// keeps it from reading as a hole), saturated carrot, warm brown sticks.
const snowmanFace = (): Parameters<typeof placedParts>[0] => [
  [new THREE.SphereGeometry(1.5, 6, 6), [-3.5, 45, 8]],
  [new THREE.SphereGeometry(1.5, 6, 6), [3.5, 45, 8]],
  ...[-0.6, -0.3, 0, 0.3, 0.6].map((x): [THREE.BufferGeometry, Vec3] =>
    [new THREE.SphereGeometry(0.8, 6, 6), [x * 4, 39 - Math.abs(x) * 2, 9.5]]),
]
/** Coal eyes and smile (the scout has no buttons). */
export const SNOWMAN_FACE_GEO = placedParts(snowmanFace())
/** Coal eyes, smile and buttons. */
export const SNOWMAN_COAL_GEO = placedParts([
  ...snowmanFace(),
  ...[[30, 13], [25, 13.5], [20, 13]].map(([y, z]): [THREE.BufferGeometry, Vec3] => [new THREE.SphereGeometry(1, 6, 6), [0, y, z]]),
])
export const SNOWMAN_COAL_MAT = new THREE.MeshStandardMaterial({
  color: '#0c0c14',
  metalness: 0.5,
  roughness: 0.2,
  flatShading: true,
})
export const SNOWMAN_NOSE_GEO = placedParts([[new THREE.ConeGeometry(1.2, 6, 5), [0, 42, 10], [Math.PI / 2, 0, 0]]])
export const SNOWMAN_NOSE_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#ff6a00',
  emissive: '#802800',
  specular: '#ffc080',
  shininess: 30,
  flatShading: true,
}), { color: '#ffd0a0', intensity: 0.5 })
/** Stick arm with two twigs, about its shoulder pivot; `side` -1 is the left arm. */
const snowmanArm = (side: -1 | 1) => placedParts([
  [new THREE.CylinderGeometry(0.5, 0.3, 14, 4), [0, 0, 0]],
  [new THREE.CylinderGeometry(0.15, 0.1, 5, 3), [0, 4, 0], [0.3, 0, -side * 0.4]],
  [new THREE.CylinderGeometry(0.15, 0.1, 5, 3), [0, -3, 0], [-0.2, 0, side * 0.5]],
])
export const SNOWMAN_LEFT_ARM_GEO = snowmanArm(-1)
export const SNOWMAN_RIGHT_ARM_GEO = snowmanArm(1)
export const SNOWMAN_ARM_MAT = withRim(
  new THREE.MeshPhongMaterial({ color: '#6a4026', specular: '#a07050', shininess: 20, flatShading: true }),
  { color: '#ffe0c0', intensity: 0.5 },
)

// Scout: near-white body (a strongly blue one sank into the blue-violet snow); the glowing shards carry its identity.
export const SNOWMAN_SCOUT_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#eef6ff',
  emissive: '#8098c8',
  emissiveIntensity: 1.4,
  specular: '#e0f0ff',
  shininess: 45,
  flatShading: true,
}), { color: '#e4f0ff', intensity: 0.65, power: 2.2 })
export const SNOWMAN_SCOUT_CROWN_GEO = placedParts([
  [new THREE.ConeGeometry(2, 8, 4), [0, 54, 0]],
  [new THREE.ConeGeometry(2, 8, 4), [-4, 52, 0], [0, 0, 0.3]],
  [new THREE.ConeGeometry(2, 8, 4), [4, 52, 0], [0, 0, -0.3]],
  [new THREE.ConeGeometry(2, 8, 4), [-2, 53, 3], [0.2, 0.4, 0.2], [0.75, 0.75, 0.75]],
  [new THREE.ConeGeometry(2, 8, 4), [2, 53, 3], [-0.2, -0.4, -0.2], [0.75, 0.75, 0.75]],
])
export const SNOWMAN_SCOUT_SHARD_MAT = new THREE.MeshPhongMaterial({
  color: '#80d0ff',
  emissive: '#3080cc',
  emissiveIntensity: 1.5,
  flatShading: true,
  transparent: true,
  opacity: 0.8,
  toneMapped: false,
})

// Brute — navy top hat with red band, saturated red scarf
export const SNOWMAN_HAT_GEO = placedParts([
  [new THREE.CylinderGeometry(8, 8, 1.5, 8), [0, 52, 0]],
  [new THREE.CylinderGeometry(5.5, 6, 10, 8), [0, 58, 0]],
])
export const SNOWMAN_HAT_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#16205a',
  emissive: '#0a1450',
  emissiveIntensity: 0.6,
  specular: '#6070c0',
  shininess: 50,
  flatShading: true,
}), { color: '#a0b8ff', intensity: 0.6 })
/** Scarf, its trailing end and the hat band (same red). */
export const SNOWMAN_SCARF_GEO = placedParts([
  [new THREE.TorusGeometry(11, 2, 6, 12), [0, 34, 0], [Math.PI / 2, 0, 0]],
  [new THREE.BoxGeometry(2, 8, 1), [7, 30, 7], [0.4, 0.3, 0.2]],
  [new THREE.CylinderGeometry(6.1, 6.1, 1.2, 8), [0, 54, 0]],
])
export const SNOWMAN_SCARF_MAT = withRim(new THREE.MeshPhongMaterial({
  color: '#e01828',
  emissive: '#a00818',
  emissiveIntensity: 0.6,
  specular: '#ff8070',
  shininess: 25,
  flatShading: true,
}), { color: '#ffc0b0', intensity: 0.5 })

/** For ShaderWarmup (`warmable.ts`). */
export const ARCTIC_ENEMY_WARMUP: readonly Warmable[] = [
  SNOWMAN_MAT,
  SNOWMAN_COAL_MAT,
  SNOWMAN_NOSE_MAT,
  SNOWMAN_ARM_MAT,
  SNOWMAN_SCOUT_MAT,
  SNOWMAN_SCOUT_SHARD_MAT,
  SNOWMAN_HAT_MAT,
  SNOWMAN_SCARF_MAT,
]
