import * as THREE from 'three'
import { mergePainted, paintedAt, pose, type Paint } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { WYRM } from './wyrmMotion.hot'

// The Mine Wyrm (#1337): each body segment is one instance, so the Coil (#1414) can lay them on a spiral.

/** Its basalt: the caps' plates, the seams between its body's scales, and the scales' two shades. */
const BASALT = '#2a2630'
const SEAM = '#16131a'
const PLATE = ['#3d3546', '#4a4054'] as const
/** Its head alone is pale lamplit bone, so it never reads as a coil (#2854): its skull, and its lighter snout, jaw and brow. */
const SKULL = '#c08f4a'
const BONE = '#ecc98a'
const TOOTH = '#fff1d0'
/** Its brow and jaw chipped, a shade a facet: in one shade they read as smooth blobs. */
const CHIPPED: Paint = (x, y, z) => ['#ecc98a', '#d3a560', '#dfb873'][Math.abs(Math.round(x * 0.06 + y * 0.09 + z * 0.05)) % 3]
export const CYAN = '#5ff6ff'
export const VIOLET = '#b07bff'
const EAR = '#d8f4ff'
/** The heart core's facets, deep enough that the crystal material's gain keeps them violet, not white. */
const HEART = ['#9a5cf0', '#6a2fc8', '#c9a6ff'] as const

type V3 = [number, number, number]

/** One segment's girth at the head end, before `segmentGirth` tapers it. */
export const SEGMENT_RADIUS = 95

const R = SEGMENT_RADIUS
const L = WYRM.segment

/** A crystal shard: a long octahedron standing on `at`, leaning by `rotation`. */
const shard = (color: string, at: V3, rotation: V3, size: number) =>
  paintedAt(new THREE.OctahedronGeometry(1, 0), color, pose(at, rotation, [size * 0.45, size * 1.4, size * 0.45]))

/** A scale: a flat lens half sunk in the body at angle `a` round its back (0 the top), `z` along it. */
const scale = (a: number, z: number, plate: string) => paintedAt(
  new THREE.SphereGeometry(1, 6, 4),
  plate,
  pose([Math.sin(a) * R * 0.84, Math.cos(a) * R * 0.84, z], [0, 0, -a], [R * 0.4, R * 0.16, L * 0.36]),
)

/**
 * One body segment along +z: a dark round drum (each overlaps the next, a bead on a chain), its back and flanks shingled
 * in two staggered rows of lighter scales, a shade each, its belly bare (#2121: the flat box plates read as slabs).
 */
export const WYRM_SEGMENT_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 10, 6).rotateX(Math.PI / 2), SEAM, pose([0, 0, 0], [0, 0, 0], [R * 0.92, R * 0.86, L * 0.7])),
  ...Array.from({ length: 13 }, (_, i) => scale((i - 6) * 0.275, i % 2 ? -L * 0.24 : L * 0.2, PLATE[i % 2])),
])

/** The small crystals every segment carries on its back, cyan and violet, one instance per segment. */
export const WYRM_RIDGE_GEO = mergePainted([
  shard(CYAN, [R * 0.35, R * 1.05, 0], [0, 0, -0.35], 26),
  shard(VIOLET, [-R * 0.3, R * 1.02, L * 0.15], [0.2, 0, 0.4], 22),
  shard(VIOLET, [R * 0.05, R * 1.08, -L * 0.25], [-0.25, 0, 0.1], 18),
])

const H = R * 1.45
/** Its mouth's middle, under the head's. */
const MOUTH_Y = -H * 0.1

/** A stone tooth of `length`, its base a quarter as wide. */
const tooth = (color: Paint, at: V3, rotation: V3, length: number) =>
  paintedAt(new THREE.ConeGeometry(0.26, 1, 4), color, pose(at, rotation, [length, length, length]))

/** `n` teeth of `length` round a mouth of radius `r` at `z`, pointing in and out at the rider; every third a fang. */
const teeth = (n: number, r: number, z: number, length: number, color: Paint) => Array.from({ length: n }, (_, i) => {
  const a = ((i + 0.5) / n) * Math.PI * 2
  return tooth(color, [Math.cos(a) * r, MOUTH_Y + Math.sin(a) * r, z], [Math.PI / 2 + Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8], i % 3 ? length : length * 1.4)
})

