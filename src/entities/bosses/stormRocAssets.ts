import * as THREE from 'three'
import { mergePainted, painted, paintedAt, sunShaded } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { islandGeometry, islandMaterial } from '@/levels/environments/biomes/sky/skyGeometry'
import { ROC_LAYOUT } from './bossSpecs'
import { ROC_CARRY } from './stormRocMotion.hot'

// The Kite Fortress (Sky Harbour's finale, #1755; brief in docs/art/ENEMIES.md), the kite raiders' mothership. It took
// the Storm Roc's place (#1174) and keeps its `stormRoc` id and `ROC_` names. Only StormRoc.tsx imports this, so it rides
// in the sky's world chunk; the dormant boss is mounted with the level, so ShaderWarmup's scene pass compiles it.
// +z faces the rider, +y up, the root the middle of its central cell. A layered box kite: red and cream sails on a dark
// timber frame, the raiders' navy and yellow flags, iron chains and brass claws, and everything that glows (its storm
// lanterns, its core, the lightning down its tails and its ball lightning) in one cyan-white.

const RED = '#d8262c'
const RED_DARK = '#a81c22'
const CREAM = '#f6ead0'
const TIMBER = '#3a2418'
const TIMBER_LIGHT = '#5a3a24'
const NAVY = '#1d2850'
const YELLOW = '#ffe08a'
const BRASS = '#ffc23a'
const IRON = '#34343e'
const GLOW = '#dff8ff'

type V3 = [number, number, number]
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _up = new THREE.Vector3(0, 1, 0)
const _one = new THREE.Vector3(1, 1, 1)

/** A box `thick` square from `a` to `b`, in `color`. */
function beam(a: V3, b: V3, thick: number, color: THREE.ColorRepresentation, deep = thick): THREE.BufferGeometry {
  _a.set(...a)
  _b.set(...b).sub(_a)
  const len = _b.length()
  _q.setFromUnitVectors(_up, _b.divideScalar(len))
  const m = new THREE.Matrix4().compose(_a.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _one)
  return paintedAt(new THREE.BoxGeometry(thick, len, deep), color, m)
}

/** Alternate `stripes` red and cream panels across a sail `wide`, by a triangle's place along it. */
const striped = (wide: number, stripes: number, from = RED, to = CREAM) => (x: number) =>
  Math.floor(((x + wide / 2) / wide) * stripes) % 2 === 0 ? from : to

/**
 * One box-kite cell, its axis up: four timber longerons at (±`hx`, ±`hz`), a spar ring at each band's edges and a striped
 * sail round each band (`bands` as [bottom, top] heights), open between them.
 */
function boxCell(c: V3, hx: number, hz: number, bands: readonly (readonly [number, number])[], spar: number, stripes: number): THREE.BufferGeometry[] {
  const [cx, cy, cz] = c
  const lo = bands[0][0]
  const hi = bands[bands.length - 1][1]
  const parts: THREE.BufferGeometry[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(painted(new THREE.BoxGeometry(spar, hi - lo + spar, spar), TIMBER, [cx + sx * hx, cy + (lo + hi) / 2, cz + sz * hz]))
  }
  for (const [y0, y1] of bands) {
    const h = y1 - y0
    const y = cy + (y0 + y1) / 2
    for (const s of [-1, 1]) {
      // Front and back, then the sides: between the longerons, so no face lies on another.
      parts.push(paintedAt(new THREE.BoxGeometry(2 * hx - spar, h, 4, stripes, 1, 1), striped(2 * hx - spar, stripes), new THREE.Matrix4().makeTranslation(cx, y, cz + s * hz)))
      parts.push(paintedAt(new THREE.BoxGeometry(4, h, 2 * hz - spar, 1, 1, stripes), (_x, _y, z) => striped(2 * hz - spar, stripes)(z), new THREE.Matrix4().makeTranslation(cx + s * hx, y, cz)))
    }
    for (const ry of [y0, y1]) {
      for (const s of [-1, 1]) {
        parts.push(painted(new THREE.BoxGeometry(2 * hx, spar * 0.8, spar * 0.8), TIMBER_LIGHT, [cx, cy + ry, cz + s * (hz + spar * 0.6)]))
        parts.push(painted(new THREE.BoxGeometry(spar * 0.8, spar * 0.8, 2 * hz), TIMBER_LIGHT, [cx + s * (hx + spar * 0.6), cy + ry, cz]))
      }
    }
  }
  return parts
}

