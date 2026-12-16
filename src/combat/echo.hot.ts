import { ECHO, createEchoPings, ringRadius, type EchoMark, type EchoPings } from './echo'

/** The run's pings: `EchoPings.tsx` sends and draws them, each bat reads them as it moves (`Bat.tsx`). */
export const ECHO_PINGS = createEchoPings()

/**
 * Something listening for the rider's shots outside the dark (#1337): while `live`, every shot pings, lit or not, and one
 * that hits nothing lands `reach` down its line, on the cavern's far rock. The Mine Wyrm holds it while it fights.
 */
export const ECHO_LISTENER = { live: false, reach: 1100 }

/**
 * Each frame for a bat at (x, y, z): a live ring that has reached it outlines it for `revealSeconds` and starts its
 * flinch, once per ping (a ring still sweeping past it on later frames does nothing more). True when one did this frame.
 */
export function sweepEcho(p: EchoPings, m: EchoMark, x: number, y: number, z: number, now: number): boolean {
  let hit = false
  for (let i = 0; i < p.list.length; i++) {
    const ping = p.list[i]
    const age = now - ping.at
    if (ping.serial === 0 || m.seen[i] === ping.serial || age < 0 || age > ECHO.ringSeconds) continue
    const r = ringRadius(age)
    const dx = x - ping.x
    const dy = y - ping.y
    const dz = z - ping.z
    if (dx * dx + dy * dy + dz * dz > r * r) continue
    m.seen[i] = ping.serial
    m.revealedUntil = now + ECHO.revealSeconds
    m.flinchUntil = now + ECHO.flinchSeconds
    hit = true
  }
  return hit
}

/** How strongly the bat is outlined at `now`: 1 while revealed, fading to 0 over the window's last `fadeSeconds`. */
export function revealLevel(m: EchoMark, now: number): number {
  return Math.min(1, Math.max(0, (m.revealedUntil - now) / ECHO.fadeSeconds))
}

/** How far through its flinch the bat is at `now`, 0..1 (0 when it isn't flinching). */
export function flinchPhase(m: EchoMark, now: number): number {
  const left = m.flinchUntil - now
  return left > 0 && left <= ECHO.flinchSeconds ? 1 - left / ECHO.flinchSeconds : 0
}
