import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { flipWinding, mergePainted, painted, paintedAt, paintedPolygon, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { wingTagged } from './enemyPaint'
import { withRim } from './enemyRim'
import { DUST_GREY, DUST_LIGHT, DUST_DARK, DUST_CHALK } from './enemyPalette'
import { CLIMBER_SHIRT, CLIMBER_TROUSERS, RAT_FUR, RAT_BELLY, LANTERNFLY_FOREWING, LANTERNFLY_RED, LANTERNFLY_BODY } from './gymPalette'
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'
import { ENEMY_STONE_MAT } from './stoneAssets'
import type { Warmable } from './warmable'

type Vec3 = [number, number, number]

// ── Climber (#453), built to docs/art/ENEMIES.md ──
// Faces +z (the wall), so the ride sees its back; one material, four moving parts parted at the shoulders and hips.
// A bystander (#518), so dressed friendly and in no enemy's colours: calm teal and white, a green harness, and the
// green friend marker over its helmet.

const CLIMBER_SKIN = '#e2b48c'
const CLIMBER_HELMET = '#f4f7f6'
const CLIMBER_HARNESS = '#3ccf7c'
const CLIMBER_CHALK = '#f4f4f0'
const CLIMBER_DARK = '#1c1d24'
const CLIMBER_METAL = '#b8bcc8'

export const CLIMBER_SHOULDER: [number, number, number] = [0.95, 1.05, 0]
export const CLIMBER_HIP: [number, number, number] = [0, -1.05, 0]

// Low-poly by budget: 700 triangles in all (the brief's cap), so bands are open cylinders and hands, eyes few-sided.
const capsule = (r: number, length: number, sides = 5) => new THREE.CapsuleGeometry(r, length, 1, sides)
const band = (r: number, height: number, sides = 8) => new THREE.CylinderGeometry(r, r, height, sides, 1, true)

export const CLIMBER_BODY_GEO = sunShaded(mergePainted([
  paintedAt(capsule(0.82, 0.9, 6), CLIMBER_SHIRT, pose([0, 0.2, 0], [0, 0, 0], [1, 1, 0.8])),
  paintedAt(new THREE.SphereGeometry(0.8, 6, 3), CLIMBER_TROUSERS, pose([0, -0.85, 0], [0, 0, 0], [1.05, 0.7, 0.85])),
  paintedAt(band(0.86, 0.32), CLIMBER_HARNESS, pose([0, -0.62, 0], [0, 0, 0], [1, 1, 0.82])),
  ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(0.16, 0.5, 0.12), CLIMBER_METAL, [s * 0.86, -0.95, 0.12], [0, 0, s * 0.2])),
  painted(new THREE.SphereGeometry(1.1, 8, 5), CLIMBER_SKIN, [0, 2.1, 0]),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.14, 4, 2), CLIMBER_DARK, [s * 0.38, 2.05, 1.03])),
  paintedAt(new THREE.SphereGeometry(1.24, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.52), CLIMBER_HELMET, pose([0, 2.25, -0.06])),
  painted(new THREE.BoxGeometry(0.3, 0.1, 1.2), CLIMBER_DARK, [0, 3.45, -0.15], [0.1, 0, 0]),
  painted(new THREE.CylinderGeometry(0.5, 0.42, 0.72, 6), CLIMBER_CHALK, [0, -0.42, -0.8]),
  painted(band(0.52, 0.12, 6), CLIMBER_HARNESS, [0, -0.1, -0.8]),
]))

/** Hangs from the shoulder (its origin) along -y; the same arm on either side. */
export const CLIMBER_ARM_GEO = sunShaded(mergePainted([
  painted(band(0.38, 0.7, 6), CLIMBER_SHIRT, [0, -0.25, 0]),
  painted(capsule(0.3, 1.2), CLIMBER_SKIN, [0, -1.05, 0]),
  painted(new THREE.SphereGeometry(0.42, 5, 3), CLIMBER_SKIN, [0, -1.95, 0]),
]))

