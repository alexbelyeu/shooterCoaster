import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex, trackFrameAt, type TrackFrame } from '@/levels/environments/shared/trackClearance'
import { createRng, type Rng } from '@/utils/rng'
import { HARBOUR, LIGHTHOUSE, MAST, STATION } from './config'
import { harbourShore, type Island, type SkyLayout } from './skyLayout'

// What stands on and hangs off Sky Harbour's islands (#1754: Alex found them "just green plains"), pure. Nothing stands
// within `TRACK_GAP` of the rails in plan; `skyDressingGeometry.ts` builds it all into one mesh.

export type PropKind =
  | 'cottage' | 'warehouse' | 'customs'
  | 'tree' | 'pine' | 'lamp' | 'crates' | 'dock' | 'crane' | 'mast' | 'airship'
  | 'terrace' | 'pond' | 'crag' | 'root'

export const BUILDINGS: readonly PropKind[] = ['cottage', 'warehouse', 'customs']

export interface Prop {
  kind: PropKind
  x: number
  /** Its foot: the turf (or the terrace) it stands on; a root's or vine's top. */
  y: number
  z: number
  /** About y; a dock, crane or airship points its +z out from its island. */
  yaw: number
  /** Uniform scale; a terrace's, pond's or crag's radius. */
  scale: number
  /** A terrace's or crag's height over the turf, a pond's rim; a root's length. 0 for the rest. */
  height: number
  /** Which colourway (`skyDressingGeometry.ts` has each kind's list). */
  variant: number
}

/** A line between two points sagging `sag` at its middle: rigging, a stay, bunting when `pennants`. */
export interface Rope {
  a: readonly [number, number, number]
  b: readonly [number, number, number]
  sag: number
  pennants: boolean
}

export interface SkyDressing {
  props: Prop[]
  ropes: Rope[]
  /** The planked quay the ride leaves the station along (#2908): the ride at every plank's edge. */
  quay: TrackFrame[]
}

/** The quay's half-width, and the planks along it: from the pier's end to past where the lift takes the car. */
export const QUAY_HALF = 58
const QUAY = { from: 45, planks: 82, plank: 6 } as const

/** Prop sizes the layout plans round, at scale 1 (the geometry is built to them). */
export const PROP = {
  /** A mast's height, its yard 0.8 up. */
  mast: 70,
  /** A dock's deck over the turf, how far it reaches in (its root, on the turf) and out past its origin. */
  dock: { deck: 3.8, back: 20, out: 70 },
  /** A lamp's height, where bunting hangs from. */
  lamp: 16,
} as const

/** Footprint radii (scale 1), so nothing stands in another. */
const FOOT: Partial<Record<PropKind, number>> = {
  cottage: 20, warehouse: 44, customs: 48, tree: 12, pine: 9, lamp: 3, crates: 9, crane: 12, mast: 4,
}

/** How far round a prop's foot the turf lies flat (`islandTurf.ts`, #1839): a dock's reaches back in from its root on the edge. */
export function footprint(p: Prop): number {
  if (p.kind === 'terrace' || p.kind === 'pond' || p.kind === 'crag') return p.scale
  if (p.kind === 'dock') return (PROP.dock.back + 6) * p.scale
  return (FOOT[p.kind] ?? 0) * p.scale
}

/** Kept this far (plus a prop's footprint) off the rails in plan. */
const TRACK_GAP = 50
/** An island whose edge is within this of the rails is one the ride passes: dressed in full. */
export const RIDE_SEEN = 700

/** The kinds the islands the ride passes take turns at. */
const RIDE_KINDS = ['port', 'village', 'garden'] as const

