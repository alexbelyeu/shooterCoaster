import * as THREE from 'three'
import { mergePainted, paintedAt, paintedPolygon, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { GUARDIAN_BODY } from './bossBodies'
import { GUARDIAN_MAW, GUARDIAN_THROAT } from './guardianThroat'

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
function stone(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, shades: readonly string[] = STONE, under?: string): THREE.BufferGeometry {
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
      _col.set(up > 0.55 ? MOSS[hash % MOSS.length] : under && up < -0.55 ? under : shades[hash % shades.length])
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

/** A block cut into courses; `under`, if given, paints whatever faces down (an overhang in its own shadow). */
const block = (size: V3, at: V3, rotation: V3 = [0, 0, 0], shades?: readonly string[], under?: string) =>
  stone(new THREE.BoxGeometry(size[0], size[1], size[2], courses(size[0]), courses(size[1]), courses(size[2])), pose(at, rotation), shades, under)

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

// ── Swallowed (#1419, #2130): its head down across the rails, the car riding into its mouth ──
// A carved stone maw, not a wall: thick two-tier lips round a dark mouth, its fangs pale against the dark (upper and lower
// staggered, so they interlock instead of meeting point to point), the gullet behind it black, ribbed and lit only by the
// heart's gold seeping along cracks in its walls. Everything here shows only while the head is down.

/** Its gullet's stone: near black, so the mouth reads as a hole and the teeth stand out of it. */
const GULLET = ['#15170f', '#1b1e14', '#11130c'] as const
/** Its lips' carved bead, a shade lighter than the stone, so the mouth's outline reads. */
const LIP_BEAD = ['#5e6750', '#68705a', '#56604a'] as const
const TOOTH_STAINED = '#9c9576'
/** The underside of its upper lip, what the rider sees of it riding in: in its own shadow. */
const LIP_UNDER = '#262b1f'
/** The heart's light on the gullet: hot at the heart, dying out toward the lips. */
const GLOW_HOT = new THREE.Color('#ffb347')
const GLOW_COLD = new THREE.Color('#3a1a06')

const M = GUARDIAN_MAW
const LIP_FRONT = T.mouthZ + M.depth
/** The mouth's edge at `x`: how far above (and below) its centre line. */
const mawHalfHeight = (x: number) => M.ry * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / M.rx, M.round)), 1 / M.round)

/** The opening's outline, counter-clockwise from the right corner. */
const MAW_OUTLINE: readonly [number, number][] = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [M.rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / M.round), M.cy + M.ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / M.round)]
})

/** A band round the opening: one block per outline edge, `thick` outward from `inset` out of the edge, `deep` proud of the face. */
const lipBand = (inset: number, thick: number, deep: number, shades?: readonly string[]) =>
  MAW_OUTLINE.map(([x0, y0], i) => {
    const [x1, y1] = MAW_OUTLINE[(i + 1) % MAW_OUTLINE.length]
    const len = Math.hypot(x1 - x0, y1 - y0)
    const nx = (y1 - y0) / len
    const ny = -(x1 - x0) / len
    const out = inset + thick / 2
    return block([len + thick * 0.4, thick, deep], [(x0 + x1) / 2 + nx * out, (y0 + y1) / 2 + ny * out, T.mouthZ + deep / 2], [0, 0, Math.atan2(y1 - y0, x1 - x0)], shades, LIP_UNDER)
  })

/** A fang off the lip at `x`, `length` long, its root `root` wide; `up` for the lower jaw's. */
const fang = (x: number, length: number, root: number, up: boolean, color: string) => {
  const edge = M.cy + (up ? -1 : 1) * (mawHalfHeight(x) + 6)
  const geo = new THREE.CylinderGeometry(up ? 2 : root, up ? root : 2, length, 5).translate(0, (up ? 1 : -1) * length / 2, 0)
  return flat(geo, color, [x, edge, LIP_FRONT - 22], [up ? 0.12 : -0.12, 0, 0])
}

/** A crack: a jagged dark line of `steps` from `at`, drawn on a face looking along +z. */
const crack = (at: V3, steps: number, heading: number, step = 12) => {
  const parts: THREE.BufferGeometry[] = []
  let [x, y] = at
  for (let k = 0; k < steps; k++) {
    const a = heading + [-0.45, 0.3, -0.15, 0.5][k % 4]
    const len = step * (1 + (k % 3) * 0.3)
    parts.push(flat(new THREE.BoxGeometry(len, 3.5, 1.5), SHADOW, [x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, at[2]], [0, 0, a]))
    x += Math.cos(a) * len
    y += Math.sin(a) * len
  }
  return parts
}

