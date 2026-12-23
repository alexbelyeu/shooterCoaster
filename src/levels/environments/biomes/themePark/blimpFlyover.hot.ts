/** The Golden Blimp's distant pass each frame (#1463), from its plan (`blimpFlyover.ts`): allocation-free, filled into `out`. */
import { MathUtils } from 'three'
import { secondsAtRidden } from '@/track/ridePhysics.hot'
import { FLYOVER, FLYOVER_HOOK, type Flyover, type FlyoverPose } from './blimpFlyover'

export function flyoverPose(f: Flyover, ridden: number, out: FlyoverPose): FlyoverPose {
  const s = secondsAtRidden(f.profile, ridden)
  const { dirX, dirZ, snag } = f
  const { at, hook, end } = out
  // A straight line that puts the trailing end on the wheel's top at the catch.
  const along = FLYOVER.trail + FLYOVER.speed * (s - FLYOVER.catchSeconds)
  out.visible = s >= FLYOVER.appearSeconds && s < FLYOVER.goneSeconds
  out.yaw = Math.atan2(-dirZ, dirX)
  hook.set(snag.x + dirX * along, snag.y + FLYOVER.drop, snag.z + dirZ * along)
  at.set(hook.x - dirX * FLYOVER_HOOK.x, hook.y - FLYOVER_HOOK.y, hook.z - dirZ * FLYOVER_HOOK.x)
  // The line's end trails free until the catch, holds the wheel's top until the snap, then whips back to its stub.
  const trailing = s < FLYOVER.catchSeconds
  const free = trailing ? 1 : MathUtils.smoothstep(s, FLYOVER.snapSeconds, FLYOVER.snapSeconds + FLYOVER.recoilSeconds)
  const left = trailing ? 1 : FLYOVER.stub
  end.set(hook.x - dirX * FLYOVER.trail * left, hook.y - FLYOVER.drop * left, hook.z - dirZ * FLYOVER.trail * left)
  end.lerpVectors(snag, end, free)
  return out
}