/** Both legs from the hips (its origin). */
export const CLIMBER_LEGS_GEO = sunShaded(mergePainted(
  [-1, 1].flatMap((s) => {
    const hip = pose([s * 0.42, 0, 0], [0, 0, s * 0.55])
    const knee = new THREE.Vector3(0, -1.3, 0).applyMatrix4(hip)
    return [
      paintedAt(capsule(0.36, 0.9), CLIMBER_TROUSERS, hip.clone().multiply(pose([0, -0.65, 0]))),
      paintedAt(band(0.4, 0.16, 6), CLIMBER_HARNESS, hip.clone().multiply(pose([0, -0.3, 0]))),
      painted(new THREE.CapsuleGeometry(0.32, 0.8, 1, 4), CLIMBER_TROUSERS, [knee.x, knee.y - 0.55, knee.z]),
      painted(new THREE.BoxGeometry(0.55, 0.38, 0.85), CLIMBER_DARK, [knee.x, knee.y - 1.25, knee.z + 0.15]),
    ]
  }),
))

export const CLIMBER_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.5,
  metalness: 0.05,
  flatShading: true,
}), { color: '#fff4e6', intensity: 0.5, power: 2.5 })

/** The friend marker: a down-pointing chevron over the helmet, in its plane facing the ride (local −z). */
export const CLIMBER_MARKER_Y = 5.2
export const CLIMBER_MARKER_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(-1.2, 0.7)
  s.lineTo(-0.75, 0.7)
  s.lineTo(0, -0.05)
  s.lineTo(0.75, 0.7)
  s.lineTo(1.2, 0.7)
  s.lineTo(0, -0.7)
  s.closePath()
  return new THREE.ShapeGeometry(s)
})()

/** Unlit and bright, so it reads (and blooms a little) at a few pixels against any wall. */
export const CLIMBER_MARKER_MAT = new THREE.MeshBasicMaterial({ color: '#5dffa8', side: THREE.DoubleSide })
/** Belay duty (#1391): the chevron blinks to this while a pest closes in on its climber. */
export const CLIMBER_MARKER_DANGER_MAT = new THREE.MeshBasicMaterial({ color: '#ffb02e', side: THREE.DoubleSide })

/** A whipper's rope (#1391): one unit long up from its origin, scaled to the fall; the marker's unlit material kind, a rope's red. */
export const CLIMBER_ROPE_GEO = new THREE.CylinderGeometry(0.09, 0.09, 1, 5, 1, true).translate(0, 0.5, 0)
export const CLIMBER_ROPE_MAT = new THREE.MeshBasicMaterial({ color: '#e8503a', side: THREE.DoubleSide })

// ── New York rat (#515), built to docs/art/ENEMIES.md ──
// Faces +z; one material, three moving parts: the body, the snout (nose twitch) about RAT_SNOUT_PIVOT, the tail
// (swish) about RAT_TAIL_PIVOT. 600-triangle cap.

const RAT_PINK = '#f2a0a8'
const RAT_EYE = '#111014'
const RAT_GLINT = '#ffffff'
const RAT_WHISKER = '#ece6dc'

export const RAT_SNOUT_PIVOT: Vec3 = [0, 1.3, 2.75]
export const RAT_TAIL_PIVOT: Vec3 = [0, 0.95, -1.85]

