import * as THREE from 'three'
import { mergePainted, paintedAt } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { ISLAND_COLORS } from './config'

// The rock an island hangs on (#2078): from the track the rider mostly sees islands from below, so each keel is its own
// shape, seeded by its island: a soil band under the turf, strata stepped one under the next (each band its own
// sandstone or slate, set in or bulging out), buttresses running down it as crags, a spire leaning off the middle and a
// few smaller crags hanging beside it. Unit radius, its top at y = -`top` (under the turf's hem); vertex-coloured.

/** Sides round each ring. */
const SIDES = 10
/** In plan the keel stays inside this (a waterfall hangs off the edge at 0.92, `skyLayout.ts`). */
export const KEEL_REACH = 0.92
const SOIL = new THREE.Color(0x6b5040)
/** The strata's colours: sandstones, a rust and a slate, each island taking them in its own order. */
const STRATA = [ISLAND_COLORS.stone, 0xd2b48f, 0x99604a, 0x7d7686, 0xb78a55].map((c) => new THREE.Color(c))
/** What the rock darkens to at the spire's tip. */
const DEEP = new THREE.Color(ISLAND_COLORS.keel)

/** Its rings down the depth: each stratum's ledge falls between two. */
const RINGS = 8

/**
 * Island `seed`'s keel, `depth` deep under its top at y = -`top` (unit radius). Painted and non-indexed, ready to merge.
 */
export function keelGeometry(seed: number, top: number, depth: number): THREE.BufferGeometry {
  const rng = createRng(0x2078 + seed * 7919)
  const range = (a: number, b: number) => a + rng() * (b - a)
  depth *= range(0.75, 1.12)
  // Under 1 a full belly, over 1 a long spike
  const taper = range(0.7, 1.6)
  const lean = [range(-0.3, 0.3), range(-0.3, 0.3)]
  // Buttresses: each side stands out (or in) the whole way down, so the crags run down the keel
  const ribs = Array.from({ length: SIDES }, () => range(0.82, 1.12))
  const jitter = Array.from({ length: (RINGS + 1) * SIDES }, () => range(-0.06, 0.06))
  // The soil under the turf, then 3 or 4 strata, each stepping out or in from the one above, down to the spire
  const strata = 3 + Math.floor(rng() * 2)
  const spire = range(0.6, 0.8)
  const bounds = [0.1, ...Array.from({ length: strata - 1 }, () => range(0.2, spire)).sort((a, b) => a - b), spire, 2]
  const bulges = bounds.map(() => range(-0.12, 0.14))
  const order = Math.floor(rng() * STRATA.length)
  const colors = [SOIL, ...Array.from({ length: strata }, (_, b) => STRATA[(order + b * 2) % STRATA.length]), DEEP]
  const band = (t: number) => bounds.findIndex((b) => t < b)

  const body = new THREE.ConeGeometry(1, 1, SIDES, RINGS, true).rotateX(Math.PI).translate(0, -0.5, 0)
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = -p.getY(i)
    const k = Math.round(((Math.atan2(p.getX(i), p.getZ(i)) / (2 * Math.PI) + 1) % 1) * SIDES) % SIDES
    const a = (k / SIDES) * Math.PI * 2
    const r = KEEL_REACH * Math.pow(1 - t, taper) * (t > 0 ? ribs[k] * (1 + bulges[band(t)]) + jitter[Math.round(t * RINGS) * SIDES + k] : 1)
    const x = lean[0] * t * t + Math.sin(a) * r
    const z = lean[1] * t * t + Math.cos(a) * r
    // Nothing past the waterfalls' edge; the top ring sits at it, under the hem
    const s = Math.min(1, KEEL_REACH / Math.hypot(x, z))
    p.setXYZ(i, x * s, -top - t * depth, z * s)
  }
  // A face's stratum from its depth, each darkening towards the tip
  const tmp = new THREE.Color()
  const paint = (_x: number, y: number) => {
    const t = Math.min(1, (-top - y) / depth)
    return tmp.copy(colors[band(t)]).lerp(DEEP, t * 0.6)
  }

  // Smaller crags hanging off the lower strata beside the spire
  const crags = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => {
    const t = range(0.3, spire)
    const a = rng() * Math.PI * 2
    const d = KEEL_REACH * Math.pow(1 - t, taper) * range(0.4, 0.7)
    const long = range(0.15, 0.4) * depth
    const cone = new THREE.ConeGeometry(range(0.06, 0.14), long, 5, 1, true).rotateX(Math.PI).translate(0, -long / 2, 0)
    return paintedAt(cone, paint, new THREE.Matrix4().setPosition(lean[0] * t * t + Math.sin(a) * d, -top - t * depth, lean[1] * t * t + Math.cos(a) * d))
  })
  return mergePainted([paintedAt(body, paint, new THREE.Matrix4()), ...crags])
}
