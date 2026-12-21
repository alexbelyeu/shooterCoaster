import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import {
  ARCH_PILLAR_BASE_RADIUS,
  ARCH_PILLAR_HEIGHT,
  ARCH_PILLAR_RADIUS,
  ARCH_RADIUS,
} from '../../landmarkDimensions'
import { capRing, HARD, pushBlock, SOFT, stitchRings, toGeometry } from './mesaRock'

// A rock arch as the mesas' sandstone (#2145): two banded pillars under a half ring cut through the same strata, and two
// fallen blocks; scale 1, feet at local x ±ARCH_RADIUS, base at y 0 (buried a little).

const SIDES = 10
const PILLAR_ROWS = 18
const SPAN_ROWS = 18
const BURY = 10
const STRATUM = 11

/** One set of horizontal strata through both pillars and the span, as wind cuts an arch from a single fin. */
function hardness(y: number): number {
  const h = Math.sin(Math.floor(y / STRATUM) * 91.7) * 4375.85
  return h - Math.floor(h)
}

export function buildArchRock(): THREE.BufferGeometry {
  const rng = createRng(31)
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const c = new THREE.Color()

  /**
   * A ring of the sweep around centre (ox, oy) in the plane of (ux, uy, 0) and z. Hard strata stand proud and soft ones
   * are cut back, never past `max`; the faces paler higher up, streaked with varnish.
   */
  const ring = (ox: number, oy: number, ux: number, uy: number, r0: number, max: number) => {
    const phase = rng() * 0.4
    for (let i = 0; i < SIDES; i++) {
      const a = ((i + phase) / SIDES) * Math.PI * 2
      const cos = Math.cos(a)
      const r = Math.min(r0 * (1 + (hardness(oy + uy * cos * r0) - 0.5) * 0.14 + 0.04 * Math.sin(3 * a + oy * 0.03)), max)
      const y = oy + uy * cos * r
      pos.push(ox + ux * cos * r, y, Math.sin(a) * r)
      c.copy(SOFT).lerp(HARD, hardness(y) * 0.85 + y / 2000)
      c.multiplyScalar(1 - 0.12 * Math.max(0, Math.sin(5 * a + 2)) ** 3)
      col.push(c.r, c.g, c.b)
    }
  }

  for (const side of [-1, 1]) {
    const base = pos.length / 3
    for (let k = 0; k <= PILLAR_ROWS; k++) {
      const t = k / PILLAR_ROWS
      ring(side * ARCH_RADIUS, -BURY + t * (ARCH_PILLAR_HEIGHT + BURY), 1, 0, ARCH_PILLAR_BASE_RADIUS + (ARCH_PILLAR_RADIUS - ARCH_PILLAR_BASE_RADIUS) * t, ARCH_PILLAR_BASE_RADIUS)
    }
    stitchRings(idx, base, PILLAR_ROWS + 1, SIDES)
    // Flat top under the span's end
    capRing(pos, col, idx, side * ARCH_RADIUS, ARCH_PILLAR_HEIGHT, 0, c, SIDES)
  }

  // The span: a half ring in the XY plane from one pillar top to the other
  const span = pos.length / 3
  for (let k = 0; k <= SPAN_ROWS; k++) {
    const theta = (k / SPAN_ROWS) * Math.PI
    const ux = Math.cos(theta)
    const uy = Math.sin(theta)
    ring(ux * ARCH_RADIUS, ARCH_PILLAR_HEIGHT + uy * ARCH_RADIUS, ux, uy, ARCH_PILLAR_RADIUS * 0.8, ARCH_PILLAR_RADIUS)
  }
  stitchRings(idx, span, SPAN_ROWS + 1, SIDES)

  // Fallen blocks either side of the span
  const block = new THREE.IcosahedronGeometry(1, 0)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (const side of [-1, 1]) {
    m.compose(v.set(side * ARCH_RADIUS * 0.6, 12, side * 20), q.setFromEuler(e.set(rng(), rng() * 6, rng())), s.set(17, 12, 15))
    pushBlock(pos, col, idx, block, m, c.copy(SOFT).lerp(HARD, 0.2 + rng() * 0.5))
  }
  block.dispose()
  return toGeometry(pos, col, idx)
}
