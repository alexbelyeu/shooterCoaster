import type { ArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { createRng, type Rng } from '@/utils/rng'
import { LIGHTHOUSE, MAST, STATION } from './config'
import type { Island, SkyLayout } from './skyLayout'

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
}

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

type IsleKind = 'port' | 'village' | 'garden'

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
  const dress = (isle: Island, n: number) => {
    const d = new Dresser(isle, rng, props, ropes, (x, z, r) => clearOfRide(x, z, r) && (n > 0 || harbourFree(x, z, r)))
    d.rim(n >= layout.skyline ? 0.4 : 1)
    if (n === 0) return d.town()
    if (n >= layout.skyline) return d.skyline()
    if (index.near(isle.x, isle.z, isle.radius + RIDE_SEEN)) {
      const kinds: IsleKind[] = ['port', 'village', 'garden']
      // The waterfall's island is a garden; the rest take turns, so the ride passes each kind
      const kind = n === 1 ? 'garden' : kinds[rideIsles++ % 3]
      d[kind]()
    } else d.outlying()
  }
  layout.islands.forEach((isle, n) => {
    const propCount = props.length
    const ropeCount = ropes.length
    dress(isle, n)
    if (bare.includes(n)) {
      props.length = propCount
      ropes.length = ropeCount
    }
  })
  return { props, ropes }
}

/** Places one island's props, each clear of the others, the rails and (on Harbour Island) the harbour's own. */
class Dresser {
  /** The island's size against a mid-sized one: props on a big island are a little bigger. */
  private readonly s: number
  private readonly taken: { x: number; z: number; r: number }[] = []

  constructor(
    private readonly isle: Island,
    private readonly rng: Rng,
    private readonly props: Prop[],
    private readonly ropes: Rope[],
    private readonly free: (x: number, z: number, r: number) => boolean,
  ) {
    this.s = Math.min(1.25, Math.max(0.75, isle.radius / 220))
  }

  private range(a: number, b: number): number {
    return a + this.rng() * (b - a)
  }

  /** A point `d` (in radii) out from the island's middle on bearing `a`. */
  private at(a: number, d: number): { x: number; z: number } {
    return { x: this.isle.x + Math.sin(a) * d * this.isle.radius, z: this.isle.z + Math.cos(a) * d * this.isle.radius }
  }

