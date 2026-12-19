/**
 * Bat roosts (#1610), the per-frame half: judging a shot against a roost and each bat's pose, hanging, dropping and
 * swarming at the car. The roost and its placement are `batRoost.ts`. No allocations: every roosting bat calls these each
 * frame (`sc/no-hot-path-alloc`).
 */
import { ROOST, asleep, type Roost, type RoostBat } from './batRoost'

/** How far the point (`px`, `py`, `pz`) is from the shot's line ahead of `o` along unit `d`; Infinity behind it. */
export function lineMiss(px: number, py: number, pz: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number {
  const vx = px - ox
  const vy = py - oy
  const vz = pz - oz
  const along = vx * dx + vy * dy + vz * dz
  if (along <= 0) return Infinity
  return Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - along * along))
}


/**
 * A shot from `o` along unit `d` at `time`, judged once (`serial`): aimed at a sleeper (inside `hitRadius` of one, or of
 * one shot within `ROOST.recent`), it wakes nobody; otherwise within `ROOST.startle` of a sleeper, it wakes the roost, its
 * bats from the nearest the line on, `ROOST.wakeGap` apart. True when it woke the roost.
 */
export function judgeShot(
  roost: Roost, serial: number, time: number, hitRadius: number,
  ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
): boolean {
  if (roost.serial === serial) return false
  roost.serial = serial
  const { bats } = roost
  let near = Infinity
  for (let i = 0; i < bats.length; i++) {
    const b = bats[i]
    b.miss = lineMiss(b.x, b.y, b.z, ox, oy, oz, dx, dy, dz)
    const target = asleep(b, time) || (b.diedAt >= 0 && b.wakeAt < 0 && time - b.diedAt < ROOST.recent)
    if (target && b.miss < hitRadius) return false
    if (asleep(b, time) && b.miss < near) near = b.miss
  }
  if (near >= ROOST.startle) return false
  for (let i = 0; i < bats.length; i++) {
    const b = bats[i]
    if (!asleep(b, time)) continue
    let order = 0
    for (let j = 0; j < bats.length; j++) if (j !== i && asleep(bats[j], time) && (bats[j].miss < b.miss || (bats[j].miss === b.miss && j < i))) order++
    b.wakeAt = time + order * ROOST.wakeGap
  }
  return true
}

/** A roosting bat's pose: where it is, how folded (1 hanging, 0 open) and how far turned upside down (1 hanging). */
export interface RoostPose {
  x: number
  y: number
  z: number
  fold: number
  flip: number
}

const ease = (u: number) => {
  const c = Math.min(1, Math.max(0, u))
  return c * c * (3 - 2 * c)
}

/**
 * Its pose at `time`, hanging at (`hx`, `hy`, `hz`): asleep there, folded and upside down; woken, it drops `ROOST.drop`
 * as it turns over and unfolds (`ROOST.unfold`), then swirls at the car in the camera's frame (`cam`, its world matrix's
 * elements), from where it dropped to `ROOST.pass` behind the car over `ROOST.swarmSeconds`, and stays there, left behind.
 */
export function roostPose(out: RoostPose, bat: RoostBat, time: number, hx: number, hy: number, hz: number, cam: ArrayLike<number>): RoostPose {
  out.x = hx
  out.y = hy
  out.z = hz
  out.fold = 1
  out.flip = 1
  if (bat.wakeAt < 0 || time < bat.wakeAt) return out
  const t = time - bat.wakeAt
  if (t < ROOST.unfold) {
    const e = ease(t / ROOST.unfold)
    out.y = hy - ROOST.drop * e
    out.fold = 1 - e
    out.flip = 1 - e
    return out
  }
  out.fold = 0
  out.flip = 0
  if (bat.ended) {
    out.x = bat.ex
    out.y = bat.ey
    out.z = bat.ez
    return out
  }
  // The camera's right, up and back are its matrix's first three columns, its place the fourth.
  const cx = cam[12]
  const cy = cam[13]
  const cz = cam[14]
  if (!bat.swarming) {
    const vx = hx - cx
    const vy = hy - ROOST.drop - cy
    const vz = hz - cz
    bat.r0 = vx * cam[0] + vy * cam[1] + vz * cam[2]
    bat.u0 = vx * cam[4] + vy * cam[5] + vz * cam[6]
    bat.f0 = -(vx * cam[8] + vy * cam[9] + vz * cam[10])
    bat.swarming = true
  }
  const v = Math.min(1, (t - ROOST.unfold) / ROOST.swarmSeconds)
  const k = ease(v * 2.5)
  const a = bat.phase + ROOST.spin * v
  const r = bat.r0 + (ROOST.swirl * Math.cos(a) - bat.r0) * k
  const u = bat.u0 + (ROOST.swirl * 0.55 * Math.sin(a) - bat.u0) * k
  const f = bat.f0 + (-ROOST.pass - bat.f0) * v
  out.x = cx + r * cam[0] + u * cam[4] - f * cam[8]
  out.y = cy + r * cam[1] + u * cam[5] - f * cam[9]
  out.z = cz + r * cam[2] + u * cam[6] - f * cam[10]
  if (v === 1) {
    bat.ended = true
    bat.ex = out.x
    bat.ey = out.y
    bat.ez = out.z
  }
  return out
}