/** A chain of `links` iron links from `a` towards `b`, each turned a quarter from the last. */
function chain(a: V3, b: V3, links: number, wide = 9): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < links; i++) {
    const s0 = i / links
    const s1 = (i + 1.15) / links
    const p = (s: number): V3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]
    parts.push(beam(p(s0), p(Math.min(s1, 1)), i % 2 ? wide : 3, IRON, i % 2 ? 3 : wide))
  }
  return parts
}

/** A kite tail of `bows` red and cream bow ties on a cord from `a`, streaming by `step` each. */
function tail(a: V3, step: V3, bows: number): THREE.BufferGeometry[] {
  const at = (k: number): V3 => [a[0] + step[0] * k, a[1] + step[1] * k, a[2] + step[2] * k]
  const parts: THREE.BufferGeometry[] = [beam(a, at(bows), 2.5, CREAM)]
  for (let k = 1; k <= bows; k++) {
    const c = k % 2 ? RED : CREAM
    for (const s of [-1, 1]) parts.push(painted(new THREE.ConeGeometry(11, 22, 3).scale(1, 1, 0.3), c, [at(k)[0] + s * 11, at(k)[1], at(k)[2]], [0, 0, s * Math.PI / 2]))
  }
  return parts
}

/** A crane claw hung at `x` under the central cell: a brass block, three prongs splayed out and hooked in under the rock's turf. */
function claw(x: number): THREE.BufferGeometry[] {
  const hubY = ROC_CARRY.talon[1] + 22
  const parts = [...chain([x, -172, 0], [x, hubY, 0], 4), painted(new THREE.BoxGeometry(34, 22, 34), BRASS, [x, hubY, 0])]
  for (const yaw of [0, 2.1, -2.1]) {
    const dx = Math.sign(x) * Math.cos(yaw) * 46
    const dz = Math.sin(yaw) * 46
    const knee: V3 = [x + dx, hubY - 40, dz]
    const tip: V3 = [x + dx * 0.6, hubY - 78, dz * 0.6]
    parts.push(beam([x, hubY, 0], knee, 9, IRON), beam(knee, tip, 8, IRON), painted(new THREE.ConeGeometry(6, 16, 4), BRASS, tip, [Math.PI, 0, 0]))
  }
  return parts
}

/** A raider flag on a pole up from `at`: a navy pennant, its tip yellow, flying back. */
function flag(at: V3, tall: number): THREE.BufferGeometry[] {
  const top: V3 = [at[0], at[1] + tall, at[2]]
  return [
    beam(at, top, 5, TIMBER),
    paintedAt(new THREE.ConeGeometry(34, 130, 3).scale(0.12, 1, 1), (_x, y) => (y > 20 ? YELLOW : NAVY), new THREE.Matrix4().compose(_a.set(at[0], top[1] - 32, at[2] - 65), _q.setFromAxisAngle(_b.set(1, 0, 0), -Math.PI / 2), _one)),
  ]
}

/** A paper lantern hung under a spar: plain red paper, dark, so only its storm lanterns read as targets. */
const paperLantern = (at: V3) => [
  beam([at[0], -170, at[2]], [at[0], at[1] + 17, at[2]], 2, TIMBER),
  painted(new THREE.CylinderGeometry(12, 12, 26, 6), RED_DARK, at),
  painted(new THREE.CylinderGeometry(7, 7, 4, 6), BRASS, [at[0], at[1] + 15, at[2]]),
]

