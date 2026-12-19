import * as THREE from 'three'
import { layer, type DeathStyle } from '@/effects/deathStyles'
import { mergePainted, painted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { EnemyFleet } from './enemyFleet'
import { withRim } from './enemyRim'
import type { Warmable } from './warmable'
import { fin } from './enemyPaint'
import {
  KITE_COAT, KITE_GOGGLE, KITE_PANEL, KITE_SAIL, KITE_SKIN, KITE_SPAR, MANTA_BACK, MANTA_BELLY, MANTA_EDGE, MANTA_EYE,
  PUFF_BELLY, PUFF_BODY, PUFF_BOLT, PUFF_BROW, PUFF_EYE, PUFF_PUPIL, THUNDER_BELLY, THUNDER_BODY, THUNDER_TOP,
} from './enemyPalette'

// Sky Harbour's enemies (briefs in docs/art/ENEMIES.md): the kite raider (#1172), the storm puff (#1173) and the sky manta
// (#1344). +z faces the rider (the manta: its heading), +y is up.
// The sky world's `warmup` lists them (`SKY_ENEMY_WARMUP`), so ShaderWarmup compiles every material here.

/** Live enemies of one kind a fleet draws at once; any past it draw themselves. */
const FLEET_SIZE = 64

/** The sail's diamond: half its span, its top and its (longer) bottom from the cross spar, and its bow. */
const SAIL = { half: 4.2, top: 4.6, bottom: 6.8, bow: 0.55, sparY: 0.9 } as const

/**
 * A bowed diamond sail, thin as a toy kite's: an octahedron pulled into the kite's diamond, its harlequin panels red and
 * yellow (red the readability colour: three of its four front panels).
 */
function sail(): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(1, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    p.setXYZ(i, x * SAIL.half, (y > 0 ? y * SAIL.top : y * SAIL.bottom) + (Math.abs(x) > 0.5 ? SAIL.sparY : 0), z * SAIL.bow)
  }
  g.computeVertexNormals()
  return paintedAt(g, (x, y) => (x < 0 && y < SAIL.sparY ? KITE_PANEL : KITE_SAIL), pose([0, 0, 0]))
}

/** Ribbon bows down the kite's tail, red and yellow, trailing behind its bottom tip. */
const TAIL = [0, 1, 2, 3].map((k) =>
  painted(new THREE.ConeGeometry(0.75, 1.6, 4), k % 2 ? KITE_SAIL : KITE_PANEL, [0.3 * Math.sin(k), -SAIL.bottom - 1.4 - 1.7 * k, -0.6 - 0.5 * k], [0, 0, Math.PI / 2]),
)

/** The raider: a goggled sky pirate in a navy coat hanging from the kite's bar, legs dangling. */
const RAIDER = [
  painted(new THREE.BoxGeometry(5.2, 0.35, 0.35), KITE_SPAR, [0, -3.2, 1.3]),
  painted(new THREE.CapsuleGeometry(1.05, 2.0, 2, 6), KITE_COAT, [0, -6.0, 1.5]),
  painted(new THREE.SphereGeometry(1.0, 8, 6), KITE_SKIN, [0, -3.9, 1.7]),
  painted(new THREE.SphereGeometry(1.05, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), KITE_COAT, [0, -3.75, 1.65]),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.34, 6, 4), KITE_GOGGLE, [0.38 * s, -3.85, 2.6])),
  ...[1, -1].map((s) => painted(new THREE.CylinderGeometry(0.28, 0.28, 2.6, 5), KITE_COAT, [1.3 * s, -4.4, 1.45], [0, 0, 0.55 * s])),
  ...[1, -1].map((s) => painted(new THREE.CylinderGeometry(0.32, 0.26, 2.4, 5), KITE_COAT, [0.5 * s, -8.3, 1.5], [0.25, 0, 0.12 * s])),
]

export const KITE_GEO = sunShaded(mergePainted([
  sail(),
  painted(new THREE.BoxGeometry(0.3, SAIL.top + SAIL.bottom, 0.3), KITE_SPAR, [0, (SAIL.top - SAIL.bottom) / 2, SAIL.bow * 0.6]),
  painted(new THREE.BoxGeometry(2 * SAIL.half, 0.3, 0.3), KITE_SPAR, [0, SAIL.sparY, SAIL.bow * 0.3]),
  ...TAIL,
  ...RAIDER,
]))

/** Painted cloth and wood under a warm rim, so its edge picks it out of the peach clouds and the dawn sky. */
export const KITE_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.7,
  metalness: 0,
  flatShading: true,
  side: THREE.DoubleSide,
}), { color: '#fff1d8', intensity: 0.5, power: 2.5 })

