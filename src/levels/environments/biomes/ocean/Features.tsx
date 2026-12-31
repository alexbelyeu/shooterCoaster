import type { BiomeFeaturesProps } from '../../shared/types'
import SunkenCity from '../../SunkenCity'
import CityLights from './CityLights'
import { SUNKEN_CITY_POSITION } from './config'
import Splashdown from './Splashdown'

/** Ocean's landmark, its lights on a Night Ride, and the splashdown into the ride's glass tunnel; the rest are level 3's `mechanics/`. */
export default function OceanFeatures({ track, atmosphere }: BiomeFeaturesProps) {
  return (
    <>
      <SunkenCity position={SUNKEN_CITY_POSITION} />
      {!!atmosphere.lampGlow && <CityLights />}
      <Splashdown track={track} />
    </>
  )
}
