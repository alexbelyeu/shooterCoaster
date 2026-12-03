import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { islandGeometry } from '@/levels/environments/biomes/sky/skyGeometry'

// The Storm Roc (Sky Harbour's finale, #1174; brief in docs/art/ENEMIES.md). Only StormRoc.tsx imports this, so it rides
// in the sky's world chunk; the dormant boss is mounted with the level, so ShaderWarmup's scene pass compiles it.
// +z is the beak, +y up. A toy thunderbird: deep indigo feathers, white-gold leading edges, a hooked gold beak, and
// everything that glows (eyes, gems, its arcs and its ball lightning) in one cyan-white.

const INDIGO = '#2a2a5a'
const INDIGO_DARK = '#1c1c40'
const INDIGO_LIGHT = '#3d3d7c'
const EDGE = '#f6e7b0'
const GOLD = '#e8b23a'
const GOLD_DARK = '#b07c1e'
const GLOW = '#dff8ff'

/** A feather: a flat box `long` along x from its root, its outer `tip` share painted white-gold. */
const feather = (long: number, wide: number, at: [number, number, number], yaw: number, tip = 0.22, thick = 5) =>
  paintedAt(new THREE.BoxGeometry(long, thick, wide).translate(long / 2, 0, 0), (x) => (x > long * (1 - tip) ? EDGE : INDIGO_DARK), pose(at, [0, yaw, 0]))

/** The primaries: how many, from where, the longest's length and their fan, radians swept back. */
const PRIMARIES = 6
const WRIST_X = 330
const PRIMARY_LONG = 150
const PRIMARY_FAN = [0.1, 1] as const

/** Body, head, beak, crest, tail and talons. Faces the rider along +z. */
export const ROC_BODY_GEO = sunShaded(mergePainted([
  // Torso: a deep keel of a chest, the belly feathers lighter.
  painted(new THREE.SphereGeometry(1, 12, 8).scale(72, 64, 120), INDIGO),
  painted(new THREE.SphereGeometry(1, 10, 6).scale(56, 52, 44), INDIGO_LIGHT, [0, -14, 64]),
  // Neck and head, the head raised and forward.
  painted(new THREE.SphereGeometry(1, 10, 6).scale(36, 40, 44), INDIGO, [0, 34, 104]),
  painted(new THREE.SphereGeometry(1, 10, 7).scale(38, 34, 44), INDIGO, [0, 58, 138]),
  // A crest of three feathers swept back off its crown, gold-tipped.
  ...[-1, 0, 1].map((s) =>
    paintedAt(new THREE.BoxGeometry(8, 56, 10).translate(0, 28, 0), (x, y) => (y > 40 ? EDGE : INDIGO_DARK), pose([s * 16, 80, 124], [-0.95, 0, s * 0.35])),
  ),
  // The beak: a gold cone forward, hooked down at its tip.
  painted(new THREE.ConeGeometry(17, 64, 6), GOLD, [0, 50, 190], [Math.PI / 2, 0, 0]),
  painted(new THREE.ConeGeometry(9, 30, 5), GOLD_DARK, [0, 38, 216], [Math.PI * 0.85, 0, 0]),
  // A gold brow over each eye.
  ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(26, 6, 14), GOLD, [s * 20, 72, 160], [0.2, s * 0.35, s * -0.2])),
  // Tail: a fan of five feathers behind.
  ...[-2, -1, 0, 1, 2].map((k) =>
    paintedAt(new THREE.BoxGeometry(34, 6, 170).translate(0, 0, -85), (x, y, z) => (z < -140 ? EDGE : INDIGO_DARK), pose([0, 6, -96], [0.15, k * 0.22, 0])),
  ),
  // Talons tucked under it.
  ...[-1, 1].flatMap((s) => [
    painted(new THREE.CylinderGeometry(8, 6, 46, 6), GOLD_DARK, [s * 26, -62, -16], [0.6, 0, 0]),
    painted(new THREE.ConeGeometry(6, 22, 4), GOLD, [s * 26, -82, 4], [Math.PI * 0.6, 0, 0]),
  ]),
]))

