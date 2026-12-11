/** Where a sound sits around the rider: pure, and its own module so `sfx.ts` (startup) doesn't drag the whole `sfxDesign.ts` table in with it. */

/** `farWet`: the reverb send's multiplier at `farM` and beyond (1 at `nearM`): a far sound is mostly room. */
export const SPATIAL = { panWidth: 0.75, nearM: 30, farM: 220, nearHz: 18000, farHz: 2400, farWet: 2.5 } as const

/** Camera-space (x, z), z < 0 ahead: the screen edge pans `panWidth`, behind the camera pans fully to its side; distance dulls it and wets its send. */
export function spatial(x: number, z: number, tanHalfHFov: number, out: { pan: number; cutoffHz: number; wet: number }) {
  const ahead = -z
  const side = ahead > 0.5 ? x / (ahead * tanHalfHFov) : Math.sign(x) * 1.5
  out.pan = Math.max(-1, Math.min(1, side)) * SPATIAL.panWidth
  const dist = Math.hypot(x, z)
  const f = Math.min(Math.max((dist - SPATIAL.nearM) / (SPATIAL.farM - SPATIAL.nearM), 0), 1)
  out.cutoffHz = SPATIAL.nearHz * Math.pow(SPATIAL.farHz / SPATIAL.nearHz, f)
  out.wet = 1 + (SPATIAL.farWet - 1) * f
  return out
}