/** Its blunt head, facing +z: a bone skull open at the front, and a snout ring of stone teeth round its mouth. */
export const WYRM_HEAD_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 12, 7, 0, Math.PI * 2, 0.75).rotateX(Math.PI / 2), SKULL, pose([0, 0, 0], [0, 0, 0], [H, H * 0.85, H * 1.25])),
  paintedAt(new THREE.CylinderGeometry(H * 0.78, H * 0.92, H * 0.5, 12, 1, true).rotateX(Math.PI / 2), BONE, pose([0, MOUTH_Y, H * 1.05])),
  ...teeth(12, H * 0.68, H * 1.26, 52, TOOTH),
])

/** Its throat's ribs from the lip back, `RIB` apart: each one's lit edge, then the dark groove behind it. */
const FLESH = ['#5e2059', '#2c0f35', '#4a1a4e', '#1c0a24', '#33123b', '#08050a'] as const
const RIB = H * 0.42
/**
 * Its throat (#2722), darker the further from the heart in its jaws, with two more rows of teeth: drawn unlit, at the heart's
 * light (`lightHead`).
 */
export const WYRM_THROAT_GEO = mergePainted([
  paintedAt(
    // Its points alternate a rib's outer and inner edge, a hair behind each other; the last shuts it.
    new THREE.LatheGeometry(FLESH.map((_, i) => new THREE.Vector2(H * (0.77 - i * 0.09 - (i % 2) * 0.1), -(i >> 1) * RIB - i % 2)).concat(new THREE.Vector2(0, -3 * RIB)), 12).rotateX(Math.PI / 2),
    (_x, _y, z) => FLESH[Math.floor(-z / RIB) * 2 + (-z % RIB > 1 ? 1 : 0)],
    pose([0, MOUTH_Y, H * 1.2]),
  ),
  ...teeth(10, H * 0.56, H * 1.06, 34, '#a88bb0'),
  ...teeth(8, H * 0.38, H * 0.7, 30, '#6d5378'),
])

/** Where its brow and its jaw hinge on its skull. */
export const WYRM_BROW_AT: V3 = [0, H * 0.67, H * 0.85]
export const WYRM_JAW_AT: V3 = [0, -H * 0.62, H * 0.35]

/** Its heavy brow, two blades swept back and up from a point over the snout: pitched down it scowls (`WyrmFace`). */
export const WYRM_BROW_GEO = mergePainted([-1, 1].map((k) =>
  paintedAt(new THREE.SphereGeometry(1, 8, 5), CHIPPED, pose([k * H * 0.35, H * 0.06, H * 0.25], [0, k * 0.6, k * 0.28], [H * 0.62, H * 0.21, H * 0.4]))))

/** Its lower jaw, hung under the snout, low enough to show seen face on (#2132): a slab with a row of fangs along its front. */
export const WYRM_JAW_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 10, 5), CHIPPED, pose([0, -H * 0.5, H * 0.6], [0.45, 0, 0], [H * 0.74, H * 0.2, H * 0.62])),
  ...[-2, -1, 0, 1, 2].map((k) => tooth(TOOTH, [k * H * 0.23, -H * 0.5, H * (1.08 - k * k * 0.07)], [0.25, 0, -k * 0.08], k % 2 ? 62 : 44)),
])

/**
 * The pale ear crystals in a ridge over its skull and a big one under each side of its brow, where its eyes would be, looking
 * out past the snout (#2121): they flare when it hears.
 */
export const WYRM_EAR_GEO = mergePainted([
  ...[-2, -1, 0, 1, 2].map((k) => shard(EAR, [k * H * 0.32, H * 0.78 - Math.abs(k) * 12, H * 0.1], [-0.5, 0, -k * 0.35], 24 - Math.abs(k) * 3)),
  ...[-1, 1].map((k) => shard(EAR, [k * H * 0.95, H * 0.55, H * 0.7], [1.1, 0, -k * 0.6], 34)),
])

