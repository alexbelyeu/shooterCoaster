import * as THREE from 'three'
import { mergePainted, paintedAt, pose, type Paint } from '@/levels/environments/shared/paintedParts'
import { NEON_RGB, withNeon } from './cityNeon'
import { CROSSING_X, DECK, deckHeightAt, GATE_HALF, LOCKDOWN_GATES, PYLON, routeDirection, routeLength, type HighwayRoute, type Pylon } from './highwayLayout'

/** Length of one deck piece: the ramps bend over a few of them. */
const SEGMENT = 40
/**
 * How far below the street a ramp's foot ends: the road sinks into the street by this at each end, fading to nothing at
 * full height, so it meets the street at ~11° rather than grazing it (no z-fighting at distance).
 */
const SINK = 4
const ROAD = 0x24232b
const CONCRETE = 0x6c6a78
const UNDERSIDE = 0x45434f
/** Fascia strips: magenta down one side, cyan down the other, an amber lamp on the parapets every few pieces. */
const FASCIA = { h: 1.4, d: 0.6, drop: 2.2 } as const
const LAMP = { size: 2.4, every: 2 } as const

/**
 * "Lockdown!" (#2291): where the ride goes under the deck and turns west, the streets ahead and east are shut. Alarm lamps
 * light up across the deck's underside toward the corner, and a gate stands across each closed street: a striped boom and
 * a red X over each lane.
 */
/** Deep, since the neon gain and the tone mapping turn a bright red orange. */
const RED = 0xa00014
const WHITE = 0xfff0e0
/**
 * The deck's underside at the crossing (#3245), which an upright phone has across the top half of its screen: girders along
 * the road at `girders` (z), beams across it every `bay`, and in the bays between them the slab washed red, with a lamp in
 * every other bay. The rider's eye passes 6 under the slab, midway between two beams, so nothing hangs much lower than `deep`: lower, the nearest girder hides the bays.
 */
const SOFFIT = { reach: 90, bay: 10, girders: [-24, -16, -8, 0, 8, 16, 24], girder: 1.2, beam: 0.9, deep: 0.9 } as const
/** The alarm's light on concrete and steel: each a step brighter than the one before, the lamp hottest. */
const LIT = { slab: 0x58060a, pool: 0x86090c, glow: 0xb81410, steel: 0x30080c, joint: 0x6a1418, lamp: 0xffb090 } as const
/** A gate's posts (`half` the street apart), its boom's height and stripes, and the X `lane` off the middle. */
const GATE_PARTS = { top: 50, post: 3, boom: 16, stripes: 8, lane: 15, x: 22 } as const

type Vec3 = [number, number, number]

/** A box of `size` placed `at` in `m`'s frame. */
const slab = (size: Vec3, at: Vec3, color: Paint, m: THREE.Matrix4): THREE.BufferGeometry => paintedAt(new THREE.BoxGeometry(...size).translate(...at), color, m)

/** A box of `size` placed `at` (turned by `rotation`) in `m`'s frame: steady neon, or an `alarm` lit `delay` seconds into the lockdown. */
const neonBox = (size: Vec3, at: Vec3, color: number, m: THREE.Matrix4, delay?: number, rotation?: Vec3): THREE.BufferGeometry =>
  paintedAt(withNeon(new THREE.BoxGeometry(...size).toNonIndexed(), delay === undefined ? 'steady' : 'alarm', 0, () => delay ?? 0), color, m.clone().multiply(pose(at, rotation)))

/** A flat shape facing down, `at` in `m`'s frame, lit `delay` seconds into the lockdown. */
const litBelow = (shape: THREE.BufferGeometry, at: Vec3, color: number, m: THREE.Matrix4, delay: number): THREE.BufferGeometry => {
  const flat = shape.toNonIndexed()
  shape.dispose()
  return paintedAt(withNeon(flat, 'alarm', 0, () => delay), color, m.clone().multiply(pose(at, [Math.PI / 2, 0, 0])))
}

/** The deck's underside at the crossing: dark steel into `structure`, what the alarm lights into `neon`, row by row toward the corner. */
function soffit(under: THREE.Matrix4, structure: THREE.BufferGeometry[], neon: THREE.BufferGeometry[]): void {
  const reach = SOFFIT.reach
  const bay = SOFFIT.bay
  const girders = SOFFIT.girders
  const girder = SOFFIT.girder
  const beam = SOFFIT.beam
  const deep = SOFFIT.deep
  const rows = girders.length - 1
  const delay = (z: number) => Math.min(rows - 1, Math.floor(((girders[rows] - z) / (girders[rows] - girders[0])) * rows)) * 0.1
  for (const z of girders) {
    structure.push(slab([2 * reach, deep, girder], [0, -deep / 2, z], UNDERSIDE, under))
    neon.push(litBelow(new THREE.PlaneGeometry(2 * reach, girder * 0.6), [0, -deep - 0.1, z], LIT.steel, under, delay(z)))
  }
  for (let x = -reach + bay / 2; x <= reach; x += bay) structure.push(slab([beam, deep * 0.8, 2 * girders[rows]], [x, -deep * 0.4, 0], UNDERSIDE, under))
  for (let row = 0; row < rows; row++) {
    const z = (girders[row] + girders[row + 1]) / 2
    neon.push(litBelow(new THREE.PlaneGeometry(2 * reach, girders[row + 1] - girders[row]), [0, 0, z], LIT.slab, under, delay(z)))
    for (let x = -reach + bay / 2, k = row; x <= reach; x += bay, k++) {
      // Bolted joints where the beams meet the girders
      neon.push(litBelow(new THREE.PlaneGeometry(1.8, 1.6), [x, -deep - 0.3, girders[row]], LIT.joint, under, delay(z)))
      if (k % 2 || x + bay > reach) continue
      const lampX = x + bay / 2
      neon.push(
        litBelow(new THREE.CircleGeometry(3.8, 10), [lampX, -0.3, z], LIT.pool, under, delay(z)),
        litBelow(new THREE.CircleGeometry(2.4, 10), [lampX, -0.6, z], LIT.glow, under, delay(z)),
        neonBox([2.4, 0.5, 0.8], [lampX, -0.9, z], LIT.lamp, under, delay(z)),
      )
    }
  }
}

