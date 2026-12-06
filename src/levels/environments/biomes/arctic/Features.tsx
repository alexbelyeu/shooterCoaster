import type { BiomeFeaturesProps } from '../../shared/types'
import IceFortress from '../../IceFortress'
import Aurora from './Aurora'
import { FORTRESS_SITE } from './config'
import IceCave from './IceCave'
import ShelfBreak from './ShelfBreak'
import Mammoth from './Mammoth'

/** How much brighter the aurora burns per unit of the atmosphere's `lampGlow` (the polar night, #994). */
const NIGHT_AURORA = 0.08

/** The aurora, the ice cave, the Ice Fortress, the shelf breaking under the airtime crest (#1384) and the mammoth when the level asks for them. */
export default function ArcticFeatures({ heightFn, groundFn, track, darkSections, atmosphere, shelfBreak, mammoth }: BiomeFeaturesProps) {
  return (
    <>
      <Aurora glow={1 + NIGHT_AURORA * (atmosphere.lampGlow ?? 0)} />
      {darkSections?.filter((s) => s.look === 'ice').map((s) => <IceCave key={s.from} table={track} section={s} groundFn={groundFn} />)}
      {shelfBreak && <ShelfBreak heightFn={heightFn} track={track} />}
      {mammoth && <Mammoth groundFn={groundFn} />}
      <IceFortress position={[FORTRESS_SITE.x, heightFn(FORTRESS_SITE.x, FORTRESS_SITE.z), FORTRESS_SITE.z]} />
    </>
  )
}
