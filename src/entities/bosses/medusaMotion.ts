/**
 * The Medusa of the Starr's motion, pure and allocation-free per frame. Root-local frame: the origin at the star's hub,
 * +z out of the star towards the hall (the rider), y up. She rises out of the hub, leans out for her second phase, ducks
 * back for her last, and laughs and sinks back on defeat; each snake grows from a slot in her curls, sways, rears and
 * strikes at the camera.
 */

import { GYM_SCALE, STAR, toWorld } from '@/levels/environments/biomes/gym/blockout'
import { smooth } from './bossCycle.hot'

type V3 = readonly [number, number, number]

/** The star's front at its hub (world): her root's origin before she rises out. */
export const MEDUSA_HUB: V3 = (() => {
  const c = toWorld(STAR.centre)
  const proud = STAR.depth * GYM_SCALE + 2
  return [c.x + STAR.facing.x * proud, c.y, c.z + STAR.facing.z * proud]
})()

/**
 * Her size against the hall: she is modelled (everything in this module) at the hall's first scale, `GYM_SCALE` 16;
 * `Medusa.tsx` scales her root, her offsets from the hub and her snakes' hit spheres by this, so she keeps her size
 * against the star when the hall grows (#592).
 */
export const MEDUSA_SIZE = GYM_SCALE / 16

/** How far she turns her head and shoulders towards the rider, either way (radians). */
export const MEDUSA_MAX_YAW = 0.35

export const MEDUSA_BODY = {
  /**
   * Out from the star's front to her root at full rise. With `MEDUSA_RISE.leanOut` it keeps her bust off the ride's
   * last stretch, which turns round in the pit in front of her (`gymTrack.test.ts` checks the clearance).
   */
  out: 35,
  /** Head centre (its sphere is about 80 across, the curls reach ~140 out). */
  head: [0, 40, 0] as V3,
} as const

export const MEDUSA_RISE = {
  riseS: 1.6,
  /** Where she starts, inside the hub: down and back into the wall, and small. */
  from: [0, -110, -170] as V3,
  fromScale: 0.3,
  /** The second phase: this much further out, pitched this far forwards. */
  leanOut: 25,
  leanPitch: 0.16,
  leanS: 0.8,
  /**
   * The last phase, the crown snake alone: she draws back from her lean and ducks this far down into the star, so the
   * snake on her crown stands in the rider's view as the car runs at her face (#856; `gymTrack.test.ts` holds it there).
   */
  duck: 50,
} as const

export interface Ellipsoid {
  at: V3
  radii: V3
}

/** Her bust's solid shapes, root-local: `MEDUSA_BODY_GEO` draws the first three, the last bounds her curls. */
export const MEDUSA_BUST = {
  shoulders: { at: [0, -92, -5], radii: [138, 52, 62] },
  gown: { at: [0, -150, 0], radii: [132, 72, 68] },
  head: { at: [0, 40, 0], radii: [66, 80, 68] },
  curls: { at: [0, 54, -12], radii: [113, 117, 105] },
} as const satisfies Record<string, Ellipsoid>

/** Her turn towards a point `side` across and `out` in front of the hub (root-local x / z), clamped to `MEDUSA_MAX_YAW`. */
export function yawToward(x: number, z: number): number {
  return Math.max(-MEDUSA_MAX_YAW, Math.min(MEDUSA_MAX_YAW, Math.atan2(x, z)))
}

/**
 * The smallest of `p`'s (root-local) distances from each bust shape grown by `margin`, in units of that shape's
 * radii: under 1 is inside one.
 */
export function bustClearance(p: V3, margin: number): number {
  let min = Infinity
  for (const { at, radii } of Object.values(MEDUSA_BUST)) {
    const d = Math.hypot((p[0] - at[0]) / (radii[0] + margin), (p[1] - at[1]) / (radii[1] + margin), (p[2] - at[2]) / (radii[2] + margin))
    if (d < min) min = d
  }
  return min
}

export const MEDUSA_DEFEAT = {
  laughS: 1.3,
  sinkS: 1.5,
} as const

/** Her defeat's chalk bursts, at these heights up her local frame. One explosion slot each. */
export const MEDUSA_DEFEAT_BURST_YS: readonly number[] = [40, -60, 140]

