/**
 * Grid Down (#1406), level 7's mid-run twist, pure: at the airtime crest a rooftop substation far down the street ahead
 * arcs and the city's power fails in a front that rolls out from it block by block, across the city and past the car.
 * The rider wins it back from the Helicopter (#1408): each hit on its hub relights a district under it (`relightDistrict`),
 * and its fall brings the rest back in a second front out from where it falls (`RELIGHT`).
 *
 * A point's lit amount is its block's: the block's centre's distance from the front's centre, plus a lag of its own
 * (`jitter`), against the front's radius; the block fades out over `fade` seconds as the front passes, never a blink.
 * The city's shaders compute the same thing from the same numbers (`gridLights.ts`), and the traffic on the CPU from
 * these functions. Called every frame, so nothing here allocates.
 */
import { STREET_GRID } from './config'

export const GRID_DOWN = {
  /** The level second the substation arcs: the airtime crest's beat (`cityTrack.ts` `BEATS`). */
  at: 26,
  /** The substation: on a roof by the north street the crest looks down (the crest rides west along z = -840). */
  substation: { x: -1500, y: 210, z: -900 },
  /** Seconds from the arc to the front leaving the substation. */
  lead: 0.3,
  /** The front's speed, units a second: past the car (~1500 away) in about 1.5 s, the whole city in about 4.5. */
  speed: 1000,
  /** Seconds a block takes to go out, or come back on. */
  fade: 0.45,
  /** Each block's own lag, as a share of the block pitch, so the front goes out block by block rather than as a circle. */
  jitter: 0.7,
  /** The showman's words as it goes. */
  label: 'Grid Down!',
} as const

/** The power coming back from the Helicopter's crash: faster than it went, a beat after the boss falls, called as it goes. */
export const RELIGHT = { lead: 0.5, speed: 1200, label: 'Lights On!' } as const

/**
 * A district one hub hit relights (#1408): the blocks within `radius` of the street under the Helicopter, coming on out
 * from there over `grow` s, the edge soft over `edge`. `max` is the most the state holds, at least the hub's hp
 * (`grid.test.ts`); a hit past it lights nothing new.
 */
export const DISTRICT = { radius: 560, grow: 0.6, edge: 160, max: 40 } as const

/** How dark the sky and lights go (`DUSK`) trails the car's block by this many seconds' fade either way. */
const DUSK_FADE = 1.6

/** Nothing has failed or come back. */
const NONE = -1e9

/** A front: where it started and its radius now (units), `NONE` before it starts. */
export interface Front {
  x: number
  z: number
  radius: number
}

/** A relit district: a front that stops at `DISTRICT.radius`, started at level second `at`. */
export interface District extends Front {
  at: number
}

/**
 * The grid now: the failure's front, the relight's (radius `NONE` until the boss falls) and the districts the hub hits
 * relit, the first `relit` of `districts` (all `DISTRICT.max` held from the start, so a hit allocates nothing).
 */
export interface GridState {
  down: Front
  up: Front
  districts: District[]
  relit: number
}

export function createGridState(): GridState {
  return {
    down: { x: GRID_DOWN.substation.x, z: GRID_DOWN.substation.z, radius: NONE },
    up: { x: 0, z: 0, radius: NONE },
    districts: Array.from({ length: DISTRICT.max }, () => ({ x: 0, z: 0, radius: NONE, at: 0 })),
    relit: 0,
  }
}

/** A hub hit at level second `t` with the Helicopter over (x, z): the next district comes on round there. */
export function relightDistrict(state: GridState, t: number, x: number, z: number): void {
  if (state.relit >= DISTRICT.max) return
  const d = state.districts[state.relit++]
  d.x = x
  d.z = z
  d.at = t
  d.radius = NONE
}

/** No district relit: a new run. */
export function clearDistricts(state: GridState): void {
  for (const d of state.districts) d.radius = NONE
  state.relit = 0
}