/** The central cell's half-width, its sails' bands and the cupola over it. */
const CELL = 130
const CELL_BANDS = [[-170, -55], [55, 170]] as const
/** Where its two crane claws hang either side of the rock's middle. */
const CLAW_X = 58

/**
 * The central cell and everything on it: its two bands of sail round the open middle where the storm core hangs, a cupola
 * flying the raiders' flags, paper lanterns, its tails, the anchor chains down into the cloud sea and the two crane claws.
 */
export const ROC_BODY_GEO = sunShaded(mergePainted([
  ...boxCell([0, 0, 0], CELL, CELL, CELL_BANDS, 14, 6),
  // The cupola: a small cell on the roof, a flag at each corner.
  ...boxCell([0, 170, 0], 70, 70, [[22, 82]], 10, 4),
  painted(new THREE.ConeGeometry(100, 50, 4), RED_DARK, [0, 277, 0], [0, Math.PI / 4, 0]),
  ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => flag([sx * CELL, 176, sz * CELL], 120))),
  // A crossbar through the open middle, the core's cage hung under it.
  painted(new THREE.BoxGeometry(2 * CELL - 8, 10, 10), TIMBER_LIGHT, [0, 59, ROC_LAYOUT.chestGem[2]]),
  ...[-60, 0, 60].flatMap((x) => paperLantern([x, -198, CELL + 10])),
  // Two tails streaming down and back from its back corners.
  ...[-1, 1].flatMap((s) => tail([s * (CELL - 10), -172, -CELL], [s * 6, -42, -26], 8)),
  // Anchor chains down into the cloud sea.
  ...[-1, 1].flatMap((s) => chain([s * CELL, -172, 0], [s * (CELL + 120), -640, -170], 14, 11)),
  ...claw(-CLAW_X),
  ...claw(CLAW_X),
]))

/** The wing sails' spars: from the hinge (`ROC_LAYOUT.shoulder`) out to the outer cell, tapering. */
const WING_OUT = ROC_LAYOUT.wingTip[0] - 100
const sparY = (x: number) => 165 - 0.15 * x
const WING_GAP = 40
const WING_STRIPS = 6

/**
 * The right wing, from its hinge out along +x and facing the rider: two tiers of striped sail between timber spars, open
 * across the middle where its storm lantern hangs, braced behind, an outer box cell at its end and a tail off that. The
 * left wing is this mirrored.
 */
export const ROC_WING_GEO = sunShaded(mergePainted([
  beam([0, sparY(0), 0], [WING_OUT, sparY(WING_OUT), 0], 13, TIMBER),
  beam([0, -sparY(0), 0], [WING_OUT, -sparY(WING_OUT), 0], 13, TIMBER),
  beam([0, 0, 0], [WING_OUT, 0, 0], 10, TIMBER_LIGHT),
  beam([0, sparY(0), -8], [WING_OUT, -sparY(WING_OUT), -8], 8, TIMBER),
  beam([0, -sparY(0), -8], [WING_OUT, sparY(WING_OUT), -8], 8, TIMBER),
  ...Array.from({ length: WING_STRIPS }, (_, i) => {
    const w = WING_OUT / WING_STRIPS
    const x = w * (i + 0.5)
    const h = sparY(x) - 6 - WING_GAP
    return [-1, 1].map((s) => painted(new THREE.BoxGeometry(w, h, 4), (i + (s > 0 ? 0 : 1)) % 2 ? CREAM : RED, [x, s * (WING_GAP + h / 2), 0]))
  }).flat(),
  ...boxCell([WING_OUT + 50, 0, 0], 50, 50, [[-130, -45], [45, 130]], 10, 2),
  ...tail([WING_OUT + 50, -132, 0], [8, -40, -22], 7),
  ...flag([WING_OUT + 100, 135, 50], 110),
]))

/** Sails and timber under a warm cream rim (the raiders' own), so its edge holds against the dawn sky and the peach clouds. */
export const ROC_MAT = withRim(new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.75,
  metalness: 0.05,
  flatShading: true,
}), { color: '#fff1d6', intensity: 0.7, power: 2.2 })

