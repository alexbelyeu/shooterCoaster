import * as THREE from 'three'

// Theme Park pieces shared by the layout planner and the components that draw them.

interface Ride {
  kind: 'ferrisWheel' | 'carousel' | 'swingRide' | 'giantSwing' | 'teacups' | 'greatCarousel' | 'dropTower'
  x: number
  z: number
  radius: number
  /** Turned about y; a wheel's disc faces z without it. */
  yaw?: number
  /** Drawn this many times its size; the giant swing's `radius` is then its deck's, its chairs reaching over the rails. */
  scale?: number
  /** Named where other code finds the ride: `runaway`, the big wheel that rolls away, and `restCarousel`, where it stops (#1372). */
  role?: 'runaway' | 'restCarousel'
}

/** Placed where no pass of the level 1 track (or its towers) crosses them. */
export const RIDES: Ride[] = [
  { kind: 'ferrisWheel', x: 510, z: -90, radius: 80, role: 'runaway' },
  { kind: 'ferrisWheel', x: -636, z: 130, radius: 60 },
  // Past the top of the first hill, facing the rider who comes over it (#2412).
  { kind: 'ferrisWheel', x: 820, z: -70, radius: 120, yaw: Math.PI / 2 },
  { kind: 'carousel', x: -450, z: -220, radius: 25 },
  { kind: 'carousel', x: 220, z: 380, radius: 20 },
  { kind: 'carousel', x: 360, z: 320, radius: 20, role: 'restCarousel' },
  // Off the station straight's left, in the rider's view from the first seconds (#1206); radius: its chairs flung out.
  { kind: 'swingRide', x: -170, z: 40, radius: 20 },
  // Beside the swing ride, nearer the track (#1314).
  { kind: 'teacups', x: -80, z: 10, radius: 25 },
  // The giant swing (#2466): the straight after the camelbacks runs in under its canopy, its chairs flying round the car.
  { kind: 'giantSwing', x: -677, z: -205, radius: 85, scale: 5.3 },
]

/**
 * What the first climb passes (#2567, `liftRides.ts`), beside the promenades and over the midway, so nothing is planned round them:
 * the lift goes up through the great carousel's hollow middle (~8 s), then past the drop tower as its car falls (~9.5 s).
 */
export const LIFT_RIDES: Ride[] = [
  { kind: 'greatCarousel', x: 109, z: 150, radius: 85 },
  { kind: 'dropTower', x: 285, z: 92, radius: 9 },
]

/** The big rides the path loops through; the swing ride, the teacups and the wheel past the first hill stand off it. */
export const PATH_RIDES = RIDES.filter((r) => r.kind !== 'swingRide' && r.kind !== 'giantSwing' && r.kind !== 'teacups' && !r.yaw)

export const PALETTE = ['#ff4444', '#ffaa00', '#4488ff', '#44cc44', '#ff44ff', '#ff7a2e']

export const paletteColors = (indices: readonly number[], palette: readonly string[] = PALETTE) =>
  indices.map((i) => new THREE.Color(palette[i % palette.length]))

/** Stall footprint: x across the front (which faces the track), z front-to-back. */
export const STALL_WIDTH = 26
export const STALL_DEPTH = 16
export const ARCH_HALF_SPAN = 46
export const ARCH_BOARD_HEIGHT = 26
export const ARCH_BOARD_WIDTH = ARCH_HALF_SPAN * 2 + 6
export const ARCH_BOARD_DEPTH = 3
/** Sign board of the sign stall: centre height, centre z. */
export const SIGN_WIDTH = STALL_WIDTH - 4
export const SIGN_HEIGHT = 9
export const SIGN_Y = 23
export const SIGN_Z = STALL_DEPTH / 2 - 3
export const FLAG_DROP = 6
/** How far a tent's wall runs on under its origin, before its `scale`. */
export const TENT_SINK = 28
export const FLAG_SPACING = 4.5
export const PATH_HALF_WIDTH = 7
/** A station queue rail section's length. */
export const QUEUE_RAIL = 8

export interface Placement {
  x: number
  y: number
  z: number
  yaw: number
}

export interface Stall extends Placement {
  variant: number
  color: number
}

export interface Pole {
  x: number
  y: number
  z: number
  height: number
}

/** Parabolic sag `sag` at the middle. */
export interface Wire {
  a: [number, number, number]
  b: [number, number, number]
  sag: number
}

export interface PathRow {
  x: number
  y: number
  z: number
  nx: number
  nz: number
  /** Half its width, where it isn't PATH_HALF_WIDTH. */
  half?: number
  /** False under low track: the path stops short there. */
  open: boolean
}

/** A child's size, of a grown visitor's. */
export const CHILD_SCALE = 0.7

/** One of the fair's toy visitors (`crowd.ts`): `shirt` indexes SHIRTS, `skin` SKINS. */
export interface Visitor extends Placement {
  scale?: number
  shirt: number
  skin: number
  /** At level 1's rails: which of `buildRailFolk`'s figures they are. The rest are `buildPersonGeometry`'s. */
  figure?: number
}

export interface Arch extends Placement {
  /** World XZ of the two posts. */
  feet: readonly { x: number; z: number }[]
  boardY: number
  /** From the lower post's ground to the board top. */
  postHeight: number
  groundY: number
}

export interface ThemeParkLayout {
  arch: Arch | null
  path: PathRow[]
  stalls: Stall[]
  lightPoles: Pole[]
  lightWires: Wire[]
  bulbs: number[]
  buntingPoles: Pole[]
  buntingWires: Wire[]
  flags: Placement[]
  tents: (Placement & { color: number; scale?: number })[]
  flagPoles: (Placement & { color: number })[]
  /** Promenades along both sides of the track where it runs low (#1192), then `fairground.ts` LANES (#2907): open strips, like `path`. */
  walks: PathRow[][]
  visitors: Visitor[]
  flowerBeds: (Placement & { scale: number; color: number })[]
  /** Along the promenades (#1278): a bench, its back to the grass, with a lamp post at its end. */
  benches: Placement[]
  /** The station queue's rail sections (#1206), each QUEUE_RAIL long along its local x. */
  queueRails: Placement[]
  /** On the hillsides beside the rails from 19 to 35 s (#2861): hedged flower gardens and picnics, each laid to its slope. */
  gardens: THREE.Matrix4[]
  picnics: THREE.Matrix4[]
}

export function wirePoint(w: Wire, u: number): [number, number, number] {
  const sag = 4 * w.sag * u * (1 - u)
  return [
    w.a[0] + (w.b[0] - w.a[0]) * u,
    w.a[1] + (w.b[1] - w.a[1]) * u - sag,
    w.a[2] + (w.b[2] - w.a[2]) * u,
  ]
}
