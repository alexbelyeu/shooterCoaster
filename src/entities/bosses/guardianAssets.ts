import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { GUARDIAN_BODY } from './bossBodies'
import { GUARDIAN_THROAT } from './guardianThroat'

// ── The Temple Guardian (Jungle Ruins, #1180) ──
// A toy-scale carved stone colossus, head and shoulders: blocky mossy grey-green stone, moss on whatever faces up, vines
// hanging off its crown and shoulders, and the top tier of the temple it tears out of round its chest. Its glyphs (eyes,
// brow, two on the chest) glow gold while open and are stone plates while shut.

// Dark and spread wide (#2076): the jungle's sun and cream sky light lift every face a long way, so the old mid greys lit to
// a pale khaki barely darker than the horizon, and one shade to the next too close to tell its blocks apart.
const STONE = ['#4e5a46', '#414b3a', '#58624c', '#38412f'] as const
const MOSS = ['#3f5a1f', '#34501a', '#2a4316'] as const
const TEMPLE_STONE = ['#6a6450', '#5a5544', '#76705a'] as const
const VINE = '#2f4a1e'
const SHADOW = '#1e2018'
const TOOTH = '#b8b394'
const GOLD = '#ffc83a'
const GOLD_HOT = '#fff0a8'

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _col = new THREE.Color()

/**
 * Stone placed by `matrix`, painted per quad (two triangles in turn, as a box or cylinder lays them out): moss where it faces
 * up, else one of `shades` hashed by position, so a block cut into courses reads as laid masonry.
 */
