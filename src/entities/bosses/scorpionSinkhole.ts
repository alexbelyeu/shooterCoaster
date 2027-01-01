/**
 * The Giant Scorpion's sinkhole (#1365), pure: once both claws and the tail are broken it dives, and a funnel of sand
 * opens beside level 2's final lift; its stinger is fought from the funnel's throat while the lift climbs past the rim,
 * and the kill drags it under. Where the funnel is, its shape over time and where the stinger stands in it.
 *
 * The funnel sits on the outside of the final lift's climbing turn, where the lift is heading, not at the turn's
 * centre: a point inside a turn stays at right angles to the rider's view, out of the frame, while this one is ahead
 * of the rider through the climb (45.5–52 s) (`scorpionSinkhole.test.ts`, against
 * the shipped track).
 */
import { smooth } from './bossCycle.hot'
import { SCORPION_RISE } from './scorpionMotion.hot'

type XZ = { x: number; z: number }

export const SINKHOLE = {
  /** The funnel's mouth, where it meets the ground. */
  radius: 250,
  /** The sand heaped round the mouth, out to `radius + lip`, covering the edge of the hole cut in the ground. */
  lip: 40,
  lipHeight: 14,
  /** Below the ground at the throat, fully open. */
  depth: 140,
  /** How far its throat lets the stinger slide towards the rider's view. */
  slide: 140,
  /** Seconds the dive takes (sinking at its last perch) before it bursts out of the throat; the funnel opens over it.
   * Short, and `fromT` (`HOLES`) late enough that the funnel is ahead when it is up: the stinger is out of sight briefly (#1864). */
  diveS: 0.6,
  /** Its stinger still takes hits this long into the dive, until the sand closes over it (#2973). */
  shutS: 0.2,
  openS: 1.8,
} as const

/**
 * Where it opens, world XZ, and the ride's track fraction (`rideProgress`) from which its dive may start, the second
 * for an upright phone, whose narrower view the turn brings a funnel into later (#2286).
 * The first is on the final lift, where the stinger comes out of the throat (`diveS` later) in the rider's frame. Before it the funnel is beside or behind the rider (40–45 s): a scorpion that burrowed sooner ploughs on ahead, its stinger open
 * to a steady gun (`ploughSpare`) and the crows with it (#2322, #2424). The second is a slow player's second chance (#2335): as the first leaves the view with the stinger
 * alive, it closes, and the one funnel opens again where the ride's last straight heads, in the frame to the run's end, an upright phone's too (#3032):
 * near enough to stand large there, and left of the station, which hides the stinger of one nearer the look (#3093).
 */
export const HOLES = [
  { x: -730, z: 262, fromT: [0.878, 0.886] },
  { x: 20, z: -440, fromT: [0.94, 0.929] },
] as const

/** The dive, the rise and a second or so at its stinger, as a share of the ride: less than this before the second hole, the first isn't worth it. */
const LAST_CALL = 0.02

/** Which of `HOLES` it makes for, its claws and tail broken at `ridden`, `view` 1 on an upright phone (#3233): too late for the first, it ploughs on in sight to the second. */
export function firstHole(ridden: number, view: 0 | 1): 0 | 1 {
  return ridden >= HOLES[1].fromT[view] - LAST_CALL ? 1 : 0
}

/** Whether ground clutter at `p` stands clear of either funnel's mouth and lip, so nothing hangs over the hole when it opens. */
export function offSinkhole(p: XZ): boolean {
  return HOLES.every((h) => Math.hypot(p.x - h.x, p.z - h.z) > SINKHOLE.radius + SINKHOLE.lip)
}

/**
 * From its last claw and tail segment to the sinkhole (#2354) it ploughs through the sand ahead of the rider: `depth` under, so its
 * back and its stinger cut the surface, the stinger clear of a furrow `height` high and `radius` round.
 */
export const PLOUGH = { depth: 60, height: 55, radius: 150 } as const

/** What a shot takes off the stinger there: the sand soaks up the rest, so it stays open to a steady gun all the way to the sinkhole (#2910). */
export const PLOUGH_HARM = 0.4