/** A back crystal open: a cluster of three tall shards. Shut: a basalt cap sunk over it. */
export const WYRM_CRYSTAL_OPEN_GEO = (color: string) => mergePainted([
  shard(color, [0, 40, 0], [0, 0, 0], 50),
  shard(color, [26, 22, 10], [0.2, 0, -0.5], 34),
  shard(color, [-24, 20, -12], [-0.2, 0, 0.5], 32),
])
export const WYRM_CYAN_OPEN_GEO = WYRM_CRYSTAL_OPEN_GEO(CYAN)
export const WYRM_VIOLET_OPEN_GEO = WYRM_CRYSTAL_OPEN_GEO(VIOLET)
export const WYRM_CRYSTAL_SHUT_GEO = mergePainted([paintedAt(new THREE.DodecahedronGeometry(52, 0), BASALT, pose([0, 6, 0], [0, 0.4, 0], [1.1, 0.45, 1.2]))])
/**
 * The crystal heart, held in its jaws once its back crystals are broken, facing the rider (+z): a faceted core, each face its
 * own shade, in a star of six shards across the view (#2121: one shard pointing at the rider read as a flat pale square).
 */
export const WYRM_HEART_GEO = mergePainted([
  paintedAt(new THREE.IcosahedronGeometry(34, 0), (x, y) => HEART[Math.round(x * 0.07 + y * 0.05 + 9) % 3], pose([0, 0, 0])),
  ...[0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((k, i) => shard(i % 2 ? CYAN : VIOLET, [Math.sin(k * 1.05) * 44, Math.cos(k * 1.05) * 44, -6], [0, 0, -k * 1.05], 22)),
])

/** A rock off the roof, small enough not to fill the view as it passes the car (#2074). */
export const WYRM_ROCK_GEO = mergePainted([paintedAt(new THREE.DodecahedronGeometry(34, 0), BASALT, pose([0, 0, 0], [0.4, 0.2, 0], [1, 0.8, 1.15]))])

/**
 * Its body's basalt, set back under a dim violet rim that still outlines it in the dark (#2074): in lantern orange its coils
 * outshone its head (#2854). Smooth shaded, with a key light from the rider, so each scale is a lit dome: flat-shaded, a coil
 * passing the car turned whole faces the rim's colour (#2121).
 */
export const WYRM_STONE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  { color: '#6d5a9c', intensity: 0.6, power: 3, key: 0.25 },
)

/** Its head's bone, holding the lanterns' light wherever it is in the cave. */
export const WYRM_HEAD_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#2e1a06' }),
  { color: '#ff9a3c', intensity: 1, power: 3, key: 0.4 },
)

/** The crystals that can be shot, unlit and bright like the cavern's (`mineMaterials.ts` `crystalMaterial`), so the bloom takes them. */
export const WYRM_CRYSTAL_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) })
/** The ridge's, which can't be: a dull glint. */
export const WYRM_RIDGE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.22, 0.22, 0.26) })

/** Its ear crystals and its throat; `lightHead` sets their light. */
export const WYRM_EAR_MAT = new THREE.MeshBasicMaterial({ vertexColors: true })
export const WYRM_THROAT_MAT = new THREE.MeshBasicMaterial({ vertexColors: true })

/** Its ears lit to `ear` (0 at rest, 1 flared, `wyrmMotion.hot.ts` `earFlare`), its throat to `throat` (`WyrmFace`). */
export function lightHead(ear: number, throat: number): void {
  // Flared, still under the gain of the crystals that can be shot
  const v = 0.5 + 0.8 * ear
  WYRM_EAR_MAT.color.setRGB(v, v, v + 0.05)
  WYRM_THROAT_MAT.color.setScalar(throat)
}
lightHead(0, 0)

export const WYRM_WARMUP: readonly Warmable[] = [WYRM_STONE_MAT, WYRM_HEAD_MAT, WYRM_CRYSTAL_MAT, WYRM_RIDGE_MAT, WYRM_EAR_MAT, WYRM_THROAT_MAT]
