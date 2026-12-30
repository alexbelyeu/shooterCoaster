import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { ADDITIVE } from '@/levels/environments/shared/lampGlow'
import { smoothstep } from '@/utils/ease'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'

// ── The Giant Scorpion (Desert) ──

// The small scorpion's colours: plum-black chitin reads against gold sand, amber underside and joints against the dark.
const CHITIN = '#2a1626'
const CHITIN_EDGE = '#3a1622'
const CHITIN_SUN = '#40223a'
const DUST = '#a8814c'
const AMBER = '#e0701e'
const AMBER_HOT = '#ffb347'

const _chitin = new THREE.Color(CHITIN)
const _sun = new THREE.Color(CHITIN_SUN)
const _dust = new THREE.Color(DUST)
const _amber = new THREE.Color(AMBER)

/**
 * Chitin with desert dust settled on it, by each triangle's height in a unit shape (y -1 to 1): a lit crown,
 * plum-black flanks fading to sand down to `split`, the amber underside below it; a speckle of dust breaks the fade.
 */
function dusted(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, split = -0.25): THREE.BufferGeometry {
  return paintedAt(geo, (x, y, z) => {
    if (y < split - 0.2) return _amber
    const speckle = y < 0 ? (Math.abs(Math.floor(x * 41 + z * 29 + y * 17)) % 5) * 0.06 : 0
    const fall = THREE.MathUtils.smoothstep(-y, 0, 0.2 - split) * 0.7 + speckle
    return new THREE.Color().lerpColors(y > 0.45 ? _sun : _chitin, _dust, Math.min(1, fall))
  }, matrix)
}

/** A unit limb for `setLimb` from its `rings` [y, radius], bent `bow` radii at the joint `at` towards +z, which `setLimb` lays uppermost. */
function limb(rings: [number, number][], at: number, bow: number, spines: number[]): THREE.BufferGeometry {
  const lean = (y: number) => bow * Math.min(y / at, (1 - y) / (1 - at))
  const tube = new THREE.LatheGeometry(rings.map(([y, r]) => new THREE.Vector2(r, y)), 7)
  const pos = tube.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + lean(pos.getY(i)))
  return mergePainted([
    paintedAt(tube, (_x, y, z) => (y < 0.08 || Math.abs(y - at) < 0.02 ? AMBER_HOT : z > lean(y) ? CHITIN_SUN : CHITIN_EDGE), new THREE.Matrix4()),
    ...spines.map((y) => paintedAt(new THREE.ConeGeometry(1, 1, 4), DUST, pose([0, y, lean(y) + 1.4], [1.5, 0, 0], [0.4, 1.7, 0.05]))),
  ])
}

const shell = (rx: number, ry: number, rz: number, at: [number, number, number], split = -0.25) =>
  dusted(new THREE.SphereGeometry(1, 14, 8), pose(at, [0, 0, 0], [rx, ry, rz]), split)

/** A faceted low dome (tergite) on a segment's back, its rear edge dipping under the next one like a shingle. */
const plate = (rx: number, rz: number, at: [number, number, number], tilt = -0.12) =>
  dusted(new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), pose(at, [tilt, Math.PI / 8, 0], [rx, 22, rz]), -2)

const ABDOMEN = [0, 1, 2, 3, 4].map((k) => ({ rx: 150 - 11 * k, ry: 60 - 3 * k, z: -25 - 58 * k, y: 95 - 3 * k }))

