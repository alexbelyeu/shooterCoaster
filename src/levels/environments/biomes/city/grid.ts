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
import { clamp01, smoothstep } from '@/utils/ease'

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
 * The power coming back from the Helicopter's crash, called as it goes: a beat after the boss falls, and fast enough that
 * the whole city is back within two seconds, before the run ends (#2099).
 */
export const RELIGHT = { lead: 0.3, speed: 3500, label: 'Lights On!' } as const

/**
 * The districts hub hits relight (#1408, #2099): a square grid `span` of the city's reach across (37 at any reach, so the
 * hub's 12 hp win back about two thirds of it), each coming on over `grow` s; `max` is the uniform array's length.
 */
export const DISTRICT = { span: 0.3, grow: 0.6, edge: 160, max: 40 } as const

/** A district's front's full radius for a grid of `pitch`: its half diagonal plus the blocks' lag and the soft edge. */
const districtReach = (pitch: number) => pitch * Math.SQRT1_2 + GRID_DOWN.jitter * STREET_GRID.pitch + DISTRICT.edge

export interface Surge {
  /** The level second it starts (`Infinity`: not yet). */
  at: number
  /** The seconds it has, `SURGE.life` by default. */
  life?: number
  x: number
  z: number
  size: number
  color: readonly [number, number, number]
}

/**
 * The surges (#2461): with the grid failing, transformers ahead of the car overload one after another. The blocks within `radius`
 * swell up lit, the blast throws its colour (linear RGB) on the walls and street round it, and they die again. Each stands
 * where the helix looks as it peaks, on a street corner; the colours keep off the drones' cyan. One of size `SKY` goes
 * up behind the skyline (#2474): it lights the sky and leaves the walls dark against it, the street ones' picture inside out.
 * Three of those come before the helix (#3152), where an upright phone had one picture for five to seven seconds: the grid's first
 * signs of strain, down the launch's avenue and ahead of the lift, and the substation burning on behind its arc.
 */
const SKY = 10
export const SURGES: readonly Surge[] = [
  { at: 2, x: 1500, z: 600, size: SKY, color: [1, 0.2, 0.45] },
  { at: 10, life: 3.4, x: -120, z: -1500, size: SKY, color: [1.6, 0.72, 0.16] },
  { at: 26.1, x: -2000, z: -900, size: SKY, color: [1, 1.15, 1.45] },
  { at: 28.5, x: -600, z: -960, size: 1, color: [1, 0.45, 0.1] },
  { at: 30.9, x: -1080, z: -1080, size: 1, color: [0.25, 1, 0.4] },
  { at: 33.3, x: 0, z: 600, size: SKY, color: [1, 0.45, 0.1] },
  { at: 35.7, x: -600, z: -840, size: 1, color: [1, 0.2, 0.45] },
  { at: 38.1, x: -2400, z: -360, size: SKY, color: [0.25, 1, 0.4] },
]
/** The seconds a surge has (one is out as the next starts), its swell up and down (slow, never a blink), and its reach in units. */
export const SURGE = { life: 2.4, rise: 0.6, fall: 0.7, radius: 300 } as const

/** How dark the sky and lights go (`DUSK`) trails the car's block by this many seconds' fade either way. */
const DUSK_FADE = 1.6

/**
 * The substation's smoke over the Sunrise Ride's sun: on the lift (#3180) and as its arc strikes (#3205). Against the bright sky the surge
 * behind each alone left the picture still.
 */
export const SMOKE = { puffs: [{ from: 10.1, to: 13.2 }, { from: GRID_DOWN.at, to: 29.4 }], fade: 0.8 } as const

/**
 * And it blows off the sun as the Helicopter comes (#3302): `left` of the blackout's dark stays in the sky, so he fights against
 * the sunrise with the city under him still out, and over the rooftop circuit (`out`) the sun is all the way through for a rider he is still up on.
 */
export const SMOKE_CLEARS = { from: 40, to: 45, left: 0.5, out: { from: 53.5, to: 55.5 } } as const

/** The Helicopter's searchlight, shot out, sets off a last surge `beyond` units behind it (#3139): else an upright phone has one picture for its whole fight. */
export const LAMP_SURGE = { beyond: 2400, color: [0.25, 1, 0.4] } as const

/**
 * "Lockdown!" (#2291): from this level second, on the street up to the deck, the red signals round the highway come on
 * (`highwayGeometry.ts`). Slow-mo holds level time back, up to a second by the wave's banner at 22 s, so it is early.
 */
export const LOCKDOWN_AT = 20.2

/** Nothing has failed or come back. */
const NONE = -1e9

/** A front: where it started and its radius now (units), `NONE` before it starts. */
export interface Front {
  x: number
  z: number
  radius: number
}

/** A district: its front grows out to the grid's `districtReach` from level second `at` (`Infinity`: not relit). */
export interface District extends Front {
  at: number
}

/**
 * The grid now: the failure's front, the relight's (radius `NONE` until the boss falls) and the city's districts, the
 * first `cellCount` of `districts` (all `DISTRICT.max` held from the start, so a hit allocates nothing), `relit` of them
 * lit since `firstAt`.
 */
export interface GridState {
  down: Front
  up: Front
  /** The surge now and its level, 0 to 1. */
  surge: Surge
  surgeLevel: number
  /** The searchlight's surge (`at` is `Infinity` while it is still lit). */
  lampSurge: Surge
  districts: District[]
  cellCount: number
  pitch: number
  relit: number
  firstAt: number
}

export function createGridState(): GridState {
  return {
    down: { x: GRID_DOWN.substation.x, z: GRID_DOWN.substation.z, radius: NONE },
    up: { x: 0, z: 0, radius: NONE },
    surge: SURGES[0],
    surgeLevel: 0,
    lampSurge: { x: 0, z: 0, size: SKY, color: LAMP_SURGE.color, at: Infinity },
    districts: Array.from({ length: DISTRICT.max }, () => ({ x: 0, z: 0, radius: NONE, at: Infinity })),
    cellCount: 0,
    pitch: 0,
    relit: 0,
    firstAt: Infinity,
  }
}

/** Cuts the city out to `reach` into districts: the cells of a grid of pitch `DISTRICT.span * reach` whose middle is in reach. */
export function layoutDistricts(state: GridState, reach: number): void {
  const pitch = DISTRICT.span * reach
  const n = Math.ceil(1 / DISTRICT.span)
  let count = 0
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      if (Math.hypot(i, j) * pitch > reach || count >= DISTRICT.max) continue
      const d = state.districts[count++]
      d.x = i * pitch
      d.z = j * pitch
    }
  }
  state.cellCount = count
  state.pitch = pitch
  clearDistricts(state)
}

