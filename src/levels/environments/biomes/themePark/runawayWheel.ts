/**
 * Level 1's mid-run twist (#1372): the big Ferris wheel's axle gives at 30 s, the wheel drops off its stand, swings round and
 * rolls south through the midway behind the first drop, tipping the stalls in its way, and comes to rest against the
 * carousel by 40 s, its gondolas spilling prize balloons on the way. A scripted roll on ride distance (like Ocean's whale,
 * `whaleBreach.ts`), so it plays the same every run, in the review and in `npm run clip`, and a pause holds it.
 * The plan (its path, timing and the stalls it reaches) is here; the per-frame pose is `runawayWheel.hot.ts`.
 */
import { CatmullRomCurve3, Vector3 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { bulbsAlong } from './layout'
import { RIDES, STALL_DEPTH, STALL_WIDTH, type Stall, type ThemeParkLayout } from './parkSpec'

function ride(role: 'runaway' | 'restCarousel') {
  const r = RIDES.find((x) => x.role === role)
  if (!r) throw new Error(`parkSpec RIDES has no ${role} ride`)
  return r
}

/** The park's biggest Ferris wheel, the one that runs away. */
export const RUNAWAY_WHEEL = ride('runaway')
/** The carousel it comes to rest against: south of the first drop, in front of the rider on the second lift. */
export const REST_CAROUSEL = ride('restCarousel')

/** `FerrisWheel.tsx`'s hub on its stand, above the ground. */
export const STAND_HUB = RUNAWAY_WHEEL.radius + 10
/** Rolling on its rim (the rim's tube): the hub above the ground. */
export const ROLL_HUB = RUNAWAY_WHEEL.radius + 1.5
/** Half the wheel's thickness with its gondolas, across its plane. */
export const WHEEL_HALF_WIDTH = 8
/** Where the carousel's roof edge stands (`Carousel.tsx`'s cone: radius + 5, its rim 32 up). */
const CAROUSEL_ROOF = { overhang: 5, y: 32 }

export const RUNAWAY = {
  /** Level seconds at the ride's own pace: the axle gives, and the wheel is at rest. */
  snapSeconds: 30,
  restSeconds: 39.5,
  /** The roll's phase spent dropping off the stand and swinging round onto its path. */
  snap: 0.08,
  /** Radians of side-to-side wobble while it rolls, one sway per `wobbleLength` units, dying away as it slows. */
  wobble: 0.07,
  wobbleLength: 140,
  /** Tipped onto the carousel at rest, and the empty stand's lean once the wheel has gone. */
  restLean: 0.14,
  standLean: 0.12,
  /** Units of the wheel's travel over which a stall it reaches goes over. */
  tipLength: 45,
  /** Radians a tipped stall ends at, on its back. */
  tipAngle: 1.35,
} as const

/** Its path in plan, from the stand, south past the drop's foot and through the midway's east row, to the carousel. */
const WAYPOINTS: readonly [number, number][] = [
  [RUNAWAY_WHEEL.x, RUNAWAY_WHEEL.z],
  [507, 30],
  [490, 110],
  [428, 182],
]

const SAMPLES = 96

/** The path, sampled evenly by length: plan positions and unit headings. */
export interface RollPath {
  x: Float64Array
  z: Float64Array
  dirX: Float64Array
  dirZ: Float64Array
  length: number
}

/** A stall in the wheel's way: its index in the layout's `stalls`, the travel at which the wheel's rim reaches it, and which way it falls. */
export interface StallHit {
  index: number
  at: number
  dirX: number
  dirZ: number
}

export interface RunawayRoll {
  /** Ride distance at the snap and at rest. */
  from: number
  to: number
  path: RollPath
  hits: StallHit[]
}

/** Plan distance from the hub at which the rim, coming in at the carousel's roof edge, touches it. */
function restReach(): number {
  const r = RUNAWAY_WHEEL.radius
  const h = Math.min(r, CAROUSEL_ROOF.y)
  return REST_CAROUSEL.radius + CAROUSEL_ROOF.overhang + Math.sqrt(r * r - (r - h) ** 2)
}

/** Where its hub comes to rest in plan, against the carousel: what the results orbit circles (`index.ts` `hero.results`). */
export function restSpot(path: RollPath): { x: number; z: number } {
  return { x: path.x[SAMPLES], z: path.z[SAMPLES] }
}

export function rollPath(): RollPath {
  const [lx, lz] = WAYPOINTS[WAYPOINTS.length - 1]
  const ax = REST_CAROUSEL.x - lx
  const az = REST_CAROUSEL.z - lz
  const reach = restReach()
  const d = Math.hypot(ax, az)
  const rest = new Vector3(REST_CAROUSEL.x - (ax / d) * reach, 0, REST_CAROUSEL.z - (az / d) * reach)
  const curve = new CatmullRomCurve3([...WAYPOINTS.map(([x, z]) => new Vector3(x, 0, z)), rest], false, 'centripetal')
  const path: RollPath = {
    x: new Float64Array(SAMPLES + 1),
    z: new Float64Array(SAMPLES + 1),
    dirX: new Float64Array(SAMPLES + 1),
    dirZ: new Float64Array(SAMPLES + 1),
    length: curve.getLength(),
  }
  for (let i = 0; i <= SAMPLES; i++) {
    const p = curve.getPointAt(i / SAMPLES)
    const t = curve.getTangentAt(i / SAMPLES)
    const h = Math.hypot(t.x, t.z) || 1
    path.x[i] = p.x
    path.z[i] = p.z
    path.dirX[i] = t.x / h
    path.dirZ[i] = t.z / h
  }
  return path
}

/**
 * The stalls whose footprint the wheel's plane sweeps through, each with the travel at which its rim reaches the stall's
 * near side (the rim at a stall's height runs about 0.8 radius ahead of the hub). Pure in the path, so the midway can leave
 * them out of its static instances without knowing the ride's speeds.
 */
export function stallHits(path: RollPath, stalls: readonly Stall[]): StallHit[] {
  const reach = STALL_WIDTH / 2 + WHEEL_HALF_WIDTH
  const lead = 0.8 * RUNAWAY_WHEEL.radius + STALL_DEPTH / 2
  const step = path.length / SAMPLES
  const hits: StallHit[] = []
  stalls.forEach((s, index) => {
    let best = Infinity
    let at = 0
    for (let i = 0; i <= SAMPLES; i++) {
      const d = Math.hypot(s.x - path.x[i], s.z - path.z[i])
      if (d < best) [best, at] = [d, i]
    }
    if (best > reach || at === 0 || at === SAMPLES) return
    hits.push({ index, at: Math.max(0, at * step - lead), dirX: path.dirX[at], dirZ: path.dirZ[at] })
  })
  return hits.sort((a, b) => a.at - b.at)
}

/**
 * The park as the static midway draws it: without the stalls in the wheel's way (`RunawayWheel.tsx` draws and tips them),
 * their marquee bulbs or their shadows.
 */
export function standingMidway(layout: ThemeParkLayout): ThemeParkLayout {
  const hit = new Set(stallHits(rollPath(), layout.stalls).map((h) => h.index))
  const stalls = layout.stalls.filter((_s, i) => !hit.has(i))
  return { ...layout, stalls, bulbs: bulbsAlong(layout.lightWires, stalls, layout.arch) }
}

/** The roll timed on the ride: from the snap to rest, at the ride's own pace. */
export function runawayRoll(table: ArcTable, speeds: RideSpeeds, stalls: readonly Stall[]): RunawayRoll {
  const profile = rideProfile(table, speeds, RUNAWAY.restSeconds)
  const path = rollPath()
  return {
    from: riddenBetween(profile, 0, RUNAWAY.snapSeconds),
    to: riddenBetween(profile, 0, RUNAWAY.restSeconds),
    path,
    hits: stallHits(path, stalls),
  }
}