  private fits(x: number, z: number, r: number): boolean {
    return this.free(x, z, r) && this.taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r)
  }

  private push(kind: PropKind, x: number, y: number, z: number, o: Partial<Pick<Prop, 'yaw' | 'scale' | 'height' | 'variant'>> = {}): Prop {
    const p: Prop = { kind, x, y, z, yaw: o.yaw ?? this.rng() * Math.PI * 2, scale: o.scale ?? this.s, height: o.height ?? 0, variant: o.variant ?? 0 }
    this.props.push(p)
    return p
  }

  /**
   * A footprint for `kind` on the turf between `from` and `to` radii out (or within `spread` of `near`), clear of the
   * rest, or null after a few tries. Taken once found.
   */
  private spot(r: number, from = 0, to = 0.82, near?: { x: number; z: number; spread: number }): { x: number; z: number } | null {
    const reach = this.isle.radius * 0.9 - r
    for (let k = 0; k < 24; k++) {
      let p: { x: number; z: number }
      if (near) {
        const a = this.rng() * Math.PI * 2
        const d = Math.sqrt(this.rng()) * near.spread
        p = { x: near.x + Math.sin(a) * d, z: near.z + Math.cos(a) * d }
      } else p = this.at(this.rng() * Math.PI * 2, this.range(from, to))
      if (Math.hypot(p.x - this.isle.x, p.z - this.isle.z) > reach) continue
      if (!this.fits(p.x, p.z, r)) continue
      this.taken.push({ ...p, r })
      return p
    }
    return null
  }

  /** Put `count` of `kind` on the turf (or near a point), each with its colourway picked from `variants`. */
  private scatter(kind: PropKind, count: number, variants = 1, from = 0, to = 0.82, near?: { x: number; z: number; spread: number }): Prop[] {
    const out: Prop[] = []
    for (let i = 0; i < count; i++) {
      const p = this.spot((FOOT[kind] ?? 6) * this.s, from, to, near)
      if (p) out.push(this.push(kind, p.x, this.isle.top, p.z, { variant: Math.floor(this.rng() * variants) }))
    }
    return out
  }

  /** The rocky rim and what hangs off the keel: boulders and crags on the edge, roots and vines under it (`share` of a full set). */
  rim(share: number): void {
    const { radius: R, top } = this.isle
    const roots = Math.round((8 + R / 25) * share)
    for (let i = 0; i < roots; i++) {
      const a = this.rng() * Math.PI * 2
      const vine = this.rng() < 0.4
      const p = this.at(a, vine ? 0.955 : this.range(0.5, 0.7))
      // A vine past the rim must clear the drop off Harbour Island's edge
      if (!this.free(p.x, p.z, 6)) continue
      const y = vine ? top - R * 0.02 : top - R * this.range(0.12, 0.2)
      this.push('root', p.x, y, p.z, { height: R * (vine ? this.range(0.08, 0.16) : this.range(0.18, 0.4)), scale: 1, variant: vine ? 1 : 0 })
    }
    const crags = Math.round((R / 150) * share)
    for (let i = 0; i < crags; i++) this.crag(this.range(0.78, 0.9))
  }

  private crag(d: number): void {
    const w = this.range(12, 26) * this.s
    const p = this.at(this.rng() * Math.PI * 2, d)
    if (!this.fits(p.x, p.z, w)) return
    this.taken.push({ ...p, r: w })
    this.push('crag', p.x, this.isle.top, p.z, { scale: w, height: this.range(20, 70) * this.s, variant: Math.floor(this.rng() * 2) })
  }

  /** A raised terrace, turf on stone, with trees (or a cottage) on its top; a smaller one on it for a big island. */
  private terrace(tier = 0, base: { x: number; z: number; y: number; r: number } | null = null): void {
    const R = this.isle.radius
    const r = base ? base.r * this.range(0.45, 0.6) : R * this.range(0.2, 0.34)
    let p: { x: number; z: number } | null
    if (base) p = { x: base.x + this.range(-0.2, 0.2) * base.r, z: base.z + this.range(-0.2, 0.2) * base.r }
    else p = this.spot(r, 0, 0.86 - r / R)
    if (!p) return
    const y = (base?.y ?? this.isle.top) + this.range(12, 36) * this.s
    this.push('terrace', p.x, base?.y ?? this.isle.top, p.z, { scale: r, height: y - (base?.y ?? this.isle.top), variant: tier })
    if (tier === 0 && r > 70 && this.rng() < 0.6) return this.terrace(1, { ...p, y, r })
    // What stands on its top, inside its edge
    const trees = Math.max(1, Math.round(r / 28))
    for (let i = 0; i < trees; i++) {
      const a = this.rng() * Math.PI * 2
      const d = Math.sqrt(this.rng()) * Math.max(0, r - 14 * this.s)
      this.push(this.rng() < 0.5 ? 'pine' : 'tree', p.x + Math.sin(a) * d, y, p.z + Math.cos(a) * d, { variant: Math.floor(this.rng() * 3) })
    }
  }

  private pond(): void {
    const r = this.isle.radius * this.range(0.08, 0.13)
    const p = this.spot(r + 6, 0.1, 0.7)
    if (!p) return
    this.push('pond', p.x, this.isle.top, p.z, { scale: r, height: 1.4 })
    this.scatter('tree', 2, 3, 0, 0, { ...p, spread: r + 24 * this.s })
  }

  /** Lamps, with bunting strung between neighbours. */
  private lamps(count: number, near?: { x: number; z: number; spread: number }): void {
    const lit = this.scatter('lamp', count, 1, 0.1, 0.8, near)
    const h = PROP.lamp * this.s
    for (let i = 1; i < lit.length; i++) {
      const [p, q] = [lit[i - 1], lit[i]]
      const span = Math.hypot(p.x - q.x, p.z - q.z)
      if (span > 30 && span < 110) this.ropes.push({ a: [p.x, p.y + h, p.z], b: [q.x, q.y + h, q.z], sag: span * 0.08, pennants: true })
    }
  }

  /**
   * A dock off the rim on bearing `a`: the deck from the turf out over the edge, crates on it, a mast at each end rigged
   * with bunting and stays, a crane beside it, and sometimes an airship at anchor off its outer mast.
   */
  private dock(a: number, airship: boolean): boolean {
    const { top } = this.isle
    const s = this.s
    const root = this.at(a, 0.92)
    const out = (d: number) => ({ x: root.x + Math.sin(a) * d * s, z: root.z + Math.cos(a) * d * s })
    for (const d of [-PROP.dock.back, 0, PROP.dock.out / 2, PROP.dock.out]) {
      const p = out(d)
      if (!this.free(p.x, p.z, 12 * s)) return false
    }
    const inner = out(-PROP.dock.back)
    if (!this.fits(inner.x, inner.z, 14 * s)) return false
    this.taken.push({ ...inner, r: 14 * s })
    const deck = top + PROP.dock.deck * s
    this.push('dock', root.x, top, root.z, { yaw: a })
    const crates = out(PROP.dock.out * 0.35)
    this.push('crates', crates.x, deck, crates.z, { yaw: a + this.range(-0.4, 0.4), variant: Math.floor(this.rng() * 2) })
    const tip = out(PROP.dock.out - 6)
    const foot = out(-PROP.dock.back + 4)
    const mh = PROP.mast * s
    this.push('mast', tip.x, deck, tip.z, { yaw: a })
    this.push('mast', foot.x, top, foot.z, { yaw: a, scale: s * 0.8 })
    const tipTop = [tip.x, deck + mh, tip.z] as const
    const footTop = [foot.x, top + mh * 0.8, foot.z] as const
    const span = Math.hypot(tip.x - foot.x, tip.z - foot.z)
    this.ropes.push({ a: tipTop, b: footTop, sag: span * 0.08, pennants: true })
    // Stays from the outer mast's head down to the deck's sides
    for (const side of [-1, 1]) {
      const st = out(PROP.dock.out * 0.55)
      const sx = st.x + Math.cos(a) * side * 7 * s
      const sz = st.z - Math.sin(a) * side * 7 * s
      this.ropes.push({ a: tipTop, b: [sx, deck, sz], sag: 0.5, pennants: false })
    }
    // A crane beside the dock, its jib out over the edge
    const ca = a + (this.rng() < 0.5 ? -1 : 1) * (40 * s) / this.isle.radius
    const crane = this.at(ca, 0.88)
    if (this.free(crane.x, crane.z, 50 * s) && this.fits(crane.x, crane.z, 12 * s)) {
      this.taken.push({ ...crane, r: 12 * s })
      this.push('crane', crane.x, top, crane.z, { yaw: ca })
    }
    // An airship at anchor: its nose at the outer mast's head, its tail out on the wind
    if (airship) {
      const len = 420 * 0.4 * s
      const far = { x: tip.x + Math.sin(a) * len, z: tip.z + Math.cos(a) * len }
      if (this.free(far.x, far.z, 60 * s) && this.free((far.x + tip.x) / 2, (far.z + tip.z) / 2, 60 * s)) {
        this.push('airship', tip.x + Math.sin(a) * 4, deck + mh - 4, tip.z + Math.cos(a) * 4, { yaw: a + Math.PI, scale: 0.4 * s })
      }
    }
    return true
  }

  /** Docks on up to `count` bearings round the rim, the first that fit. */
  private docks(count: number, airship: boolean): number {
    let made = 0
    const start = this.rng() * Math.PI * 2
    for (let k = 0; k < 12 && made < count; k++) {
      if (this.dock(start + (k * Math.PI * 2 * 5) / 12, airship && made === 0)) made++
    }
    return made
  }

  port(): void {
    const docked = this.docks(this.isle.radius > 200 ? 2 : 1, this.rng() < 0.5)
    this.scatter('warehouse', docked + 1, 2, 0.3, 0.75)
    this.scatter('crates', 3, 2, 0.3, 0.8)
    this.scatter('cottage', 2, 3)
    this.scatter('tree', 3, 3)
    this.lamps(3)
  }

  village(): void {
    if (this.isle.radius > 160) this.scatter('customs', 1, 1, 0, 0.3)
    const n = Math.round(this.isle.radius / 40)
    this.scatter('cottage', n, 3, 0.15, 0.8)
    this.pond()
    this.scatter('tree', Math.round(n * 0.8), 3)
    this.scatter('pine', 2, 2, 0.6, 0.85)
    this.lamps(4)
    if (this.rng() < 0.5) this.docks(1, false)
  }

  garden(): void {
    this.terrace()
    this.terrace()
    for (let i = 0; i < 2; i++) this.crag(this.range(0.7, 0.88))
    this.pond()
    this.scatter('pine', 4, 2)
    this.scatter('tree', 4, 3)
    this.scatter('cottage', 1, 3)
  }

  /** An island far from the ride: a terrace or a crag and a few trees, a cottage, now and then an airship at anchor. */
  outlying(): void {
    if (this.rng() < 0.6) this.terrace()
    else this.crag(this.range(0.3, 0.6))
    this.scatter('pine', 2, 2)
    this.scatter('tree', 2, 3)
    this.scatter('cottage', 1, 3)
    if (this.rng() < 0.3) this.docks(1, true)
  }

  /** The skyline's: a crag, seen through the fog. */
  skyline(): void {
    this.crag(this.range(0.2, 0.5))
  }

  /**
   * Harbour Island: a town round the customs house by the station, warehouses on the quay by the pier, cottages, an
   * orchard and lamps strung with bunting; docks with cranes off its rim, a garden terrace, a pond.
   */
  town(): void {
    const square = { x: STATION.x - 160, z: STATION.z - 150, spread: 120 }
    const [customs] = this.scatter('customs', 1, 1, 0, 0, square)
    const centre = customs ?? square
    this.scatter('warehouse', 4, 2, 0, 0, { x: STATION.x - 60, z: STATION.z - 40, spread: 200 })
    this.scatter('crates', 6, 2, 0, 0, { x: STATION.x - 60, z: STATION.z - 40, spread: 200 })
    this.scatter('cottage', 16, 3, 0, 0, { x: centre.x, z: centre.z, spread: 340 })
    this.lamps(8, { x: centre.x, z: centre.z, spread: 200 })
    this.docks(3, false)
    this.terrace()
    this.pond()
    this.scatter('tree', 14, 3)
    this.scatter('pine', 6, 2, 0.6, 0.88)
  }
}
