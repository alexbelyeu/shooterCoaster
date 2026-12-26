import { ECHO, createEchoPings, ringRadius, type EchoMark, type EchoPings } from './echo'

/** The run's pings: `EchoPings.tsx` sends and draws them, each bat reads them as it moves (`Bat.tsx`). */
export const ECHO_PINGS = createEchoPings()

/**
 * Something listening for the rider's shots outside the dark (#1337): while `live`, every shot pings, lit or not, and one
 * that hits nothing lands `reach` down its line, on the cavern's far rock. The Mine Wyrm holds it while it fights.
 */
export const ECHO_LISTENER = { live: false, reach: 1100 }

/**
 * Each frame for a bat at (x, y, z): a live ring that has reached it outlines it for its `revealSeconds` and starts its
 * flinch, once per ping (a ring still sweeping past it on later frames does nothing more). `wideOnly`, for a bat of no
 * echo wave: only a `wide` ping reaches it. True when one did this frame.
 */
export function sweepEcho(p: EchoPings, m: EchoMark, x: number, y: number, z: number, now: number, wideOnly = false): boolean {
  let hit = false
  for (let i = 0; i < p.list.length; i++) {
    const ping = p.list[i]
    const age = now - ping.at
    const { reach } = ping
    if (ping.serial === 0 || m.seen[i] === ping.serial || age < 0 || age > reach.ringSeconds || (wideOnly && !reach.wide)) continue
    const r = ringRadius(age, reach)
    const dx = x - ping.x
    const dy = y - ping.y
    const dz = z - ping.z
    if (dx * dx + dy * dy + dz * dz > r * r) continue
    m.seen[i] = ping.serial
    m.revealedUntil = Math.max(m.revealedUntil, now + reach.revealSeconds)
    m.flinchUntil = now + reach.flinchSeconds
    m.flinchFor = reach.flinchSeconds
    hit = true
  }
  return hit
}

/** How strongly the bat is outlined at `now`: 1 while revealed, fading to 0 over the window's last `fadeSeconds`. */
export function revealLevel(m: EchoMark, now: number): number {
  return Math.min(1, Math.max(0, (m.revealedUntil - now) / ECHO.fadeSeconds))
}

/** The mine's trick (`biomes/mine/trick.ts`): only an echo wave's bats are in the dark, `shown` their `revealLevel`. */
export function unseen(echo: boolean, shown: number): boolean {
  return echo && shown === 0
}

/** How far through its flinch the bat is at `now`, 0..1 (0 when it isn't flinching). */
export function flinchPhase(m: EchoMark, now: number): number {
  const left = m.flinchUntil - now
  return left > 0 && left <= m.flinchFor ? 1 - left / m.flinchFor : 0
}
