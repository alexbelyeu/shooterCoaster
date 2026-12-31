/** The Kraken's per-frame motion, pure and allocation-free (`krakenMotion.ts` has its sizes, spots and shapes). */
import type { Vec3 } from '@/utils/vec3'
import { clamp01, smooth } from './bossCycle.hot'
import { BEATEN,
  FALL, GRIP, KRAKEN_NIGHT, NARROW, PAD_LOW, RAM, SLAM_IMPACT_S, SPOTS, SURFACE, UNDER, type Chain, type DragSpan, type HeadFrame, type RamFrame, type Spot, type SpotInput,
  type Striker, type TentacleFrame,
} from './krakenMotion'
import { KRAKEN_HEAD, KRAKEN_TENTACLE } from './bossBodies'

/** Overshoots past 1 and settles: an eruption, not a lift. */
const erupt = (x: number) => {
  const t = clamp01(x)
  const c = 1.9
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
}

/** When tentacle `seed`'s latest slam by `tau` began, before `sinkAt`; -Infinity before its first. Each is over before the next. */
function slamStart(tau: number, sinkAt: number, seed: number): number {
  let latest = -Infinity
  for (const at of KRAKEN_TENTACLE.slams) {
    const start = at + seed * KRAKEN_TENTACLE.slamSpread
    if (start <= tau && start < sinkAt) latest = start
  }
  return latest
}

/** Tentacle at `tau` s into its cycle (0 = starts rising), sinking from `sinkAt`; `seed` sets it apart from the others; `litAt` is its night slam's start (`Striker`), in place of the day's; shot down, it stops there. */
export function tentacleFrame(out: TentacleFrame, tau: number, sinkAt: number, seed: number, litAt?: number): TentacleFrame {
  const T = KRAKEN_TENTACLE
  if (tau < 0) {
    out.emerge = 0
    out.bend = 0
    out.yaw = 0
    return out
  }
  const rise = tau / T.riseS
  const fade = 1 - smooth((tau - sinkAt) / T.sinkS)
  out.emerge = erupt(rise) * fade
  // A whip forward as it breaks the surface, then the sway.
  const sway = T.sway * Math.sin(tau * 1.9 + seed * 2.3) + 0.08 * Math.sin(tau * 3.7 + seed)
  const whip = 0.6 * (1 - smooth(rise)) * Math.sin(rise * Math.PI)
  const slam = litAt === undefined ? slamBend(tau - slamStart(tau, sinkAt, seed)) : slamBend(Math.min(tau, sinkAt) - litAt, KRAKEN_NIGHT.chargeS)
  out.bend = sway - whip + slam * fade
  out.yaw = 0.18 * Math.sin(tau * 0.8 + seed * 1.7)
  return out
}

/** Extra bend `t` s into one slam: wind back over `windupS`, strike over, hold on the water, recover. */
export function slamBend(t: number, windupS: number = KRAKEN_TENTACLE.windupS): number {
  const T = KRAKEN_TENTACLE
  if (t <= 0) return 0
  let k = t
  if (k < windupS) return T.windup * smooth(k / windupS)
  k -= windupS
  if (k < T.strikeS) return T.windup + (T.slam - T.windup) * (k / T.strikeS) ** 2
  k -= T.strikeS
  if (k < T.holdS) return T.slam
  k -= T.holdS
  if (k < T.recoverS) return T.slam * (1 - smooth(k / T.recoverS))
  return 0
}

/** Does `(prev, now]` contain an impact of one of tentacle `seed`'s slams that starts before `sinkAt`? */
export function slamImpactBetween(prev: number, now: number, sinkAt: number, seed: number): boolean {
  const impact = slamStart(now, sinkAt, seed) + SLAM_IMPACT_S
  return prev < impact && impact <= now
}

/**
 * Whether tentacle `seed`'s sucker pad is shut at `tau` (#1059): from a slam's wind-up until it lifts off the water the arm
 * rears and turns its pad away, so the rider moves on to another arm and comes back.
 */