function stone(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, shades: readonly string[] = STONE): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('uv')
  g.applyMatrix4(matrix)
  g.computeVertexNormals()
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 6) {
    const n = Math.min(6, pos.count - i)
    _a.set(0, 0, 0)
    for (let k = 0; k < n; k++) _a.add(_b.fromBufferAttribute(pos, i + k))
    _a.divideScalar(n)
    const hash = Math.abs(Math.floor(_a.x * 0.031 + _a.y * 0.017 + _a.z * 0.023))
    for (let t = i; t < i + n; t += 3) {
      _a.fromBufferAttribute(pos, t)
      _b.fromBufferAttribute(pos, t + 1)
      _c.fromBufferAttribute(pos, t + 2)
      const up = _b.sub(_a).cross(_c.sub(_a)).normalize().y
      _col.set(up > 0.55 ? MOSS[hash % MOSS.length] : shades[hash % shades.length])
      for (let k = 0; k < 3; k++) _col.toArray(colors, (t + k) * 3)
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

type V3 = [number, number, number]

/** Its stone's courses: a block is cut into cells about this big, each its own shade (#2076). */
const COURSE = 75

const courses = (length: number) => Math.max(1, Math.round(length / COURSE))

const block = (size: V3, at: V3, rotation: V3 = [0, 0, 0], shades?: readonly string[]) =>
  stone(new THREE.BoxGeometry(size[0], size[1], size[2], courses(size[0]), courses(size[1]), courses(size[2])), pose(at, rotation), shades)

const flat = (geo: THREE.BufferGeometry, color: string, at: V3, rotation: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) =>
  paintedAt(geo, color, pose(at, rotation, scale))

/** A vine hanging `length` from `at`, swaying out at its foot. */
const vine = (at: V3, length: number, lean: number) =>
  flat(new THREE.CylinderGeometry(6, 9, length, 5).translate(0, -length / 2, 0), VINE, at, [lean, 0, lean * 0.5])

const mossClump = (at: V3, r: number) => flat(new THREE.IcosahedronGeometry(1, 0), MOSS[2], at, [0, at[0], 0], [r, r * 0.35, r])

const S = GUARDIAN_BODY.shoulder
const SIDES = [1, -1] as const

/** Everything but its jaw, arms and glyphs: the temple tier round its chest, torso, shoulders, head and crown. */
export const GUARDIAN_BODY_GEO = mergePainted([
  // The temple's top tier it tears out of, worn round its chest, broken at the corners.
  block([1000, 90, 560], [0, 45, 0], [0, 0, 0], TEMPLE_STONE),
  block([840, 70, 470], [0, 125, -10], [0, 0, 0], TEMPLE_STONE),
  ...SIDES.flatMap((side) => [
    block([140, 90, 120], [side * 450, 120, 230], [0.2, side * 0.4, side * 0.3], TEMPLE_STONE),
    block([110, 70, 100], [side * 300, 180, 250], [-0.3, side * 0.2, side * 0.5], TEMPLE_STONE),
  ]),
  // Torso and its carved chest plate.
  block([620, 300, 330], [0, 260, 0]),
  block([560, 230, 40], [0, 225, 165]),
  block([600, 40, 60], [0, 370, 150]),
  // Shoulders, each a stacked block with a slab on top.
  ...SIDES.flatMap((side) => [
    block([230, 210, 300], [side * S[0], S[1], 0], [0, 0, side * -0.12]),
    block([270, 40, 330], [side * S[0], S[1] + 120, 0], [0, 0, side * -0.12]),
    mossClump([side * S[0], S[1] + 145, 40], 90),
  ]),
  // Neck (behind its throat, #1419), then the head: brow ridge over the eye sockets, a heavy nose (over the throat's roof),
  // ear spools.
  block([220, 100, 110], [0, 420, -25]),
  block([340, 220, 300], [0, 560, 40]),
  block([360, 52, 56], [0, 575, 214]),
  block([84, 110, 60], [0, 510, 214]),
  ...SIDES.flatMap((side) => [
    flat(new THREE.BoxGeometry(120, 62, 20), SHADOW, [side * GUARDIAN_BODY.eye[0], GUARDIAN_BODY.eye[1], 186]),
    stone(new THREE.CylinderGeometry(75, 75, 34, 10).rotateX(Math.PI / 2), pose([side * 195, 520, 60])),
    flat(new THREE.CylinderGeometry(32, 32, 36, 8).rotateX(Math.PI / 2), SHADOW, [side * 195, 520, 62]),
    block([60, 160, 220], [side * 175, 520, 20]),
  ]),
  // Its crown: two stepped tiers like the temple's, carved slabs fanned on top.
  block([400, 56, 330], [0, 698, 40]),
  block([310, 50, 260], [0, 750, 30]),
  ...[-2, -1, 0, 1, 2].map((k) => block([64, 130, 34], [k * 62, 820 - Math.abs(k) * 18, 60], [0, 0, -k * 0.22])),
  mossClump([90, 776, 60], 70),
  mossClump([-120, 728, -60], 80),
  // Vines off the crown, the brow and the shoulders.
  ...[-150, -70, 40, 130].map((x, k) => vine([x, 690, 190], 120 + (k % 2) * 90, 0.08)),
  ...SIDES.flatMap((side) => [vine([side * 160, 720, 160], 260, side * 0.05), vine([side * (S[0] + 60), S[1] + 110, 140], 220, 0.1)]),
])

/** The mouth's dark hollow over the jaw, while it stands. */
export const GUARDIAN_MOUTH_GEO = mergePainted([flat(new THREE.BoxGeometry(250, 36, 40), SHADOW, [0, 440, 168])])

const T = GUARDIAN_THROAT
const THROAT_LEN = T.mouthZ - T.heartZ + 4
const THROAT_MID = (T.mouthZ + T.heartZ - 4) / 2
const WALL = 140

/**
 * Its throat while its head lies across the rails (#1419): a stone tunnel from its lips back to the wall its heart is set in,
 * wide walls either side filling the mouth, and teeth round its lips clear of the rails' way through.
 */
export const GUARDIAN_THROAT_GEO = mergePainted([
  block([2 * (T.halfWidth + WALL), 10, THROAT_LEN], [0, T.floorY - 5, THROAT_MID]),
  block([2 * (T.halfWidth + WALL), 10, THROAT_LEN], [0, T.roofY + 5, THROAT_MID]),
  ...SIDES.map((side) => block([WALL, T.roofY - T.floorY, THROAT_LEN], [side * (T.halfWidth + WALL / 2), (T.floorY + T.roofY) / 2, THROAT_MID])),
  block([2 * T.halfWidth, T.roofY - T.floorY, 10], [0, (T.floorY + T.roofY) / 2, T.heartZ - 9]),
  ...SIDES.flatMap((side) => [44, 84, 124].flatMap((x) => [
    flat(new THREE.ConeGeometry(11, 26, 4).rotateX(Math.PI), TOOTH, [side * x, T.roofY - 13, T.mouthZ + 2]),
    flat(new THREE.ConeGeometry(11, 26, 4), TOOTH, [side * x, T.floorY + 13, T.mouthZ + 2]),
  ])),
])

/** About its hinge at the back of the mouth (`GUARDIAN_JAW_AT`); +x rotation grinds it open. */
export const GUARDIAN_JAW_GEO = mergePainted([
  block([290, 90, 230], [0, -45, 115]),
  flat(new THREE.BoxGeometry(240, 16, 170), SHADOW, [0, 2, 125]),
  ...[-2, -1, 0, 1, 2].map((k) => flat(new THREE.BoxGeometry(30, 26, 22), TOOTH, [k * 48, 8, 214])),
])

export const GUARDIAN_JAW_AT: V3 = [0, 455, -40]

/** About its shoulder, hanging down to the fist; its rotation about x swings it up for the slam. */
export const GUARDIAN_ARM_GEO = mergePainted([
  block([150, GUARDIAN_BODY.armLength, 160], [0, -GUARDIAN_BODY.armLength / 2, 0]),
  block([195, 170, 205], [0, -GUARDIAN_BODY.armLength - 50, 25]),
  block([200, 36, 210], [0, -GUARDIAN_BODY.armLength + 40, 25], [0, 0, 0], TEMPLE_STONE),
])

/** A glyph burning gold: a sun disc in a ring, four rays; its face is +z from its weak point. */
export const GUARDIAN_GLYPH_OPEN_GEO = mergePainted([
  flat(new THREE.CylinderGeometry(40, 44, 18, 12).rotateX(Math.PI / 2), GOLD_HOT, [0, 0, 12]),
  flat(new THREE.TorusGeometry(56, 9, 4, 14), GOLD, [0, 0, 10]),
  ...[0, 1, 2, 3].map((k) =>
    flat(new THREE.BoxGeometry(18, 34, 14), GOLD, [Math.cos(k * Math.PI / 2 + Math.PI / 4) * 76, Math.sin(k * Math.PI / 2 + Math.PI / 4) * 76, 8], [0, 0, k * Math.PI / 2 + Math.PI / 4 - Math.PI / 2])),
])

/** A shut glyph: a stone plate over it. */
export const GUARDIAN_GLYPH_SHUT_GEO = mergePainted([block([136, 136, 26], [0, 0, 10])])

/** A hurled block, mossed on top. */
export const GUARDIAN_RUBBLE_GEO = mergePainted([stone(new THREE.DodecahedronGeometry(58, 0), pose([0, 0, 0], [0.3, 0.5, 0], [1, 0.8, 1.1]))])

/**
 * Its fog: a tenth of the scene's (#2076), as the Yeti's (#2005), so the jungle's cream haze doesn't lift its dark stone back
 * towards the sky 1.4 km+ ahead. Most of its old pallor was its own pale stone in the jungle's light (`STONE`), not the fog.
 */
const GUARDIAN_FOG = 0.1

export const GUARDIAN_STONE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95, flatShading: true }),
  { color: '#ffe2a0', intensity: 0.45, power: 2.6, fog: GUARDIAN_FOG },
)

/** Its throat's stone: the same shader with its rim all but out, so the tunnel's grazing walls stay dark round the heart. */
export const GUARDIAN_THROAT_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95, flatShading: true }),
  { color: '#ffb84a', intensity: 0.06, power: 2.6, fog: GUARDIAN_FOG },
)

export const GUARDIAN_GLYPH_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.4, emissive: GOLD, emissiveIntensity: 1.5 }),
  { color: GOLD_HOT, intensity: 0.9, power: 2, fog: GUARDIAN_FOG },
)

/** For ShaderWarmup (`warmable.ts`). */
export const GUARDIAN_WARMUP: readonly Warmable[] = [GUARDIAN_STONE_MAT, GUARDIAN_THROAT_MAT, GUARDIAN_GLYPH_MAT]