/** A district's radius at level second `t`: growing out to `DISTRICT.radius` from its hit. */
export function districtRadius(at: number, t: number): number {
  return t < at ? NONE : DISTRICT.radius * Math.min(1, (t - at) / DISTRICT.grow)
}

/** The failure's radius at level second `t`: `NONE` before the arc, 0 as the front leaves the substation, then growing. */
export function downRadius(t: number): number {
  const age = t - GRID_DOWN.at - GRID_DOWN.lead
  return t < GRID_DOWN.at ? NONE : GRID_DOWN.speed * age
}

/** The relight's radius at level second `t` when the boss fell at `fellAt` (`null`: it hasn't). */
export function upRadius(fellAt: number | null, t: number): number {
  if (fellAt === null || t < fellAt) return NONE
  return RELIGHT.speed * (t - fellAt - RELIGHT.lead)
}

/** The fade's width in units for a front of `speed`. */
export const fadeWidth = (speed: number) => speed * GRID_DOWN.fade

/** A block's own lag from its index: 0 to 1 (the shaders' `gridHash`). */
export function blockLag(ix: number, iz: number): number {
  const h = Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453
  return h - Math.floor(h)
}

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)

/** How far the front's edge has gone past the block holding (x, z), in units of its fade: 0 not reached, 1 all through. */
function passed(front: Front, x: number, z: number, width: number): number {
  const { pitch } = STREET_GRID
  const ix = Math.round(x / pitch)
  const iz = Math.round(z / pitch)
  const d = Math.hypot(ix * pitch - front.x, iz * pitch - front.z) + GRID_DOWN.jitter * pitch * blockLag(ix, iz)
  return clamp01((front.radius - d) / width)
}

/** The lit amount at (x, z): 1 powered, 0 out; the relight and the districts win over the failure. */
export function litAt(state: GridState, x: number, z: number): number {
  const out = passed(state.down, x, z, fadeWidth(GRID_DOWN.speed))
  let back = passed(state.up, x, z, fadeWidth(RELIGHT.speed))
  for (let i = 0; i < state.relit; i++) back = Math.max(back, passed(state.districts[i], x, z, DISTRICT.edge))
  return Math.max(1 - out, back)
}

/** How far the run's light has gone to the blackout's (`DUSK`) at (x, z): the car's block, on a longer fade. */
export function duskAt(state: GridState, x: number, z: number): number {
  const out = passed(state.down, x, z, GRID_DOWN.speed * DUSK_FADE)
  const back = passed(state.up, x, z, RELIGHT.speed * DUSK_FADE)
  return Math.min(out, 1 - back)
}

/** Writes level second `t`'s fronts into `state`; `fellAt` the second the boss fell and (`x`, `z`) where, or null. */
export function stepGrid(state: GridState, t: number, fellAt: number | null, x = 0, z = 0): GridState {
  state.down.radius = downRadius(t)
  state.up.radius = upRadius(fellAt, t)
  state.up.x = x
  state.up.z = z
  for (let i = 0; i < state.relit; i++) state.districts[i].radius = districtRadius(state.districts[i].at, t)
  return state
}

/**
 * The arc's flash at level second `t`, 0 to 1: one sharp strike at `at`, gone in under a second. The one bright spike
 * of the event (the blackout itself fades, so it adds no flicker).
 */
export function arcFlash(t: number): number {
  const age = t - GRID_DOWN.at
  if (age < 0 || age > 0.9) return 0
  return clamp01(Math.min(1, age / 0.04) * Math.exp(-age * 7))
}

/** The share of the city's blocks lit, out to `reach` units from the centre (the test hook's reading; not per frame). */
export function litShare(state: GridState, reach: number): number {
  const { pitch } = STREET_GRID
  const n = Math.ceil(reach / pitch)
  let lit = 0
  let all = 0
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      if (Math.hypot(i * pitch, j * pitch) > reach) continue
      lit += litAt(state, i * pitch, j * pitch)
      all++
    }
  }
  return all ? lit / all : 1
}
