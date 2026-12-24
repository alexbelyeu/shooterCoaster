/** The Golden Blimp's distant pass each frame (#1463), from its plan (`blimpFlyover.ts`): allocation-free, filled into `out`. */
import { MathUtils } from 'three'
import { secondsAtRidden } from '@/track/ridePhysics.hot'
import { FLYOVER, FLYOVER_HOOK, type Flyover, type FlyoverPose } from './blimpFlyover'

export function flyoverPose(f: Flyover, ridden: number, out: FlyoverPose): FlyoverPose {
  const s = secondsAtRidden(f.profile, ridden)
  const { snag } = f
  const back = s >= FLYOVER.returnSeconds
  const dirX = back ? 0 : f.dirX
  const dirZ = back ? -1 : f.dirZ
  const { at, hook, end } = out
  // A straight line that puts the trailing end on the wheel's top at the catch.
  const along = back ? FLYOVER.speed * (s - FLYOVER.overSeconds) : FLYOVER.trail + FLYOVER.speed * (s - FLYOVER.catchSeconds)
  out.visible = s >= FLYOVER.appearSeconds && s < FLYOVER.goneSeconds
  out.yaw = Math.atan2(-dirZ, dirX)
  const from = back ? FLYOVER.over : snag
  hook.set(from.x + dirX * along, back ? from.y : from.y + FLYOVER.drop, from.z + dirZ * along)
  at.set(hook.x - dirX * FLYOVER_HOOK.x, hook.y - FLYOVER_HOOK.y, hook.z - dirZ * FLYOVER_HOOK.x)
  // The line's end trails free until the catch, holds the wheel's top until the snap, then whips back to its stub, reeled in for the low pass.
  const trailing = s < FLYOVER.catchSeconds
  const free = trailing ? 1 : MathUtils.smoothstep(s, FLYOVER.snapSeconds, FLYOVER.snapSeconds + FLYOVER.recoilSeconds)
  const left = trailing ? 1 : back ? 0.05 : FLYOVER.stub
  end.set(hook.x - dirX * FLYOVER.trail * left, hook.y - FLYOVER.drop * left, hook.z - dirZ * FLYOVER.trail * left)
  end.lerpVectors(snag, end, free)
  return out
}