/**
 * A hub hit at level second `t` with the Helicopter over (x, z): the nearest dark district with the fewest lit neighbours
 * comes on (nearest alone lit 57% of the city at the review's kill, as hits filled the gaps between lit ones).
 */
export function relightDistrict(state: GridState, t: number, x: number, z: number): void {
  const { districts, pitch } = state
  let best: District | null = null
  let bestScore = Infinity
  for (let i = 0; i < state.cellCount; i++) {
    const c = districts[i]
    if (c.at !== Infinity) continue
    let score = Math.hypot(c.x - x, c.z - z)
    for (let j = 0; j < state.cellCount; j++) {
      if (districts[j].at !== Infinity && Math.hypot(districts[j].x - c.x, districts[j].z - c.z) < 1.1 * pitch) score += 1e6
    }
    if (score < bestScore) {
      best = c
      bestScore = score
    }
  }
  if (!best) return
  best.at = t
  if (state.relit++ === 0) state.firstAt = t
}

/** The searchlight went out at level second `t` over (x, z), seen from (eyeX, eyeZ). */
export function strikeLampSurge(state: GridState, t: number, x: number, z: number, eyeX: number, eyeZ: number): void {
  const { lampSurge } = state
  const share = LAMP_SURGE.beyond / (Math.hypot(x - eyeX, z - eyeZ) || 1)
  lampSurge.x = x + (x - eyeX) * share
  lampSurge.z = z + (z - eyeZ) * share
  lampSurge.at = t
}

