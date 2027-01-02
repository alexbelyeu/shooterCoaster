/**
 * The Medusa of the Starr's motion, pure and allocation-free per frame (the specs it reads are in `medusaMotion.ts`). She
 * rises out of the hub, leans out for her second phase, ducks back for her last, and turns to stone and falls apart on defeat; each
 * snake grows from a slot in her curls, sways, rears and strikes at the camera; she has no arms (Alex, 22 Dec): a bust in the star.
 */

import type { Camera, Object3D, Vector3 } from 'three'
import { smooth } from './bossCycle.hot'
import {
  MEDUSA_BODY, MEDUSA_CRANE, MEDUSA_DEFEAT, MEDUSA_GAZE, MEDUSA_LOOM, MEDUSA_MAX_YAW, MEDUSA_NIGHT, MEDUSA_RISE, MEDUSA_TIRES, SNAKE, SNAKE_LEAN,
  type Statues, type V3,
} from './medusaMotion'
import { SNAKE_SLOTS, type SnakeSlot } from './bossBodies'

/** Her turn towards a point `side` across and `out` in front of the hub (root-local x / z), clamped to `MEDUSA_MAX_YAW`. */
export function yawToward(x: number, z: number): number {
  return Math.max(-MEDUSA_MAX_YAW, Math.min(MEDUSA_MAX_YAW, Math.atan2(x, z)))
}

/** 0 inside the hub → 1 risen. */
export function riseAmount(age: number): number {
  return smooth(age / MEDUSA_RISE.riseS)
}

/** How far down from her crown she is stone (world units), 0 while she fights. */
export function stoneReach(sinceDefeat: number): number {
  return MEDUSA_DEFEAT.reach * smooth(sinceDefeat / MEDUSA_DEFEAT.stoneS)
}

/** Root-local placement: rise, lean (0..1) and duck (0..1) folded into an offset and a scale. */
export function bodyPlacement(age: number, lean: number, duck: number, out: { y: number; z: number; scale: number; pitch: number }) {
  const r = riseAmount(age)
  const [, fy, fz] = MEDUSA_RISE.from
  out.y = fy * (1 - r) + (MEDUSA_RISE.leanUp * lean - MEDUSA_RISE.duck * duck) * r
  out.z = MEDUSA_BODY.out * r + fz * (1 - r) + MEDUSA_RISE.leanOut * lean * r
  out.scale = MEDUSA_RISE.fromScale + (1 - MEDUSA_RISE.fromScale) * r
  out.pitch = MEDUSA_RISE.leanPitch * lean
}

/**
 * How far across (her units, + to the rider's right) she comes to hold her face on a narrow view: its middle at `x` across it (NDC),
 * `distance` from the eye (her units), `halfWidth` the view's half width per unit of distance, `prowl` the side she prowls to (`prowlSide`).
 */
export function craneAcross(x: number, distance: number, halfWidth: number, prowl = 0): number {
  const { within, most } = MEDUSA_CRANE
  const past = x - (prowl * within || Math.max(-within, Math.min(within, x)))
  return Math.max(-most, Math.min(most, -past * distance * halfWidth))
}

/** The side of a narrow view she prowls to at `age` seconds of a night's fight: -1 left, 1 right, 0 none (`MEDUSA_CRANE.prowlAt`). */
export function prowlSide(age: number): number {
  const [left, right, until] = MEDUSA_CRANE.prowlAt
  return age < left || age >= until ? 0 : age < right ? -1 : 1
}

/** How much further out of the star she stands (her units, negative drawn back) at `age` seconds of her fight, `staring` once her side snakes are shot. */
export function lungeOut(age: number, narrow: boolean, staring: boolean): number {
  if (narrow) return age > MEDUSA_CRANE.lungeAt[0] && age < MEDUSA_CRANE.lungeAt[1] ? MEDUSA_CRANE.lunge : 0
  const { at: [from, to], out, back, backUntil } = MEDUSA_LOOM
  if (staring || age <= from || age >= backUntil) return 0
  return age < to ? out : -back
}

/** Its strike cycle at `t` seconds: −windup..0 rearing back, 0..1 the strike out towards the camera. */
export function strikePose(s: SnakeSlot, t: number): number {
  const f = ((((t + s.offset) / s.period) % 1) + 1) % 1
  const { windupAt, strikeAt, holdAt, recoilAt, windup } = SNAKE
  if (f < windupAt) return 0
  if (f < strikeAt) return -windup * smooth((f - windupAt) / (strikeAt - windupAt))
  if (f < holdAt) return -windup + (1 + windup) * smooth((f - strikeAt) / (holdAt - strikeAt))
  if (f < recoilAt) return 1
  return 1 - smooth((f - recoilAt) / (1 - recoilAt))
}

const coiled = (s: SnakeSlot, t: number): boolean => (((((t + s.offset) / s.period) % 1) + 1) % 1) < SNAKE.windupAt

