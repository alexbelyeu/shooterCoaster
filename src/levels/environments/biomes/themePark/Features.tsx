import { useMemo } from 'react'
import FerrisWheel from '../../FerrisWheel'
import Carousel from '../../Carousel'
import SwingRide from '../../SwingRide'
import type { BiomeFeaturesProps } from '../../shared/types'
import { getThemeParkLayout } from './layout'
import { RIDES } from './parkSpec'
import EntranceArch from './EntranceArch'
import Teacups from './Teacups'
import HighStriker from './HighStriker'
import Fireworks from '@/effects/Fireworks'
import type { Vec3 } from '@/utils/vec3'

const RIDE = { ferrisWheel: FerrisWheel, carousel: Carousel, swingRide: SwingRide, teacups: Teacups }

/** Rides, the entrance arch, the combo-streak fireworks (launched from the Ferris wheels and the arch) and level 1's High Striker (#1368) */
export default function ThemeParkFeatures({ heightFn, groundFn, track, atmosphere, highStriker }: BiomeFeaturesProps) {
  const { arch } = useMemo(() => getThemeParkLayout(track, heightFn, groundFn), [track, heightFn, groundFn])
  const launchPads = useMemo(() => {
    const pads: Vec3[] = RIDES.filter((r) => r.kind === 'ferrisWheel').map((r) => ({ x: r.x, y: groundFn(r.x, r.z), z: r.z }))
    if (arch) pads.push({ x: arch.x, y: arch.groundY, z: arch.z })
    return pads
  }, [arch, groundFn])
  return (
    <>
      {RIDES.map((r) => {
        const Ride = RIDE[r.kind]
        return (
          <Ride
            key={`${r.x},${r.z}`}
            position={[r.x, groundFn(r.x, r.z), r.z]}
            radius={r.radius}
            lampGlow={atmosphere.lampGlow}
          />
        )
      })}
      {arch && <EntranceArch arch={arch} />}
      {highStriker && <HighStriker groundFn={groundFn} />}
      <Fireworks pads={launchPads} />
    </>
  )
}
