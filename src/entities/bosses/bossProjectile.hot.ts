// A boss's lobbed projectile (the Yeti's snowballs, the Temple Guardian's rubble), pure and allocation-free per frame:
// thrown from a fist, it arcs to just beside and below the rider and keeps going past them.

export interface Point3 {
  x: number
  y: number
  z: number
}

/** Copies `p` into `out`. */
export function copyPoint(out: Point3, p: Point3): void {
  out.x = p.x
  out.y = p.y
  out.z = p.z
}

/** How a boss's projectiles fly. */
export interface LobFlight {
  /** Seconds from the throw to the rider. */
  flightS: number
  /** Height of the arc over the straight line, at its middle. */
  arc: number
  /** Passes the camera this far to the side and below. */
  side: number
  drop: number
  /** Fraction of a flight it keeps going past the camera. */
  overshoot: number
  /** How many can be in the air at once. */
  pool: number
  /** Its size, drawn and hit, over its kind's (1). */
  scale?: number
  /** The fraction of the flight by which it has swung onto the middle of the view and flies down it (#2261); unset, it never does. */
  centredBy?: number
}

/** Its place at `s` (0 thrown … 1 at the rider); past 1 it keeps going the same way. */
export function lobAt(out: Point3, from: Point3, to: Point3, s: number, arc: number): Point3 {
  out.x = from.x + (to.x - from.x) * s
  out.y = from.y + (to.y - from.y) * s + 4 * arc * s * (1 - s)
  out.z = from.z + (to.z - from.z) * s
  return out
}

/** Draws `p` in towards the camera's line of sight, `k` (0–1) of the way, keeping how far ahead it is. */
export function drawToCentre(p: Point3, camera: Point3, forward: Point3, k: number): Point3 {
  const ahead = (p.x - camera.x) * forward.x + (p.y - camera.y) * forward.y + (p.z - camera.z) * forward.z
  p.x += (camera.x + forward.x * ahead - p.x) * k
  p.y += (camera.y + forward.y * ahead - p.y) * k
  p.z += (camera.z + forward.z * ahead - p.z) * k
  return p
}

/** Where a lob aims: `aim.side` to the camera's right (`side` +1) or left (−1) and `aim.drop` below it, into `out`. */
export function aimPoint<P extends Point3>(out: P, camera: Point3, right: Point3, up: Point3, side: number, aim: { side: number; drop: number }): P {
  out.x = camera.x + right.x * side * aim.side - up.x * aim.drop
  out.y = camera.y + right.y * side * aim.side - up.y * aim.drop
  out.z = camera.z + right.z * side * aim.side - up.z * aim.drop
  return out
}

/** Whether it passed the rider between the last frame's `prevS` and this frame's `s`. */
export function passedCamera(prevS: number, s: number): boolean {
  return prevS < 1 && s >= 1
}

/** Whether it has flown far enough past the rider to be dropped. */
export function lobSpent(flight: LobFlight, s: number): boolean {
  return s >= 1 + flight.overshoot
}