export const RAT_BODY_GEO = sunShaded(mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 8, 5), RAT_FUR, pose([0, 1.05, 0], [0, 0, 0], [1.05, 0.95, 2])),
  paintedAt(new THREE.SphereGeometry(1, 6, 4), RAT_BELLY, pose([0, 0.72, 0.1], [0, 0, 0], [0.9, 0.55, 1.7])),
  paintedAt(new THREE.SphereGeometry(0.85, 8, 5), RAT_FUR, pose([0, 1.35, 2.05], [0, 0, 0], [1, 0.9, 1.2])),
  // Big round ears, pink faces to the front.
  ...[-1, 1].map((s) => paintedAt(new THREE.SphereGeometry(0.6, 8, 3), RAT_PINK, pose([s * 0.62, 2.2, 1.8], [0, s * 0.35, s * 0.3], [1, 1, 0.3]))),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.17, 5, 3), RAT_EYE, [s * 0.4, 1.62, 2.72])),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.06, 4, 2), RAT_GLINT, [s * 0.44, 1.7, 2.86])),
  // Little hands in front, long feet behind.
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.24, 4, 3), RAT_PINK, [s * 0.55, 0.22, 1.45])),
  ...[-1, 1].map((s) => paintedAt(new THREE.SphereGeometry(0.26, 4, 3), RAT_PINK, pose([s * 0.65, 0.22, -0.95], [0, 0, 0], [1, 0.8, 1.7]))),
]))
/** The rat's lowest point (model units), its hands' bottoms, a little under its origin. */
export const RAT_FEET_Y = new THREE.Box3().setFromBufferAttribute(RAT_BODY_GEO.getAttribute('position') as THREE.BufferAttribute).min.y

/** Muzzle, pink nose and whiskers, about RAT_SNOUT_PIVOT (the front of the head). */
export const RAT_SNOUT_GEO = sunShaded(mergePainted([
  painted(new THREE.ConeGeometry(0.46, 1.05, 6), RAT_FUR, [0, -0.05, 0.4], [Math.PI / 2, 0, 0]),
  painted(new THREE.SphereGeometry(0.2, 5, 3), RAT_PINK, [0, -0.02, 0.95]),
  ...[-1, 1].flatMap((s) => [-0.18, 0, 0.18].map((tilt) =>
    painted(new THREE.BoxGeometry(1.1, 0.035, 0.035), RAT_WHISKER, [s * 0.6, -0.08, 0.62], [0, s * 0.25, s * tilt]))),
]))

/** A long tapered pink tail from RAT_TAIL_PIVOT back along -z, curling up at the tip. */
export const RAT_TAIL_GEO = (() => {
  const length = 4.6
  const tail = new THREE.CylinderGeometry(0.06, 0.2, length, 5, 4, true).rotateX(-Math.PI / 2).translate(0, 0, -length / 2)
  const p = tail.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    p.setY(i, p.getY(i) - 0.1 * z + 0.04 * z * z)
  }
  tail.computeVertexNormals()
  return sunShaded(mergePainted([painted(tail, RAT_PINK)]))
})()

export const RAT_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.6,
  metalness: 0,
  flatShading: true,
}), { color: '#fff0e8', intensity: 0.1, power: 2.5, key: 1.4 })

// ── Dust bunny (#515), built to docs/art/ENEMIES.md ──
// A ball centred on its origin, eyes on +z. Two draw calls: the fluff (rolls) and the eyes (stay facing forward).
// 500-triangle cap.

const DUST_CORE = '#a4a099'
const DUST_TAPE = '#f2c84b'

export const DUST_BUNNY_RADIUS = 2.4

/** `n` points spread evenly over the unit sphere (a Fibonacci spiral). */
function sphereDirections(n: number): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
  })
}

const _up = new THREE.Vector3(0, 1, 0)
/** A part at `distance` along unit `dir`, its +y turned to point along `dir`. */
function alongDir(dir: THREE.Vector3, distance: number): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromUnitVectors(_up, dir)
  return new THREE.Matrix4().compose(dir.clone().multiplyScalar(distance), q, new THREE.Vector3(1, 1, 1))
}