/** +z is its head. */
export const SCORPION_BODY_GEO = mergePainted([
  shell(150, 70, 165, [0, 100, 125]),
  // The carapace: a broad plate with a raised keel down its middle.
  plate(128, 140, [0, 150, 125], 0.08),
  dusted(new THREE.OctahedronGeometry(1, 0), pose([0, 172, 120], [0, 0, 0], [26, 18, 120]), -2),
  ...ABDOMEN.flatMap((p) => [
    shell(p.rx, p.ry, 55, [0, p.y, p.z]),
    plate(p.rx * 0.88, 40, [0, p.y + p.ry * 0.8, p.z - 6]),
    // Its belly, for a rider underneath.
    plate(p.rx * 0.7, 34, [0, p.y - p.ry * 0.75, p.z], Math.PI),
  ]),
  // The legs' coxae, fanned under the carapace.
  ...[-1, 1].flatMap((side) => [0, 1, 2, 3].map((k) =>
    dusted(new THREE.SphereGeometry(1, 7, 5), pose([side * 70, 42, 195 - 50 * k], [0, side * (0.3 * k - 0.6), side * 0.35], [72, 24, 21]), -2))),
  shell(50, 48, 50, [0, 112, -280], -0.5),
  ...[-1, 1].map((side) => painted(new THREE.BoxGeometry(30, 34, 56), CHITIN_EDGE, [side * 36, 78, 285], [0.3, side * 0.2, 0])),
])

export const SCORPION_GLOW_GEO = mergePainted([
  ...ABDOMEN.map((p) =>
    paintedAt(new THREE.TorusGeometry(1, 0.07, 5, 24), AMBER_HOT, pose([0, p.y, p.z + 29], [0, 0, 0], [p.rx * 0.85, p.ry * 0.85, 60])),
  ),
  ...[-1, 1].map((side) => painted(new THREE.SphereGeometry(14, 8, 6), AMBER_HOT, [side * 40, 160, 235])),
])

// Less metal and gloss than the small scorpion: at this size its broad facets mirror the pale sky and read grey.
const chitinMat = (emissive: string, intensity: number, power = 2.2) =>
  withRim(
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, flatShading: true, emissive }),
    { color: '#ffd9a0', intensity, power },
  )

export const SCORPION_SHELL_MAT = chitinMat('#1a0610', 0.55, 2.5)

const glowMat = (roughness: number, metalness: number, emissive: string, emissiveIntensity: number, color: string, intensity: number, power = 2) =>
  withRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, emissive, emissiveIntensity }), { color, intensity, power })

export const SCORPION_GLOW_MAT = glowMat(0.5, 0, '#ff8a1a', 1.5, '#ffe0b0', 0.5)

/** The leg's upper half, and both halves of the arm. */
export const SCORPION_FEMUR_GEO = limb(
  [[-0.06, 0], [-0.03, 1], [0.05, 1.1], [0.09, 0.7], [0.12, 1], [0.3, 1.4], [0.47, 1.1], [0.48, 0.7], [0.52, 0.7], [0.54, 1], [0.8, 1.2], [0.96, 1.5], [1, 0]],
  0.5, 0.6, [0.32, 0.72, 0.92],
)

/** The leg's lower half: shin, ankle and pointed foot. */
export const SCORPION_TIBIA_GEO = limb(
  [[-0.09, 0], [-0.06, 1.2], [0.03, 1.4], [0.08, 0.8], [0.1, 1.3], [0.22, 1.8], [0.44, 1.2], [0.56, 1.3], [0.57, 0.8], [0.63, 0.8], [0.65, 1.2], [0.8, 0.8], [1, 0]],
  0.6, 2.6, [0.22, 0.4, 0.54, 0.7],
)

export const SCORPION_LIMB_MAT = chitinMat('#2a0c04', 0.6)

/** Along +z from its base, bowed out to `side` (±x). */
const finger = (side: number, x: number, z: number) =>
  SCORPION_TIBIA_GEO.clone().applyMatrix4(pose([x, 0, z], [Math.PI / 2, (side * Math.PI) / 2, 0], [24, 150, 13]))

/** Along +z around its palm, the fixed finger on +x. */
export const SCORPION_CLAW_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 12, 8), pose([0, 0, 0], [0, 0, 0], [72, 54, 95]), -0.3),
  finger(1, 32, 66),
])

/** Hinged at its origin; opens by turning about y. */
export const SCORPION_FINGER_GEO = finger(-1, 0, 0)

export const SCORPION_FINGER_HINGE: [number, number, number] = [-30, 0, 70]