/** Lightning streaming down its two tails: a jagged line of glowing strokes beside each. */
export const ROC_TAIL_GLOW_GEO = mergePainted([-1, 1].flatMap((s) => {
  const parts: THREE.BufferGeometry[] = []
  let at: V3 = [s * (CELL - 10), -180, -CELL]
  for (let k = 1; k <= 9; k++) {
    const next: V3 = [s * (CELL - 10) + s * 6 * k + (k % 2 ? 18 : -18) * s, -180 - 40 * k, -CELL - 26 * k]
    parts.push(beam(at, next, 3, GLOW))
    at = next
  }
  return parts
}))

/** Everything that glows: the lightning down its tails, its arcs and its ball lightning, unlit and untouched by tone mapping. */
export const ROC_GLOW_MAT = new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false, fog: false })

/** A storm lantern: a hexagonal glass of lightning in a brass frame, hung off the wing's middle spar behind it. */
export const ROC_WING_GEM_GEO = mergePainted([
  painted(new THREE.CylinderGeometry(22, 22, 44, 6), '#ffffff'),
  painted(new THREE.CylinderGeometry(28, 22, 10, 6), BRASS, [0, 27, 0]),
  painted(new THREE.CylinderGeometry(22, 28, 10, 6), BRASS, [0, -27, 0]),
  painted(new THREE.TorusGeometry(10, 3, 4, 8), BRASS, [0, 40, 0]),
  ...[0, 1, 2].map((k) => painted(new THREE.BoxGeometry(4, 44, 4), BRASS, [23 * Math.cos(k * 2.1 + 0.5), 0, 23 * Math.sin(k * 2.1 + 0.5)])),
  painted(new THREE.BoxGeometry(6, 6, ROC_LAYOUT.wingGem[2]), BRASS, [0, 40, -ROC_LAYOUT.wingGem[2] / 2]),
])

/** The storm core: a ball of lightning in an iron cage of three hoops, hung under the crossbar. */
export const ROC_CHEST_GEM_GEO = mergePainted([
  painted(new THREE.IcosahedronGeometry(38, 1), '#ffffff'),
  ...[[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]].map((r) => painted(new THREE.TorusGeometry(50, 3.5, 4, 16), IRON, [0, 0, 0], r as V3)),
])

/** A lantern or the core open between its sails' shudders: burning cyan-white, its glow pulsed by the boss while it is the target. */
export const ROC_GEM_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  emissive: GLOW,
  emissiveIntensity: 1.6,
  roughness: 0.3,
  flatShading: true,
})

/** Shut while its sails shudder (and the core but while a claw is full): dull, a storm-blue ember. */
export const ROC_GEM_SHUT_MAT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  color: '#4a5a8a',
  emissive: '#2a4a7a',
  emissiveIntensity: 0.4,
  roughness: 0.5,
  flatShading: true,
})

/** One unit segment of an arc between its outer cells (along +y, centred), stretched and turned per segment. */
export const ROC_ARC_GEO = new THREE.BoxGeometry(1, 1, 1)
/** Segments per arc, and arcs crackling at once. */
export const ROC_ARC_SEGMENTS = 14
export const ROC_ARCS = 2

/** Ball lightning: a faceted ball, spun as it flies. */
export const ROC_BOLT_GEO = new THREE.IcosahedronGeometry(26, 0)

/** The rock its claws carry and drop on the track (#1402): one of the harbour's floating islands (unit radius, turf top at y 0), in their material. */
export const ROC_ROCK_GEO = islandGeometry()
export const ROC_ROCK_MAT = islandMaterial()

/** For ShaderWarmup (`warmable.ts`). */
export const STORM_ROC_WARMUP: readonly Warmable[] = [ROC_MAT, ROC_GLOW_MAT, ROC_GEM_MAT, ROC_GEM_SHUT_MAT, ROC_ROCK_MAT]