export const DUST_BUNNY_BODY_GEO = sunShaded(mergePainted([
  painted(new THREE.IcosahedronGeometry(DUST_BUNNY_RADIUS, 1), DUST_CORE),
  // Faceted fluff tufts all over.
  ...sphereDirections(18).map((d, i) =>
    paintedAt(new THREE.ConeGeometry(0.95, 0.9, 5), [DUST_GREY, DUST_CORE, DUST_LIGHT][i % 3], alongDir(d, DUST_BUNNY_RADIUS + 0.05))),
  // White chalk flecks caught in it.
  ...sphereDirections(8).map((d) =>
    paintedAt(new THREE.OctahedronGeometry(0.22), DUST_CHALK, alongDir(d.applyAxisAngle(_up, 0.9), DUST_BUNNY_RADIUS + 0.05))),
  // Stray hairs: short, since the fluff rolls and the longest part sets how high it floats (#524).
  ...[[0.3, 0.9, -0.3], [-0.7, 0.4, -0.6], [0.8, -0.2, -0.5], [-0.2, -0.5, -0.8]].map(([x, y, z]) =>
    paintedAt(new THREE.BoxGeometry(0.05, 1.1, 0.05), DUST_DARK, alongDir(new THREE.Vector3(x, y, z).normalize(), DUST_BUNNY_RADIUS + 0.45))),
  // A lost scrap of hold tape.
  paintedAt(new THREE.BoxGeometry(1.1, 0.06, 0.5), DUST_TAPE, alongDir(new THREE.Vector3(-0.6, 0.6, 0.5).normalize(), DUST_BUNNY_RADIUS + 0.12)),
]))

/** The fluff's farthest point from its centre, model units: the stray hairs' tips. It rolls, so any of it can point down. */
export const DUST_BUNNY_REACH = (() => {
  const p = DUST_BUNNY_BODY_GEO.attributes.position
  let reach = 0
  for (let i = 0; i < p.count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)))
  return reach
})()

/** Two black dot eyes with a glint, on the front of the ball. */
const DUST_BUNNY_EYES_GEO = mergePainted([
  ...[-1, 1].map((s) => paintedAt(new THREE.SphereGeometry(0.42, 6, 4), RAT_EYE, pose([s * 0.8, 0.55, DUST_BUNNY_RADIUS + 0.2], [0, 0, 0], [1, 1.15, 0.6]))),
  ...[-1, 1].map((s) => painted(new THREE.SphereGeometry(0.12, 4, 2), RAT_GLINT, [s * 0.8 + 0.14, 0.75, DUST_BUNNY_RADIUS + 0.45])),
])

/**
 * The fluff and the eyes in one mesh, one draw call (#806: a dust bunny wave fills the screen). The fluff rolls about
 * x by two relative morph targets, (0, y, z) and (0, -z, y) weighted cos(roll) - 1 and sin(roll) (`dustBunnyRoll`);
 * the eyes have none, so they stay on its front. `aGloss` marks the eyes, which `DUST_BUNNY_MAT` keeps glossy.
 */
export const DUST_BUNNY_GEO = (() => {
  const g = mergeGeometries([DUST_BUNNY_BODY_GEO, DUST_BUNNY_EYES_GEO])
  const fluff = DUST_BUNNY_BODY_GEO.attributes.position
  const count = g.attributes.position.count
  const toward = new Float32Array(count * 3)
  const across = new Float32Array(count * 3)
  for (let i = 0; i < fluff.count; i++) {
    const y = fluff.getY(i)
    const z = fluff.getZ(i)
    toward[i * 3 + 1] = y
    toward[i * 3 + 2] = z
    across[i * 3 + 1] = -z
    across[i * 3 + 2] = y
  }
  g.morphAttributes.position = [new THREE.BufferAttribute(toward, 3), new THREE.BufferAttribute(across, 3)]
  g.morphTargetsRelative = true
  g.setAttribute('aGloss', new THREE.BufferAttribute(new Float32Array(count).fill(1, fluff.count), 1))
  // The roll keeps every point's distance from the centre, so this sphere holds it at any angle.
  const p = g.attributes.position
  let reach = 0
  for (let i = 0; i < count; i++) reach = Math.max(reach, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach)
  DUST_BUNNY_EYES_GEO.dispose()
  return g
})()

/** Turns a `DUST_BUNNY_GEO` mesh's fluff to `roll` about x (its morph target influences). */
export function dustBunnyRoll(influences: number[], roll: number) {
  influences[0] = Math.cos(roll) - 1
  influences[1] = Math.sin(roll)
}

