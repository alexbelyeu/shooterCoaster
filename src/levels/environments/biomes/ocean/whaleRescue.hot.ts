/** Free the Whale's per-frame pose (#1380), called every frame by `NettedWhale.tsx`; the site and floats are `whaleRescue.ts`. */
import { smoothstep } from '@/utils/ease'
import { RESCUE, type RescueSite } from './whaleRescue'

/** After the fourth float: the net falls away, then the whale turns from the track and swims up toward the light. */
export const SWIM = { seconds: 6, travel: 320, rise: 6, turn: 0.9, pitch: 0.35, netFall: 30, netS: 1.6 } as const

export interface WhaleRescuePose {
  x: number
  y: number
  z: number
  /** Heading about world up (the mesh's `rotation.y`, its nose along +z), nose-up pitch and roll. */
  yaw: number
  pitch: number
  roll: number
  /** How far the net has sunk; it is gone `SWIM.netS` after the fourth float. */
  netDrop: number
  visible: boolean
}

/** The floats can be shot only while the car (arc distance `ridden`) is in the glass tunnel: not from above the water before it. */
export function floatsOpen(site: RescueSite, ridden: number): boolean {
  return ridden >= site.openS && ridden < site.closeS
}

/**
 * The whale `age` game seconds after it was freed (negative: still netted, struggling, `time` the level clock), into `out`.
 * It is gone once it has swum off.
 */
export function rescuePose(site: RescueSite, age: number, time: number, out: WhaleRescuePose): WhaleRescuePose {
  const yaw = Math.atan2(site.dirX, site.dirZ)
  if (age < 0) {
    out.x = site.x
    out.y = site.y
    out.z = site.z
    out.yaw = yaw + 0.06 * Math.sin(time * 1.3)
    out.pitch = 0.05 * Math.sin(time * 0.9)
    out.roll = 0.14 * Math.sin(time * 1.7)
    out.netDrop = 0
    out.visible = true
    return out
  }
  const u = age / SWIM.seconds
  // Away from the track: its nose swings toward -in.
  const turn = RESCUE.side * SWIM.turn * smoothstep(Math.min(u * 2, 1))
  const along = SWIM.travel * u * u
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  out.x = site.x + (site.dirX * c + site.dirZ * s) * along
  out.z = site.z + (site.dirZ * c - site.dirX * s) * along
  out.y = site.y + SWIM.rise * smoothstep(Math.min(u, 1))
  out.yaw = yaw + turn
  out.pitch = SWIM.pitch * Math.sin(Math.PI * Math.min(u, 1))
  out.roll = 0.25 * Math.sin(age * 2.2) * (1 - Math.min(u, 1))
  out.netDrop = SWIM.netFall * smoothstep(Math.min(age / SWIM.netS, 1))
  out.visible = u < 1
  return out
}