/** The stinger's hits kept back `t` s into the furrow (#2424): a gun faster than three hits a second finds it shut in between, so it lasts a phone's long wait and still falls in the sinkhole. */
export const ploughSpare = (t: number) => Math.max(2.5, 9 - 1.5 * t)

/** What a shot takes off the stinger in the second of `HOLES`: four shots for the whole of it, as a beginner at one a second has six seconds there (#3359). */
const LAST_HOLE_HARM = 2.5

/** What a shot takes off the stinger in `HOLES[hole]`, for a scorpion that burrowed at `ridden` (#3233): a late rider had no furrow to shoot at and has less of the hole. */
export function holeHarm(hole: 0 | 1, ridden: number, view: 0 | 1): number {
  return hole ? LAST_HOLE_HARM : Math.min(2, 1 + Math.max(0, ridden - HOLES[0].fromT[view]) / 0.02)
}

/** How deep it is: `sunk` 0..1 of its burrow, `sinceDive` s after it dived for the sinkhole (< 0: not yet); `under` when it goes from hole to hole. */
export function sinkDepth(sunk: number, sinceDive: number, under: boolean): number {
  return sunk * (PLOUGH.depth + (SCORPION_RISE.depth - PLOUGH.depth) * (under ? 1 : smooth(sinceDive / SINKHOLE.diveS)))
}

/** Its fall (#2322), in seconds from the kill: thrown up whole out of the throat, `back` from the rider and
 * up to `slide` off its centre towards the middle of the frame (#2335), then dragged under tail first. */
export const FALL = { heaveS: 0.35, dragS: 0.7, goneS: 2.7, up: 40, down: 380, back: 60, slide: 190 } as const

/** Out of the second hole it breaches (#3093): thrown up whole, `up` over its stand, for a moment, then back down to its stub. In seconds from its burst. */
export const BREACH = { up: 240, fromS: 0.1, riseS: 0.5, dropAt: 1.9, dropS: 0.6 } as const

/** How far over its stand it is `t` s after it burst out of the second hole. */
export function breachLift(t: number): number {
  return BREACH.up * smooth((t - BREACH.fromS) / BREACH.riseS) * (1 - smooth((t - BREACH.dropAt) / BREACH.dropS))
}

/** How far over its fighting stand it is `t` s into its fall. */
export function fallLift(t: number): number {
  return FALL.up * smooth(t / FALL.heaveS) - FALL.down * smooth((t - FALL.dragS) / (FALL.goneS - FALL.dragS))
}

/** Head down in the throat, rad. */
export const FUNNEL_PITCH = 0.35

/** Its pitch then, rad (`FUNNEL_PITCH` before the kill, `t` < 0): rearing as it is thrown up, its head to the sky (negative) before it goes, so its claws reach up, not at the rider (#2335). */
export function fallPitch(t: number): number {
  return FUNNEL_PITCH * (1 - smooth(t / FALL.heaveS)) - 1.1 * smooth(t / FALL.dragS)
}

/** How open the funnel is, 0..1, `sinceDive` s after the dive (< 0: not yet). It stays open through the fall: the run ends on it. */
export function sinkholeOpen(sinceDive: number): number {
  return smooth(sinceDive / SINKHOLE.openS)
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
 * Where the stinger stands in the throat of the funnel at `hole` for a rider at `cam` looking along `fwd` (XZ, any length): the point of the
 * throat's disc (`slide` round the centre) nearest the rider's line of sight, so it slides towards the middle of the frame.
 */
export function sinkholePerch(out: XZ, hole: XZ, cam: XZ, fwd: XZ, slide: number): void {
  const len = Math.hypot(fwd.x, fwd.z) || 1
  const fx = fwd.x / len
  const fz = fwd.z / len
  const along = Math.max(0, (hole.x - cam.x) * fx + (hole.z - cam.z) * fz)
  const dx = cam.x + fx * along - hole.x
  const dz = cam.z + fz * along - hole.z
  const k = Math.min(1, slide / (Math.hypot(dx, dz) || 1))
  out.x = hole.x + dx * k
  out.z = hole.z + dz * k
}