/** Every live kite raider in one draw call. */
export const KITE_FLEET = new EnemyFleet(KITE_GEO, KITE_MAT, FLEET_SIZE)

/** The storm puff's cloud: five merged billows, the big middle one carrying the face; flat, darker underneath. */
const BILLOWS: [r: number, x: number, y: number, z: number][] = [
  [2.6, 0, 0.4, 0],
  [2.0, -2.6, -0.2, -0.2],
  [2.1, 2.5, -0.1, -0.1],
  [1.6, -1.2, 2.0, -0.4],
  [1.4, 1.4, 2.1, -0.5],
]
/** Below this the cloud is its darker belly. */
const BELLY_Y = -0.9

/** The scowl on the middle billow's front: two white eyes with the pupils turned in, angry brows down to the middle, a frown. */
const FACE = [
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.55, 7, 5), PUFF_EYE, [0.85 * s, 0.7, 2.3])),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.26, 6, 4), PUFF_PUPIL, [0.72 * s, 0.62, 2.78])),
  ...[1, -1].map((s) => painted(new THREE.BoxGeometry(1.3, 0.32, 0.4), PUFF_BROW, [0.85 * s, 1.42, 2.3], [0, 0, 0.42 * s])),
  painted(new THREE.TorusGeometry(0.6, 0.14, 4, 8, Math.PI), PUFF_BROW, [0, -0.55, 2.38]),
]

export const PUFF_GEO = sunShaded(mergePainted([
  ...BILLOWS.map(([r, x, y, z]) => paintedAt(
    new THREE.IcosahedronGeometry(r, 1),
    (_x, py) => (py * 0.8 + y < BELLY_Y ? PUFF_BELLY : PUFF_BODY),
    pose([x, y, z], [0, 0, 0], [1, 0.8, 1]),
  )),
  ...FACE,
]))

/** Damp grey vapour under a cool lavender rim, so its edge lifts it off the blue sky and its body stays dark on the white cloud sea. */
export const PUFF_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0,
  flatShading: true,
}), { color: '#e4e0ff', intensity: 0.6, power: 2.2 })

/** The bolt's zigzag, from its top (y 0, under the cloud) down to its tip. */
const BOLT_OUTLINE: [number, number][] = [[-0.1, 0], [0.9, 0], [0.2, -1.9], [0.8, -1.9], [-0.8, -5], [-0.2, -2.6], [-0.8, -2.6]]

function bolt(): THREE.BufferGeometry {
  const shape = new THREE.Shape(BOLT_OUTLINE.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false })
  g.translate(0, 0, -0.2)
  g.deleteAttribute('uv')
  return g
}

/** The lightning bolt hanging under the puff, its tell (`stormPuffMotion.hot.ts` `FLASH`): unlit yellow, for the bloom. */
export const PUFF_BOLT_GEO = bolt()
export const PUFF_BOLT_MAT = new THREE.MeshBasicMaterial({ color: PUFF_BOLT, side: THREE.DoubleSide })

/**
 * The thunderhead (#1401, three storm puffs merged; brief in docs/art/ENEMIES.md): a tall cauliflower tower of billows,
 * [radius, x, y, z], wide at the base and climbing to a crown, about three puffs wide at its scale (`STORM.scale`).
 */
const TOWER: [number, number, number, number][] = [
  [2.6, -4, -3, 0], [2.8, 0, -3.2, 0.6], [2.6, 4, -3, 0], [2.4, -2, -3, -2], [2.4, 2.2, -3, -2],
  [3, -2.4, 0.4, 0], [3.3, 0, 0.6, 0.6], [3, 2.6, 0.4, 0], [2.6, 0, 0.6, -2.2],
  [2.7, -1.4, 3.8, 0], [2.8, 1.6, 4, 0.2], [2.4, 0, 4.2, -1.8],
  [2.6, 0, 6.8, 0], [1.9, -1.8, 6.4, 0.4], [1.9, 1.9, 6.5, -0.2],
]
/** Below this it is its belly; above this its top, lit by the sun the puffs never climb into. */
const TOWER_BELLY_Y = -3.4
const TOWER_TOP_Y = 5.2