const EYE_ROUGHNESS = '0.15'
const EYE_METALNESS = '0.10'

export function patchEyeGlossVertex(vertexShader: string): string {
  return vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGloss;\nvarying float vGloss;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGloss = aGloss;')
}

export function patchEyeGlossFragment(fragmentShader: string): string {
  return fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGloss;')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, ${EYE_ROUGHNESS}, vGloss);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, ${EYE_METALNESS}, vGloss);`)
}

/** Glosses `material` where the geometry's `aGloss` is 1 (the dust bunny's eyes); every material built the same way shares one program. */
function withEyeGloss<T extends THREE.Material>(material: T): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.vertexShader = patchEyeGlossVertex(shader.vertexShader)
    shader.fragmentShader = patchEyeGlossFragment(shader.fragmentShader)
  }
  material.customProgramCacheKey = () => `${baseKey}-eye-gloss`
  return material
}

/** The fluff's matte paint, and the eyes' gloss where `aGloss` is 1. */
export const DUST_BUNNY_MAT = withEyeGloss(withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.95,
  metalness: 0,
  flatShading: true,
}), { color: '#e8e4dc', intensity: 0.1, power: 2.2, key: 1.8 }))

/** Only for ShaderWarmup: the roll is a morph, so its paint, its hit flash and its stone compile a morph variant of their programs. */
export const DUST_BUNNY_SPECIMENS = [DUST_BUNNY_MAT, ENEMY_HIT_FLASH_MAT, ENEMY_STONE_MAT].map((m) => new THREE.Mesh(DUST_BUNNY_GEO, m))

// ── Spotted lanternfly (#516), built to docs/art/ENEMIES.md ──
// Lies on a wall: head along +y, its back out of the wall along +z. One mesh, one draw call (#632): the body and each
// side's forewing and hindwing, every wing about its own shoulder (LANTERNFLY_FOREWING_PIVOT / _HINDWING_PIVOT, x
// mirrored for the left), built for the right side (+x) back along -y in its own xy plane, then laid at its folded
// pose; the material's vertex shader opens the wings (`withLanternflyWings`). 500-triangle cap.

const LANTERNFLY_LEG = '#2a2522'
const LANTERNFLY_ANTENNA = '#8a2a22'
const LANTERNFLY_WINGTIP = '#7d756a'
const LANTERNFLY_FLECK = '#ddd3c2'
const LANTERNFLY_SPOT = '#141212'
const LANTERNFLY_BAND = '#f2efe6'

export const LANTERNFLY_FOREWING_PIVOT: Vec3 = [0.3, 1.2, 1.1]
export const LANTERNFLY_HINDWING_PIVOT: Vec3 = [0.25, 0.9, 0.9]
/** Each wing's swing out in the wall's plane, its roll (a tent over the back when folded) and the hindwing's fan; folded, the hindwings show a red edge past the forewings (#665). */
export const LANTERNFLY_FOLDED = { foreSwing: 0.06, foreRoll: 0.5, hindSwing: 0.25, hindRoll: 0.4, hindFan: 0.6 }
export const LANTERNFLY_OPEN = { foreSwing: 1.45, foreRoll: 0.1, hindSwing: 0.55, hindRoll: 0.05, hindFan: 1 }

type P2 = [number, number]

/** The part of a polygon above (`keep` +1) or below (-1) the line y = `y` (Sutherland–Hodgman). */
function clipY(poly: readonly P2[], y: number, keep: 1 | -1): P2[] {
  const out: P2[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ina = (a[1] - y) * keep >= 0
    const inb = (b[1] - y) * keep >= 0
    if (ina) out.push(a)
    if (ina !== inb) {
      const t = (y - a[1]) / (b[1] - a[1])
      out.push([a[0] + (b[0] - a[0]) * t, y])
    }
  }
  return out
}

