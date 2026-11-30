import * as THREE from 'three'
import { flipWinding, mergePainted, painted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { withRim } from './enemyRim'
import { SNAPJAW_LIP, SNAPJAW_MOUTH, SNAPJAW_STALK, SNAPJAW_TOOTH } from './enemyPalette'
import type { Warmable } from './warmable'

// Jungle Ruins' snapjaw plant (#1179, brief in docs/art/ENEMIES.md): a carnivorous plant on a thick stalk, its head two
// jaws, green outside, pink-red inside, white teeth round the lips. Three draw calls, one material: the stalk with its
// leaves (sways), and each jaw (opens and snaps about the hinge at the back of the head). Model units, +y up, the mouth
// facing +z. Only the jungle world imports it (`World.assets`), so ShaderWarmup compiles its material.

type Vec3 = [number, number, number]

const LEAF = '#2f6a22'
const LEAF_LIGHT = '#4f8f2e'
const HEAD_RADIUS = 2.2
const TEETH = 9

/** The top of the stalk, where the head sits (the stalk sways about the origin, its root). */
export const SNAPJAW_NECK: Vec3 = [0, 7.2, 0.9]
/** The jaws' hinge, at the back of the head, relative to `SNAPJAW_NECK`. */
export const SNAPJAW_HINGE: Vec3 = [0, 0.6, -HEAD_RADIUS * 0.9]

/** A leaf blade: a flattened, pointed sphere, its base at the origin, along +z. */
function leaf(length: number, width: number, color: string, yaw: number, droop: number): THREE.BufferGeometry {
  return paintedAt(new THREE.SphereGeometry(1, 8, 4), color,
    pose([Math.sin(yaw) * length * 0.5, 0.4, Math.cos(yaw) * length * 0.5], [droop, yaw, 0], [width, 0.12, length * 0.5]))
}

export const SNAPJAW_STALK_GEO = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.3, 2.5, -0.4), new THREE.Vector3(-0.2, 5, 0.2), new THREE.Vector3(...SNAPJAW_NECK),
  ])
  const leaves = [0, 1, 2, 3, 4, 5].map((i) => leaf(3.4 + (i % 2) * 0.8, 1.1, i % 2 ? LEAF : LEAF_LIGHT, (i / 6) * Math.PI * 2 + 0.3, -0.25))
  return sunShaded(mergePainted([
    painted(new THREE.TubeGeometry(curve, 12, 0.5, 6), SNAPJAW_STALK),
    // Two small leaves up the stalk, and the collar under the head.
    paintedAt(new THREE.SphereGeometry(1, 6, 3), LEAF_LIGHT, pose([0.9, 3, -0.3], [0, 0, -0.6], [1.4, 0.12, 0.6])),
    paintedAt(new THREE.SphereGeometry(1, 6, 3), LEAF_LIGHT, pose([-0.9, 4.6, 0.1], [0, 0, 0.6], [1.3, 0.12, 0.6])),
    paintedAt(new THREE.ConeGeometry(1.2, 1.2, 7), LEAF, pose([SNAPJAW_NECK[0], SNAPJAW_NECK[1] - 0.4, SNAPJAW_NECK[2]], [Math.PI, 0, 0])),
    ...leaves,
  ]))
})()

/** One jaw, relative to the hinge: a half dome over the mouth (`side` 1 the upper, -1 the lower), lip ring and teeth. */
function jaw(side: 1 | -1): THREE.BufferGeometry {
  const centre: Vec3 = [0, -SNAPJAW_HINGE[1], -SNAPJAW_HINGE[2]]
  const flat = side * 0.75
  const shell = (r: number) => new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, side === 1 ? 0 : Math.PI / 2, Math.PI / 2)
  const teeth = Array.from({ length: TEETH }, (_, i) => {
    // Round the front of the lip, none at the hinge.
    const a = -Math.PI * 0.8 + (i / (TEETH - 1)) * Math.PI * 1.6
    const r = HEAD_RADIUS * 0.92
    return painted(new THREE.ConeGeometry(0.22, 0.7, 4), SNAPJAW_TOOTH,
      [centre[0] + Math.sin(a) * r, centre[1] - side * 0.3, centre[2] + Math.cos(a) * r], [side === 1 ? Math.PI : 0, 0, 0])
  })
  return sunShaded(mergePainted([
    paintedAt(shell(HEAD_RADIUS), (_x, y) => (Math.abs(y) > HEAD_RADIUS * 0.8 ? LEAF : LEAF_LIGHT), pose(centre, [0, 0, 0], [1, flat, 1.1])),
    paintedAt(flipWinding(shell(HEAD_RADIUS * 0.94)), SNAPJAW_MOUTH, pose(centre, [0, 0, 0], [1, flat, 1.1])),
    paintedAt(new THREE.TorusGeometry(HEAD_RADIUS, 0.24, 4, 18), SNAPJAW_LIP, pose(centre, [Math.PI / 2, 0, 0], [1, 1.1, 1])),
    ...teeth,
  ]))
}

export const SNAPJAW_UPPER_GEO = jaw(1)
export const SNAPJAW_LOWER_GEO = jaw(-1)

export const SNAPJAW_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.5,
  metalness: 0,
  flatShading: true,
}), { color: '#f4ffe0', intensity: 0.5, power: 2.5 })

/** For ShaderWarmup (`warmable.ts`). */
export const JUNGLE_ENEMY_WARMUP: readonly Warmable[] = [SNAPJAW_MAT]
