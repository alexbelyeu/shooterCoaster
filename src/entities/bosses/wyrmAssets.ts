import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { WYRM } from './wyrmMotion.hot'

// The Mine Wyrm (#1337): each body segment is one instance, so the Coil (#1414) can lay them on a spiral.

/** Its basalt: the head and caps' plates, the seams between its body's scales, and the scales' two shades. */
const BASALT = '#2a2630'
const SEAM = '#16131a'
const PLATE = ['#3d3546', '#4a4054'] as const
const TOOTH = '#b9ad9a'
const MOUTH = '#120e14'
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

/** The small crystals every segment carries on its back, cyan and violet: drawn unlit, one instance per segment. */
export const WYRM_RIDGE_GEO = mergePainted([
  shard(CYAN, [R * 0.35, R * 1.05, 0], [0, 0, -0.35], 26),
  shard(VIOLET, [-R * 0.3, R * 1.02, L * 0.15], [0.2, 0, 0.4], 22),
  shard(VIOLET, [R * 0.05, R * 1.08, -L * 0.25], [-0.25, 0, 0.1], 18),
])

const H = R * 1.45
/**
 * Its blunt head, facing +z: a basalt skull, a heavy brow, a snout ring of stone teeth round a dark mouth, and a lower jaw
 * hung open under it, low enough to show under the snout seen face on (#2132), so the heart it holds out sits in its jaws
 * (#2121).
 */
export const WYRM_HEAD_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [
    paintedAt(new THREE.IcosahedronGeometry(1, 1), BASALT, pose([0, 0, 0], [0, 0, 0], [H, H * 0.85, H * 1.25])),
    paintedAt(new THREE.SphereGeometry(1, 8, 4), BASALT, pose([0, H * 0.68, H * 0.35], [0.25, 0, 0], [H * 0.85, H * 0.22, H * 0.55])),
    paintedAt(new THREE.SphereGeometry(1, 8, 4), BASALT, pose([0, -H * 1.1, H * 0.95], [0.6, 0, 0], [H * 0.7, H * 0.2, H * 0.6])),
    paintedAt(new THREE.CylinderGeometry(H * 0.78, H * 0.92, H * 0.5, 10, 1, true).rotateX(Math.PI / 2), BASALT, pose([0, -H * 0.1, H * 1.05])),
    paintedAt(new THREE.CircleGeometry(H * 0.7, 12), MOUTH, pose([0, -H * 0.1, H * 1.18])),
  ]
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    parts.push(paintedAt(new THREE.ConeGeometry(14, 52, 4), TOOTH, pose([Math.cos(a) * H * 0.62, -H * 0.1 + Math.sin(a) * H * 0.62, H * 1.24], [Math.PI / 2 + Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5])))
  }
  return mergePainted(parts)
})()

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
 * Basalt under the lantern-orange rim the lanterns light from below, bright enough to outline it in the dark (#2074). Smooth
 * shaded, with a key light from the rider, so each scale is a lit dome edged in orange: flat-shaded, a coil passing the car
 * turned whole faces orange (#2121).
 */
export const WYRM_STONE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.7 }),
  { color: '#ff9a3c', intensity: 1, power: 3, key: 0.4 },
)

/** Its crystals, unlit and bright like the cavern's (`mineMaterials.ts` `crystalMaterial`), so the bloom takes them. */
export const WYRM_CRYSTAL_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.6, 1.6, 1.6) })

/** Its ear crystals at rest; `flareEars` brightens them when it hears. */
export const WYRM_EAR_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.55, 0.55, 0.6) })

/** Its ears lit to `k` (0 at rest, 1 flared, `wyrmMotion.hot.ts` `earFlare`). */
export function flareEars(k: number): void {
  const v = 0.55 + 2.2 * k
  WYRM_EAR_MAT.color.setRGB(v, v, v + 0.05)
}

export const WYRM_WARMUP: readonly Warmable[] = [WYRM_STONE_MAT, WYRM_CRYSTAL_MAT, WYRM_EAR_MAT]
