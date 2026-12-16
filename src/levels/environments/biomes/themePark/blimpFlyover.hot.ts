/** The Golden Blimp's distant pass each frame (#1463), from its plan (`blimpFlyover.ts`): allocation-free, filled into `out`. */
import { MathUtils } from 'three'
import { secondsAtRidden } from '@/track/ridePhysics.hot'
import { FLYOVER, FLYOVER_HOOK, type Flyover } from './blimpFlyover'

export interface FlyoverPose {
  /** Level seconds at the ride's own pace that the distance ridden stands for. */
  seconds: number
  /** In the sky: from `appearSeconds` until `goneSeconds`. */
  visible: boolean
  /** The model's origin, and its yaw about y (the model's nose is +x). */
  x: number
  y: number
  z: number
  yaw: number
  /** The anchor line, from its hook under the gondola to its end. */
  hookX: number
  hookY: number
  hookZ: number
  endX: number
  endY: number
  endZ: number
  /** 0 trailing free, 1 caught on the wheel's top, 2 parted. */
  line: 0 | 1 | 2
}

/** Its pose at ride distance `ridden`. */
export function flyoverPose(f: Flyover, ridden: number, out: FlyoverPose): FlyoverPose {
  const s = secondsAtRidden(f.profile, ridden)
  const { dirX, dirZ, snag } = f
  // The hook flies a straight line that puts the line's trailing end on the wheel's top at the catch.
  const along = FLYOVER.trail + FLYOVER.speed * (s - FLYOVER.catchSeconds)
  out.seconds = s
  out.visible = s >= FLYOVER.appearSeconds && s < FLYOVER.goneSeconds
  out.hookX = snag.x + dirX * along
  out.hookY = snag.y + FLYOVER.drop
  out.hookZ = snag.z + dirZ * along
  out.x = out.hookX - dirX * FLYOVER_HOOK.x
  out.y = out.hookY - FLYOVER_HOOK.y
  out.z = out.hookZ - dirZ * FLYOVER_HOOK.x
  out.yaw = Math.atan2(-dirZ, dirX)
  if (s < FLYOVER.catchSeconds) {
    out.line = 0
    out.endX = out.hookX - dirX * FLYOVER.trail
    out.endY = out.hookY - FLYOVER.drop
    out.endZ = out.hookZ - dirZ * FLYOVER.trail
  } else if (s < FLYOVER.snapSeconds) {
    out.line = 1
    out.endX = snag.x
    out.endY = snag.y
    out.endZ = snag.z
  } else {
    // Parted: what is left whips back under the gondola.
    const e = MathUtils.smoothstep(s, FLYOVER.snapSeconds, FLYOVER.snapSeconds + FLYOVER.recoilSeconds)
    out.line = 2
    out.endX = MathUtils.lerp(snag.x, out.hookX - dirX * FLYOVER.trail * FLYOVER.stub, e)
    out.endY = MathUtils.lerp(snag.y, out.hookY - FLYOVER.drop * FLYOVER.stub, e)
    out.endZ = MathUtils.lerp(snag.z, out.hookZ - dirZ * FLYOVER.trail * FLYOVER.stub, e)
  }
  return out
}
