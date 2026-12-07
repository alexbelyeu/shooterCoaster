import * as THREE from 'three'
import { mergePainted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import type { Warmable } from '@/entities/enemies/warmable'
import { WYRM } from './wyrmMotion.hot'

// ── The Mine Wyrm (Haunted Mine, #1337) ──
// A toy-scale rock worm: segmented dark basalt plates with a warm lantern-orange rim, a blunt eyeless head with a ring of
// stone teeth and a ridge of pale "ear" crystals that flare when it hears, and cyan / violet crystals along its back
// (the cavern's palette, unlit so they bloom). Every segment is one instance along its body, so the Coil (#1414) can lay
// them on a spiral.

const BASALT = ['#2a2630', '#332d3a', '#24202a', '#3a3340'] as const
const BELLY = '#4a3a34'
const TOOTH = '#b9ad9a'
const MOUTH = '#120e14'
export const CYAN = '#5ff6ff'
export const VIOLET = '#b07bff'
const EAR = '#d8f4ff'

type V3 = [number, number, number]

/** One segment's girth at the head end, before `segmentGirth` tapers it. */
export const SEGMENT_RADIUS = 95

const _col = new THREE.Color()

/** Basalt placed by `matrix`, painted per triangle: the belly where it faces down, else a plate shade hashed by position. */
function basalt(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('uv')
  g.applyMatrix4(matrix)
  g.computeVertexNormals()
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 3) {
    const hash = Math.abs(Math.floor(pos.getX(i) * 0.05 + pos.getY(i) * 0.031 + pos.getZ(i) * 0.043))
    _col.set(nor.getY(i) < -0.5 ? BELLY : BASALT[hash % BASALT.length])
    for (let k = 0; k < 3; k++) _col.toArray(colors, (i + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

const R = SEGMENT_RADIUS
const L = WYRM.segment

/** A crystal shard: a long octahedron standing on `at`, leaning by `rotation`. */
const shard = (color: string, at: V3, rotation: V3, size: number) =>
  paintedAt(new THREE.OctahedronGeometry(1, 0), color, pose(at, rotation, [size * 0.45, size * 1.4, size * 0.45]))

/** One body segment along +z: a basalt drum, a ridged back plate overlapping the next and two side plates. */
export const WYRM_SEGMENT_GEO = mergePainted([
  basalt(new THREE.CylinderGeometry(R, R * 0.88, L * 1.15, 9, 1).rotateX(Math.PI / 2), pose([0, 0, 0])),
  basalt(new THREE.BoxGeometry(R * 1.3, R * 0.35, L * 0.9), pose([0, R * 0.82, -L * 0.1], [0.12, 0, 0])),
  basalt(new THREE.BoxGeometry(R * 0.32, R * 1.05, L * 0.8), pose([R * 0.85, R * 0.1, -L * 0.1], [0, 0, -0.3])),
  basalt(new THREE.BoxGeometry(R * 0.32, R * 1.05, L * 0.8), pose([-R * 0.85, R * 0.1, -L * 0.1], [0, 0, 0.3])),
])

/** The small crystals every segment carries on its back, cyan and violet: drawn unlit, one instance per segment. */
export const WYRM_RIDGE_GEO = mergePainted([
  shard(CYAN, [R * 0.35, R * 1.05, 0], [0, 0, -0.35], 26),
  shard(VIOLET, [-R * 0.3, R * 1.02, L * 0.15], [0.2, 0, 0.4], 22),
  shard(VIOLET, [R * 0.05, R * 1.08, -L * 0.25], [-0.25, 0, 0.1], 18),
])

const H = R * 1.45
/** Its blunt eyeless head, facing +z: a basalt skull, a heavy brow, a snout ring of stone teeth round a dark mouth. */
export const WYRM_HEAD_GEO = (() => {
  const parts: THREE.BufferGeometry[] = [
    basalt(new THREE.IcosahedronGeometry(1, 1), pose([0, 0, 0], [0, 0, 0], [H, H * 0.85, H * 1.25])),
    basalt(new THREE.BoxGeometry(H * 1.5, H * 0.3, H * 0.9), pose([0, H * 0.55, H * 0.35], [0.25, 0, 0])),
    basalt(new THREE.CylinderGeometry(H * 0.78, H * 0.92, H * 0.5, 10, 1, true).rotateX(Math.PI / 2), pose([0, -H * 0.1, H * 1.05])),
    paintedAt(new THREE.CircleGeometry(H * 0.7, 12), MOUTH, pose([0, -H * 0.1, H * 1.18])),
  ]
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    parts.push(paintedAt(new THREE.ConeGeometry(14, 52, 4), TOOTH, pose([Math.cos(a) * H * 0.62, -H * 0.1 + Math.sin(a) * H * 0.62, H * 1.24], [Math.PI / 2 + Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5])))
  }
  return mergePainted(parts)
})()

/** The pale ear crystals in a ridge over its skull, where its eyes would be: they flare when it hears. */
export const WYRM_EAR_GEO = mergePainted(
  [-2, -1, 0, 1, 2].map((k) => shard(EAR, [k * H * 0.32, H * 0.78 - Math.abs(k) * 12, H * 0.1], [-0.5, 0, -k * 0.35], 24 - Math.abs(k) * 3)),
)

/** A back crystal open: a cluster of three tall shards. Shut: a basalt cap sunk over it. */
export const WYRM_CRYSTAL_OPEN_GEO = (color: string) => mergePainted([
  shard(color, [0, 40, 0], [0, 0, 0], 50),
  shard(color, [26, 22, 10], [0.2, 0, -0.5], 34),
  shard(color, [-24, 20, -12], [-0.2, 0, 0.5], 32),
])
export const WYRM_CYAN_OPEN_GEO = WYRM_CRYSTAL_OPEN_GEO(CYAN)
export const WYRM_VIOLET_OPEN_GEO = WYRM_CRYSTAL_OPEN_GEO(VIOLET)
export const WYRM_CRYSTAL_SHUT_GEO = mergePainted([basalt(new THREE.DodecahedronGeometry(52, 0), pose([0, 6, 0], [0, 0.4, 0], [1.1, 0.45, 1.2]))])
/** The crystal heart in its throat, behind the teeth, once its back crystals are broken. */
export const WYRM_HEART_GEO = mergePainted([
  shard(VIOLET, [0, 0, 0], [Math.PI / 2, 0, 0], 52),
  shard(CYAN, [0, 0, 0], [Math.PI / 2, 0, Math.PI / 4], 40),
])

/** A rock shaken off the roof. */
export const WYRM_ROCK_GEO = mergePainted([basalt(new THREE.DodecahedronGeometry(48, 0), pose([0, 0, 0], [0.4, 0.2, 0], [1, 0.8, 1.15]))])

/** Basalt under the lantern-orange rim the lanterns light from below. */
export const WYRM_STONE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.92, flatShading: true }),
  { color: '#ff9a3c', intensity: 0.75, power: 2.2 },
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

/** For ShaderWarmup (`warmable.ts`). */
export const WYRM_WARMUP: readonly Warmable[] = [WYRM_STONE_MAT, WYRM_CRYSTAL_MAT, WYRM_EAR_MAT]