export function padShut(tau: number, sinkAt: number, seed: number): boolean {
  return tau < slamStart(tau, sinkAt, seed) + SLAM_IMPACT_S + KRAKEN_TENTACLE.holdS
}

const LIT_S = KRAKEN_NIGHT.chargeS + KRAKEN_TENTACLE.strikeS
const NIGHT_SLAM_S = LIT_S + KRAKEN_TENTACLE.holdS + KRAKEN_TENTACLE.recoverS

export function armLit(arm: Striker): boolean {
  return arm.tau < KRAKEN_TENTACLE.riseS || arm.tau - arm.litAt < LIT_S
}

/** Does `arm`'s night slam land as its `tau` goes from `prev` to now? */
export function nightSlamLands(arm: Striker, prev: number): boolean {
  const impact = arm.litAt + LIT_S
  return prev < impact && impact <= arm.tau
}

/** Lights the arm dark longest when it is time for another, and keeps it up through its slam; false when it isn't. */
export function lightNextArm(arms: readonly Striker[], hp: readonly number[]): boolean {
  let next: Striker | undefined
  let longest = NIGHT_SLAM_S
  for (let i = 0; i < arms.length; i++) {
    const arm = arms[i]
    if (hp[i] <= 0 || arm.tau >= arm.sinkAt) continue
    const dark = arm.tau - arm.litAt
    if (dark < KRAKEN_NIGHT.apartS) return false
    if (!armLit(arm) && dark > longest) {
      next = arm
      longest = dark
    }
  }
  if (next) {
    next.litAt = next.tau
    next.sinkAt = Math.max(next.sinkAt, next.tau + NIGHT_SLAM_S)
  }
  return !!next
}

/**
 * How far an arm stands lowered (in arm lengths, off its `emerge`) `dt` s after `drop`: moving at `PAD_LOW.rate` toward
 * where its pad sits `PAD_LOW.ndc` up the view, given where its spot's waterline (`waterY`) and its pad at full height
 * (`topY`) project, in NDC y (none when the pad is low enough).
 */
export function padDrop(drop: number, waterY: number, topY: number, dt: number): number {
  const want = topY > PAD_LOW.ndc && topY > waterY ? (PAD_LOW.top / ARM_LENGTH) * Math.min(PAD_LOW.maxDrop, (topY - PAD_LOW.ndc) / (topY - waterY)) : 0
  const step = PAD_LOW.rate * dt
  return drop + Math.max(-step, Math.min(step, want - drop))
}

const ARM_LENGTH = KRAKEN_TENTACLE.segments * KRAKEN_TENTACLE.segLen

export function segmentRadius(k: number): number {
  const T = KRAKEN_TENTACLE
  return T.baseRadius + (T.tipRadius - T.baseRadius) * (k / T.segments)
}

/** The base sinks as `emerge` drops; the bend runs the whole length so a slam arcs it over onto the water. */
export function layChain(chain: Chain, emerge: number, bend: number): Chain {
  const { segments, segLen } = KRAKEN_TENTACLE
  const length = segments * segLen
  const curl = KRAKEN_TENTACLE.curl * (1 - smooth(bend / 1.6))
  let u = 0
  let y = -(1 - emerge) * length - 12
  for (let k = 0; k <= segments; k++) {
    const f = (k + 1) / segments
    const theta = bend * (0.6 * f + 0.4 * f * f) + curl * f * f * f
    chain.u[k] = u
    chain.y[k] = y
    chain.theta[k] = theta
    u += Math.sin(theta) * segLen
    y += Math.cos(theta) * segLen
  }
  return chain
}

function clear(input: SpotInput, x: number, z: number, radius: number): boolean {
  if (input.index.near(x, z, SPOTS.clearance + radius)) return false
  if (input.groundFn(x, z) > SPOTS.maxGround) return false
  for (let i = 0; i < input.avoid.length; i++) {
    const a = input.avoid[i]
    if (Math.hypot(a.x - x, a.z - z) < a.r + radius) return false
  }
  return true
}

