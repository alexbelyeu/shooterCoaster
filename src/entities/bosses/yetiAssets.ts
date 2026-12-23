import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import { buildCarGeometry } from '@/track/coasterCar'
import { createRng } from '@/utils/rng'
import type { Warmable } from '@/entities/enemies/warmable'

// ── The Yeti (Antarctica) ──
// White fur over blue-grey shade; a blue face and palms, navy claws and feet so it reads from the ridge.

const FUR_LIGHT = ['#dbe4f0', '#cdd8e8', '#e6edf6']
const FUR_SHADE = ['#6f84a8', '#647a9e', '#7a8eb2']
const FACE_BLUE = '#2f4f8f'
const NAVY = '#1d2a4a'
const NAVY_DEEP = '#121a30'
const ICE = '#8fe0ff'

/** `geo` painted per triangle in shaggy light fur above `split` (its own y) and shaded fur below, then placed. */
function fur(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, split = -0.2): THREE.BufferGeometry {
  const g = geo.toNonIndexed()
  geo.dispose()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const light = FUR_LIGHT.map((c) => new THREE.Color(c))
  const shade = FUR_SHADE.map((c) => new THREE.Color(c))
  for (let t = 0; t < pos.count; t += 3) {
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
    const pick = Math.abs(Math.floor(pos.getX(t) * 37 + pos.getZ(t) * 23 + y * 11)) % 3
    const c = (y < split ? shade : light)[pick]
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g.applyMatrix4(matrix)
}

const furBall = (at: [number, number, number], scale: [number, number, number], split?: number, detail = 1) =>
  fur(new THREE.IcosahedronGeometry(1, detail), pose(at, [0, 0, 0], scale), split)

const TUFT_LIGHT = FUR_LIGHT.map((c) => new THREE.Color(c))
const TUFT_SHADE = FUR_SHADE.map((c) => new THREE.Color(c))
const _tuftDir = new THREE.Vector3()
const _tuftQ = new THREE.Quaternion()
const _tuftUp = new THREE.Vector3(0, 1, 0)
const _tuftM = new THREE.Matrix4()
const _tuftS = new THREE.Vector3()

/**
 * One tuft: a four-sided shard rooted at `at`, its tip hanging along `normal` bent down by `droop`,
 * its facets in two fur shades (shaded when `shaded`) so each one catches the light. `stretchY` squashes it
 * for a unit limb, whose instance scale stretches y.
 */
function tuft(at: THREE.Vector3, normal: THREE.Vector3, length: number, droop: number, shaded: boolean, rng: () => number, stretchY = 1) {
  const tones = shaded ? TUFT_SHADE : TUFT_LIGHT
  const [a, b] = [tones[Math.floor(rng() * 3)], tones[Math.floor(rng() * 3)]]
  const cone = new THREE.ConeGeometry(length * 0.42, length, 4, 1, true).translate(0, length / 2, 0).rotateY(rng() * Math.PI)
  _tuftDir.copy(normal).multiplyScalar(1 - droop).addScaledVector(_tuftUp, -droop).normalize()
  _tuftQ.setFromUnitVectors(_tuftUp, _tuftDir)
  const root = at.clone().addScaledVector(normal, -length * 0.3)
  _tuftM.compose(root, _tuftQ, _tuftS.set(1, 1, 1))
  const g = paintedAt(cone, (x) => (x > 0 ? a : b), _tuftM)
  return stretchY === 1 ? g : g.translate(0, -root.y, 0).scale(1, 1 / stretchY, 1).translate(0, root.y, 0)
}

interface TuftCoatOptions { from?: number; to?: number; droop?: number; split?: number; skip?: (p: THREE.Vector3) => boolean }

/**
 * Layered tufts over an ellipsoid (centre, radii): rows from polar angle `from` to `to` (fractions of pi from the
 * top), each row offset half a step like shingles, shaded below the centre plus `split` x its height radius.
 * `skip` leaves a window bare (the face, the chest plate).
 */
function tuftCoat(
  seed: number, centre: [number, number, number], radii: [number, number, number], length: number,
  { from = 0.12, to = 0.8, droop = 0.55, split = -0.25, skip }: TuftCoatOptions = {},
): THREE.BufferGeometry[] {
  const rng = createRng(seed)
  const out: THREE.BufferGeometry[] = []
  const rows = Math.max(2, Math.round(((to - from) * Math.PI * radii[1]) / (length * 0.62)))
  for (let r = 0; r < rows; r++) {
    const phi = Math.PI * (from + ((to - from) * (r + 0.5)) / rows)
    const ring = (radii[0] + radii[2]) * 0.5 * Math.sin(phi)
    const count = Math.max(5, Math.round((2 * Math.PI * ring) / (length * 0.55)))
    for (let k = 0; k < count; k++) {
      const theta = (2 * Math.PI * (k + (r % 2) * 0.5 + (rng() - 0.5) * 0.3)) / count
      const ux = Math.sin(phi) * Math.sin(theta)
      const uy = Math.cos(phi)
      const uz = Math.sin(phi) * Math.cos(theta)
      const p = new THREE.Vector3(centre[0] + ux * radii[0], centre[1] + uy * radii[1], centre[2] + uz * radii[2])
      if (skip?.(p)) continue
      const n = new THREE.Vector3(ux / radii[0], uy / radii[1], uz / radii[2]).normalize()
      out.push(tuft(p, n, length * (0.85 + rng() * 0.3), droop, uy < split, rng))
    }
  }
  return out
}

/** Rings of tufts round an upright cylinder (centre, radius, y from bottom to top). */
function tuftRings(seed: number, centre: [number, number], radius: number, ys: number[], length: number, stretchY = 1): THREE.BufferGeometry[] {
  const rng = createRng(seed)
  const out: THREE.BufferGeometry[] = []
  ys.forEach((y, r) => {
    const count = Math.max(5, Math.round((2 * Math.PI * radius) / (length * 0.55)))
    for (let k = 0; k < count; k++) {
      const theta = (2 * Math.PI * (k + (r % 2) * 0.5)) / count
      const n = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta))
      const p = new THREE.Vector3(centre[0] + n.x * radius, y, centre[1] + n.z * radius)
      out.push(tuft(p, n, length * (0.85 + rng() * 0.3), 0.5, r === 0, rng, stretchY))
    }
  })
  return out
}

