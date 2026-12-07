import { ECHO_KILL } from '@/levels/scoring'

/**
 * Echo (#1410, level 10's special mechanic): in the mine's dark every shot is a sonar ping. A cyan ring sweeps out from
 * where the shot lands for `ringSeconds`, and every bat it reaches is outlined for `revealSeconds` and flinches out of
 * formation for `flinchSeconds`. A kill on an outlined bat pays `ECHO_KILL` (`levels/scoring.ts`) over its type's. Game seconds and world units;
 * the per-frame reads are in `echo.hot.ts`. No React or three: `echo.test.ts` pins it.
 */
export const ECHO = {
  /** How far a ring sweeps, eased out over `ringSeconds`. */
  maxRadius: 600,
  ringSeconds: 1,
  revealSeconds: 1.5,
  /** The reveal's outline fades over its last this many seconds. */
  fadeSeconds: 0.3,
  flinchSeconds: 0.4,
  /** Pings alive at once, and the least time between two: a held trigger pings a few times a second, not every shot. */
  pings: 4,
  minGapSeconds: 0.25,
  /** Where a shot that hits nothing lands: this far down its line, on the drift's rock. */
  reach: 320,
} as const

export interface EchoPing {
  /** 0 for a slot never used; each ping sent gets the next. */
  serial: number
  x: number
  y: number
  z: number
  /** Game seconds it was sent. */
  at: number
}

export interface EchoPings {
  list: EchoPing[]
  serial: number
}

/** A bat's echo state: until when it is outlined and flinching, and the serial of the last ping each slot showed it. */
export interface EchoMark {
  revealedUntil: number
  flinchUntil: number
  seen: number[]
}

export function createEchoPings(): EchoPings {
  return { list: Array.from({ length: ECHO.pings }, () => ({ serial: 0, x: 0, y: 0, z: 0, at: -Infinity })), serial: 0 }
}

export function resetEchoPings(p: EchoPings): void {
  for (const ping of p.list) {
    ping.serial = 0
    ping.at = -Infinity
  }
}

export function createEchoMark(): EchoMark {
  return { revealedUntil: -Infinity, flinchUntil: -Infinity, seen: new Array<number>(ECHO.pings).fill(0) }
}

/** A ring's radius `age` seconds after its ping: 0 before it, eased out (cubic) to `maxRadius` at `ringSeconds`. */
export function ringRadius(age: number): number {
  const u = Math.min(1, Math.max(0, age / ECHO.ringSeconds))
  return ECHO.maxRadius * (1 - (1 - u) ** 3)
}

/**
 * Sends a ping from (x, y, z) at game time `now` into the oldest slot. False, and nothing sent, while the newest ping is
 * under `minGapSeconds` old. A slot sent after `now` is a previous run's (the clock restarts on a Retry) and counts as free.
 */
export function emitPing(p: EchoPings, x: number, y: number, z: number, now: number): boolean {
  let oldest = p.list[0]
  let oldestAt = Infinity
  for (const ping of p.list) {
    const at = ping.at > now ? -Infinity : ping.at
    if (now - at < ECHO.minGapSeconds) return false
    if (at < oldestAt) {
      oldest = ping
      oldestAt = at
    }
  }
  oldest.serial = ++p.serial
  oldest.x = x
  oldest.y = y
  oldest.z = z
  oldest.at = now
  return true
}

/** The points a kill on this bat earns over its type's at `now`, and its popup's label: `ECHO_KILL` while it is outlined, else null. */
export function echoBonus(m: EchoMark, now: number): typeof ECHO_KILL | null {
  return now < m.revealedUntil ? ECHO_KILL : null
}
