import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import {
  ARCH_PILLAR_BASE_RADIUS,
  ARCH_PILLAR_HEIGHT,
  ARCH_PILLAR_RADIUS,
  ARCH_RADIUS,
} from '../../landmarkDimensions'
import { HARD, SOFT } from './mesaRock'

// A rock arch as the mesas' sandstone (#2145): two banded pillars under a half-ring cut through the same strata, and two
// fallen blocks; scale 1, feet at local x ±ARCH_RADIUS, base at y 0 (buried a little).

const PILLAR_SIDES = 10
const PILLAR_ROW = 12
const BURY = 10
const RING_SEGMENTS = 18
const TUBE_SIDES = 8
const TUBE_RADIUS = ARCH_PILLAR_RADIUS * 0.8
const STRATUM = 11

export function buildArchRock(seed = 31): THREE.BufferGeometry {
  const rng = createRng(seed)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()

  // One set of horizontal strata through both pillars and the span, as wind cuts an arch from a single fin.
  const top = ARCH_PILLAR_HEIGHT + ARCH_RADIUS + TUBE_RADIUS
  const strata: number[] = []
  let hard = 0.5
  for (let y = -BURY; y <= top + STRATUM; y += STRATUM) {
    if (rng() < 0.65) hard = rng()
    strata.push(hard)
  }
  const hardness = (y: number) => strata[Math.max(0, Math.floor((y + BURY) / STRATUM))]

  const paint = (y: number, a: number) => {
    c.copy(SOFT).lerp(HARD, hardness(y) * 0.85 + y / 2000)
    // Varnish streaks down the faces
    c.multiplyScalar(1 - 0.12 * Math.max(0, Math.sin(5 * a + 2)) ** 3)
    col.push(c.r, c.g, c.b)
  }

  /** Joins `rows` rings of `sides` vertices starting at vertex `base` into a closed tube. */
  const stitch = (base: number, rows: number, sides: number) => {
    for (let k = 0; k + 1 < rows; k++) {
      for (let i = 0; i < sides; i++) {
        const p = base + k * sides + i
        const q = base + k * sides + ((i + 1) % sides)
        idx.push(p, p + sides, q, q, p + sides, q + sides)
      }
    }
  }

  for (const side of [-1, 1]) {
    const cx = side * ARCH_RADIUS
    const base = pos.length / 3
    const rows = Math.ceil((ARCH_PILLAR_HEIGHT + BURY) / PILLAR_ROW) + 1
    for (let k = 0; k < rows; k++) {
      const t = k / (rows - 1)
      const y = -BURY + t * (ARCH_PILLAR_HEIGHT + BURY)
      const phase = (rng() - 0.5) * 0.4
      const taper = ARCH_PILLAR_BASE_RADIUS + (ARCH_PILLAR_RADIUS - ARCH_PILLAR_BASE_RADIUS) * Math.max(0, y / ARCH_PILLAR_HEIGHT)
      for (let i = 0; i < PILLAR_SIDES; i++) {
        const a = ((i + phase) / PILLAR_SIDES) * Math.PI * 2
        // Hard strata stand proud and soft ones are cut back, never past the footprint
        const d = k === 0 ? 0 : (hardness(y) - 0.5) * 0.14 + 0.04 * Math.sin(3 * a + y * 0.03) + (rng() - 0.5) * 0.03
        const r = Math.min(taper * (1 + d), ARCH_PILLAR_BASE_RADIUS)
        pos.push(cx + Math.cos(a) * r, y, Math.sin(a) * r)
        paint(y, a)
      }
    }
    stitch(base, rows, PILLAR_SIDES)
    // Flat top under the span's end
    const centre = pos.length / 3
    pos.push(cx, ARCH_PILLAR_HEIGHT, 0)
    paint(ARCH_PILLAR_HEIGHT, 0)
    const last = base + (rows - 1) * PILLAR_SIDES
    for (let i = 0; i < PILLAR_SIDES; i++) idx.push(last + i, centre, last + ((i + 1) % PILLAR_SIDES))
  }

  // The span: a half ring in the XY plane from one pillar top to the other, its tube wobbling with the strata
  const span = pos.length / 3
  for (let s = 0; s <= RING_SEGMENTS; s++) {
    const theta = (s / RING_SEGMENTS) * Math.PI
    const ox = Math.cos(theta) * ARCH_RADIUS
    const oy = ARCH_PILLAR_HEIGHT + Math.sin(theta) * ARCH_RADIUS
    for (let i = 0; i < TUBE_SIDES; i++) {
      const a = (i / TUBE_SIDES) * Math.PI * 2
      const ny = Math.cos(a)
      const y0 = oy + Math.sin(theta) * ny * TUBE_RADIUS
      const r = TUBE_RADIUS * (1 + (hardness(y0) - 0.5) * 0.16 + (rng() - 0.5) * 0.04)
      const x = ox + Math.cos(theta) * ny * r
      const y = oy + Math.sin(theta) * ny * r
      pos.push(x, y, Math.sin(a) * r)
      paint(y, a + theta)
    }
  }
  stitch(span, RING_SEGMENTS + 1, TUBE_SIDES)

  // Fallen blocks either side, where the old rubble lay
  const block = new THREE.IcosahedronGeometry(1, 0)
  const p = block.attributes.position
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (const side of [-1, 1]) {
    m.compose(v.set(side * ARCH_RADIUS * 0.6, 12, side * 20), q.setFromEuler(e.set(rng(), rng() * 6, rng())), s.set(17, 12, 15))
    c.copy(SOFT).lerp(HARD, 0.2 + rng() * 0.5)
    const base = pos.length / 3
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
      idx.push(base + i)
    }
  }
  block.dispose()

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}
