/**
 * The Medusa of the Starr's motion, pure and allocation-free per frame (the specs it reads are in `medusaMotion.ts`). She
 * rises out of the hub, leans out for her second phase, ducks back for her last, and laughs and sinks back on defeat; each
 * snake grows from a slot in her curls, sways, rears and strikes at the camera; her arms reach for the wall beside her.
 */

import type { Camera, Object3D, Vector3 } from 'three'
import { smooth } from './bossCycle.hot'
import {
  MEDUSA_ARM, MEDUSA_BODY, MEDUSA_DEFEAT, MEDUSA_GAZE, MEDUSA_MAX_YAW, MEDUSA_REST_BACK, MEDUSA_RISE, SNAKE, SNAKE_LEAN,
  type RootPose, type V3,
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

/** 0 while she fights → 1 sunk back into the star, after her laugh. */
export function defeatSink(sinceDefeat: number): number {
  return sinceDefeat < 0 ? 0 : smooth((sinceDefeat - MEDUSA_DEFEAT.laughS) / MEDUSA_DEFEAT.sinkS)
}

/** Her laugh: a shake of the shoulders that fades out over `laughS`, 0 while she fights. */
export function laughShake(sinceDefeat: number): number {
  if (sinceDefeat < 0 || sinceDefeat > MEDUSA_DEFEAT.laughS) return 0
  return Math.sin(sinceDefeat * 34) * (1 - sinceDefeat / MEDUSA_DEFEAT.laughS)
}

/** Root-local placement: rise, lean (0..1), duck (0..1) and sink folded into an offset and a scale. */
export function bodyPlacement(age: number, lean: number, duck: number, sinceDefeat: number, out: { y: number; z: number; scale: number; pitch: number }) {
  const r = riseAmount(age) * (1 - defeatSink(sinceDefeat))
  const [, fy, fz] = MEDUSA_RISE.from
  out.y = fy - fy * r - MEDUSA_RISE.duck * duck * r
  out.z = MEDUSA_BODY.out * r + fz * (1 - r) + MEDUSA_RISE.leanOut * lean * r
  out.scale = MEDUSA_RISE.fromScale + (1 - MEDUSA_RISE.fromScale) * r
  out.pitch = MEDUSA_RISE.leanPitch * lean - (sinceDefeat >= 0 ? 0.35 * smooth(sinceDefeat / 0.3) * (1 - defeatSink(sinceDefeat)) : 0)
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
 * `grown` 0..1 scales it about its root; a dead stub (`alive` false) hooks back into the hair.
 */
export function laySnake(s: SnakeSlot, t: number, grown: number, alive: boolean, dir: V3, points: Float32Array): void {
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
  const strike = alive ? strikePose(s, t) : 0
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
  if (x === out.x || out.z > 1) return out.set(0, 0, 0)
  out.x = x
  root.worldToLocal(out.unproject(camera))
  out.lerp(eye, Math.min(SNAKE_LEAN.nearest, (SNAKE_LEAN.forward * out.distanceTo(head)) / out.distanceTo(eye)))
  return out.sub(head).clampLength(0, most)
}

/** Bends a laid snake's `points` so its head moves by `by`, its root staying put. */
export function bendSnake(points: Float32Array, by: Vector3): void {
  for (let i = 0; i < points.length; i++) points[i] += by.getComponent(i % 3) * smooth(Math.floor(i / 3) / SNAKE.segments)
}

/** 0 at her sides → 1 pinned to the wall: planted late in her rise, let go once she has laughed and starts to sink. */
export function armPlant(age: number, sinceDefeat: number): number {
  const planted = smooth((age - MEDUSA_ARM.plantAt) / MEDUSA_ARM.plantS)
  return sinceDefeat < 0 ? planted : planted * (1 - smooth((sinceDefeat - MEDUSA_DEFEAT.laughS) / MEDUSA_ARM.letGoS))
}

/**
 * `(x, y, z)` in the hub's frame (her units) into her root's frame posed by `pose`, written to `out`; a direction
 * (`point` false) is only turned.
 */
export function hubToRoot(x: number, y: number, z: number, pose: RootPose, out: number[], point = true): void {
  if (point) {
    y -= pose.y
    z -= pose.z
  }
  // Undo her turn, then her pitch, then her roll (`Medusa.tsx` sets them in YXZ order).
  let c = Math.cos(pose.yaw)
  let s = Math.sin(pose.yaw)
  const x1 = x * c - z * s
  const z1 = x * s + z * c
  c = Math.cos(pose.pitch)
  s = Math.sin(pose.pitch)
  const y2 = y * c + z1 * s
  const z2 = -y * s + z1 * c
  c = Math.cos(pose.roll)
  s = Math.sin(pose.roll)
  const k = point ? 1 / pose.scale : 1
  out[0] = (x1 * c + y2 * s) * k
  out[1] = (-x1 * s + y2 * c) * k
  out[2] = z2 * k
}

/**
 * Two-bone IK: the elbow and wrist of an arm from `shoulder` (bones `upper`, `fore`) reaching for `target`, its elbow
 * bent towards `pole`; out of reach, the wrist stops on the line to the target. All in one frame, written to `elbow`
 * and `wrist`.
 */
export function solveArm(
  shoulder: readonly number[], target: readonly number[], pole: readonly number[], upper: number, fore: number,
  elbow: number[], wrist: number[],
): void {
  let dx = target[0] - shoulder[0]
  let dy = target[1] - shoulder[1]
  let dz = target[2] - shoulder[2]
  const d = Math.hypot(dx, dy, dz) || 1e-6
  dx /= d
  dy /= d
  dz /= d
  const reach = Math.min(upper + fore - 1e-3, Math.max(Math.abs(upper - fore) + 1e-3, d))
  const cos = (upper * upper + reach * reach - fore * fore) / (2 * upper * reach)
  const along = upper * cos
  const h = upper * Math.sqrt(Math.max(0, 1 - cos * cos))
  // The pole, square to the reach.
  const pd = pole[0] * dx + pole[1] * dy + pole[2] * dz
  let px = pole[0] - pd * dx
  let py = pole[1] - pd * dy
  let pz = pole[2] - pd * dz
  const pl = Math.hypot(px, py, pz) || 1
  px /= pl
  py /= pl
  pz /= pl
  wrist[0] = shoulder[0] + dx * reach
  wrist[1] = shoulder[1] + dy * reach
  wrist[2] = shoulder[2] + dz * reach
  elbow[0] = shoulder[0] + dx * along + px * h
  elbow[1] = shoulder[1] + dy * along + py * h
  elbow[2] = shoulder[2] + dz * along + pz * h
}

/**
 * Her hand's basis on the wrist (#1135), written to `x`, `y`, `z` (unit, root-local): its back `y` turned from
 * `MEDUSA_REST_BACK` to `wall` (the wall's normal, unit) as it plants (`plant` 0..1), its fingers `z` on along the
 * forearm from `elbow` to `wrist`, square to the back, and `x` = `y` × `z`.
 */
export function handBasis(
  wall: readonly number[], elbow: readonly number[], wrist: readonly number[], plant: number,
  x: number[], y: number[], z: number[],
): void {
  const r = MEDUSA_REST_BACK
  let yx = r[0] + (wall[0] - r[0]) * plant
  let yy = r[1] + (wall[1] - r[1]) * plant
  let yz = r[2] + (wall[2] - r[2]) * plant
  const yl = Math.hypot(yx, yy, yz) || 1
  yx /= yl
  yy /= yl
  yz /= yl
  let zx = wrist[0] - elbow[0]
  let zy = wrist[1] - elbow[1]
  let zz = wrist[2] - elbow[2]
  const d = zx * yx + zy * yy + zz * yz
  zx -= d * yx
  zy -= d * yy
  zz -= d * yz
  const zl = Math.hypot(zx, zy, zz) || 1
  zx /= zl
  zy /= zl
  zz /= zl
  y[0] = yx
  y[1] = yy
  y[2] = yz
  z[0] = zx
  z[1] = zy
  z[2] = zz
  x[0] = yy * zz - yz * zy
  x[1] = yz * zx - yx * zz
  x[2] = yx * zy - yy * zx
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