/** `bare`: islands left undressed (the ones the Kite Fortress carries off, #1531), dressed and then cleared so the rest keep their seeds. */
export function skyDressing(layout: SkyLayout, track: ArcTable, bare: readonly number[] = []): SkyDressing {
  const index = buildTrackIndex(track)
  const rng = createRng(1754)
  const props: Prop[] = []
  const ropes: Rope[] = []
  const clearOfRide = (x: number, z: number, r: number) => !index.near(x, z, r + TRACK_GAP)
  // Harbour Island's own: the lighthouse, the mooring mast (and its airship's swing), the station's pier
  const harbourFree = (x: number, z: number, r: number) =>
    Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > LIGHTHOUSE.radius * 2.2 + r + 20 &&
    Math.hypot(x - MAST.x, z - MAST.z) > 140 + r &&
    !(Math.abs(z - STATION.z) < 40 + r && x > STATION.x - 70 - r)

  let rideIsles = 0
  layout.islands.forEach((isle, n) => {
    const propCount = props.length
    const ropeCount = ropes.length
    const dress = dresser(isle, rng, props, ropes, (x, z, r) => clearOfRide(x, z, r) && (n > 0 || harbourFree(x, z, r)))
    const far = n >= layout.skyline
    dress.rim(far ? 0.4 : 1)
    // The waterfall's island is a garden; the rest the ride passes take turns, so it passes each kind
    if (n === 0) dress.town()
    else if (far) dress.skyline()
    else if (!index.near(isle.x, isle.z, isle.radius + RIDE_SEEN)) dress.outlying()
    else if (n === 1) dress.garden()
    else dress[RIDE_KINDS[rideIsles++ % 3]]()
    if (bare.includes(n)) {
      props.length = propCount
      ropes.length = ropeCount
    }
  })
  // Cleared after the dressing, not refused while placing, so every other island keeps its seed (#2908)
  const ashore = (x: number, z: number, r: number) => {
    const [dx, dz] = [x - HARBOUR.x, z - HARBOUR.z]
    const reach = harbourShore(dx, dz) * HARBOUR.radius
    const d = Math.hypot(dx, dz)
    return reach === HARBOUR.radius || d > 700 || d + r < reach * 0.97
  }
  const kept = props.filter((p) => ashore(p.x, p.z, footprint(p)))
  const rigged = ropes.filter((r) => [r.a, r.b].every(([x, , z]) => ashore(x, z, 4)))
  const quay = Array.from({ length: QUAY.planks }, (_, i) => trackFrameAt(track, QUAY.from + i * QUAY.plank))
  for (const n of CARGO) {
    const { x, z, tx, tz } = quay[Math.abs(n)]
    const out = Math.sign(n) * 66
    kept.push({ kind: 'crates', x: x - tz * out, y: 0, z: z + tx * out, yaw: n, scale: 1.25, height: 0, variant: n & 1 })
  }
  return { props: kept, ropes: rigged, quay }
}

/** Cargo stacked along the quay: the plank each stack stands by, to the rider's left when negative. */
const CARGO = [14, 23, -45, 57] as const

interface Spot { x: number; z: number }
interface Patch extends Spot { spread: number }