/** A flat plate in the xy plane at height `z`, fanned from its centroid (any star-shaped outline), facing +z. */
function wingPlate(poly: readonly P2[], color: string, z = 0): THREE.BufferGeometry {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length
  const area = poly.reduce((s, p, i) => {
    const q = poly[(i + 1) % poly.length]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0)
  const ring = area >= 0 ? poly : [...poly].reverse()
  const corners: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i]
    const q = ring[(i + 1) % ring.length]
    corners.push(cx, cy, z, p[0], p[1], z, q[0], q[1], z)
  }
  return paintedPolygon(corners, color)
}

const wingSpots = (spots: readonly [number, number, number][], color: string, z: number) =>
  spots.map(([x, y, r]) => painted(new THREE.CircleGeometry(r, 5), color, [x, y, z]))

const FOREWING: P2[] = [[-0.25, 0.1], [0.8, -0.5], [1.45, -2.6], [1.6, -4.6], [1.4, -6.3], [0.95, -7.1], [0.35, -7.2], [-0.15, -6.2], [-0.3, -3]]
const FOREWING_TIP_Y = -4.9
const HINDWING: P2[] = [[0, 0.1], [1.1, -0.2], [2.3, -1.4], [2.8, -3.2], [2.6, -4.8], [1.8, -5.7], [0.7, -5.7], [0.05, -4]]
const HINDWING_BAND: [number, number] = [-3, -3.8]

const forewingParts = () => [
  wingPlate(clipY(FOREWING, FOREWING_TIP_Y, 1), LANTERNFLY_FOREWING),
  wingPlate(clipY(FOREWING, FOREWING_TIP_Y, -1), LANTERNFLY_WINGTIP),
  ...wingSpots([[0.35, -0.8, 0.26], [0.95, -1.35, 0.24], [0.3, -2.2, 0.28], [1.05, -2.7, 0.26], [0.5, -3.4, 0.26], [1.2, -3.9, 0.22], [0.55, -4.3, 0.22]], LANTERNFLY_SPOT, 0.03),
  ...wingSpots([[0.4, -5.4, 0.12], [1.0, -5.6, 0.1], [0.7, -6.3, 0.12], [1.2, -6.4, 0.1], [0.3, -6.7, 0.1], [0.9, -6.9, 0.1]], LANTERNFLY_FLECK, 0.03),
]

const hindwingParts = () => [
  wingPlate(clipY(HINDWING, HINDWING_BAND[0], 1), LANTERNFLY_RED),
  wingPlate(clipY(clipY(HINDWING, HINDWING_BAND[0], -1), HINDWING_BAND[1], 1), LANTERNFLY_BAND),
  wingPlate(clipY(HINDWING, HINDWING_BAND[1], -1), LANTERNFLY_SPOT),
  ...wingSpots([[0.6, -0.8, 0.26], [1.45, -1.1, 0.26], [1.0, -2.0, 0.3], [2.05, -2.3, 0.26], [0.45, -2.6, 0.22]], LANTERNFLY_SPOT, 0.03),
]

const mirrorX = pose([0, 0, 0], [0, 0, 0], [-1, 1, 1])
/** The left side's: mirrored, its faces turned the right way out again. */
const mirrored = (parts: THREE.BufferGeometry[]) => mergePainted(parts.map((g) => flipWinding(g.applyMatrix4(mirrorX))))

const lanternflyBody = () => mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 6, 4), LANTERNFLY_BODY, pose([0, -2.1, 0.6], [0, 0, 0], [0.8, 2.1, 0.6])),
  paintedAt(new THREE.SphereGeometry(1, 6, 4), LANTERNFLY_BODY, pose([0, 0.55, 0.7], [0, 0, 0], [0.9, 0.95, 0.65])),
  paintedAt(new THREE.SphereGeometry(0.6, 6, 3), LANTERNFLY_BODY, pose([0, 1.75, 0.6], [0, 0, 0], [1, 0.85, 0.85])),
  ...[-1, 1].map((s) => painted(new THREE.ConeGeometry(0.13, 0.9, 3), LANTERNFLY_ANTENNA, [s * 0.32, 2.45, 0.7], [0.3, 0, -s * 0.45])),
  // Three legs a side from under the thorax, splayed forward, out and back.
  ...[-1, 1].flatMap((s) => [[1.0, 0.5], [0.4, -0.1], [-0.2, -0.7]].map(([y, a]) => {
    const dx = s * Math.cos(a)
    const dy = Math.sin(a)
    return painted(new THREE.CylinderGeometry(0.07, 0.1, 1.9, 3, 1, true), LANTERNFLY_LEG, [s * 0.5 + dx * 0.95, y + dy * 0.95, 0.25], [0, 0, Math.atan2(-dx, dy)])
  })),
])

