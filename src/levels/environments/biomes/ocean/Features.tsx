import type { BiomeFeaturesProps } from '../../shared/types'
import SunkenCity from '../../SunkenCity'
import { SUNKEN_CITY_POSITION } from './config'
import Splashdown from './Splashdown'

/**
 * Ocean landmark and the splashdown into the ride's glass tunnel. Level 3's sea arch, whale, Maelstrom and Rogue Wave are
 * its mechanics (`mechanics/`).
 */
export default function OceanFeatures({ track }: BiomeFeaturesProps) {
  return (
    <>
      <SunkenCity position={SUNKEN_CITY_POSITION} />
      <Splashdown track={track} />
    </>
  )
}
