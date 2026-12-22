/**
 * The Giant Scorpion's sinkhole (#1365), pure: once both claws and the tail are broken it dives, and a funnel of sand
 * opens beside level 2's final lift; its stinger is fought from the funnel's throat while the lift climbs past the rim,
 * and the kill fills it in again. Where the funnel is, its shape over time and where the stinger stands in it.
 *
 * The funnel sits on the outside of the final lift's climbing turn, where the lift is heading, not at the turn's
 * centre: a point inside a turn stays at right angles to the rider's view, out of the frame, while this one is ahead
 * of the rider through the climb (45.5–52 s) (`scorpionSinkhole.test.ts`, against
 * the shipped track).
 */
import { smooth } from './bossCycle.hot'

export const SINKHOLE = {
  /** World XZ of its centre. */
  x: -620,
  z: 380,
  /** The funnel's mouth, where it meets the ground. */
  radius: 190,
  /** The sand heaped round the mouth, out to `radius + lip`, covering the edge of the hole cut in the ground. */
  lip: 40,
  lipHeight: 14,
  /** Below the ground at the throat, fully open. */
  depth: 120,
  /** How far its throat lets the stinger slide towards the rider's view. */
  slide: 100,
  /** Seconds the dive takes (sinking at its last perch) before it bursts out of the throat; the funnel opens over it.
   * Short, and `diveFromT` late enough that the funnel is ahead when it is up: the stinger is out of sight briefly (#1864). */
  diveS: 0.6,
  openS: 1.8,
  /** Filling in, once the scorpion has gone under (`FALL.goneS`). */
  collapseS: 1.0,
  /**
   * The ride's track fraction (`rideProgress`) from which the dive may start: the final lift, where the stinger comes
   * out of the throat (`diveS` later) in the rider's frame. Before it the funnel is beside or behind the rider
   * (40–45 s): a scorpion that burrowed sooner stays under, and the crows carry the wait (#2322).
   */
  diveFromT: 0.872,
  /** The same for an upright phone, whose narrower view the turn brings the funnel into later (#2286). */
  narrowDiveFromT: 0.883,
} as const

/** Whether ground clutter at `p` stands clear of the funnel's mouth and lip, so nothing hangs over the hole when it opens. */
export function offSinkhole(p: { x: number; z: number }): boolean {
  return Math.hypot(p.x - SINKHOLE.x, p.z - SINKHOLE.z) > SINKHOLE.radius + SINKHOLE.lip
}

/** Its fall (#2322), in seconds from the kill: thrown up whole out of the throat, then dragged under tail first. */
export const FALL = { heaveS: 0.35, dragS: 0.6, goneS: 2.6, up: 40, down: 380 } as const

/** How far over its fighting stand it is `t` s into its fall. */
export function fallLift(t: number): number {
  return FALL.up * smooth(t / FALL.heaveS) - FALL.down * smooth((t - FALL.dragS) / (FALL.goneS - FALL.dragS))
}

/** Its pitch then, rad: level as it is thrown up, its head to the sky (negative) as it goes. */
export function fallPitch(t: number): number {
  return 0.35 * (1 - smooth(t / FALL.heaveS)) - 1.1 * smooth((t - 0.2) / FALL.goneS)
}

/** How open the funnel is, 0..1: opening from the dive, filling in after the fall (`sinceDefeat` < 0 while it fights). */
export function sinkholeOpen(sinceDive: number, sinceDefeat: number): number {
  if (sinceDive < 0) return 0
  const open = smooth(sinceDive / SINKHOLE.openS)
  return sinceDefeat < 0 ? open : open * (1 - smooth((sinceDefeat - FALL.goneS) / SINKHOLE.collapseS))
}

/**
 * Height of the funnel's surface over the drawn ground at `r` from its centre, open `open`: down to `depth` at the
 * throat (rounded), back up to the ground at the mouth, then the lip's heap. Negative is below the ground.
 */
export function sinkholeHeight(r: number, open: number): number {
  const S = SINKHOLE
  if (r < S.radius) {
    const k = 1 - r / S.radius
    return -S.depth * open * k * k * (3 - 2 * k)
  }
  const u = (r - S.radius) / S.lip
  if (u >= 1) return 0
  return S.lipHeight * Math.sin(Math.PI * u) * (0.3 + 0.7 * open)
}

/**
 * Where the stinger stands in the throat for a rider at `cam` looking along `fwd` (XZ, any length): the point of the
 * throat's disc (`slide` round the centre) nearest the rider's line of sight, so it slides towards the middle of the frame.
 */
export function sinkholePerch(out: { x: number; z: number }, camX: number, camZ: number, fwdX: number, fwdZ: number): void {
  const S = SINKHOLE
  const len = Math.hypot(fwdX, fwdZ) || 1
  const fx = fwdX / len
  const fz = fwdZ / len
  const along = Math.max(0, (S.x - camX) * fx + (S.z - camZ) * fz)
  const dx = camX + fx * along - S.x
  const dz = camZ + fz * along - S.z
  const d = Math.hypot(dx, dz)
  const k = d > S.slide ? S.slide / d : 1
  out.x = S.x + dx * k
  out.z = S.z + dz * k
}