const isHind = (tag: number) => Math.abs(tag) > 1.5
const wingPivot = (tag: number, out: THREE.Vector3) => {
  const [px, py, pz] = isHind(tag) ? LANTERNFLY_HINDWING_PIVOT : LANTERNFLY_FOREWING_PIVOT
  return out.set(Math.sign(tag) * px, py, pz)
}

/**
 * A wing built at its shoulder, tagged for the shader (±1 forewing, ±2 hindwing; + = right) and laid at its folded
 * pose: the hindwing's fan along x, then the roll and swing about its shoulder (Euler ZYX), the transform the shader undoes.
 */
function foldedWing(g: THREE.BufferGeometry, tag: number): THREE.BufferGeometry {
  const side = Math.sign(tag)
  const f = LANTERNFLY_FOLDED
  const hind = isHind(tag)
  const fold = new THREE.Matrix4().compose(
    wingPivot(tag, new THREE.Vector3()),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * (hind ? f.hindRoll : f.foreRoll), side * (hind ? f.hindSwing : f.foreSwing), 'ZYX')),
    new THREE.Vector3(hind ? f.hindFan : 1, 1, 1),
  )
  return wingTagged(g.applyMatrix4(fold), tag)
}

/** Grows the bounds (frustum culling) to every pose, not just the folded one the geometry holds: each wing's reach from its shoulder, fanned out. */
function boundEveryWingPose(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const sphere = g.boundingSphere!
  const pos = g.attributes.position
  const tag = g.attributes.aWing
  const v = new THREE.Vector3()
  const pivot = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const t = tag.getX(i)
    if (t === 0) continue
    wingPivot(t, pivot)
    const reach = v.fromBufferAttribute(pos, i).distanceTo(pivot) / (isHind(t) ? LANTERNFLY_FOLDED.hindFan : 1)
    sphere.radius = Math.max(sphere.radius, pivot.distanceTo(sphere.center) + reach)
  }
  return g
}

/** The whole bug folded, each side's hindwing under its forewing. */
export const LANTERNFLY_GEO = boundEveryWingPose(mergePainted([
  wingTagged(lanternflyBody(), 0),
  foldedWing(mergePainted(hindwingParts()), 2),
  foldedWing(mirrored(hindwingParts()), -2),
  foldedWing(mergePainted(forewingParts()), 1),
  foldedWing(mirrored(forewingParts()), -1),
]))

/** Share of its own paint each lanternfly lights on its own: on the gym's shaded walls its red read as maroon and its forewings as black (#665). */
const LANTERNFLY_SELF_LIT = 0.8