function spotTaken(taken: readonly Spot[], x: number, z: number, spacing: number): boolean {
  for (let i = 0; i < taken.length; i++) if (Math.hypot(taken[i].x - x, taken[i].z - z) < spacing) return true
  return false
}

const SLAM_TURNS = [0, 0.9, -0.9]
const HEAD_TURNS = [0]

/** How far to the side of the view (x, z) is, as a share of its half-width (over 1 out of it), the rider `ahead` further on. */
export function sideShare(camera: Vec3, fx: number, fz: number, viewHalf: number, x: number, z: number, ahead: number): number {
  const dx = x - camera.x
  const dz = z - camera.z
  const depth = dx * fx + dz * fz - ahead
  return depth <= 0 ? Infinity : Math.abs(dz * fx - dx * fz) / (depth * viewHalf)
}

function leavesNarrowView({ camera, forwardX, forwardZ, viewHalf, kind }: SpotInput, x: number, z: number): boolean {
  return kind === 'tentacle' && sideShare(camera, forwardX, forwardZ, viewHalf, x, z, NARROW.ahead) > NARROW.aim
}

/** A surfacing spot in front of the rider, clear of the track (also where the slam lands), in the water and off the stacks; false if none. */
export function pickSpot(out: Spot, input: SpotInput): boolean {
  const { camera, forwardX, forwardZ, rng, kind, taken } = input
  const range = SPOTS[kind]
  const head = kind === 'head'
  // The head's rim may hang over the shallows; most of it stays clear.
  const footprint = head ? KRAKEN_HEAD.rx * 0.65 : KRAKEN_TENTACLE.baseRadius
  for (let attempt = 0; attempt < SPOTS.attempts; attempt++) {
    const yaw = rng.range(-range.yaw, range.yaw)
    // Half the tries look further out, past a knot of the ride.
    const dist = rng.range(range.distMin, range.distMax) * (attempt < SPOTS.attempts / 2 ? 1 : 1.4)
    const nx = forwardX * Math.cos(yaw) - forwardZ * Math.sin(yaw)
    const nz = forwardX * Math.sin(yaw) + forwardZ * Math.cos(yaw)
    const x = camera.x + nx * dist
    const z = camera.z + nz * dist
    if (leavesNarrowView(input, x, z)) continue
    if (spotTaken(taken, x, z, range.spacing)) continue
    if (!clear(input, x, z, footprint)) continue
    if (faceClear(out, input, x, z, nx, nz, head ? HEAD_TURNS : SLAM_TURNS, !head)) return true
  }
  return false
}

/** Sets `out` at (x, z) facing `(nx, nz)` turned by the first of `turns` whose slam lands clear (any, with `slams` off). */
function faceClear(out: Spot, input: SpotInput, x: number, z: number, nx: number, nz: number, turns: readonly number[], slams: boolean): boolean {
  for (const turn of turns) {
    const c = Math.cos(turn)
    const s = Math.sin(turn)
    const outX = nx * c - nz * s
    const outZ = nx * s + nz * c
    if (slams && !slamClear(input, x, z, outX, outZ)) continue
    out.x = x
    out.z = z
    out.outX = outX
    out.outZ = outZ
    return true
  }
  return false
}

const EYE_TURNS = [0, 0.9, -0.9, 1.8, -1.8, Math.PI]

/**
 * Surfacing at a given spot (the Maelstrom's eye, #1378), wherever the rider is: clear of the track, the shallows and the
 * stacks as `pickSpot`'s are, facing away from the rider or turned so the slam lands clear; false if it can't.
 */
export function spotAt(out: Spot, input: SpotInput, x: number, z: number): boolean {
  if (!clear(input, x, z, KRAKEN_TENTACLE.baseRadius)) return false
  const h = Math.hypot(x - input.camera.x, z - input.camera.z) || 1
  return faceClear(out, input, x, z, (x - input.camera.x) / h, (z - input.camera.z) / h, EYE_TURNS, true)
}

