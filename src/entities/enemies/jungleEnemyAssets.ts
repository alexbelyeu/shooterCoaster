import * as THREE from 'three'
import { flipWinding, mergePainted, painted, strand, sunShaded } from '@/levels/environments/shared/paintedParts'
import { withRim } from './enemyRim'
import { SNAPJAW_LIP, SNAPJAW_MOUTH, SNAPJAW_STALK, SNAPJAW_TOOTH, TEMPLE_SPIDER_BAND, TEMPLE_SPIDER_BODY, TEMPLE_SPIDER_SILK } from './enemyPalette'
import type { Warmable } from './warmable'

// Jungle Ruins' snapjaw plant (#1179, brief in docs/art/ENEMIES.md): a carnivorous plant on a thick stalk, its head two
// jaws, green outside, pink-red inside, white teeth round the lips. Three draw calls, one material: the stalk with its
// leaves (sways), and each jaw (opens and snaps about the hinge at the back of the head). Model units, +y up, the mouth
// facing +z. Only the jungle world imports it (its `JUNGLE_ENEMY_WARMUP` in `World.warmup`), so ShaderWarmup compiles its material.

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
  return painted(new THREE.SphereGeometry(1, 8, 4), color,
    [Math.sin(yaw) * length * 0.5, 0.4, Math.cos(yaw) * length * 0.5], [droop, yaw, 0], [width, 0.12, length * 0.5])
}

export const SNAPJAW_STALK_GEO = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.3, 2.5, -0.4), new THREE.Vector3(-0.2, 5, 0.2), new THREE.Vector3(...SNAPJAW_NECK),
  ])
  const leaves = [0, 1, 2, 3, 4, 5].map((i) => leaf(3.4 + (i % 2) * 0.8, 1.1, i % 2 ? LEAF : LEAF_LIGHT, (i / 6) * Math.PI * 2 + 0.3, -0.25))
  return sunShaded(mergePainted([
    painted(new THREE.TubeGeometry(curve, 12, 0.5, 6), SNAPJAW_STALK),
    // Two small leaves up the stalk, and the collar under the head.
    painted(new THREE.SphereGeometry(1, 6, 3), LEAF_LIGHT, [0.9, 3, -0.3], [0, 0, -0.6], [1.4, 0.12, 0.6]),
    painted(new THREE.SphereGeometry(1, 6, 3), LEAF_LIGHT, [-0.9, 4.6, 0.1], [0, 0, 0.6], [1.3, 0.12, 0.6]),
    painted(new THREE.ConeGeometry(1.2, 1.2, 7), LEAF, [SNAPJAW_NECK[0], SNAPJAW_NECK[1] - 0.4, SNAPJAW_NECK[2]], [Math.PI, 0, 0]),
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
    painted(shell(HEAD_RADIUS), (_x, y) => (Math.abs(y) > HEAD_RADIUS * 0.8 ? LEAF : LEAF_LIGHT), centre, [0, 0, 0], [1, flat, 1.1]),
    painted(flipWinding(shell(HEAD_RADIUS * 0.94)), SNAPJAW_MOUTH, centre, [0, 0, 0], [1, flat, 1.1]),
    painted(new THREE.TorusGeometry(HEAD_RADIUS, 0.24, 4, 18), SNAPJAW_LIP, centre, [Math.PI / 2, 0, 0], [1, 1.1, 1]),
    ...teeth,
  ]))
}

export const SNAPJAW_UPPER_GEO = jaw(1)
export const SNAPJAW_LOWER_GEO = jaw(-1)

export const SNAPJAW_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.5,
  flatShading: true,
}), { color: '#f4ffe0', intensity: 0.5, power: 2.5 })

// The temple spider (#1195, brief in docs/art/ENEMIES.md): a fat-bodied toy jungle spider, legs splayed, near-black with
// orange bands round its abdomen, orange eyes and knees, so it reads as a dark star flecked with orange on the stone. One
// draw call: every part merged and vertex-painted. Model units, lying on its wall: +y its head up the wall, +z its back
// out of the face, its feet on the face `TEMPLE_SPIDER_FEET` behind its origin.

/** Model units its feet reach behind its origin, to the wall's face. */
export const TEMPLE_SPIDER_FEET = 2.75

/** A tapered limb from `a` to `b`. */
const limb = (a: Vec3, b: Vec3, r: number, paint?: string) =>
  strand(new THREE.Vector3(...a), new THREE.Vector3(...b), r, paint ?? TEMPLE_SPIDER_BODY, 5, 0.75, false)