const CHEST_WINDOW = (p: THREE.Vector3) => p.z > 40 && Math.hypot(p.x / 1.1, p.y - 555) < 125

/** Feet at y 0, +z towards the rider; the head, arms, fists and chest are separate. */
export const YETI_BODY_GEO = mergePainted([
  furBall([0, 540, 0], [235, 250, 165], -0.35, 2),
  furBall([0, 330, -10], [175, 120, 135], 0.2),
  ...tuftCoat(11, [0, 540, 0], [228, 242, 158], 64, { from: 0.1, to: 0.78, skip: CHEST_WINDOW }),
  ...tuftCoat(12, [0, 330, -10], [170, 115, 130], 56, { from: 0.35, to: 0.72, split: 0.1 }),
  ...[-1, 1].flatMap((side) => [
    furBall([side * 215, 680, 0], [100, 95, 100]),
    ...tuftCoat(13 + side, [side * 215, 680, 0], [96, 90, 96], 50, { from: 0.08, to: 0.6, droop: 0.6 }),
    fur(new THREE.CylinderGeometry(78, 66, 290, 8, 3), pose([side * 110, 170, 0]), 0.3),
    ...tuftRings(15 + side, [side * 110, 0], 72, [80, 160, 240], 54),
    painted(new THREE.BoxGeometry(130, 50, 190), NAVY, [side * 112, 25, 25]),
    ...[-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(14, 40, 5).rotateX(Math.PI / 2), NAVY_DEEP, [side * 112 + k * 40, 22, 135])),
  ]),
  // A shelf of fur over the chest, so the chest plate sits in a hollow.
  furBall([0, 645, 110], [150, 50, 60], 0.5),
  ...tuftCoat(18, [0, 645, 110], [146, 48, 58], 44, { from: 0.35, to: 0.7, droop: 0.7, split: -2 }),
])

/**
 * Its fog: a tenth of the scene's (#2005). It fights 1,000+ ahead through level 4's snow haze, which faded it to a pale
 * ghost against the pale sky at the enemies' 0.6; nearly clear of it, its navy shading and blue face read solid.
 */
const YETI_FOG = 0.1

/** Its key light: level 4's low sun backlights it through the fight, which left a glassy ghost in violet shade (#2097). */
const YETI_KEY = 1

export const YETI_FUR_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
  { color: '#bfe6ff', intensity: 0.35, power: 3, fog: YETI_FOG, key: YETI_KEY },
)

/** Head about its neck; +z its face. */
export const YETI_HEAD_GEO = mergePainted([
  furBall([0, 30, -10], [125, 120, 120], -0.5),
  furBall([0, 140, -30], [70, 45, 70], 0),
  // A crown of tufts and a mane framing the face.
  ...tuftCoat(21, [0, 30, -10], [120, 116, 116], 46, { from: 0.05, to: 0.7, droop: 0.45, split: -0.6, skip: (p) => p.z > 20 && Math.abs(p.x) < 95 && p.y < 95 }),
  paintedAt(new THREE.SphereGeometry(1, 12, 8), FACE_BLUE, pose([0, 10, 82], [0, 0, 0], [80, 72, 42])),
  painted(new THREE.BoxGeometry(110, 24, 30), NAVY_DEEP, [0, 48, 108], [0.25, 0, 0]),
  ...[-1, 1].map((side) => painted(new THREE.SphereGeometry(13, 8, 6), ICE, [side * 30, 30, 118])),
])