/** Where the mouth's funnel narrows into the gullet: the tunnel from here back to the heart. */
const FUNNEL_Z = T.mouthZ - 70
const TUNNEL_LEN = FUNNEL_Z - T.heartZ + 4
const TUNNEL_MID = (FUNNEL_Z + T.heartZ - 4) / 2
/** The gullet's walls' thickness round the tunnel. */
const TUNNEL_WALL = 30
const TUNNEL_MID_Y = (T.floorY + T.roofY) / 2

/**
 * The mouth's inside: a funnel of stone from the lips' opening at `mouthZ` down to the tunnel at `FUNNEL_Z`, one quad per
 * outline edge facing in, each a shade of the gullet's stone, so the rider looks down into its throat, not at a flat dark wall.
 */
function mawFunnel(): THREE.BufferGeometry[] {
  const sx = T.halfWidth / M.rx
  const sy = (T.roofY - T.floorY) / 2 / M.ry
  const inner = MAW_OUTLINE.map(([x, y]) => [x * sx, TUNNEL_MID_Y + (y - M.cy) * sy] as const)
  return MAW_OUTLINE.map(([x0, y0], i) => {
    const j = (i + 1) % MAW_OUTLINE.length
    const [x1, y1] = MAW_OUTLINE[j]
    const a = [x0, y0, T.mouthZ]
    const b = [x1, y1, T.mouthZ]
    const c = [inner[j][0], inner[j][1], FUNNEL_Z]
    const d = [inner[i][0], inner[i][1], FUNNEL_Z]
    // Facing in, toward the rails: the outline runs counter-clockwise seen from the car, so a→b→c winds the quad inward.
    return paintedPolygon([...a, ...b, ...c, ...a, ...c, ...d], GULLET[i % GULLET.length])
  })
}

/** The gullet's ribs, from the heart out to the funnel: cartilage arches standing a little in from its walls and roof. */
const RIB_EVERY = 26
const RIBS = Array.from({ length: Math.floor((FUNNEL_Z - T.heartZ - 18) / RIB_EVERY) + 1 }, (_, k) => T.heartZ + 18 + k * RIB_EVERY)

/** How hot the heart's light is at `z` along the gullet, 1 at the heart to 0 at the lips. */
const heat = (z: number) => Math.max(0, 1 - (z - T.heartZ) / (T.mouthZ - T.heartZ)) ** 1.6
const RIB_COLD = new THREE.Color('#20231a')
const RIB_WARM = new THREE.Color('#6a4420')
const ribColor = (z: number) => `#${_col.copy(RIB_COLD).lerp(RIB_WARM, heat(z)).getHexString()}`

/**
 * Its mouth and throat while its head lies across the rails (#1419, #2130): lips round the opening, a funnel down from them
 * into the gullet, a ribbed black tunnel back to the wall its heart is set in.
 */