/** The lockdown's posts (into `structure`) and red signals (into `neon`, the `alarm` pattern), over a street at `groundY`. */
function lockdown(route: HighwayRoute, groundY: number, structure: THREE.BufferGeometry[], neon: THREE.BufferGeometry[]): void {
  soffit(pose([CROSSING_X, groundY + route.deck - DECK.thickness - 0.4, route.from.z]), structure, neon)
  for (const gate of LOCKDOWN_GATES) {
    const m = pose([gate.x, groundY, gate.z], [0, gate.yaw, 0])
    for (const side of [-1, 1]) {
      structure.push(slab([GATE_PARTS.post, GATE_PARTS.top, GATE_PARTS.post], [side * GATE_HALF, GATE_PARTS.top / 2, 0], CONCRETE, m))
      for (const lean of [-1, 1]) neon.push(neonBox([GATE_PARTS.x, 3.4, 1.5], [side * GATE_PARTS.lane, GATE_PARTS.top - GATE_PARTS.x / 2, 0], RED, m, 0.3, [0, 0, (lean * Math.PI) / 4]))
    }
    structure.push(slab([2 * GATE_HALF, 2, 2], [0, GATE_PARTS.top, 0], CONCRETE, m))
    const stripe = (2 * GATE_HALF) / GATE_PARTS.stripes
    for (let i = 0; i < GATE_PARTS.stripes; i++) {
      neon.push(neonBox([stripe, 5, 2], [-GATE_HALF + (i + 0.5) * stripe, GATE_PARTS.boom, 0], i % 2 ? WHITE : RED, m, 0.3))
    }
  }
}

export interface HighwayGeometry {
  /** Deck, parapets and pylons: lit concrete. */
  structure: THREE.BufferGeometry
  /** The neon strips and lamps, for `createNeonMaterial` (steady, and the lockdown's red signals). */
  neon: THREE.BufferGeometry
}

/** The highway in world space over a street at `groundY`, as two merged geometries (two draw calls). Caller disposes. */
export function highwayGeometry(route: HighwayRoute, pylons: readonly Pylon[], groundY: number): HighwayGeometry {
  const { dx, dz } = routeDirection(route)
  const yaw = Math.atan2(-dz, dx)
  const length = routeLength(route)
  const pieces = Math.ceil(length / SEGMENT)
  const step = length / pieces
  const half = DECK.width / 2
  // The road's height over the street where the layout puts it at `h`: sunk by `SINK` at the feet, exact at full height
  const road = (h: number) => h - SINK * (1 - h / route.deck)
  const structure: THREE.BufferGeometry[] = []
  const neon: THREE.BufferGeometry[] = []
  for (let k = 0; k < pieces; k++) {
    const y0 = road(deckHeightAt(route, k * step))
    const y1 = road(deckHeightAt(route, (k + 1) * step))
    const u = (k + 0.5) * step
    // Local x runs along the road, y up, z across; a little overlap closes the joints where the ramps bend
    const m = pose([route.from.x + dx * u, groundY + (y0 + y1) / 2, route.from.z + dz * u], [0, yaw, Math.atan2(y1 - y0, step)])
    const len = step + 0.6
    structure.push(slab([len, DECK.thickness, DECK.width], [0, -DECK.thickness / 2, 0], (_x, y) => (y > -0.1 ? ROAD : UNDERSIDE), m))
    for (const side of [-1, 1]) {
      const z = side * (half - DECK.wall / 2)
      structure.push(slab([len, DECK.parapet, DECK.wall], [0, DECK.parapet / 2, z], CONCRETE, m))
      neon.push(neonBox([len, FASCIA.h, FASCIA.d], [0, -FASCIA.drop, side * (half + FASCIA.d / 2)], side < 0 ? NEON_RGB.magenta : NEON_RGB.cyan, m))
      if (k % LAMP.every === 0) neon.push(neonBox([LAMP.size, LAMP.size / 2, LAMP.size], [0, DECK.parapet + LAMP.size / 4, z], NEON_RGB.amber, m))
    }
  }
  for (const p of pylons) {
    // The cap reaches a unit into the slab above it
    const top = groundY + road(p.deck) - DECK.thickness + 1
    const column = top - PYLON.cap - groundY
    const m = pose([p.x, groundY, p.z], [0, yaw, 0])
    structure.push(slab([PYLON.size, column, PYLON.size], [0, column / 2, 0], CONCRETE, m))
    structure.push(slab([PYLON.size + 2, PYLON.cap, DECK.width - 6], [0, column + PYLON.cap / 2, 0], UNDERSIDE, m))
  }
  lockdown(route, groundY, structure, neon)
  return { structure: mergePainted(structure), neon: mergePainted(neon) }
}

/** Matte concrete under the vertex colours. Caller disposes. */
export function createHighwayMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 })
}