/** Along +y around its middle. */
export const SCORPION_TAIL_SEGMENT_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 10, 6), pose([0, 0, 0], [0, 0, 0], [46, 62, 46]), -0.9),
  // A dorsal plate on its outer (-z) curve.
  dusted(new THREE.CylinderGeometry(1, 0.8, 1, 6, 1), pose([0, 4, -40], [Math.PI / 2, 0, 0], [34, 14, 48]), -2),
  painted(new THREE.TorusGeometry(42, 9, 5, 14), AMBER_HOT, [0, -48, 0], [Math.PI / 2, 0, 0]),
])

export const SCORPION_TAIL_MAT = chitinMat('#1a0610', 0.8)

const VENOM_DEEP = new THREE.Color('#9a1410')
const VENOM_HOT = new THREE.Color('#ff7a2a')

/** Along +y from its base, the barb hooking towards +z: a venom bulb glowing hotter towards the barb, a bead on its tip. */
export const SCORPION_STINGER_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 14, 10), (_x, y) => new THREE.Color().lerpColors(VENOM_DEEP, VENOM_HOT, (y + 1) / 2),
    pose([0, 40, 0], [0, 0, 0], [46, 58, 46])),
  // Glowing seams round the bulb.
  ...[[14, 40], [38, 46], [62, 41]].map(([y, r]) => painted(new THREE.TorusGeometry(r, 3, 4, 16), '#ffc060', [0, y, 0], [Math.PI / 2, 0, 0])),
  painted(new THREE.ConeGeometry(17, 95, 8), '#ff4422', [0, 120, 22], [0.45, 0, 0]),
  painted(new THREE.OctahedronGeometry(9, 0), '#ffe08a', [0, 162, 42]),
])

export const SCORPION_STINGER_MAT = glowMat(0.35, 0.1, '#ff3a10', 0.9, '#ffc0a0', 0.6, 2.2)

export const SCORPION_STINGER_EXPOSED_MAT = glowMat(0.3, 0.1, '#ff3300', 2, '#ffd0a0', 1)

/** The tell's dune: mesh scale (radius, height, radius). */
export const SCORPION_MOUND_GEO = (() => {
  const dome = new THREE.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, Math.PI / 2)
  const pos = dome.attributes.position
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pos.getY(i) * (1 + 0.12 * Math.sin(pos.getX(i) * 7.1 + pos.getZ(i) * 9)))
  }
  // Darker than the terrain ramp: the dome faces the sun more than the ground and read pale.
  const sand = ['#a8864c', '#9a7842', '#b08e54']
  return paintedAt(dome, (x, _y, z) => sand[Math.abs(Math.floor(x * 13 + z * 7)) % sand.length], new THREE.Matrix4())
})()

export const SCORPION_MOUND_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true })

/** Its venom's light on the night sky (`VENOM`): a disc of radius 1 facing +z, fading to black for additive blending. */
export const SCORPION_VENOM_GEO = (() => {
  const fan = new THREE.RingGeometry(0, 1, 32, 8)
  const { position } = fan.attributes
  const light = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3)
  for (let i = 0; i < position.count; i++) {
    const c = new THREE.Color('#1fae7a').multiplyScalar(1 - smoothstep(Math.hypot(position.getX(i), position.getY(i))))
    light.setXYZ(i, c.r, c.g, c.b)
  }
  fan.setAttribute('color', light)
  return fan
})()
export const SCORPION_VENOM_MAT = new THREE.MeshBasicMaterial({ ...ADDITIVE, vertexColors: true, fog: false })

/** For ShaderWarmup (`warmable.ts`). */
export const GIANT_SCORPION_WARMUP: readonly Warmable[] = [
  SCORPION_VENOM_MAT,
  SCORPION_SHELL_MAT,
  SCORPION_GLOW_MAT,
  SCORPION_LIMB_MAT,
  SCORPION_TAIL_MAT,
  SCORPION_STINGER_MAT,
  SCORPION_STINGER_EXPOSED_MAT,
  SCORPION_MOUND_MAT,
]