/** Its scowl, bigger and angrier than a puff's, on the middle billow's front. */
const TOWER_FACE = [
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.7, 8, 6), PUFF_EYE, [1.15 * s, 1.1, 3.55])),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.32, 6, 4), PUFF_PUPIL, [0.95 * s, 1, 4.2])),
  ...[1, -1].map((s) => painted(new THREE.BoxGeometry(1.8, 0.42, 0.5), PUFF_BROW, [1.15 * s, 2.05, 3.55], [0, 0, 0.5 * s])),
  painted(new THREE.TorusGeometry(0.85, 0.18, 4, 10, Math.PI), PUFF_BROW, [0, -0.35, 3.75]),
]

export const THUNDER_GEO = sunShaded(mergePainted([
  ...TOWER.map(([r, x, y, z]) => paintedAt(
    new THREE.IcosahedronGeometry(r, 1),
    (_x, py) => (py + y < TOWER_BELLY_Y ? THUNDER_BELLY : py + y > TOWER_TOP_Y ? THUNDER_TOP : THUNDER_BODY),
    pose([x, y, z]),
  )),
  ...TOWER_FACE,
]))

/** Where the lightning flickers inside it: bolts half out of its flanks and belly, [x, y, z, roll]. */
export const THUNDER_INNER_BOLTS: readonly [number, number, number, number][] = [[-3.4, -1, 1.6, -0.5], [3.2, 0.2, 1.4, 0.6], [0.6, -4.2, 1.8, 0.1]]

/**
 * A thunderhead's bolt at the car (`puffMerge.ts` `BOLT`): a jagged crossed ribbon one unit long down +z, its kinks in
 * world units across it, so it is stretched to its length (scale.z) and keeps its width.
 */
function longBolt(): THREE.BufferGeometry {
  const kinks: [number, number][] = [[0, 0], [14, -6], [-10, 4], [12, 10], [-14, -4], [8, -10], [-6, 8], [10, 2], [0, 0]]
  const w = 2.2
  const pos: number[] = []
  const index: number[] = []
  kinks.forEach(([x, y], i) => {
    const z = i / (kinks.length - 1)
    pos.push(x - w, y, z, x + w, y, z, x, y - w, z, x, y + w, z)
    if (i === 0) return
    const a = (i - 1) * 4
    const b = i * 4
    index.push(a, a + 1, b + 1, a, b + 1, b, a + 2, a + 3, b + 3, a + 2, b + 3, b + 2)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  return g
}
export const THUNDER_BOLT_GEO = longBolt()

/** Every live storm puff's cloud in one draw call, and every bolt in another. */
export const PUFF_FLEET = new EnemyFleet(PUFF_GEO, PUFF_MAT, FLEET_SIZE)
export const PUFF_BOLT_FLEET = new EnemyFleet(PUFF_BOLT_GEO, PUFF_BOLT_MAT, FLEET_SIZE)

/** A thunderhead shot down (#1401, `StormPuff.tsx`): it rains out, a curtain of rain falling from dark wisps, its last sparks crackling. */
export const THUNDERHEAD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'drop', count: 44, colors: ['#dfe8ff', '#a9b8e8', '#7f8cc4'], glow: 1.3, speed: [5, 30], drag: 0.4, gravity: 160, size: 3.2, hold: 0.7 }),
    layer({ shape: 'mote', count: 14, colors: ['#3a3466', '#4c4680', '#6a63a0'], glow: 1, speed: [10, 45], up: 6, drag: 2, gravity: -3, size: 9, hold: 0.5 }),
    layer({ shape: 'spark', count: 12, colors: ['#ffd23a', '#fff4b0'], glow: 3, speed: [70, 150], drag: 3.5, size: 1.8 }),
  ],
  lifetime: 2.4, scale: 2.2, lift: 0, flash: 8, flashColor: '#ffe27a', sound: 'zap', name: 'thunderhead',
}

/** Every thunderhead's tower in one draw call (its lightning rides the puffs' bolt fleet). */
export const THUNDER_FLEET = new EnemyFleet(THUNDER_GEO, PUFF_MAT, 8)

/**
 * The sky manta (#1344): a wide flat diamond, its body a flattened lozenge with curled cephalic fins at the front, two
 * dark eyes and a whip tail, and two wings, each in two hinged parts (inner, tip) so the beat ripples out along them, the
 * tip's last third an unlit gold glow. Each wing reaches +x from its root; it is symmetric fore and aft, so the left
 * wing is the same wing turned half round (never mirrored, which would turn its lit faces inside out in the fleet).
 */
export const MANTA = {
  /** Where each wing hinges on the body, and where its tip hinges on the inner wing (from the root). */
  root: 1.2,
  mid: 2.6,
  /** The tip's lit part and its glowing end, from the tip's hinge; the wing's chord at its root (half). */
  tip: 2.2,
  glow: 1.1,
  chord: 1.9,
} as const