/** Places one island's props, each clear of the others, the rails and (on Harbour Island) the harbour's own. */
function dresser(isle: Island, rng: Rng, props: Prop[], ropes: Rope[], free: (x: number, z: number, r: number) => boolean) {
  const { radius: R, top } = isle
  /** The island's size against a mid-sized one: props on a big island are a little bigger. */
  const s = Math.min(1.25, Math.max(0.75, R / 220))
  const taken: (Spot & { r: number })[] = []

  const range = (a: number, b: number) => a + rng() * (b - a)
  const turn = () => rng() * Math.PI * 2
  const pick = (n: number) => Math.floor(rng() * n)
  /** The point `d` out from `from` on bearing `a`. */
  const out = (from: Spot, a: number, d: number): Spot => ({ x: from.x + Math.sin(a) * d, z: from.z + Math.cos(a) * d })
  const inPatch = (patch: Patch) => out(patch, turn(), Math.sqrt(rng()) * patch.spread)

  const claim = (p: Spot, r: number) => {
    const fits = free(p.x, p.z, r) && taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > t.r + r)
    if (fits) taken.push({ ...p, r })
    return fits
  }

  const push = (kind: PropKind, { x, z }: Spot, y = top, variant = 0, yaw = turn(), scale = s, height = 0): Prop => {
    const p: Prop = { kind, x, y, z, yaw, scale, height, variant }
    props.push(p)
    return p
  }

  /** Claims a footprint on the turf between `from` and `to` radii out (or in `patch`), or null after a few tries. */
  const spot = (r: number, from = 0, to = 0.82, patch?: Patch): Spot | null => {
    for (let k = 0; k < 24; k++) {
      const p = patch ? inPatch(patch) : out(isle, turn(), range(from, to) * R)
      if (Math.hypot(p.x - isle.x, p.z - isle.z) <= R * 0.9 - r && claim(p, r)) return p
    }
    return null
  }

  const scatter = (kind: PropKind, count: number, variants = 1, from?: number, to?: number, patch?: Patch): Prop[] => {
    const placed: Prop[] = []
    for (let i = 0; i < count; i++) {
      const p = spot((FOOT[kind] ?? 6) * s, from, to, patch)
      if (p) placed.push(push(kind, p, top, pick(variants)))
    }
    return placed
  }
  const scatterIn = (patch: Patch, kind: PropKind, count: number, variants?: number) => scatter(kind, count, variants, 0, 0, patch)

  const crag = (from: number, to: number) => {
    const d = range(from, to) * R
    const w = range(12, 26) * s
    const p = out(isle, turn(), d)
    if (!claim(p, w)) return
    const height = range(20, 70) * s
    push('crag', p, top, pick(2), undefined, w, height)
  }

  /** The rocky rim and what hangs off the keel: boulders and crags on the edge, roots and vines under it (`share` of a full set). */
  const rim = (share: number) => {
    const roots = Math.round((8 + R / 25) * share)
    for (let i = 0; i < roots; i++) {
      const a = turn()
      const vine = rng() < 0.4
      const p = out(isle, a, (vine ? 0.955 : range(0.5, 0.7)) * R)
      // A vine past the rim must clear the drop off Harbour Island's edge
      if (!free(p.x, p.z, 6)) continue
      const y = top - R * (vine ? 0.02 : range(0.12, 0.2))
      const height = R * (vine ? range(0.08, 0.16) : range(0.18, 0.4))
      push('root', p, y, vine ? 1 : 0, undefined, 1, height)
    }
    const crags = Math.round((R / 150) * share)
    for (let i = 0; i < crags; i++) crag(0.78, 0.9)
  }

  /** A raised terrace, turf on stone, with trees on its top; a smaller one on it (`base`: the one under) for a big island. */
  const terrace = (base?: Spot & { y: number; r: number }): void => {
    const r = base ? base.r * range(0.45, 0.6) : R * range(0.2, 0.34)
    const p = base ? { x: base.x + range(-0.2, 0.2) * base.r, z: base.z + range(-0.2, 0.2) * base.r } : spot(r, 0, 0.86 - r / R)
    if (!p) return
    const foot = base?.y ?? top
    const height = range(12, 36) * s
    const y = foot + height
    push('terrace', p, foot, base ? 1 : 0, undefined, r, height)
    if (!base && r > 70 && rng() < 0.6) return terrace({ ...p, y, r })
    // What stands on its top, inside its edge
    const trees = Math.max(1, Math.round(r / 28))
    for (let i = 0; i < trees; i++) {
      const at = inPatch({ ...p, spread: Math.max(0, r - 14 * s) })
      push(rng() < 0.5 ? 'pine' : 'tree', at, y, pick(3))
    }
  }

  const pond = () => {
    const r = R * range(0.08, 0.13)
    const p = spot(r + 6, 0.1, 0.7)
    if (!p) return
    push('pond', p, top, 0, undefined, r, 1.4)
    scatterIn({ ...p, spread: r + 24 * s }, 'tree', 2, 3)
  }

  /** Lamps, with bunting strung between neighbours. */
  const lamps = (count: number, patch?: Patch) => {
    const lit = scatter('lamp', count, 1, 0.1, 0.8, patch)
    const h = PROP.lamp * s
    for (let i = 1; i < lit.length; i++) {
      const [p, q] = [lit[i - 1], lit[i]]
      const span = Math.hypot(p.x - q.x, p.z - q.z)
      if (span > 30 && span < 110) ropes.push({ a: [p.x, p.y + h, p.z], b: [q.x, q.y + h, q.z], sag: span * 0.08, pennants: true })
    }
  }

  /**
   * A dock off the rim on bearing `a`: the deck from the turf out over the edge, crates on it, a mast at each end rigged
   * with bunting and stays, a crane beside it, and sometimes an airship at anchor off its outer mast.
   */
  const dock = (a: number, airship: boolean): boolean => {
    const { back, out: reach } = PROP.dock
    const root = out(isle, a, 0.92 * R)
    const along = (d: number) => out(root, a, d * s)
    for (const d of [-back, 0, reach / 2, reach]) {
      const p = along(d)
      if (!free(p.x, p.z, 12 * s)) return false
    }
    if (!claim(along(-back), 14 * s)) return false
    const deck = top + PROP.dock.deck * s
    push('dock', root, top, 0, a)
    const crateYaw = a + range(-0.4, 0.4)
    push('crates', along(reach * 0.35), deck, pick(2), crateYaw)
    const tip = along(reach - 6)
    const foot = along(4 - back)
    const mh = PROP.mast * s
    push('mast', tip, deck, 0, a)
    push('mast', foot, top, 0, a, s * 0.8)
    const tipTop = [tip.x, deck + mh, tip.z] as const
    ropes.push({ a: tipTop, b: [foot.x, top + mh * 0.8, foot.z], sag: (reach + back - 10) * s * 0.08, pennants: true })
    // Stays from the outer mast's head down to the deck's sides
    for (const side of [-7, 7]) {
      const st = out(along(reach * 0.55), a + Math.PI / 2, side * s)
      ropes.push({ a: tipTop, b: [st.x, deck, st.z], sag: 0.5, pennants: false })
    }
    // A crane beside the dock, its jib out over the edge
    const ca = a + (rng() < 0.5 ? -1 : 1) * (40 * s) / R
    const crane = out(isle, ca, 0.88 * R)
    if (free(crane.x, crane.z, 50 * s) && claim(crane, 12 * s)) push('crane', crane, top, 0, ca)
    // An airship at anchor: its nose at the outer mast's head, its tail out on the wind
    if (airship) {
      const len = 420 * 0.4 * s
      if ([len, len / 2].every((d) => { const p = out(tip, a, d); return free(p.x, p.z, 60 * s) })) {
        push('airship', out(tip, a, 4), deck + mh - 4, 0, a + Math.PI, 0.4 * s)
      }
    }
    return true
  }

  const docks = (count: number, airship: boolean) => {
    let made = 0
    const start = turn()
    for (let k = 0; k < 12 && made < count; k++) {
      if (dock(start + (k * Math.PI * 2 * 5) / 12, airship && made === 0)) made++
    }
    return made
  }

  return {
    rim,
    port() {
      const docked = docks(R > 200 ? 2 : 1, rng() < 0.5)
      scatter('warehouse', docked + 1, 2, 0.3, 0.75)
      scatter('crates', 3, 2, 0.3, 0.8)
      scatter('cottage', 2, 3)
      scatter('tree', 3, 3)
      lamps(3)
    },
    village() {
      if (R > 160) scatter('customs', 1, 1, 0, 0.3)
      const n = Math.round(R / 40)
      scatter('cottage', n, 3, 0.15, 0.8)
      pond()
      scatter('tree', Math.round(n * 0.8), 3)
      scatter('pine', 2, 2, 0.6, 0.85)
      lamps(4)
      if (rng() < 0.5) docks(1, false)
    },
    garden() {
      terrace()
      terrace()
      for (let i = 0; i < 2; i++) crag(0.7, 0.88)
      pond()
      scatter('pine', 4, 2)
      scatter('tree', 4, 3)
      scatter('cottage', 1, 3)
    },
    /** An island far from the ride: a terrace or a crag and a few trees, a cottage, now and then an airship at anchor. */
    outlying() {
      if (rng() < 0.6) terrace()
      else crag(0.3, 0.6)
      scatter('pine', 2, 2)
      scatter('tree', 2, 3)
      scatter('cottage', 1, 3)
      if (rng() < 0.3) docks(1, true)
    },
    skyline: () => crag(0.2, 0.5),
    /**
     * Harbour Island: a town round the customs house by the station, warehouses on the quay by the pier, cottages, an
     * orchard and lamps strung with bunting; docks with cranes off its rim, a garden terrace, a pond.
     */
    town() {
      const square = { x: STATION.x - 160, z: STATION.z - 150, spread: 120 }
      const { x, z } = scatterIn(square, 'customs', 1)[0] ?? square
      const quay = { x: STATION.x - 60, z: STATION.z - 40, spread: 200 }
      scatterIn(quay, 'warehouse', 4, 2)
      scatterIn(quay, 'crates', 6, 2)
      scatterIn({ x, z, spread: 340 }, 'cottage', 16, 3)
      lamps(8, { x, z, spread: 200 })
      docks(3, false)
      terrace()
      pond()
      scatter('tree', 14, 3)
      scatter('pine', 6, 2, 0.6, 0.88)
    },
  }
}
