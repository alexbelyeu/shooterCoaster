import { useLayoutEffect, useMemo } from 'react'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import { trackExtent } from '@/levels/environments/shared/trackScatter'
import { CITY_REACH, layoutCity, streetTowers } from './cityLayout'
import { atSunrise } from './config'
import { bakeSunShade, setSunShade } from './sunShade'
import { GLYPH_MAP } from './cityNeon'
import { SIGN_MAP, signMap } from './cityShaders'
import { glyphMap } from './signGlyphs'
import Towers from './Towers'
import Traffic from './Traffic'
import { laneRuns, layoutTraffic } from './trafficPaths'

/** The city (#323): the towers and skyline in one instanced draw call, all the neon in one more, the traffic (#324) in a third. On the Sunrise Ride (#2769) it casts the towers' shadows. */
export default function CityDecorations({ groundFn, track, atmosphere }: BiomeDecorationsProps) {
  const extent = useMemo(() => trackExtent(track), [track])
  const layout = useMemo(() => layoutCity(track, extent), [track, extent])
  // `terrainNoise`'s city is flat out to the skyline ring
  const ground = groundFn(0, 0)
  const traffic = useMemo(() => layoutTraffic(laneRuns(track, extent * CITY_REACH, streetTowers(layout)), ground), [track, extent, layout, ground])
  const towers = useMemo(() => [...layout.towers, ...layout.skyline], [layout])
  useLayoutEffect(() => {
    const maps = [(SIGN_MAP.value = signMap(layout.signs)), (GLYPH_MAP.value = glyphMap())]
    return () => maps.forEach((map) => map.dispose())
  }, [layout])
  const sunrise = atSunrise(atmosphere)
  useLayoutEffect(() => {
    if (!sunrise) return
    const shade = setSunShade(bakeSunShade(streetTowers(layout), atmosphere.sunDirection), ground)
    return () => shade.dispose()
  }, [layout, ground, sunrise, atmosphere])

  return (
    <>
      <Towers name="city" towers={towers} signs={layout.signs} groundFn={groundFn} sunrise={sunrise} />
      <Traffic traffic={traffic} />
    </>
  )
}
