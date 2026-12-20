/**
 * Grid Down (#1406), level 7's mid-run twist, pure: at the airtime crest a rooftop substation far down the street ahead
 * arcs and the city's power fails in a front that rolls out from it block by block, across the city and past the car.
 * The rider wins it back from the Helicopter (#1408): each hit on its hub relights the dark district nearest under it
 * (`relightDistrict`), a block of the skyline at a time (#2099),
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

/**
 * The power coming back from the Helicopter's crash, called as it goes: a beat after the boss falls, and fast, so the
 * whole city is back within two seconds (the run ends about two after the kill), each block on over `fade` s (#2099).
 */
export const RELIGHT = { lead: 0.3, speed: 3500, fade: 0.3, label: 'Lights On!' } as const

/**
 * A district one hub hit relights (#1408, #2099). The city is cut into districts on a square grid `span` of its reach
 * across (`layoutDistricts`: 37 of them at any reach), so the Helicopter's 18 hub hits win back about three quarters
 * of it and its fall the rest; each hit relights the dark district nearest the street under it, coming on out from the
 * district's middle over `grow` s, the edge soft over `edge`. `max` is the most the state holds, at least the hub's hp
 * and the districts laid (`grid.test.ts`); a hit past the last dark district lights nothing new.
 */
export const DISTRICT = { span: 0.3, grow: 0.6, edge: 160, max: 40 } as const

/** A district's front's full radius for a grid of `pitch`: its half diagonal plus the blocks' lag and the soft edge. */
export const districtReach = (pitch: number) => pitch * Math.SQRT1_2 + GRID_DOWN.jitter * STREET_GRID.pitch + DISTRICT.edge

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

/** A relit district: a front that stops at the grid's `districtReach`, started at level second `at`. */
export interface District extends Front {
  at: number
}

/** A district's middle on the city's grid (`layoutDistricts`), `lit` once a hub hit has taken it. */
export interface DistrictCell {
  x: number
  z: number
  lit: boolean
}

/**
 * The grid now: the failure's front, the relight's (radius `NONE` until the boss falls) and the districts the hub hits
 * relit, the first `relit` of `districts` (all `DISTRICT.max` held from the start, so a hit allocates nothing); the
 * first `cellCount` of `cells` are the city's districts, `districtPitch` apart, `districtRadius` how far each one's front
 * reaches.
 */
export interface GridState {
  down: Front
  up: Front
  districts: District[]
  relit: number
  cells: DistrictCell[]
  cellCount: number
  districtPitch: number
  districtRadius: number
}

export function createGridState(): GridState {
  return {
    down: { x: GRID_DOWN.substation.x, z: GRID_DOWN.substation.z, radius: NONE },
    up: { x: 0, z: 0, radius: NONE },
    districts: Array.from({ length: DISTRICT.max }, () => ({ x: 0, z: 0, radius: NONE, at: 0 })),
    relit: 0,
    cells: Array.from({ length: DISTRICT.max }, () => ({ x: 0, z: 0, lit: false })),
    cellCount: 0,
    districtPitch: 0,
    districtRadius: 0,
  }
}

/**
 * Cuts the city out to `reach` from its centre into districts: a square grid of pitch `DISTRICT.span * reach`, its
 * cells kept where their middle is within the reach (at most `DISTRICT.max`). Once per level, not per frame.
 */
export function layoutDistricts(state: GridState, reach: number): void {
  const pitch = DISTRICT.span * reach
  const n = Math.ceil(reach / pitch)
  let count = 0
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const x = i * pitch
      const z = j * pitch
      if (Math.hypot(x, z) > reach || count >= DISTRICT.max) continue
      const cell = state.cells[count++]
      cell.x = x
      cell.z = z
      cell.lit = false
    }
  }
  state.cellCount = count
  state.districtPitch = pitch
  state.districtRadius = districtReach(pitch)
  clearDistricts(state)
}

/** The five points a district is judged by: its middle and a third of the way to each side. */
const SAMPLES = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/** How many of a district's five points no relit district's front will reach (its blocks' lag left out). */
function darkPoints(state: GridState, cell: DistrictCell, pitch: number): number {
  const reach = state.districtRadius - DISTRICT.edge
  let dark = 0
  for (const [sx, sz] of SAMPLES) {
    const x = cell.x + (sx * pitch) / 3
    const z = cell.z + (sz * pitch) / 3
    let lit = false
    for (let i = 0; i < state.relit && !lit; i++) lit = Math.hypot(state.districts[i].x - x, state.districts[i].z - z) < reach
    if (!lit) dark++
  }
  return dark
}

/**
 * A hub hit at level second `t` with the Helicopter over (x, z): the dark district nearest there comes on, out from its
 * middle. The darkest first: one its lit neighbours already reach (fewer than four of its five points dark) only when no
 * darker one is left, so every hit wins back a block of its own. Nothing new once every district is lit (or none was laid).
 */
export function relightDistrict(state: GridState, t: number, x: number, z: number): void {
  if (state.relit >= DISTRICT.max) return
  const pitch = state.districtPitch
  let best = -1
  let bestScore = Infinity
  for (let i = 0; i < state.cellCount; i++) {
    const c = state.cells[i]
    if (c.lit) continue
    const dark = darkPoints(state, c, pitch)
    if (dark === 0) continue
    const score = Math.hypot(c.x - x, c.z - z) + (5 - Math.max(dark, 3)) * 1e6
    if (score < bestScore) {
      best = i
      bestScore = score
    }
  }
  if (best < 0) return
  const cell = state.cells[best]
  cell.lit = true
  const d = state.districts[state.relit++]
  d.x = cell.x
  d.z = cell.z
  d.at = t
  d.radius = NONE
}

/** No district relit: a new run. */
export function clearDistricts(state: GridState): void {
  for (const d of state.districts) d.radius = NONE
  for (const c of state.cells) c.lit = false
  state.relit = 0
}

/** A district's radius at level second `t`: growing out to `full` from its hit. */
export function districtRadius(at: number, t: number, full: number): number {
  return t < at ? NONE : full * Math.min(1, (t - at) / DISTRICT.grow)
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

/** The fade's width in units for a front of `speed` whose blocks each take `fade` s. */
export const fadeWidth = (speed: number, fade: number = GRID_DOWN.fade) => speed * fade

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
  let back = passed(state.up, x, z, fadeWidth(RELIGHT.speed, RELIGHT.fade))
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
  for (let i = 0; i < state.relit; i++) state.districts[i].radius = districtRadius(state.districts[i].at, t, state.districtRadius)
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
