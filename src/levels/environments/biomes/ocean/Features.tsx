import type { BiomeFeaturesProps } from '../../shared/types'
import SunkenCity from '../../SunkenCity'
import { SUNKEN_CITY_POSITION } from './config'
import Whale from './Whale'
import Splashdown from './Splashdown'
import SeaArch from './SeaArch'
import Maelstrom from './Maelstrom'
import RogueWave from './RogueWave'
import NettedWhale from './NettedWhale'

/**
 * Ocean landmark, the splashdown into the ride's glass tunnel and the sea arch over its corkscrew (#865), the whale that
 * breaches across the ride when the level asks for one (#793), netted beside the tunnel on level 3 (#1380), the Rogue Wave
 * over its camelbacks (#1375), and the Maelstrom (#1378).
 */
export default function OceanFeatures({ track, speeds, whale, maelstrom, rogueWave, seaArch }: BiomeFeaturesProps) {
  return (
    <>
      <SunkenCity position={SUNKEN_CITY_POSITION} />
      <Splashdown track={track} />
      {seaArch && <SeaArch spec={seaArch} />}
      {whale && <Whale track={track} speeds={speeds} spec={whale} />}
      {maelstrom && <Maelstrom track={track} speeds={speeds} spec={maelstrom} />}
      {rogueWave && <RogueWave track={track} speeds={speeds} spec={rogueWave} />}
      {whale?.rescue && <NettedWhale track={track} />}
    </>
  )
}