/** Its mouth, scaled open on y by the roar. */
export const YETI_MOUTH_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 10, 6), '#5a1424', pose([0, 0, 0], [0, 0, 0], [40, 22, 14])),
  ...[-1, 1].map((side) => painted(new THREE.ConeGeometry(6, 18, 4), '#f2f6ff', [side * 22, 14, 6], [Math.PI, 0, 0])),
])

export const YETI_MOUTH_OFFSET: [number, number, number] = [0, -32, 112]

/** Unit limb from y 0 to 1 (instance scale: radius, length, radius): shaggy fur, shaded underneath, tufts hanging back to the shoulder. */
export const YETI_LIMB_GEO = mergePainted([
  fur(new THREE.CylinderGeometry(0.85, 1, 1, 8, 3).translate(0, 0.5, 0), new THREE.Matrix4(), 0.35),
  ...tuftRings(31, [0, 0], 0.92, [0.35, 0.62, 0.9], 0.75, 4.5),
])

/** Fist about its centre: fur cuff, blue palm and knuckles, navy claws pointing at the rider (+z). */
export const YETI_FIST_GEO = mergePainted([
  furBall([0, 55, -10], [70, 50, 70], -0.3),
  ...tuftRings(41, [0, -10], 66, [70], 38),
  paintedAt(new THREE.IcosahedronGeometry(1, 1), FACE_BLUE, pose([0, 0, 10], [0, 0, 0], [66, 62, 72])),
  ...[-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(11, 46, 5).rotateX(Math.PI / 2), NAVY_DEEP, [k * 30, -20, 82], [0.4, 0, 0])),
])

/** An ice heart in a navy plate: dim while it hides, blazing while it roars. */
export const YETI_CHEST_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 14, 8), NAVY, pose([0, 0, -12], [0, 0, 0], [92, 100, 30])),
  paintedAt(new THREE.OctahedronGeometry(1, 0), ICE, pose([0, 0, 14], [0, 0, 0], [46, 60, 22])),
])

export const YETI_CHEST_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#1a5a88', emissiveIntensity: 0.4 }),
  { color: '#bfe6ff', intensity: 0.5, power: 2.2, fog: YETI_FOG, key: YETI_KEY },
)

export const YETI_CHEST_EXPOSED_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: '#5fd8ff', emissiveIntensity: 2 }),
  { color: '#e0f6ff', intensity: 1, power: 2, fog: YETI_FOG },
)

export const SNOWBALL_GEO = new THREE.IcosahedronGeometry(44, 1).deleteAttribute('uv')

// Faintly ice-lit so it reads against the pale sky and the snow.
export const SNOWBALL_MAT = withRim(
  new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.8, flatShading: true, emissive: '#3a8ad0', emissiveIntensity: 0.35 }),
  { color: '#8fe0ff', intensity: 1.1, power: 1.8 },
)

/** A chunk of the slab it shields itself with (#2414). */
export const SLAB_GEO = new THREE.IcosahedronGeometry(180).scale(1, 1, 0.6)

export const SLAB_MAT = new THREE.MeshStandardMaterial({ color: '#4fd0ea', flatShading: true, emissive: '#125a86' })

/** The avalanche's snow (#2293), radius 1. No rim: ringed in it, the lumps looked like bubbles. */
export const SNOW_LUMP_GEO = new THREE.IcosahedronGeometry()

export const SNOW_LUMP_MAT = new THREE.MeshStandardMaterial({ color: '#f4f8ff', flatShading: true, emissive: '#394356' })

/** A coaster car of the train ahead of the rider's seat (the Yeti Boards, #1385): the title coaster's car at scale 1, navy with a blue seat back, no riders. */
export const TRAIN_CAR_GEO = buildCarGeometry({ body: NAVY, seat: FACE_BLUE }, 1, false)

export const TRAIN_CAR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 })

/** For ShaderWarmup (`warmable.ts`). */
export const YETI_WARMUP: readonly Warmable[] = [YETI_FUR_MAT, YETI_CHEST_MAT, YETI_CHEST_EXPOSED_MAT, SNOWBALL_MAT, SLAB_MAT, SNOW_LUMP_MAT, TRAIN_CAR_MAT]