export const GUARDIAN_THROAT_GEO = mergePainted([
  // Its mouth: carved lips, fangs, moss on the lips and cracks over its face.
  ...lipBand(0, M.lip, M.depth),
  ...lipBand(-M.bead, 11, M.depth + 12, LIP_BEAD),
  // Upper fangs hang between the lower ones; the long ones are its tusks, well clear of the car's way down the middle.
  ...SIDES.flatMap((side) => [
    fang(side * 48, 24, 9, false, TOOTH),
    fang(side * 82, 32, 11, false, TOOTH_STAINED),
    fang(side * 118, 58, 15, false, TOOTH),
    fang(side * 152, 22, 10, false, TOOTH_STAINED),
    fang(side * 64, 26, 10, true, TOOTH_STAINED),
    fang(side * 100, 34, 11, true, TOOTH),
    fang(side * 136, 50, 14, true, TOOTH),
    fang(side * 166, 16, 8, true, TOOTH_STAINED),
  ]),
  // Moss on its lips and in the corners of its mouth, creepers hanging off its upper lip.
  ...SIDES.flatMap((side) => [
    mossClump([side * 70, M.cy + M.ry + M.lip + 2, LIP_FRONT - 24], 34),
    mossClump([side * 160, M.cy + M.ry + 18, LIP_FRONT - 30], 30),
    mossClump([side * 118, M.cy - mawHalfHeight(118) + 2, LIP_FRONT - 34], 22),
    vine([side * 132, M.cy + M.ry + 22, LIP_FRONT + 4], 46, side * 0.06),
    vine([side * 178, M.cy + 10, LIP_FRONT - 4], 64, side * 0.1),
  ]),
  // Cracks across its lips, cheeks and brow.
  ...[-150, -36, 96].flatMap((x) => crack([x, M.cy + mawHalfHeight(x) + 2, LIP_FRONT + 0.8], 3, Math.PI / 2, 8)),
  ...[-104, 40, 150].flatMap((x) => crack([x, M.cy - mawHalfHeight(x) - 2, LIP_FRONT + 0.8], 3, -Math.PI / 2, 8)),
  ...crack([-120, 598, 242.8], 3, -1.3),
  ...crack([60, 598, 242.8], 3, -1.7),
  ...crack([150, 664, 190.8], 3, -1.4, 14),
  ...crack([-160, 520, 190.8], 2, -1.3),
  // Its gullet.
  ...mawFunnel(),
  flat(new THREE.BoxGeometry(2 * (T.halfWidth + TUNNEL_WALL), 10, TUNNEL_LEN), GULLET[0], [0, T.floorY - 5, TUNNEL_MID]),
  flat(new THREE.BoxGeometry(2 * (T.halfWidth + TUNNEL_WALL), 10, TUNNEL_LEN), GULLET[2], [0, T.roofY + 5, TUNNEL_MID]),
  ...SIDES.map((side) => block([TUNNEL_WALL, T.roofY - T.floorY, TUNNEL_LEN], [side * (T.halfWidth + TUNNEL_WALL / 2), TUNNEL_MID_Y, TUNNEL_MID], [0, 0, 0], GULLET)),
  block([2 * T.halfWidth, T.roofY - T.floorY, 10], [0, TUNNEL_MID_Y, T.heartZ - 9], [0, 0, 0], GULLET),
  ...RIBS.flatMap((z) => [
    ...SIDES.map((side) => flat(new THREE.BoxGeometry(4, T.roofY - T.floorY, 7), ribColor(z), [side * (T.halfWidth - 2), TUNNEL_MID_Y, z])),
    flat(new THREE.BoxGeometry(2 * T.halfWidth, 4, 7), ribColor(z), [0, T.roofY - 2, z]),
  ]),
])

/** A thin seam of the heart's light, lying on a gullet face, coloured by how near the heart it is. */
const seam = (at: V3, size: V3, rotation: V3 = [0, 0, 0]) =>
  flat(new THREE.BoxGeometry(...size), `#${_col.copy(GLOW_COLD).lerp(GLOW_HOT, heat(at[2])).getHexString()}`, at, rotation)

/** The heart's gold in the gullet (#2130): a halo on its back wall and cracks of it running out along its walls and roof. */
export const GUARDIAN_GLOW_GEO = mergePainted([
  flat(new THREE.RingGeometry(22, 27, 16), GLOW_HOT.getStyle(), [0, GUARDIAN_BODY.heart[1], T.heartZ - 3.5]),
  ...SIDES.flatMap((side) => [0, 1, 2].flatMap((k) => {
    // A jagged seam on the wall's inside, from the back wall toward the lips, at three heights.
    const y = T.floorY + 8 + k * 11
    const reach = [4, 3, 4][k]
    return Array.from({ length: reach }, (_, j) => seam(
      [side * (T.halfWidth - 0.4), y + (j % 2 ? 3 : -3), T.heartZ + 10 + j * 18],
      [0.6, 2.5, 19],
      [(j % 2 ? 0.3 : -0.3), 0, 0],
    ))
  })),
  ...[-12, 10].flatMap((x, k) => Array.from({ length: 4 - k }, (_, j) => seam([x + (j % 2 ? 4 : -4), T.roofY - 0.4, T.heartZ + 10 + j * 18], [2.5, 0.6, 19], [0, j % 2 ? 0.25 : -0.25, 0]))),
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

/**
 * Its mouth's and throat's stone: the same shader with its rim all but out, so the gullet's grazing walls stay dark round the
 * heart and the underside of its upper lip, seen from below riding in, stays in shadow instead of rimmed pale (#2130).
 */
export const GUARDIAN_THROAT_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.95, flatShading: true }),
  { color: '#ffb84a', intensity: 0.06, power: 2.6, fog: GUARDIAN_FOG },
)

export const GUARDIAN_GLYPH_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.4, emissive: GOLD, emissiveIntensity: 1.5 }),
  { color: GOLD_HOT, intensity: 0.9, power: 2, fog: GUARDIAN_FOG },
)

/** The heart's light in its gullet: unlit, as the shrine's glyphs (`SluiceShrine.tsx`), so it shares their program. */
export const GUARDIAN_GLOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })

/** For ShaderWarmup (`warmable.ts`). */
export const GUARDIAN_WARMUP: readonly Warmable[] = [GUARDIAN_STONE_MAT, GUARDIAN_THROAT_MAT, GUARDIAN_GLYPH_MAT, GUARDIAN_GLOW_MAT]