/**
 * The right wing, from its hinge out along +x: the arm and its white-gold leading edge, secondaries hanging behind it,
 * the primaries fanned at the tip. The left wing is this mirrored.
 */
export const ROC_WING_GEO = sunShaded(mergePainted([
  // Inner wing and its leading edge.
  painted(new THREE.BoxGeometry(200, 16, 96), INDIGO, [100, 0, -8]),
  painted(new THREE.BoxGeometry(200, 12, 16), EDGE, [100, 4, 44]),
  // Outer wing, swept a little back, and its edge.
  painted(new THREE.BoxGeometry(150, 12, 76), INDIGO, [265, 0, -18], [0, 0.18, 0]),
  painted(new THREE.BoxGeometry(150, 10, 14), EDGE, [262, 3, 20], [0, 0.18, 0]),
  // Secondaries along the trailing edge.
  ...Array.from({ length: 6 }, (_, i) => feather(90, 36, [24 + i * 44, -2, -40], Math.PI / 2 - 0.08 * i, 0.12, 4)),
  // Primaries fanned back from the wrist, the first (the wingtip, `ROC_LAYOUT.wingTip`) straight out.
  ...Array.from({ length: PRIMARIES }, (_, i) => feather(PRIMARY_LONG - 14 * i, 28, [WRIST_X, -1 + i * 0.5, -20], PRIMARY_FAN[0] + (PRIMARY_FAN[1] - PRIMARY_FAN[0]) * (i / (PRIMARIES - 1)))),
]))

/** Indigo feathers under a cool rim, so its edge picks it out of the dawn sky and the peach clouds. */
export const ROC_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.6,
  metalness: 0.1,
  flatShading: true,
}), { color: '#bfe8ff', intensity: 0.8, power: 2.2 })

/** Its eyes: two burning points under the brows. */
export const ROC_EYES_GEO = mergePainted([-1, 1].map((s) => painted(new THREE.SphereGeometry(9, 8, 6), GLOW, [s * 22, 62, 166])))

/** Everything that glows: its eyes, its arcs and its ball lightning, unlit and untouched by tone mapping. */
export const ROC_GLOW_MAT = new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false, fog: false })

/** A storm-gem: a faceted crystal in a gold setting, sized by `r`. */
export const rocGemGeo = (r: number) => mergePainted([
  painted(new THREE.OctahedronGeometry(r, 0).scale(1, 1.3, 0.8), '#ffffff'),
  painted(new THREE.TorusGeometry(r * 0.95, r * 0.18, 4, 10), GOLD, [0, 0, -r * 0.2]),
])
export const ROC_WING_GEM_GEO = rocGemGeo(24)
export const ROC_CHEST_GEM_GEO = rocGemGeo(34)

/** A gem open between beats: burning cyan-white, its glow pulsed by the boss while it is the target. */
export const ROC_GEM_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  emissive: GLOW,
  emissiveIntensity: 1.6,
  roughness: 0.3,
  flatShading: true,
})

/** A gem shut while its wings beat: dull, a storm-blue ember. */
export const ROC_GEM_SHUT_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  color: '#4a5a8a',
  emissive: '#2a4a7a',
  emissiveIntensity: 0.4,
  roughness: 0.5,
  flatShading: true,
})

/** One unit segment of an arc between its wingtips (along +y, centred), stretched and turned per segment. */
export const ROC_ARC_GEO = new THREE.BoxGeometry(1, 1, 1)
/** Segments per arc, and arcs crackling at once. */
export const ROC_ARC_SEGMENTS = 14
export const ROC_ARCS = 2

/** Ball lightning: a faceted ball, spun as it flies. */
export const ROC_BOLT_GEO = new THREE.IcosahedronGeometry(26, 0)

/** The rock it carries and drops on the track (#1402): one of the harbour's floating islands (unit radius, turf top at y 0), in their material. */
export const ROC_ROCK_GEO = islandGeometry()
export const ROC_ROCK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })

/** For ShaderWarmup (`warmable.ts`). */
export const STORM_ROC_WARMUP: readonly Warmable[] = [ROC_MAT, ROC_GLOW_MAT, ROC_GEM_MAT, ROC_GEM_SHUT_MAT, ROC_ROCK_MAT]
