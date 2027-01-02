import { useEffect, useMemo } from 'react'
import FerrisWheel from '../../FerrisWheel'
import Carousel from '../../Carousel'
import SwingRide from '../../SwingRide'
import type { BiomeFeaturesProps } from '../../shared/types'
import { getThemeParkLayout } from './layout'
import { LIFT_RIDES, RIDES } from './parkSpec'
import EntranceArch from './EntranceArch'
import Teacups from './Teacups'
import RunawayWheel from './RunawayWheel'
import { RUNAWAY_WHEEL, runawayRoll } from './runawayWheel'
import { DropTower, GreatCarousel } from './LiftRides'
import GiantSwing from './GiantSwing'
import BlimpFlyover from './BlimpFlyover'
import { blimpFlyover } from './blimpFlyover'
import { BALLOON_LANTERN, LANTERN_GLOW } from '@/entities/enemies/balloonAssets'
import Fireworks from '@/effects/Fireworks'
import type { Vec3 } from '@/utils/vec3'

const RIDE = { ferrisWheel: FerrisWheel, carousel: Carousel, swingRide: SwingRide, giantSwing: GiantSwing, teacups: Teacups, greatCarousel: GreatCarousel, dropTower: DropTower }

/** Rides (the big Ferris wheel the one that runs away mid-run, #1372, snagged by the Golden Blimp's distant pass, #1463), the two the first climb passes (#2567), the entrance arch, the combo-streak fireworks (launched from the Ferris wheels' stands and the arch) */
export default function ThemeParkFeatures({ heightFn, groundFn, track, speeds, atmosphere }: BiomeFeaturesProps) {
  const { arch, stalls } = useMemo(() => getThemeParkLayout(track, heightFn, groundFn), [track, heightFn, groundFn])
  const roll = useMemo(() => runawayRoll(track, speeds, stalls), [track, speeds, stalls])
  const flyover = useMemo(() => blimpFlyover(track, speeds, groundFn), [track, speeds, groundFn])
  const launchPads = useMemo(() => {
    const pads: Vec3[] = RIDES.filter((r) => r.kind === 'ferrisWheel').map((r) => ({ x: r.x, y: groundFn(r.x, r.z), z: r.z }))
    if (arch) pads.push({ x: arch.x, y: arch.groundY, z: arch.z })
    return pads
  }, [arch, groundFn])
  useEffect(() => {
    BALLOON_LANTERN.value = LANTERN_GLOW * (atmosphere.lampGlow ?? 0)
    return () => {
      BALLOON_LANTERN.value = 0
    }
  }, [atmosphere])
  return (
    <>
      {[...RIDES, ...LIFT_RIDES].filter((r) => r !== RUNAWAY_WHEEL).map((r) => {
        const Ride = RIDE[r.kind]
        return (
          <group key={`${r.x},${r.z}`} position={[r.x, groundFn(r.x, r.z), r.z]} rotation-y={r.yaw ?? 0} scale={r.scale ?? 1}>
            <Ride position={[0, 0, 0]} radius={r.radius} scale={r.scale} lampGlow={atmosphere.lampGlow} />
          </group>
        )
      })}
      <RunawayWheel track={track} roll={roll} stalls={stalls} groundFn={groundFn} lampGlow={atmosphere.lampGlow} />
      <BlimpFlyover track={track} flyover={flyover} />
      {arch && <EntranceArch arch={arch} />}
      <Fireworks pads={launchPads} />
    </>
  )
}
