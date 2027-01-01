import { ECHO_KILL } from '@/levels/scoring'
import { clamp01, smoothstep } from '@/utils/ease'

/**
 * Echo (#1410, level 10's special mechanic): in the mine's dark every shot is a sonar ping. Where it lands flares warm for
 * `flareSeconds` (#1756: no drawn ring), and its unseen echo sweeps out from there for `ringSeconds`: every bat it reaches
 * is outlined for `revealSeconds` and flinches out of formation for `flinchSeconds`. A kill on an outlined bat pays `ECHO_KILL` (`levels/scoring.ts`) over its type's. Game seconds and world units;
 * the per-frame reads are in `echo.hot.ts`. No React or three: `echo.test.ts` pins it.
 */
export const ECHO = {
  /** How far a ping's echo sweeps, eased out over `ringSeconds`. */
  maxRadius: 600,
  ringSeconds: 1,
  revealSeconds: 1.5,
  /** The reveal's outline fades over its last this many seconds. */
  fadeSeconds: 0.3,
  /** The warm flare where a shot lands: up over `flareRiseSeconds`, gone at `flareSeconds`. */
  flareSeconds: 0.5,
  flareRiseSeconds: 0.06,
  flinchSeconds: 0.4,
  /**
   * Pings alive at once, and the least time between two: a held trigger flares under 3 times a second, inside WCAG 2.3.1's
   * three-flash limit, not every shot.
   */
  pings: 4,
  minGapSeconds: 0.375,
  /** Where a shot that hits nothing lands: this far down its line, on the drift's rock. */
  reach: 320,
  /** A shot's ping reaches only an echo wave's bats and is held back by `minGapSeconds` (a set piece's `EchoReach` is `wide`). */
  wide: false,
} as const

/**
 * How far one ping reaches and how long what it shows stays shown. `wide`: a set piece's ping (level 10's Singing Geode,
 * #1413), which reaches every bat, not only an echo wave's, and is never held back by `minGapSeconds`.
 */
export interface EchoReach {
  maxRadius: number
  ringSeconds: number
  revealSeconds: number
  flinchSeconds: number
  wide: boolean
}

/** A shot's ping: passed whole, `ECHO` would ship as an object (#3328). */
const SHOT_REACH: EchoReach = {
  maxRadius: ECHO.maxRadius,
  ringSeconds: ECHO.ringSeconds,
  revealSeconds: ECHO.revealSeconds,
  flinchSeconds: ECHO.flinchSeconds,
  wide: ECHO.wide,
}

export interface EchoPing {
  /** 0 for a slot never used; each ping sent gets the next. */
  serial: number
  x: number
  y: number
  z: number
  /** Game seconds it was sent. */
  at: number
  reach: EchoReach
}

export interface EchoPings {
  list: EchoPing[]
  serial: number
}

/** A bat's echo state: until when it is outlined and flinching (and for how long that flinch), and the serial of the last ping each slot showed it. */
export interface EchoMark {
  revealedUntil: number
  flinchUntil: number
  flinchFor: number
  seen: number[]
}

export function createEchoPings(): EchoPings {
  return { list: Array.from({ length: ECHO.pings }, () => ({ serial: 0, x: 0, y: 0, z: 0, at: -Infinity, reach: SHOT_REACH })), serial: 0 }
}

export function resetEchoPings(p: EchoPings): void {
  for (const ping of p.list) {
    ping.serial = 0
    ping.at = -Infinity
  }
}

export function createEchoMark(): EchoMark {
  return { revealedUntil: -Infinity, flinchUntil: -Infinity, flinchFor: ECHO.flinchSeconds, seen: new Array<number>(ECHO.pings).fill(0) }
}

/** A ring's radius `age` seconds after its ping: 0 before it, eased out (cubic) to `maxRadius` at `ringSeconds`. */
export function ringRadius(age: number, reach: EchoReach = SHOT_REACH): number {
  const u = clamp01(age / reach.ringSeconds)
  return reach.maxRadius * (1 - (1 - u) ** 3)
}

/**
 * Sends a ping from (x, y, z) at game time `now` into the oldest slot. False, and nothing sent, while the newest ping is
 * under `minGapSeconds` old (unless `reach` is `wide`). A slot sent after `now` is a previous run's (the clock restarts on
 * a Retry) and counts as free.
 */
export function emitPing(p: EchoPings, x: number, y: number, z: number, now: number, reach: EchoReach = SHOT_REACH): boolean {
  let oldest = p.list[0]
  let oldestAt = Infinity
  for (const ping of p.list) {
    const at = ping.at > now ? -Infinity : ping.at
    if (!reach.wide && now - at < ECHO.minGapSeconds) return false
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
  oldest.reach = reach
  return true
}

/** The points a kill on this bat earns over its type's at `now`, and its popup's label: `ECHO_KILL` while it is outlined, else null. */
export function echoBonus(m: EchoMark, now: number): typeof ECHO_KILL | null {
  return now < m.revealedUntil ? ECHO_KILL : null
}

/**
 * How bright a ping's flare is `age` seconds after it, 0..1: a smoothstep up over `flareRiseSeconds` (never a one-frame
 * jump) times a quadratic fade to 0 at `flareSeconds`; 0 before the ping and after.
 */
export function flareLevel(age: number): number {
  if (!(age >= 0) || age >= ECHO.flareSeconds) return 0
  return smoothstep(age / ECHO.flareRiseSeconds) * (1 - age / ECHO.flareSeconds) ** 2
}
