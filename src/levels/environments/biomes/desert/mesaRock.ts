import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { pose } from '../../shared/paintedParts'
import { MESA_FOOTPRINT, MESA_RINGS } from './desertLayout'

// A mesa as eroded sandstone (#2126): strata, cap-rock lips over undercuts, flutes and fallen blocks; scale 1, base at y 0.

const SIDES = 20
const ROW = 9
const TALUS_TOP = MESA_RINGS[1].y
const BOULDERS = 12

export const SOFT = new THREE.Color(0x8e3f2a)
export const HARD = new THREE.Color(0xeab67e)
const TALUS = new THREE.Color(0xc4824f)
const TOP = new THREE.Color(0xc98552)

/** Smooth in the angle, so the blocks laid on the talus by `talusRadius` sit on it. */
const flute = (a: number, y: number) => 0.035 * Math.sin(3 * a + 1.3) + 0.02 * Math.sin(7 * a + y * 0.02)

function talusRadius(y: number, a: number): number {
  const [lo, hi] = MESA_RINGS
  return (lo.r + ((hi.r - lo.r) * y) / hi.y) * (1 + flute(a, y))
}

export function buildMesaRock(seed = 23): THREE.BufferGeometry {
  const rng = createRng(seed)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()

  const rows: { y: number; r: number; ox: number; oz: number; lip: number }[] = []
  MESA_RINGS.forEach((b, k) => {
    const a = MESA_RINGS[k - 1]
    const ledge = MESA_RINGS[k + 1]?.y === b.y || k === MESA_RINGS.length - 1
    if (a && b.y > a.y) {
      const n = Math.ceil((b.y - a.y) / ROW)
      for (let i = 1; i < n; i++) {
        const t = i / n
        const y = a.y + (b.y - a.y) * t
        rows.push({ y, r: a.r + (b.r - a.r) * t, ox: (a.ox ?? 0) * (1 - t) + (b.ox ?? 0) * t, oz: (a.oz ?? 0) * (1 - t) + (b.oz ?? 0) * t, lip: ledge && b.y - y < 14 ? -0.05 : 0 })
      }
      // Under a ledge: an undercut, then the cap rock's lip
      if (ledge) rows.push({ ...b, ox: b.ox ?? 0, oz: b.oz ?? 0, y: b.y - 2.5, lip: 0.07 })
    }
    rows.push({ ...b, ox: b.ox ?? 0, oz: b.oz ?? 0, lip: ledge ? 0.07 : 0 })
  })

  const phase = rows.map(() => (rng() - 0.5) * 0.4)
  let hard = 0.5
  rows.forEach((row, k) => {
    const talus = row.y < TALUS_TOP
    // Hard strata stand out and bleach, soft ones are cut back
    if (!talus && rng() < 0.65) hard = rng()
    for (let i = 0; i < SIDES; i++) {
      const a = ((i + phase[k]) / SIDES) * Math.PI * 2
      const d = talus
        ? (rng() - 0.5) * 0.01
        : (hard - 0.5) * 0.09 * (0.6 + 0.4 * Math.sin(4 * a + row.y * 0.04)) + row.lip + 0.05 * Math.sin(2 * a + 0.7) + (rng() - 0.5) * 0.02
      const r = row.r * (1 + flute(a, row.y) + d)
      pos.push(row.ox + Math.cos(a) * r, row.y, row.oz + Math.sin(a) * r)
      // Varnish streaks; the upper tiers paler
      c.copy(talus ? TALUS : SOFT).lerp(HARD, talus ? 0 : hard * 0.85 + row.y / 2000)
      c.multiplyScalar(1 - (talus ? 0.06 : 0.12) * Math.max(0, Math.sin(5 * a + 2)) ** 3)
      col.push(c.r, c.g, c.b)
    }
  })
  stitchRings(idx, 0, rows.length, SIDES)
  const top = rows[rows.length - 1]
  capRing(pos, col, idx, top.ox, top.y, top.oz, TOP, SIDES)

  for (let b = 0; b < BOULDERS; b++) {
    const a = rng() * Math.PI * 2
    const size = 4 + rng() * 7
    const y = 6 + rng() * (TALUS_TOP - 16)
    const width = size * (1 + rng() * 0.5)
    // `MESA_FOOTPRINT` is what the track keeps clear of
    const r = Math.min(talusRadius(y, a) - size * 0.3, MESA_FOOTPRINT - width)
    const m = pose([Math.cos(a) * r, y, Math.sin(a) * r], [rng(), rng() * 6, rng()], [width, size * 0.7, size])
    pushBlock(pos, col, idx, m, c.copy(SOFT).lerp(HARD, rng() * 0.7))
  }
  return toGeometry(pos, col, idx)
}

/** Closes the last ring of `sides` vertices with a flat fan around (x, y, z). */
export function capRing(pos: number[], col: number[], idx: number[], x: number, y: number, z: number, c: THREE.Color, sides: number) {
  const centre = pos.length / 3
  pos.push(x, y, z)
  col.push(c.r, c.g, c.b)
  for (let i = 0; i < sides; i++) idx.push(centre - sides + i, centre, centre - sides + ((i + 1) % sides))
}

/** Joins `rows` rings of `sides` vertices, starting at vertex `base`, into a closed tube. */
export function stitchRings(idx: number[], base: number, rows: number, sides: number) {
  for (let k = 0; k + 1 < rows; k++) {
    for (let i = 0; i < sides; i++) {
      const p = base + k * sides + i
      const q = base + k * sides + ((i + 1) % sides)
      idx.push(p, p + sides, q, q, p + sides, q + sides)
    }
  }
}

/** Only its positions are read, so it is never uploaded. */
const BLOCK = new THREE.IcosahedronGeometry(1, 0)
const _v = new THREE.Vector3()

/** Appends a fallen sandstone block, posed by `m`, in one colour. */
export function pushBlock(pos: number[], col: number[], idx: number[], m: THREE.Matrix4, c: THREE.Color) {
  const p = BLOCK.attributes.position
  const base = pos.length / 3
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i).applyMatrix4(m)
    pos.push(_v.x, _v.y, _v.z)
    col.push(c.r, c.g, c.b)
    idx.push(base + i)
  }
}

/** Without `idx`, each three vertices are a flat-shaded triangle. */
export function toGeometry(pos: number[], col: number[], idx?: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  if (idx) geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