/** Adds `lift` × the vertex colour as emissive, so the paint reads in shade and the black spots stay black. */
function withSelfLit<T extends THREE.Material>(material: T, lift: number): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ${lift.toFixed(3)};`,
    )
  }
  material.customProgramCacheKey = () => `${baseKey}-self-lit`
  return material
}

const LANTERNFLY_WING_PARS = /* glsl */ `
attribute float aWing;
uniform float uLanternflyWings;
vec3 lanternflyRz(vec3 q, float a) { float c = cos(a), s = sin(a); return vec3(c * q.x - s * q.y, s * q.x + c * q.y, q.z); }
vec3 lanternflyRy(vec3 q, float a) { float c = cos(a), s = sin(a); return vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x); }
`

const glslVec3 = (v: readonly number[]) => `vec3(${v.map((n) => n.toFixed(3)).join(', ')})`
const LF_FOLDED = LANTERNFLY_FOLDED
const LF_OPEN = LANTERNFLY_OPEN

// Undoes each wing's folded pose about its shoulder (foldedWing), then lays it at the pose `uLanternflyWings` mixes
// (0 folded, 1 open). Flat shading takes normals from screen derivatives, so only positions move.
const LANTERNFLY_WING_OPEN = /* glsl */ `
{
  float side = sign(aWing);
  if (side != 0.0) {
    bool hind = abs(aWing) > 1.5;
    vec3 shoulder = (hind ? ${glslVec3(LANTERNFLY_HINDWING_PIVOT)} : ${glslVec3(LANTERNFLY_FOREWING_PIVOT)}) * vec3(side, 1.0, 1.0);
    // (swing, roll, fan)
    vec3 folded = hind ? ${glslVec3([LF_FOLDED.hindSwing, LF_FOLDED.hindRoll, LF_FOLDED.hindFan])} : ${glslVec3([LF_FOLDED.foreSwing, LF_FOLDED.foreRoll, 1])};
    vec3 open = hind ? ${glslVec3([LF_OPEN.hindSwing, LF_OPEN.hindRoll, LF_OPEN.hindFan])} : ${glslVec3([LF_OPEN.foreSwing, LF_OPEN.foreRoll, 1])};
    vec3 p = mix(folded, open, uLanternflyWings);
    vec3 q = lanternflyRy(lanternflyRz(transformed - shoulder, -side * folded.x), -side * folded.y);
    q.x *= p.z / folded.z;
    transformed = shoulder + lanternflyRz(lanternflyRy(q, side * p.y), side * p.x);
  }
}
`

export function patchLanternflyWingVertex(vertexShader: string): string {
  return vertexShader
    .replace('#include <common>', `#include <common>\n${LANTERNFLY_WING_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${LANTERNFLY_WING_OPEN}`)
}

/** Opens `material`'s lanternfly wings by `wings` (0 folded, 1 open); every material built the same way shares one program. */
function withLanternflyWings<T extends THREE.Material>(material: T, wings: { value: number }): T {
  const base = material.onBeforeCompile
  const baseKey = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.uLanternflyWings = wings
    shader.vertexShader = patchLanternflyWingVertex(shader.vertexShader)
  }
  material.customProgramCacheKey = () => `${baseKey}-lanternfly-wings`
  return material
}

/** One lanternfly's paint, its wings opened by `wings`; every instance shares one program. */
export function createLanternflyMaterial(wings: { value: number }): THREE.MeshStandardMaterial {
  return withLanternflyWings(withSelfLit(withRim(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0,
    flatShading: true,
    side: THREE.DoubleSide,
  }), { color: '#fff2e0', intensity: 0.45, power: 2.5 }), LANTERNFLY_SELF_LIT), wings)
}

/** Only for ShaderWarmup: lanternflies build their own instances. */
export const LANTERNFLY_MAT = createLanternflyMaterial({ value: 0 })

/** A lanternfly's hit flash, its wings held where `wings` has them. */
export const createLanternflyFlashMaterial = (wings: { value: number }) => withLanternflyWings(ENEMY_HIT_FLASH_MAT.clone(), wings)
/** Only for ShaderWarmup, like LANTERNFLY_MAT. */
export const LANTERNFLY_FLASH_MAT = createLanternflyFlashMaterial({ value: 0 })

/** For ShaderWarmup (`warmable.ts`). */
export const GYM_ENEMY_WARMUP: readonly Warmable[] = [
  CLIMBER_MAT,
  CLIMBER_MARKER_MAT,
  CLIMBER_MARKER_DANGER_MAT,
  CLIMBER_ROPE_MAT,
  RAT_MAT,
  DUST_BUNNY_MAT,
  ...DUST_BUNNY_SPECIMENS,
  LANTERNFLY_MAT,
  LANTERNFLY_FLASH_MAT,
]
