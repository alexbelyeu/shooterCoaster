import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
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

/** `geo` painted per triangle: `under` below `split` (its own y, before placing), `top` above. */
function twoTone(geo: THREE.BufferGeometry, top: string, under: string, split: number, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.toNonIndexed()
  geo.dispose()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const a = new THREE.Color(top)
  const b = new THREE.Color(under)
  for (let t = 0; t < pos.count; t += 3) {
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
    const c = y < split ? b : a
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g.applyMatrix4(matrix)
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
  ]),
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
export const SCORPION_SHELL_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, flatShading: true, emissive: '#1a0610' }),
  { color: '#ffd9a0', intensity: 0.55, power: 2.5 },
)

export const SCORPION_GLOW_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, emissive: '#ff8a1a', emissiveIntensity: 1.5 }),
  { color: '#ffe0b0', intensity: 0.5, power: 2 },
)

/** Unit segment from y 0 to 1 (instance scale: radius, length, radius); dark, as amber legs read as stilts from above. */
export const SCORPION_LIMB_GEO = twoTone(
  new THREE.CylinderGeometry(0.75, 1, 1, 6, 4).translate(0, 0.5, 0),
  CHITIN_EDGE,
  AMBER_HOT,
  0.2,
  new THREE.Matrix4(),
)

export const SCORPION_LIMB_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.55, flatShading: true, emissive: '#2a0c04' }),
  { color: '#ffd9a0', intensity: 0.6, power: 2.2 },
)

/** Along +z around its palm, the fixed finger on +x. */
export const SCORPION_CLAW_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 12, 8), pose([0, 0, 0], [0, 0, 0], [72, 54, 95]), -0.3),
  painted(new THREE.ConeGeometry(28, 150, 6).rotateX(Math.PI / 2), CHITIN, [32, 0, 140], [0, -0.12, 0]),
  painted(new THREE.SphereGeometry(13, 6, 5), AMBER_HOT, [44, 0, 72]),
])

/** Hinged at its origin; opens by turning about y. */
export const SCORPION_FINGER_GEO = mergePainted([
  painted(new THREE.ConeGeometry(25, 145, 6).rotateX(Math.PI / 2).translate(0, 0, 72), CHITIN),
  painted(new THREE.SphereGeometry(20, 6, 5), AMBER_HOT),
])

export const SCORPION_FINGER_HINGE: [number, number, number] = [-30, 0, 70]

/** Along +y around its middle. */
export const SCORPION_TAIL_SEGMENT_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 10, 6), pose([0, 0, 0], [0, 0, 0], [46, 62, 46]), -0.9),
  // A dorsal plate on its outer (-z) curve.
  dusted(new THREE.CylinderGeometry(1, 0.8, 1, 6, 1), pose([0, 4, -40], [Math.PI / 2, 0, 0], [34, 14, 48]), -2),
  painted(new THREE.TorusGeometry(42, 9, 5, 14), AMBER_HOT, [0, -48, 0], [Math.PI / 2, 0, 0]),
])

export const SCORPION_TAIL_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, flatShading: true, emissive: '#1a0610' }),
  { color: '#ffd9a0', intensity: 0.8, power: 2.2 },
)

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

export const SCORPION_STINGER_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: '#ff3a10', emissiveIntensity: 0.9 }),
  { color: '#ffc0a0', intensity: 0.6, power: 2.2 },
)

export const SCORPION_STINGER_EXPOSED_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, emissive: '#ff3300', emissiveIntensity: 2 }),
  { color: '#ffd0a0', intensity: 1, power: 2 },
)

/** The tell's dune: mesh scale (radius, height, radius). */
export const SCORPION_MOUND_GEO = (() => {
  const g = new THREE.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const bump = 1 + 0.12 * Math.sin(x * 7.1 + z * 3.3) * Math.cos(z * 6.2 - x * 2.1)
    pos.setXYZ(i, x * bump, pos.getY(i) * bump, z * bump)
  }
  const colors = new Float32Array(pos.count * 3)
  // Darker than the terrain ramp: the dome faces the sun more than the ground and read pale.
  const sand = [new THREE.Color('#a8864c'), new THREE.Color('#9a7842'), new THREE.Color('#b08e54')]
  for (let t = 0; t < pos.count; t += 3) {
    const c = sand[Math.abs(Math.floor(pos.getX(t) * 13 + pos.getZ(t) * 7)) % sand.length]
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
})()

export const SCORPION_MOUND_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })

/** For ShaderWarmup (`warmable.ts`). */
export const GIANT_SCORPION_WARMUP: readonly Warmable[] = [
  SCORPION_SHELL_MAT,
  SCORPION_GLOW_MAT,
  SCORPION_LIMB_MAT,
  SCORPION_TAIL_MAT,
  SCORPION_STINGER_MAT,
  SCORPION_STINGER_EXPOSED_MAT,
  SCORPION_MOUND_MAT,
]