export const SNAKE = {
  segments: 8,
  /** Seconds a snake takes to uncoil out of the curls when its phase begins. */
  emergeS: 0.6,
  /** A destroyed snake's stub: this much of its length, curled back into the hair. */
  stub: 0.22,
  /** Of its length: how far the head rears up over its root, sways sideways, rears back before a strike and reaches in one. */
  rear: 0.42,
  sway: 0.16,
  windup: 0.3,
  reach: 1.25,
  swayHz: 1.3,
  /** One strike cycle in fractions of its period: coiled and swaying, rearing back, the strike, held out, recoiling. */
  windupAt: 0.5,
  strikeAt: 0.72,
  holdAt: 0.8,
  recoilAt: 0.88,
} as const

export interface SnakeSlot {
  /** Where it grows from the curls. */
  root: V3
  /** Unit direction it grows in. */
  out: V3
  length: number
  /** Body radius at the root (it tapers to `0.4×` at the head). */
  radius: number
  phase: number
  /** Seconds per strike, and where in its cycle it starts, so the snakes take turns. */
  period: number
  offset: number
}

const norm = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}

const slot = (root: V3, out: V3, phase: number, period: number, offset: number, length = 120, radius = 17): SnakeSlot => ({
  root, out: norm(...out), length, radius, phase, period, offset,
})

/**
 * Four from the sides of her curls first, four more (faster) from below and above them, then the crown snake: it dips
 * forwards over her brow before it rears, so its head stands low enough over hers to stay in the rider's view (#856).
 */
export const SNAKE_SLOTS: readonly SnakeSlot[] = [
  slot([95, 75, 15], [0.85, 0.45, 0.35], 0, 3, 0),
  slot([-95, 75, 15], [-0.85, 0.45, 0.35], 0, 3, 1.5),
  slot([62, 135, 10], [0.5, 0.8, 0.35], 0, 3, 0.75),
  slot([-62, 135, 10], [-0.5, 0.8, 0.35], 0, 3, 2.25),
  slot([112, 15, 0], [0.95, 0.05, 0.35], 1, 2.2, 0.3),
  slot([-112, 15, 0], [-0.95, 0.05, 0.35], 1, 2.2, 1.4),
  slot([30, 158, 0], [0.3, 0.9, 0.3], 1, 2.2, 0.85),
  slot([-30, 158, 0], [-0.3, 0.9, 0.3], 1, 2.2, 1.95),
  slot([0, 172, -5], [0, -0.26, 0.97], 2, 2.6, 0.6, 130, 25),
]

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

/** Her root's pose against the hub (her units, as `Medusa.tsx` places it): `bodyPlacement`'s offset, scale and pitch, her turn and roll. */
export interface RootPose {
  y: number
  z: number
  scale: number
  pitch: number
  yaw: number
  roll: number
}

/** The wall the Starr stands on, as z in the hub's frame (her units): the hub is the star's front, its depth behind. */
const WALL_Z = -(STAR.depth * GYM_SCALE + 2) / MEDUSA_SIZE

/**
 * Her arms (#952): two bones from each shoulder (root-local, x by side), solved every frame so her hands stay pinned to
 * the wall beside her while she turns, leans out and ducks. Her hands come out of the hub at her sides as she rises,
 * plant on the wall, and let go as she sinks.
 */
export const MEDUSA_ARM = {
  shoulder: [122, -96, -4] as V3,
  upper: 98,
  fore: 88,
  /** Each bone's radius at its root; it tapers to `0.75×`. */
  upperRadius: 28,
  foreRadius: 21,
  /** Where her wrists pin her hands to the wall, in the hub's frame (x by side), the palm's half thickness off it. */
  grip: [212, -62, WALL_Z + 6] as V3,
  /** Her wrists before they plant and once they let go, root-local (x by side): low at her sides. */
  rest: [168, -200, 40] as V3,
  /** The way her elbows bend, root-local (x by side): out and back towards the wall. */
  pole: [0.8, 0.5, -0.6] as V3,
  /** Seconds into her rise when her hands reach for the wall, and how long they take to plant; to let go on defeat. */
  plantAt: 0.8,
  plantS: 0.6,
  letGoS: 0.4,
} as const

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