/** Half the wing's chord at `x` out from its root: a straight taper to the point. */
const chordAt = (x: number) => MANTA.chord * (1 - x / (MANTA.mid + MANTA.tip + MANTA.glow))

/** A flat plate in the x-z plane from its outline ([x, z] round it), `thickness` deep: teal back, gold belly. */
function plate(outline: [number, number][], thickness: number, back: string = MANTA_BACK): THREE.BufferGeometry {
  const g = fin(outline.map(([x, z]) => [x, -z]), thickness).rotateX(-Math.PI / 2)
  return paintedAt(g, (_x, y) => (y >= 0 ? back : MANTA_BELLY), pose([0, 0, 0]))
}

/** A quad of the wing from `x0` to `x1` out from its hinge, which is `from` out from the wing's root. */
function wingPart(from: number, x0: number, x1: number, thickness: number): THREE.BufferGeometry {
  const a = chordAt(from + x0)
  const b = chordAt(from + x1)
  return plate([[x0, -a], [x1, -b], [x1, b], [x0, a]], thickness)
}

/** The body: a flattened lozenge, the cephalic fins curling forward and in off its head, eyes and the whip tail. */
export const MANTA_BODY_GEO = sunShaded(mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 12, 8), (_x, y) => (y >= 0 ? MANTA_BACK : MANTA_BELLY), pose([0, 0, 0.1], [0, 0, 0], [1.45, 0.5, 2.3])),
  ...[1, -1].map((s) => painted(new THREE.TorusGeometry(0.42, 0.16, 4, 8, Math.PI * 1.2), MANTA_BACK, [0.75 * s, -0.05, 2.15], [Math.PI / 2, 0, s > 0 ? 0.2 : Math.PI - 0.2])),
  ...[1, -1].map((s) => painted(new THREE.SphereGeometry(0.2, 6, 4), MANTA_EYE, [0.95 * s, 0.22, 1.55])),
  painted(new THREE.ConeGeometry(0.16, 6.5, 4), MANTA_BACK, [0, 0, -5.2], [-Math.PI / 2, 0, 0]),
]))
/** The inner wing, from its root to the tip's hinge, and the tip to its glowing end. */
export const MANTA_WING_GEO = sunShaded(wingPart(0, -0.4, MANTA.mid + 0.1, 0.34))
export const MANTA_TIP_GEO = sunShaded(wingPart(MANTA.mid, 0, MANTA.tip + 0.05, 0.24))
/** The tip's end, glowing gold for the bloom: what reads first from above against the cloud sea and the world below. */
export const MANTA_GLOW_GEO = (() => {
  const from = MANTA.mid + MANTA.tip
  const a = chordAt(from)
  return fin([[0, -a], [MANTA.glow, 0], [0, a]], 0.2).rotateX(-Math.PI / 2).translate(MANTA.tip, 0, 0)
})()

/** Painted skin under a warm gold rim, so its edge lifts it off the cloud sea's shade and the hazed ground below. */
export const MANTA_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.55,
  metalness: 0,
  flatShading: true,
  side: THREE.DoubleSide,
}), { color: '#ffe2a0', intensity: 0.55, power: 2.5 })
export const MANTA_GLOW_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(MANTA_EDGE).multiplyScalar(1.6), side: THREE.DoubleSide })

/** Every live manta's body, inner wings, tips and glowing ends: four draw calls for the lot (two wings each). */
const MANTA_FLEET_SIZE = 16
export const MANTA_FLEET = new EnemyFleet(MANTA_BODY_GEO, MANTA_MAT, MANTA_FLEET_SIZE)
export const MANTA_WING_FLEET = new EnemyFleet(MANTA_WING_GEO, MANTA_MAT, 2 * MANTA_FLEET_SIZE)
export const MANTA_TIP_FLEET = new EnemyFleet(MANTA_TIP_GEO, MANTA_MAT, 2 * MANTA_FLEET_SIZE)
export const MANTA_GLOW_FLEET = new EnemyFleet(MANTA_GLOW_GEO, MANTA_GLOW_MAT, 2 * MANTA_FLEET_SIZE)

export const SKY_ENEMY_WARMUP: readonly Warmable[] = [
  KITE_MAT, KITE_FLEET, PUFF_MAT, PUFF_FLEET, PUFF_BOLT_MAT, PUFF_BOLT_FLEET, THUNDER_FLEET,
  MANTA_MAT, MANTA_GLOW_MAT, MANTA_FLEET, MANTA_WING_FLEET, MANTA_TIP_FLEET, MANTA_GLOW_FLEET,
]
