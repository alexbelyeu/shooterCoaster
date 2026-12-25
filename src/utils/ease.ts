export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** 0 → 1 over `x` 0 → 1 with zero slope at both ends; clamped outside. */
export function smoothstep(x: number): number {
  const t = clamp01(x)
  return t * t * (3 - 2 * t)
}
