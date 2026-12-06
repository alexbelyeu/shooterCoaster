import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { trackFrameAt } from '../../shared/trackClearance'

/**
 * Level 2's dune slip (#1364): on the esses a scorpion pack crosses the foot of a tall dune whose crest overhangs in a
 * cornice, a dark crack under its lip. Shot, the cornice lets go and a sheet of sand pours down the face and out over the
 * run-out, burying every scorpion it reaches ("Buried Alive!"). The dune's own frame: `u` from the crest down the slip
 * face towards the ride (0 at the crest, `FACE` at its toe, `RUN` at the fan's far end), `v` across it.
 */
export const DUNE_SLIP = {
  /** The rider's frame the dune is placed from: this long after the slip wave starts, the crest `lead` ahead, `aim` radians to the right of the ride's heading. */
  lookS: 1,
  lead: 1100,
  aim: -0.45,
  /** The crest's height over the ground at its foot, the slip face's run, the windward back's, and the half width along the crest. */
  height: 210,
  face: 300,
  back: 380,
  halfWidth: 300,
  /** The fan beyond the toe, and how wide the slide runs: `slideHalf` of the half width at the crest, `fanHalf` at the fan's end. */
  runout: 320,
  slideHalf: 0.6,
  fanHalf: 1.25,
  /** The cornice's lip: out over the face from the crest, its thickness, and its half width (the slide's at the crest). */
  lip: 38,
  lipThick: 26,
  /** The crack target's reach round the lip's centre (the lip is ~400 wide, so most of it). */
  hitRadius: 110,
  /** Game seconds from the hit: the cornice breaking, then the front running crest to fan end. */
  breakS: 0.35,
  runS: 1.9,
  /** The crack can be shot this long from the wave's start (the pack burrows away soon after it is seen anyway). */
  openS: 6,
  /** A target counts as under the sand within this height of the ground (a scorpion stands 5 over it; a crow flies far higher). */
  buryHeight: 60,
} as const

export const RUN = DUNE_SLIP.face + DUNE_SLIP.runout

/** Where the dune stands: its crest's centre (on the ground there), the face's downhill direction, and the slip's level second. */
export interface SlipSite {
  x: number
  z: number
  y: number
  /** Unit, horizontal, down the face towards the ride. */
  fx: number
  fz: number
  /** The slip wave's start, in level seconds: the crack opens then. */
  at: number
}

/** The dune placed from the rider `DUNE_SLIP.lookS` after the slip wave starts (`at`, level seconds), its face turned to that rider. */
export function slipSite(table: ArcTable, speeds: RideSpeeds, at: number, groundFn: (x: number, z: number) => number): SlipSite {
  const look = at + DUNE_SLIP.lookS
  const rider = trackFrameAt(table, riddenBetween(rideProfile(table, speeds, look), 0, look))
  const c = Math.cos(DUNE_SLIP.aim)
  const s = Math.sin(DUNE_SLIP.aim)
  // The rider's right is (-tz, tx).
  const dx = rider.tx * c - rider.tz * s
  const dz = rider.tz * c + rider.tx * s
  const x = rider.x + dx * DUNE_SLIP.lead
  const z = rider.z + dz * DUNE_SLIP.lead
  return { x, z, y: groundFn(x, z), fx: -dx, fz: -dz, at }
}

export function slipToWorld(site: SlipSite, u: number, v: number): { x: number; z: number } {
  return { x: site.x + site.fx * u - site.fz * v, z: site.z + site.fz * u + site.fx * v }
}

/** The share of the half width the crest keeps its full height across. */
const CREST = 0.35

/** The dune's rise over the ground at (u, v): a gentle windward back, a sharp crest, a steep slip face, tapering to its horns. Zero off the dune. */
export function duneRise(u: number, v: number): number {
  const across = Math.abs(v) / DUNE_SLIP.halfWidth
  if (across >= 1 || u <= -DUNE_SLIP.back || u >= DUNE_SLIP.face) return 0
  const taper = across <= CREST ? 1 : Math.cos(((Math.PI / 2) * (across - CREST)) / (1 - CREST)) ** 2
  const along = u <= 0 ? 1 - (u / -DUNE_SLIP.back) ** 1.6 : (1 - u / DUNE_SLIP.face) ** 1.25
  return DUNE_SLIP.height * along * taper
}

/** The slide's half width at `u`: the cornice's at the crest, opening out over the run-out into a fan. */
export function slideHalfWidth(u: number): number {
  const out = Math.min(1, Math.max(0, (u - DUNE_SLIP.face) / DUNE_SLIP.runout))
  const k = u <= DUNE_SLIP.face ? DUNE_SLIP.slideHalf + 0.15 * (u / DUNE_SLIP.face) : DUNE_SLIP.slideHalf + 0.15 + (DUNE_SLIP.fanHalf - DUNE_SLIP.slideHalf - 0.15) * Math.sqrt(out)
  return k * DUNE_SLIP.halfWidth
}

/** The pack's slots, seeded at load: `a` along the run-out (0..1), `b` across it (-1..1), one per even step across. */
export interface SlipSlot {
  a: number
  b: number
}

export function slipSlots(count: number, rng: Rng): SlipSlot[] {
  return Array.from({ length: count }, (_, i) => {
    const slot = { a: rng.range(0.15, 0.6), b: ((i + rng.range(0.25, 0.75)) / count) * 1.6 - 0.8 }
    // A trackside pack draws three a member (`tracksideSlots`): draw the third too, so the level's later waves are laid out
    // as before the slip (the pacing gate's seeded ride moves with every draw, and the boss's tail was left behind crows).
    rng()
    return slot
  })
}

/** Each slot's spot on the run-out, on the ground (the scorpion stands its own height over it). */
export function placeOnSlip(site: SlipSite, slots: readonly SlipSlot[], groundFn: (x: number, z: number) => number): Vec3[] {
  return slots.map(({ a, b }) => {
    const u = DUNE_SLIP.face + a * DUNE_SLIP.runout
    const p = slipToWorld(site, u, b * slideHalfWidth(u))
    return { x: p.x, y: groundFn(p.x, p.z), z: p.z }
  })
}