/**
 * Whether snake `i` is shut at `t` (#1059): one of her first four, coiled and swaying in her curls while another of them
 * still alive (`hp`, by slot) rears or strikes, so the rider shoots each as it strikes. Half a cycle each and taking turns,
 * so one is open whenever one strikes, and with none striking they all are. The next four never shut: they leave the
 * frame as the ride turns at ~49 s, and CI's pacing step, slower to kill than the review, still had them alive there.
 * The crown snake, alone, never shuts.
 */
export function snakeShut(i: number, t: number, hp: readonly number[]): boolean {
  const s = SNAKE_SLOTS[i]
  if (s.phase !== 0 || !coiled(s, t)) return false
  for (let j = 0; j < SNAKE_SLOTS.length; j++) {
    if (j !== i && SNAKE_SLOTS[j].phase === s.phase && hp[j] > 0 && !coiled(SNAKE_SLOTS[j], t)) return true
  }
  return false
}

/** What a shot takes off a snake of `phase`, her second four out at `secondAt` s of her fight (null before). */
export function snakeHarm(phase: number, secondAt: number | null): number {
  return phase < 3 && (secondAt ?? 0) > MEDUSA_TIRES.afterS ? MEDUSA_TIRES.harm : 1
}

/** Moves the snakes of `phase` on by `dt` s of her night (`MEDUSA_NIGHT`); one `ready` false (still uncoiling) isn't woken. */
export function turnStatues(s: Statues, phase: number, hp: readonly number[], dt: number, ready: boolean): void {
  let alive = 0
  let live = 0
  for (let i = 0; i < SNAKE_SLOTS.length; i++) {
    if (SNAKE_SLOTS[i].phase !== phase) continue
    const hit = hp[i] < s.hp[i]
    s.hp[i] = hp[i]
    s.still[i] += dt
    if (s.awake[i] >= 0) {
      s.awake[i] += dt
      if (hit || s.awake[i] > MEDUSA_NIGHT.strikeS + MEDUSA_NIGHT.holdS) {
        s.awake[i] = -1
        s.still[i] = 0
        s.side = Math.sign(SNAKE_SLOTS[i].root[0])
      }
    }
    if (hp[i] <= 0) continue
    alive++
    if (s.awake[i] >= 0) live++
  }
  if (!ready) return
  // One of the last two rests, so a hit sends the rider across even then.
  for (const want = Math.max(1, Math.min(MEDUSA_NIGHT.live, alive - 1)); alive > 0 && live < want; live++) {
    let next = -1
    for (let i = 0; i < SNAKE_SLOTS.length; i++) {
      if (SNAKE_SLOTS[i].phase !== phase || hp[i] <= 0 || s.awake[i] >= 0) continue
      if (next < 0 || wakes(s, i) > wakes(s, next)) next = i
    }
    s.awake[next] = 0
    s.side = Math.sign(SNAKE_SLOTS[next].root[0])
  }
}

/** How much slot `i` is the next to wake: the longest still, those across from `side` before the rest, the one just hit last. */
const wakes = (s: Statues, i: number): number => (s.still[i] === 0 ? -100 : s.still[i] + (Math.sign(SNAKE_SLOTS[i].root[0]) === -s.side ? 50 : 0))

/** A live snake's strike, `awake` s after it woke (`strikePose`'s −windup..1); 0 for a stone one. */
export function nightStrike(awake: number): number {
  const { rearS, strikeS } = MEDUSA_NIGHT
  if (awake < 0) return 0
  return awake < rearS ? -SNAKE.windup * smooth(awake / rearS) : -SNAKE.windup + (1 + SNAKE.windup) * smooth((awake - rearS) / (strikeS - rearS))
}

/** True when the strike lands (reaches full reach) between game seconds `t0` and `t1`. */
export function strikeLandsBetween(s: SnakeSlot, t0: number, t1: number): boolean {
  if (t1 <= t0) return false
  const land = SNAKE.holdAt * s.period - s.offset
  const n = Math.ceil((t0 - land) / s.period)
  const at = land + n * s.period
  return at > t0 && at <= t1
}

/** How far out of the curls the snake is: its phase's emergence, or its stub once destroyed. */
export function snakeLength(s: SnakeSlot, phaseStarted: number | null, age: number, alive: boolean): number {
  if (!alive) return SNAKE.stub
  if (phaseStarted === null) return 0
  return smooth((age - phaseStarted) / SNAKE.emergeS)
}

/** Radius of segment boundary `k` (0 at the root, `SNAKE.segments` at the head). */
export function snakeRadius(s: SnakeSlot, k: number): number {
  return s.radius * (1 - 0.6 * (k / SNAKE.segments))
}

/**
 * Lays the snake's centreline into `points` (`SNAKE.segments + 1` xyz triples, root-local), a quadratic curve from its
 * root out along `out` to its head: rearing over the root, swaying, then struck along `dir` (unit, towards the camera).
 * `grown` 0..1 scales it about its root; a dead stub (`alive` false) hooks back into the hair. `strike` as `strikePose`.
 */