function slamClear(input: SpotInput, x: number, z: number, outX: number, outZ: number): boolean {
  const reach = KRAKEN_TENTACLE.segments * KRAKEN_TENTACLE.segLen
  return clear(input, x + outX * reach * 0.5, z + outZ * reach * 0.5, 0) && clear(input, x + outX * reach * 0.9, z + outZ * reach * 0.9, 0)
}

export function behind(x: number, z: number, camera: Vec3, fx: number, fz: number): boolean {
  return (x - camera.x) * fx + (z - camera.z) * fz < 0
}

/** How far past the sea's edge (negative before it) the point (x, z) is along the drag. */
export function dragAlong(span: DragSpan, x: number, z: number): number {
  return (x - span.x) * span.dirX + (z - span.z) * span.dirZ
}

/**
 * Whether the head goes under with the rider at (x, z), `along` the drag: within `UNDER.reach` of the sea's edge and
 * before it would start surfacing at the climb out. Anywhere else (summoned early, or the rider already out) it surfaces.
 */
export function goesUnder(span: DragSpan, along: number, x: number, z: number): boolean {
  return along < span.length + SURFACE.from && Math.hypot(x - span.x, z - span.z) < UNDER.reach
}

/**
 * Whether the arms still fighting let go as the rider at (x, z), `along` the drag, nears the plunge (#1747): once the
 * gripping arms are up over the rails, while the head can still go under with the rider (`goesUnder`). A sucker pad up
 * on the surface can't be seen from under it, so the head comes under with its eye instead, risen before the plunge.
 */
export function armsLetGo(span: DragSpan, along: number, x: number, z: number): boolean {
  return along >= GRIP.riseTo && goesUnder(span, along, x, z)
}

/** A gripping tentacle with the rider `along` past the sea's edge: up and over the rails, held, then hauled under with them. */
export function gripFrame(out: TentacleFrame, along: number): TentacleFrame {
  out.yaw = 0
  const rise = (along - GRIP.riseFrom) / (GRIP.riseTo - GRIP.riseFrom)
  const haul = smooth((along - GRIP.haulFrom) / (GRIP.haulTo - GRIP.haulFrom))
  out.emerge = erupt(rise) * (1 - haul)
  out.bend = GRIP.wrap * smooth(rise) + (GRIP.haul - GRIP.wrap) * haul
  return out
}

/** Whether the eye under the sea is shut `t` s after the rider went under: open, then shut, round and round. */
export function eyeShut(t: number): boolean {
  return t % (UNDER.openS + UNDER.shutS) >= UNDER.openS
}

/**
 * `eyeShut` on a run that freed the whale (`rammed`): from the ram at `RAM.at` the eye stays open `RAM.holdS`, then its
 * cycle goes on from where the ram stopped it.
 */
export function eyeShutUnder(t: number, rammed: boolean): boolean {
  if (!rammed || t < RAM.at) return eyeShut(t)
  return t >= RAM.at + RAM.holdS && eyeShut(t - RAM.holdS)
}

/** Whether the ram lands between `prev` and `now` s on the eye's clock. */
export function ramHitBetween(prev: number, now: number): boolean {
  return prev < RAM.at && now >= RAM.at
}

/**
 * The whale `t` s on the eye's clock: hidden until `RAM.chargeS` before the hit, then charging in, quickening, to the
 * head (`reach` 1) at `RAM.at`; then backing off down its path and sinking until it is gone `RAM.leaveS` later.
 */
export function ramFrame(out: RamFrame, t: number): RamFrame {
  const charge = (t - (RAM.at - RAM.chargeS)) / RAM.chargeS
  const leave = (t - RAM.at) / RAM.leaveS
  out.show = charge >= 0 && leave < 1
  out.reach = !out.show ? 0 : charge < 1 ? charge * charge : 1 - smooth(leave)
  out.sink = out.show ? smooth(leave) : 0
  return out
}

/** The eye's offset from the head's centre with the head tipped face down by `tilt`: up (`y`) and toward the rider (`out`). */
export function tippedEye(out: { y: number; out: number }, tilt: number): { y: number; out: number } {
  out.y = KRAKEN_HEAD.eyeUp * Math.cos(tilt) - KRAKEN_HEAD.eyeOut * Math.sin(tilt)
  out.out = KRAKEN_HEAD.eyeUp * Math.sin(tilt) + KRAKEN_HEAD.eyeOut * Math.cos(tilt)
  return out
}

