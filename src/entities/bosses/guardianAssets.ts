import * as THREE from 'three'
import { mergePainted, painted, paintedPolygon, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { GUARDIAN_BODY } from './bossBodies'
import { GUARDIAN_MAW, GUARDIAN_THROAT } from './guardianThroat'

// ── The Temple Guardian (Jungle Ruins, #1180) ──
// A toy-scale carved stone colossus, head and shoulders: blocky mossy grey-green stone, moss on whatever faces up, vines
// hanging off its crown and shoulders, and the top tier of the temple it tears out of round its chest. Its glyphs (eyes,
// two on the chest, its heart) glow gold while open and are stone plates while shut.

// Dark and spread wide (#2076): the jungle's sun and cream sky light lift every face a long way, so the old mid greys lit to
// a pale khaki barely darker than the horizon, and one shade to the next too close to tell its blocks apart.
const STONE = ['#4e5a46', '#414b3a', '#58624c', '#38412f'] as const
/** Set back behind his head, shoulders and arms, a stop or two darker, so they stand off it in the dusk that lifts them all (#3144). */
const DEEP = ['#29301f', '#20271a', '#2e3525'] as const
const MOSS = ['#3f5a1f', '#34501a', '#2a4316'] as const
const TEMPLE_STONE = ['#6a6450', '#5a5544', '#76705a'] as const
const VINE = '#2f4a1e'
const SHADOW = '#1e2018'
/** All but black, which even his dusk's gain (`STONE_DUSK`) leaves dark: sockets, joints and undersides. */
const HOLLOW = '#0b0c08'
const TOOTH = '#b8b394'
const GOLD = '#ffc83a'
const GOLD_HOT = '#fff0a8'

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _col = new THREE.Color()

/**
 * Stone placed by `matrix`, painted per quad (two triangles in turn, as a box or cylinder lays them out): moss where it faces
 * up, all but black where it faces down, else one of `shades` hashed by position, so a block cut into courses reads as laid masonry.
 */
function stone(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, shades: readonly string[] = STONE, shadow?: string): THREE.BufferGeometry {
  const g = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(matrix)
  if (g !== geo) geo.dispose()
  g.computeVertexNormals()
  const { position, normal } = g.attributes
  let corner = 0
  return painted(g, () => {
    // The ends of the diagonal its two triangles share: their middle is the quad's
    const quad = corner - (corner % 6)
    _a.fromBufferAttribute(position, quad + 1).add(_b.fromBufferAttribute(position, quad + 2)).divideScalar(2)
    const up = normal.getY(corner)
    corner += 3
    if (shadow && Math.abs(up) > 0.55) return shadow
    if (up < -0.55) return HOLLOW
    const tones = up > 0.55 ? MOSS : shades
    return tones[Math.abs(Math.floor(_a.x * 0.031 + _a.y * 0.017 + _a.z * 0.023)) % tones.length]
  })
}

type V3 = [number, number, number]

/** Its stone's courses: a block is cut into cells about this big, each its own shade (#2076). */
const COURSE = 75

const courses = (length: number) => Math.max(1, Math.round(length / COURSE))

/** A block cut into courses; `shadow`, if given, paints whatever faces up or down. */
const block = (size: V3, at: V3, rotation: V3 = [0, 0, 0], shades?: readonly string[], shadow?: string) =>
  stone(new THREE.BoxGeometry(size[0], size[1], size[2], courses(size[0]), courses(size[1]), courses(size[2])), pose(at, rotation), shades, shadow)

/** A vine hanging `length` from `at`, swaying out at its foot. */
const vine = (at: V3, length: number, lean: number) =>
  painted(new THREE.CylinderGeometry(6, 9, length, 5).translate(0, -length / 2, 0), VINE, at, [lean, 0, lean * 0.5])

const mossClump = (at: V3, r: number) => painted(new THREE.IcosahedronGeometry(), MOSS[2], at, [0, at[0], 0], [r, r * 0.35, r])

const S = GUARDIAN_BODY.shoulder
const SIDES = [1, -1] as const

/** Everything but its jaw, arms and glyphs: the temple tier round its chest, torso, shoulders, head and crown. */
export const GUARDIAN_BODY_GEO = mergePainted([
  // The temple's top tier it tears out of, worn round its chest, broken at the corners.
  block([1000, 90, 560], [0, 45, 0], [0, 0, 0], TEMPLE_STONE),
  block([840, 70, 470], [0, 125, -10], [0, 0, 0], TEMPLE_STONE),
  ...SIDES.map((side) => block([140, 90, 120], [side * 450, 120, 230], [0.2, side * 0.4, side * 0.3], TEMPLE_STONE)),
  // Torso and its carved chest plate.
  block([620, 300, 330], [0, 260, 0], [0, 0, 0], DEEP),
  block([560, 230, 40], [0, 225, 165], [0, 0, 0], DEEP),
  block([600, 40, 60], [0, 370, 150]),
  // Shoulders, each a stacked block with a slab on top.
  ...SIDES.flatMap((side) => [
    block([230, 210, 300], [side * S[0], S[1], 0], [0, 0, side * -0.12]),
    block([270, 40, 330], [side * S[0], S[1] + 120, 0], [0, 0, side * -0.12]),
    mossClump([side * S[0], S[1] + 145, 40], 90),
  ]),
  // Neck (behind its throat, #1419), then the head: brows slanting in over the eye sockets (`face`), a heavy nose (over the
  // throat's roof), ear spools.
  block([220, 100, 110], [0, 420, -25], [0, 0, 0], [HOLLOW]),
  block([340, 220, 300], [0, 560, 40]),
  block([84, 110, 60], [0, 510, 214], [0, 0, 0], DEEP),
  ...SIDES.flatMap((side) => [
    block([196, 48, 70], [side * 96, 586, 220], [0, 0, side * 0.2], DEEP),
    stone(new THREE.CylinderGeometry(75, 75, 34, 10).rotateX(Math.PI / 2), pose([side * 195, 520, 60])),
    painted(new THREE.CylinderGeometry(32, 32, 36, 8).rotateX(Math.PI / 2), HOLLOW, [side * 195, 520, 62]),
    block([60, 160, 220], [side * 175, 520, 20]),
  ]),
  // Its crown: two stepped tiers like the temple's, carved slabs fanned on top.
  block([400, 56, 330], [0, 698, 40]),
  block([310, 50, 260], [0, 750, 30], [0, 0, 0], DEEP),
  ...[-2, -1, 0, 1, 2].map((k) => block([64, 130, 34], [k * 62, 820 - Math.abs(k) * 18, 60], [0, 0, -k * 0.22])),
  mossClump([90, 776, 60], 70),
  // Vines off the crown, the brow and the shoulders.
  ...[-150, -70, 40, 130].map((x, k) => vine([x, 690, 190], 120 + (k % 2) * 90, 0.08)),
  ...SIDES.flatMap((side) => [vine([side * 160, 720, 160], 260, side * 0.05), vine([side * (S[0] + 60), S[1] + 110, 140], 220, 0.1)]),
])

/** Lit without the dusk's gain, so well over his stone's own shades; duller than an open glyph. */
const SHARD = new THREE.Color(TEMPLE_STONE[2]).multiplyScalar(2.5)

/** A piece of a broken eye, a slice of a disc `r` wide set `x`, `y` off the eye's middle; under its glyph's face, which hides it until it breaks. */
const shard = (side: number, r: number, x: number, y: number, start: number, arc: number) => painted(
  new THREE.CylinderGeometry(r, r, 6, 6, 1, false, start, arc).rotateX(Math.PI / 2), SHARD,
  [side * GUARDIAN_BODY.eye[0] + x, GUARDIAN_BODY.eye[1] + y, 192.5],
)

/**
 * His sockets and what is left of each eye in them, in `GUARDIAN_THROAT_MAT`: the same whatever the dusk does to his stone, so a
 * face is left with his eyes broken (#3177). Drawn with his mouth as he stands and with his throat head down.
 */
const face = () => SIDES.flatMap((side) => [
  painted(new THREE.BoxGeometry(140, 108, 16), HOLLOW, [side * GUARDIAN_BODY.eye[0], GUARDIAN_BODY.eye[1] - 6, 185]),
  shard(side, 27, 0, 3, 0.4, 2.7),
  shard(side, 24, -4, -5, 3.6, 1.7),
])

/** While he stands: his sockets, and the dark behind his jaw, its outline against his chest. */
export const GUARDIAN_MOUTH_GEO = mergePainted([...face(), painted(new THREE.BoxGeometry(330, 64, 16), HOLLOW, [0, 420, 164])])

// ── Swallowed (#1419, #2130): its head down across the rails, the car riding into its mouth ──

/** Near black, so the mouth reads as a hole and the fangs stand out of it. */
const GULLET = ['#15170f', '#23271a', '#11130c'] as const

const LIP_FRONT = GUARDIAN_THROAT.mouthZ + GUARDIAN_MAW.depth
const LIP_TOP = GUARDIAN_MAW.cy + GUARDIAN_MAW.ry + GUARDIAN_MAW.lip
/** Where the mouth's funnel narrows into the gullet, a tunnel from here back to the heart: ahead of the head's and torso's blocks, which would show through it. */
const FUNNEL_Z = GUARDIAN_THROAT.mouthZ - 6
const GULLET_Y = (GUARDIAN_THROAT.floorY + GUARDIAN_THROAT.roofY) / 2

/** How far above (and below) its centre line the mouth's edge is at `x`. */
const mawHalfHeight = (x: number) => GUARDIAN_MAW.ry * (1 - (x / GUARDIAN_MAW.rx) ** GUARDIAN_MAW.round) ** (1 / GUARDIAN_MAW.round)

/** A superellipse outline `rx` by `ry` about height `cy`, counter-clockwise from the right. */
const outline = (rx: number, ry: number, cy: number) => Array.from({ length: 28 }, (_, i) => {
  const c = Math.cos(i * Math.PI / 14)
  const s = Math.sin(i * Math.PI / 14)
  const r = (c ** GUARDIAN_MAW.round + s ** GUARDIAN_MAW.round) ** (-1 / GUARDIAN_MAW.round)
  return [rx * r * c, cy + ry * r * s]
})
const MAW_OUTLINE = outline(GUARDIAN_MAW.rx, GUARDIAN_MAW.ry, GUARDIAN_MAW.cy)
const GULLET_OUTLINE = outline(GUARDIAN_THROAT.halfWidth + 2, GUARDIAN_THROAT.roofY - GULLET_Y, GULLET_Y)

/** A block per edge of the mouth, `thick` outward from `inset`; shadowed inside, so the fangs stand out of it. */
const lipBand = (inset: number, thick: number, deep: number, shades?: readonly string[]) => MAW_OUTLINE.map(([x0, y0], i) => {
  const [x1, y1] = MAW_OUTLINE[(i + 1) % 28]
  const a = Math.atan2(y1 - y0, x1 - x0)
  const out = inset + thick / 2
  return block(
    [Math.hypot(x1 - x0, y1 - y0) + thick * 0.4, thick, deep],
    [(x0 + x1) / 2 + Math.sin(a) * out, (y0 + y1) / 2 - Math.cos(a) * out, GUARDIAN_THROAT.mouthZ + deep / 2],
    [0, 0, a], shades, GULLET[1],
  )
})

/** The gullet's stone lofted from outline `from` at `z0` back to `to` at `z1`, facing in; its floor a paler tongue, or the view flickers black to bright and back as the head pulls away. */
const loft = (from: number[][], z0: number, to: number[][], z1: number) => from.map((a, i) => {
  const j = (i + 1) % 28
  return paintedPolygon([...a, z0, ...from[j], z0, ...to[j], z1, ...a, z0, ...to[j], z1, ...to[i], z1], (i > 18 && i < 23 ? STONE : GULLET)[i % 3])
})

/** x along the lip and length, off the upper lip and the lower in turn: they interlock, not meet point to point. */
const FANGS = [[48, 24], [64, 26], [82, 32], [100, 34], [118, 58], [136, 50], [152, 22], [166, 16]] as const

/** The heart's light on the gullet at `z`, dying out toward the lips; over-bright (`gain`), so it glows in the lit stone's draw. */
const heartLit = (z: number, gain: number) =>
  new THREE.Color('#20231a').lerp(_col.set('#ffb347').multiplyScalar(gain), (1 - (z - GUARDIAN_THROAT.heartZ) / (GUARDIAN_THROAT.mouthZ - GUARDIAN_THROAT.heartZ)) ** 1.6)

/** Shown only while its head is down. */
export const GUARDIAN_THROAT_GEO = mergePainted([
  ...face(),
  ...lipBand(0, GUARDIAN_MAW.lip, GUARDIAN_MAW.depth),
  ...lipBand(-GUARDIAN_MAW.bead, 11, GUARDIAN_MAW.depth + 12, TEMPLE_STONE),
  ...SIDES.flatMap((side) => [
    ...FANGS.map(([x, length], k) => painted(
      new THREE.CylinderGeometry(5 + length / 5, 2, length, 5).translate(0, -length / 2, 0), TOOTH,
      [side * x, GUARDIAN_MAW.cy + (k % 2 ? -1 : 1) * (mawHalfHeight(x) + 6), LIP_FRONT - 22], [k % 2 ? Math.PI : 0, 0, 0],
    )),
    mossClump([side * 70, LIP_TOP, LIP_FRONT - 24], 34),
    mossClump([side * 160, LIP_TOP - 12, LIP_FRONT - 30], 30),
    vine([side * 132, LIP_TOP - 8, LIP_FRONT + 4], 46, side * 0.06),
  ]),
  // Jagged cracks across its lips' faces, up the upper one and down the lower in turn.
  ...[-150, -104, -36, 40, 96, 150].flatMap((x, k) => [0, 1, 2].map((j) => painted(
    new THREE.BoxGeometry(3.5, 13, 1.5), SHADOW,
    [x + (j % 2 ? 2 : -2), GUARDIAN_MAW.cy + (k % 2 ? -1 : 1) * (mawHalfHeight(x) + 7 + j * 10), LIP_FRONT + 0.8], [0, 0, j % 2 ? 0.4 : -0.4],
  ))),
  ...loft(MAW_OUTLINE, LIP_FRONT - 26, GULLET_OUTLINE, FUNNEL_Z),
  ...loft(GULLET_OUTLINE, FUNNEL_Z, GULLET_OUTLINE, GUARDIAN_THROAT.heartZ - 4),
  ...loft(GULLET_OUTLINE, GUARDIAN_THROAT.heartZ - 4, outline(0, 0, GULLET_Y), GUARDIAN_THROAT.heartZ - 4),
  // Its ribs, and the heart's gold running along them in jagged veins.
  ...[0, 1, 2, 3, 4, 5].flatMap((j) => {
    const z = GUARDIAN_THROAT.heartZ + 12 + j * 20
    return [
      painted(new THREE.BoxGeometry(2 * GUARDIAN_THROAT.halfWidth, 4, 7), heartLit(z, 0.3), [0, GUARDIAN_THROAT.roofY - 2, z]),
      ...SIDES.flatMap((side) => [
        painted(new THREE.BoxGeometry(4, GUARDIAN_THROAT.roofY - GUARDIAN_THROAT.floorY, 7), heartLit(z, 0.3), [side * (GUARDIAN_THROAT.halfWidth - 2), GULLET_Y, z]),
        ...[-11, 0, 11].map((y) => painted(
          new THREE.BoxGeometry(1, 1.5, 21), heartLit(z, 3), [side * (GUARDIAN_THROAT.halfWidth - 4), GULLET_Y + y + (j % 2 ? 3 : -3), z + 10], [j % 2 ? 0.3 : -0.3, 0, 0],
        )),
      ]),
    ]
  }),
])

/** About its hinge at the back of the mouth (`GUARDIAN_JAW_AT`); +x rotation grinds it open. */
export const GUARDIAN_JAW_GEO = mergePainted([
  block([290, 90, 230], [0, -45, 115]),
  painted(new THREE.BoxGeometry(240, 16, 170), SHADOW, [0, 2, 125]),
  ...[-2, -1, 0, 1, 2].map((k) => painted(new THREE.BoxGeometry(30, 26, 22), TOOTH, [k * 48, 8, 214])),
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
  painted(new THREE.CylinderGeometry(40, 44, 18, 12).rotateX(Math.PI / 2), GOLD_HOT, [0, 0, 12]),
  painted(new THREE.TorusGeometry(56, 9, 4, 14), GOLD, [0, 0, 10]),
  ...[0, 1, 2, 3].map((k) => painted(new THREE.BoxGeometry(18, 34, 14).translate(0, 76, 8), GOLD, [0, 0, 0], [0, 0, (k + 0.5) * Math.PI / 2])),
])

/** A shut glyph: a stone plate over it. */
export const GUARDIAN_GLYPH_SHUT_GEO = mergePainted([block([136, 136, 26], [0, 0, 10])])

/** An eye not yet open (#3144): a heavy lid, slanted in to his nose, over a slit of gold. */
export const GUARDIAN_LID_GEO = SIDES.map((side) => mergePainted([
  painted(new THREE.BoxGeometry(170, 52, 16), GOLD, [0, -28, 20], [0, 0, side * 0.2]),
  block([200, 64, 40], [0, 26, 14], [0, 0, side * 0.2], DEEP),
]))

/** A hurled block, mossed on top. */
export const GUARDIAN_RUBBLE_GEO = mergePainted([stone(new THREE.DodecahedronGeometry(58, 0), pose([0, 0, 0], [0.3, 0.5, 0], [1, 0.8, 1.1]))])

/**
 * Its fog: a tenth of the scene's (#2076), as the Yeti's (#2005), so the jungle's cream haze doesn't lift its dark stone back
 * towards the sky 1.4 km+ ahead. Most of its old pallor was its own pale stone in the jungle's light (`STONE`), not the fog.
 */
const GUARDIAN_FOG = 0.1

export const GUARDIAN_STONE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, emissive: '#e6dcc0', emissiveIntensity: 0 }),
  { color: '#ffe2a0', intensity: 0.45, power: 2.6, fog: GUARDIAN_FOG },
)

/** The same shader with its rim all but out, so the gullet's grazing walls and the upper lip's underside stay dark. */
export const GUARDIAN_THROAT_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
  { color: '#ffe2a0', intensity: 0.06, power: 2.6, fog: GUARDIAN_FOG },
)

/** His open glyphs' emissive by day and in the jungle's dusk (#2621). */
export const GUARDIAN_GLOW = { day: 1.5, dusk: 2.6 } as const

export const GUARDIAN_GLYPH_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: GOLD, emissiveIntensity: GUARDIAN_GLOW.day }),
  { color: GOLD_HOT, intensity: 0.9, power: 2, fog: GUARDIAN_FOG },
)

/** A false glyph by night (`GUARDIAN_NIGHT`). */
export const GUARDIAN_FALSE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, color: '#3a4a58', roughness: 0.4, emissive: '#4f8fc0' }),
  { color: '#4f8fc0', intensity: 0.3, power: 2, fog: GUARDIAN_FOG },
)

/** For ShaderWarmup (`warmable.ts`). */
export const GUARDIAN_WARMUP: readonly Warmable[] = [GUARDIAN_STONE_MAT, GUARDIAN_THROAT_MAT, GUARDIAN_GLYPH_MAT, GUARDIAN_FALSE_MAT]