export function laySnake(s: SnakeSlot, t: number, grown: number, alive: boolean, dir: V3, points: Float32Array, strike = alive ? strikePose(s, t) : 0): void {
  const L = s.length * grown
  const [rx, ry, rz] = s.root
  const [ox, oy, oz] = s.out
  const sway = Math.sin(t * SNAKE.swayHz * 2 * Math.PI + s.offset * 2.1) * SNAKE.sway
  // Sideways for the sway: out × up (or x when it grows straight up).
  let sx = -oz
  let sz = ox
  const sl = Math.hypot(sx, sz)
  if (sl < 1e-3) {
    sx = 1
    sz = 0
  } else {
    sx /= sl
    sz /= sl
  }
  const curl = alive ? 0 : -0.6
  // Control point: out along its growth; head: reared up and swayed, then thrown along `dir`.
  const cx = rx + ox * L * 0.6
  const cy = ry + oy * L * 0.6
  const cz = rz + oz * L * 0.6
  const reach = strike * SNAKE.reach * L
  const hx = rx + ox * L * 0.7 + sx * sway * L + dir[0] * reach
  const hy = ry + oy * L * 0.7 + (SNAKE.rear + curl) * L + dir[1] * reach
  const hz = rz + oz * L * 0.7 + sz * sway * L + dir[2] * reach + curl * L * 0.5
  const n = SNAKE.segments
  for (let k = 0; k <= n; k++) {
    const u = k / n
    const a = (1 - u) * (1 - u)
    const b = 2 * u * (1 - u)
    const c = u * u
    // A slither: a small wave along the body, out of phase with the sway.
    const wave = Math.sin(u * Math.PI * 2 - t * 5 + s.offset) * 0.06 * L * u * (1 - u) * 4
    points[k * 3] = a * rx + b * cx + c * hx + sx * wave
    points[k * 3 + 1] = a * ry + b * cy + c * hy
    points[k * 3 + 2] = a * rz + b * cz + c * hz + sz * wave
  }
}

/**
 * Where a snake's `head` (root-local) leans to on a narrow view, as an offset written to `out`: in to `SNAKE_LEAN.within`
 * of the view across and on towards `eye`, at most `most` long; none for a head already inside it or behind the camera.
 */
export function leanIntoView(head: Vector3, eye: Vector3, root: Object3D, camera: Camera, most: number, out: Vector3): Vector3 {
  out.copy(head).applyMatrix4(root.matrixWorld).project(camera)
  const x = Math.max(-SNAKE_LEAN.within, Math.min(SNAKE_LEAN.within, out.x))
  const past = Math.abs(out.x - x)
  if (!past || out.z > 1) return out.set(0, 0, 0)
  out.x = x
  root.worldToLocal(out.unproject(camera))
  out.lerp(eye, Math.min(SNAKE_LEAN.forwardMost, SNAKE_LEAN.forward * past))
  return out.sub(head).clampLength(0, most)
}

/** Bends a laid snake's `points` so its head moves by `by`, its root staying put. */
export function bendSnake(points: Float32Array, by: Vector3): void {
  for (let i = 0; i < points.length; i++) points[i] += by.getComponent(i % 3) * smooth(Math.floor(i / 3) / SNAKE.segments)
}

/** 0..1: her eyes open, `since` seconds after her stare begins (its phase), shut again `sinceBreak` after both its snakes are shot. */
export function gazeEyes(since: number, sinceBreak: number): number {
  if (since < 0) return 0
  return smooth(since / MEDUSA_GAZE.openS) * (1 - smooth(sinceBreak / MEDUSA_GAZE.openS))
}

/** How far out from the hub the stone reaches, `since` seconds into her stare (0 before it). */
export function gazeReach(since: number): number {
  if (since < 0) return 0
  const t = Math.min(1, (since - MEDUSA_GAZE.openS) / MEDUSA_GAZE.spreadS)
  // Out of her eyes in a rush, slowing as it nears the far side.
  return t <= 0 ? 0 : MEDUSA_GAZE.reach * (1 - (1 - t) ** 2)
}

/** How far out from the hub the stone has cracked off, `sinceBreak` seconds after both snakes of her stare are shot (0 before). */
export function gazeBreak(sinceBreak: number): number {
  if (sinceBreak < 0) return 0
  return MEDUSA_GAZE.reach * smooth(sinceBreak / MEDUSA_GAZE.breakS)
}

/** 0..1: the grey at the screen's edges, the rider `distance` from the hub, the stone out to `reach` and cracked off to `broken`: it fades as the crack nears. */
export function gazeEdge(reach: number, broken: number, distance: number): number {
  const held = Math.min(1, Math.max(0, (reach - distance) / MEDUSA_GAZE.edgeRamp))
  return held * Math.min(1, Math.max(0, (distance - broken) / (MEDUSA_GAZE.edgeRamp / 3)))
}
