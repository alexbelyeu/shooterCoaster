/** Wind streaks' per-frame opacity and clock rate (`windStreaks.ts` has the constants and the layout). */
import { smoothstep } from '@/utils/ease'
import { STREAK_MAX_OPACITY, STREAK_SPEED_THRESHOLD, STREAK_TUNNEL_OPACITY, STREAK_TUNNEL_RATE } from './windStreaks'

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : 0)

/** By speed past `STREAK_SPEED_THRESHOLD`, or `tunnel` (0–1, `tunnelDepth`) if that is more, × the Screen-shake scale. */
export function streakOpacity(speedNorm: number, motionScale: number, tunnel = 0): number {
  if (!Number.isFinite(speedNorm) || !Number.isFinite(motionScale)) return 0
  const opacity = Math.max(STREAK_MAX_OPACITY * smoothstep((speedNorm - STREAK_SPEED_THRESHOLD) / (1 - STREAK_SPEED_THRESHOLD)), STREAK_TUNNEL_OPACITY * clamp01(tunnel))
  return opacity * Math.min(Math.max(motionScale, 0), 1)
}

/** Streak clock rate × game time. */
export function streakRate(speedNorm: number, tunnel = 0): number {
  return (Number.isFinite(speedNorm) ? 1 + Math.min(Math.max(speedNorm, 0), 1) : 1) + STREAK_TUNNEL_RATE * clamp01(tunnel)
}