/** No district relit: a new run. */
export function clearDistricts(state: GridState): void {
  for (const d of state.districts) {
    d.radius = NONE
    d.at = Infinity
  }
  state.relit = 0
  state.firstAt = Infinity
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

/** The fade's width in units for a front of `speed`. */
export const fadeWidth = (speed: number) => speed * GRID_DOWN.fade

/** A block's own lag from its index: 0 to 1 (the shaders' `gridHash`). */
export function blockLag(ix: number, iz: number): number {
  const h = Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453
  return h - Math.floor(h)
}


/** How far the front's edge has gone past the block holding (x, z), in units of its fade: 0 not reached, 1 all through. */
function passed(front: Front, x: number, z: number, width: number): number {
  const { pitch } = STREET_GRID
  const ix = Math.round(x / pitch)
  const iz = Math.round(z / pitch)
  const d = Math.hypot(ix * pitch - front.x, iz * pitch - front.z) + GRID_DOWN.jitter * pitch * blockLag(ix, iz)
  return clamp01((front.radius - d) / width)
}

/** A surge's level `age` seconds after it starts, 0 to 1. */
export function surgeLevel(age: number, life: number = SURGE.life): number {
  return clamp01(Math.min(age / SURGE.rise, (life - age) / SURGE.fall))
}

/** The lit amount at (x, z): 1 powered, 0 out; the relight and the districts win over the failure. A surge is only
 * the shaders' (`gridLights.ts`): the grid is still down, so the traffic stands through it. */
export function litAt(state: GridState, x: number, z: number): number {
  const out = passed(state.down, x, z, fadeWidth(GRID_DOWN.speed))
  let back = passed(state.up, x, z, fadeWidth(RELIGHT.speed))
  for (let i = 0; i < state.cellCount; i++) back = Math.max(back, passed(state.districts[i], x, z, DISTRICT.edge))
  return Math.max(1 - out, back)
}

/** How far the run's light has gone to the blackout's (`DUSK`) at (x, z): the car's block, on a longer fade. */
export function duskAt(state: GridState, x: number, z: number): number {
  const out = passed(state.down, x, z, GRID_DOWN.speed * DUSK_FADE)
  const back = passed(state.up, x, z, RELIGHT.speed * DUSK_FADE)
  return Math.min(out, 1 - back)
}

export function smokeAt(t: number): number {
  const { from, to } = SMOKE.puffs[t < SMOKE.puffs[1].from ? 0 : 1]
  return smoothstep(Math.min(t - from, to - t) / SMOKE.fade)
}

/** The share of the blackout's dark the Sunrise Ride's sky keeps at level second `t` (`SMOKE_CLEARS`). */
export function smokeLeft(t: number): number {
  const { from, to, left, out } = SMOKE_CLEARS
  const clearing = 1 - (1 - left) * smoothstep((t - from) / (to - from))
  return clearing * (1 - smoothstep((t - out.from) / (out.to - out.from)))
}

/** Writes level second `t`'s fronts into `state`; `fellAt` the second the boss fell and (`x`, `z`) where, or null. */
export function stepGrid(state: GridState, t: number, fellAt: number | null, x = 0, z = 0): GridState {
  state.down.radius = downRadius(t)
  state.up.radius = upRadius(fellAt, t)
  state.up.x = x
  state.up.z = z
  const { lampSurge } = state
  // A restart
  if (t < lampSurge.at) lampSurge.at = Infinity
  if (t >= lampSurge.at) {
    state.surge = lampSurge
  } else {
    let i = 0
    while (i + 1 < SURGES.length && t >= SURGES[i + 1].at) i++
    state.surge = SURGES[i]
  }
  state.surgeLevel = surgeLevel(t - state.surge.at, state.surge.life)
  const full = districtReach(state.pitch)
  for (let i = 0; i < state.cellCount; i++) state.districts[i].radius = districtRadius(state.districts[i].at, t, full)
  return state
}

/**
 * The arc's flash at level second `t`, 0 to 1: one sharp strike at `at`, gone in under a second. The one bright spike
 * of the event (the blackout itself fades, so it adds no flicker).
 */
export function arcFlash(t: number): number {
  const age = t - GRID_DOWN.at
  if (age < 0 || age > 0.9) return 0
  return Math.min(1, age / 0.04) * Math.exp(-age * 7)
}
