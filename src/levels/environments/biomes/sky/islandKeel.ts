import * as THREE from 'three'
import { geometryOf, mergePainted, painted } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { ISLAND_KEEL, ISLAND_STONE } from './config'

// The rock an island hangs on (#2078): from the track the rider mostly sees islands from below, so each keel is its own
// shape, seeded by its island: a soil band under the turf, strata stepped in one under the next, each a cliff of its own
// sandstone or slate down to a ledge the rider sees from under it (#3173), buttresses running down it as crags, a spire
// leaning off the middle and a few smaller crags hanging beside it. Unit radius, its top at y = -`top` (under the turf's
// hem); vertex-coloured.

/** Sides round each ring. */
const SIDES = 9
/** A keel the car rides close under (`hauledRockGeometry`): its sides, its strata down to a short spire and its facets' contrast, so none is a blank slab over the view (#3242). */
export const CLOSE_KEEL = { sides: 27, strata: 11, spire: 0.95, facets: 0.4, deep: 0.15 } as const
/** In plan the keel stays inside this (a waterfall hangs off the edge at 0.92, `skyLayout.ts`). */
export const KEEL_REACH = 0.92
/** How deep the soil goes, a share of the keel. */
const SOIL_DEPTH = 0.1
const SOIL = new THREE.Color(0x7f604a)
/** The strata's colours: sandstones, a rust and a slate, each island taking them in its own order. */
const STRATA = [ISLAND_STONE, 0xd2b48f, 0x99604a, 0x7d7686, 0xb78a55].map((c) => new THREE.Color(c))
/** What the rock darkens to at the spire's tip. */
const DEEP = new THREE.Color(ISLAND_KEEL)

/** A ledge's drop from its cliff's foot to the next stratum's top, a share of the depth: nearly flat, so it shows from below. */
const LEDGE = 0.015
/** The ledges' own shade, and how far the rock's facets differ in theirs. */
const LEDGE_SHADE = 0.85
const FACETS = 0.16

/**
 * Island `seed`'s keel, `depth` deep under its top at y = -`top` (unit radius), `close` cuts it finer. Painted and non-indexed, ready to merge.
 */
export function keelGeometry(seed: number, top: number, depth: number, close?: typeof CLOSE_KEEL): THREE.BufferGeometry {
  const sides = close?.sides ?? SIDES
  const rng = createRng(0x2078 + seed * 7919)
  const range = (a: number, b: number) => a + rng() * (b - a)
  depth *= range(0.75, 1.12)
  // Under 1 a full belly, over 1 a long spike
  const taper = range(0.7, 1.6)
  const lean = [range(-0.3, 0.3), range(-0.3, 0.3)]
  // Buttresses: each side stands out (or in) the whole way down, so the crags run down the keel
  const ribs = Array.from({ length: sides }, () => range(0.82, 1.12))
  // The soil under the turf, then 3 or 4 strata down to the spire
  const strata = close?.strata ?? (rng() < 0.25 ? 4 : 3)
  const spire = close?.spire ?? range(0.6, 0.8)
  const { facets = FACETS, deep = 0.5 } = close ?? {}
  const step = (spire - SOIL_DEPTH) / strata
  const bounds = [SOIL_DEPTH, ...Array.from({ length: strata - 1 }, (_, i) => SOIL_DEPTH + step * (i + 1 + range(-0.25, 0.25))), spire, 1]
  const order = Math.floor(rng() * STRATA.length)
  const colors = [SOIL, ...Array.from({ length: strata }, (_, b) => STRATA[(order + b * 2) % STRATA.length]), DEEP]
  /** Depth `t`'s stratum, darkening towards the tip. */
  const rock = (t: number, band = bounds.findIndex((b) => t <= b)) => new THREE.Color().copy(colors[band]).lerp(DEEP, t * deep)

  const taperAt = (t: number) => KEEL_REACH * Math.pow(1 - t, taper)
  /** The keel's corner at depth `t` on side `k`, `r` off its middle: nothing past the waterfalls' edge. */
  const corner = (t: number, k: number, r: number) => {
    const a = (k / sides) * Math.PI * 2
    const x = lean[0] * t * t + Math.sin(a) * r
    const z = lean[1] * t * t + Math.cos(a) * r
    const s = Math.min(1, KEEL_REACH / Math.hypot(x, z))
    return [x * s, -top - t * depth, z * s]
  }
  // Each stratum's cliff overhangs the next one's top, so every step between them is a ledge; none widens downwards, or the
  // sky's light and the beams would catch it
  const rings: number[][][] = [Array.from({ length: sides }, (_, k) => corner(0, k, KEEL_REACH))]
  let head = ribs.map(() => KEEL_REACH)
  for (const bound of bounds.slice(0, -1)) {
    const over = range(1.02, 1.14)
    const under = range(0.76, 0.88)
    const ragged = Array.from({ length: sides }, () => range(-0.025, 0.025))
    rings.push(ragged.map((d, k) => corner(bound + d, k, Math.min(head[k], taperAt(bound + d) * ribs[k] * over))))
    head = ragged.map((d, k) => taperAt(bound + d + LEDGE) * ribs[k] * under)
    rings.push(ragged.map((d, k) => corner(bound + d + LEDGE, k, head[k])))
  }
  const tip = corner(1, 0, 0)
  const position: number[] = []
  const color: number[] = []
  const face = (paint: THREE.Color, ...corners: number[][]) => {
    for (const c of corners) {
      position.push(...c)
      color.push(paint.r, paint.g, paint.b)
    }
  }
  rings.forEach((ring, i) => {
    const below = rings[i + 1]
    const band = i >> 1
    const mid = band ? (bounds[band - 1] + bounds[band]) / 2 : 0
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides
      const paint = rock(mid, band).multiplyScalar((i % 2 ? LEDGE_SHADE : 1) + range(-facets, facets))
      if (below) face(paint, ring[k], below[k], ring[next], below[k], below[next], ring[next])
      else face(paint, ring[k], tip, ring[next])
    }
  })
  const body = geometryOf({ position, color })
  body.computeVertexNormals()

  // Smaller crags hanging off the lower strata beside the spire
  const crags = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => {
    const t = range(0.3, spire)
    const a = rng() * Math.PI * 2
    const d = taperAt(t) * range(0.4, 0.7)
    const long = range(0.15, 0.4) * depth
    const cone = new THREE.ConeGeometry(range(0.06, 0.14), long, 5, 1, true).rotateX(Math.PI).translate(0, -long / 2, 0)
    return painted(cone, (_x, y) => rock(Math.min(1, (-top - y) / depth)), [lean[0] * t * t + Math.sin(a) * d, -top - t * depth, lean[1] * t * t + Math.cos(a) * d])
  })
  return mergePainted([body, ...crags])
}