/** `tippedEye` at `UNDER.tilt`: the eye's offset while the head is over the rider under the sea. */
export const UNDER_EYE = tippedEye({ y: 0, out: 0 }, UNDER.tilt)

/** How far the head has surfaced (0 over the rider under the sea, 1 up beside the rails) with the rider `along` the drag. */
export function surfacing(span: DragSpan, along: number): number {
  return smooth((along - span.length - SURFACE.from) / (SURFACE.to - SURFACE.from))
}

const _eye = { y: 0, out: 0 }

/** The yaw `share` of the way from `from` to `to`, the short way round. */
export function turnToward(from: number, to: number, share: number): number {
  const d = to - from
  return from + (d - Math.round(d / (2 * Math.PI)) * 2 * Math.PI) * share
}

/**
 * The head's centre over the span, its eye `eyeAlong` along it, facing back along it at the rider: tipped face down with its
 * eye at `UNDER.eyeY` while under (`rise` 0); `rise` (`surfacing`) of the way to its surface pose, `SURFACE.side` to the right,
 * less as it falls (`sunk`, 0–1).
 */
export function headUnder(out: Vec3, span: DragSpan, eyeAlong: number, rise = 0, sunk = 0): Vec3 {
  const eye = tippedEye(_eye, UNDER.tilt * (1 - rise))
  const along = eyeAlong + eye.out
  const side = UNDER.side + (SURFACE.side - UNDER.side) * rise * (1 - sunk)
  out.x = span.x + span.dirX * along + span.dirZ * side
  out.y = (UNDER.eyeY - eye.y) * (1 - rise)
  out.z = span.z + span.dirZ * along - span.dirX * side
  return out
}

/** The living head's eye along the span, ahead of a rider `along` it. */
export const leadAlong = (along: number) => Math.max(along + UNDER.lead, UNDER.lead / 2)

/** The beaten head's eye along the span `dt` s after `eyeAlong` (`FALL`); one already past its resting place stays. */
export function fallAlong(eyeAlong: number, dt: number): number {
  return Math.max(eyeAlong, Math.min(FALL.along, eyeAlong + FALL.rate * dt))
}

/** How far out of the sea a rider at height `y` is, for the beaten Kraken's pose: 0 under it, 1 out of it. */
export const riderDry = (y: number) => smooth((y - BEATEN.dryFrom) / (BEATEN.dryTo - BEATEN.dryFrom))

/** The beaten head's tilt `t` s after the defeat, from the living one's `tilt`, to a rider this `dry` (`riderDry`). */
export function beatenTilt(tilt: number, t: number, dry: number): number {
  const wet = Math.max(tilt, BEATEN.sunkTilt)
  return wet + (tilt - BEATEN.roll * smooth(t / BEATEN.rollS) - wet) * dry
}

/** A beaten Kraken's limp arm `t` s after the defeat, its head `sunk` (0–1) of the way down: the arm goes under with the last of it. */
export function limpArm(out: TentacleFrame, t: number, sunk: number, dry: number): TentacleFrame {
  out.yaw = 0
  out.emerge = smooth(t / BEATEN.riseS) * (1 - sunk * sunk * sunk) * (BEATEN.wetEmerge + (1 - BEATEN.wetEmerge) * dry)
  out.bend = BEATEN.bendFrom + (BEATEN.bendTo - BEATEN.bendFrom) * smooth(t / BEATEN.droopS)
  return out
}

export function headFrame(out: HeadFrame, tau: number, sinkAt: number, sinkS: number): HeadFrame {
  const H = KRAKEN_HEAD
  out.emerge = erupt(tau / H.riseS) * (1 - smooth((tau - sinkAt) / sinkS))
  out.y = -H.depth * (1 - out.emerge) + (tau > 0 ? Math.sin(tau * 1.3) * H.bob : 0)
  return out
}