export const TEMPLE_SPIDER_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [
    // The abdomen behind, banded; the cephalothorax in front.
    painted(new THREE.SphereGeometry(2.1, 14, 10), (_x, y) => (Math.abs(Math.sin(y * 2.4)) > 0.82 ? TEMPLE_SPIDER_BAND : TEMPLE_SPIDER_BODY),
      [0, -2.3, 0.3], [0, 0, 0], [1, 1.2, 0.85]),
    painted(new THREE.SphereGeometry(1.3, 10, 8), TEMPLE_SPIDER_BODY, [0, 0.6, 0.1], [0, 0, 0], [1, 1, 0.8]),
    // Two big eyes.
    ...[-0.45, 0.45].map((x) => painted(new THREE.SphereGeometry(0.42, 8, 6), TEMPLE_SPIDER_BAND, [x, 1.75, 0.55])),
  ]
  // Four legs a side, splayed round the cephalothorax: up off the body to an orange knee, then down to the wall.
  for (const side of [-1, 1]) {
    for (const [i, a] of [0.55, 1.15, 1.85, 2.5].entries()) {
      const at = (r: number, z: number): Vec3 => [side * Math.sin(a) * r, 0.6 + Math.cos(a) * r, z]
      const knee = at(3.3, 1.5)
      parts.push(limb(at(0.9, 0.1), knee, 0.32), limb(knee, at(i === 0 ? 6 : 5.6, -TEMPLE_SPIDER_FEET), 0.24))
      parts.push(painted(new THREE.SphereGeometry(0.38, 6, 4), TEMPLE_SPIDER_BAND, knee))
    }
  }
  return sunShaded(mergePainted(parts))
})()

/**
 * Where a shot spider hangs for its kill pop (#1219), in model units from where it was: `down` its wall and `out` off
 * the face (clear of the step below, which would hide it), head down on its thread.
 */
export const TEMPLE_SPIDER_DROP = { down: 4, out: 3 } as const

/**
 * The thread it hangs on: from inside its abdomen (head down, the abdomen's tip ~4.8 above its origin) back up to the
 * face above where it was. Same material as the body; shown only for the kill pop.
 */
export const TEMPLE_SPIDER_THREAD_GEO = limb(
  [0, 4, 0.3], [0, 6 + TEMPLE_SPIDER_DROP.down, 0.3 - TEMPLE_SPIDER_DROP.out - TEMPLE_SPIDER_FEET], 0.3, TEMPLE_SPIDER_SILK,
)

/**
 * A toucan's spider clutch (#1612, docs/art/ENEMIES.md): a pale silk sack, a little taller than wide, bound in greyer
 * web strands, the dark of the spiders inside showing through in a few places, hung on a short thread up to the beak.
 * Model units, its centre at the origin, the thread's top `CLUTCH_THREAD` above it. Same material as the spider.
 */
export const CLUTCH_THREAD = 4.3
const WEB = '#b4ad9c'
export const CLUTCH_GEO = (() => {
  const web = (x: number, y: number, z: number) => {
    const around = Math.atan2(z, x)
    if (Math.abs(Math.sin(around * 3 + y * 0.9)) > 0.93 || Math.abs(Math.sin(y * 3.1)) > 0.9) return WEB
    return Math.sin(x * 4.1) * Math.sin(y * 3.3) * Math.sin(z * 4.7) > 0.45 ? TEMPLE_SPIDER_BODY : TEMPLE_SPIDER_SILK
  }
  return sunShaded(mergePainted([
    painted(new THREE.SphereGeometry(2.2, 16, 12), web, [0, 0, 0], [0, 0, 0], [1, 1.2, 1]),
    // The knot it is tied off at, and its thread.
    painted(new THREE.ConeGeometry(0.7, 1, 8), WEB, [0, 2.8, 0]),
    limb([0, 3.1, 0], [0, CLUTCH_THREAD, 0], 0.16, TEMPLE_SPIDER_SILK),
  ]))
})()

export const TEMPLE_SPIDER_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.45,
  flatShading: true,
}), { color: '#ffd9b0', intensity: 0.7, power: 2.2 })

// The toucan's eyes: a sky-blue skin patch round a dark pupil and a glint; unlit, like the crow's.
export const TOUCAN_EYES_GEO = mergePainted([1, -1].flatMap((side) => {
  const eye = new THREE.Vector3(side * 1.3, 0.55, 4.3)
  const on = (dir: Vec3, r: number): Vec3 =>
    eye.clone().addScaledVector(new THREE.Vector3(side * dir[0], dir[1], dir[2]).normalize(), r).toArray()
  return [
    painted(new THREE.SphereGeometry(0.5, 8, 5), new THREE.Color('#6fd0ff').multiplyScalar(1.3), eye.toArray(), [0, 0, 0], [0.6, 1, 1]),
    painted(new THREE.SphereGeometry(0.22, 5, 3), '#050406', on([1, 0.1, 0.3], 0.26)),
    painted(new THREE.SphereGeometry(0.09, 4, 2), new THREE.Color(3, 3, 3), on([0.8, 0.6, 0.4], 0.36)),
  ]
}))

/** For ShaderWarmup (`warmable.ts`). */
export const JUNGLE_ENEMY_WARMUP: readonly Warmable[] = [SNAPJAW_MAT, TEMPLE_SPIDER_MAT]
