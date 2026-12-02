import { smoothstep } from '@/utils/ease'
import { BEAM, type SunBeam } from './sunMirror'

/**
 * The beam `age` game seconds after the hit, written into `out`; a negative age (never hit) is dark. The light starts
 * as the swing lands. Called every frame by `SunMirror.tsx`.
 */
export function sunBeam(age: number, out: SunBeam): SunBeam {
  if (age < 0) {
    out.swing = 0
    out.reach = 0
    out.glow = 0
    return out
  }
  const u = Math.min(age / BEAM.swingS, 1)
  out.swing = 1 - (1 - u) ** 3 + 0.08 * Math.sin(Math.PI * u)
  out.reach = smoothstep((age - 0.6 * BEAM.swingS) / BEAM.reachS)
  out.glow = smoothstep((age - 0.6 * BEAM.swingS) / (0.5 * BEAM.reachS))
  return out
}

/** The mirror can be shot until the car reaches the passage's first dark ramp (the doorway's run in), track parameter `from`. */
export function mirrorOpen(t: number, from: number): boolean {
  return t < from
}
