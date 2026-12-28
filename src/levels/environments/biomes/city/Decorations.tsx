import { useLayoutEffect, useMemo } from 'react'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import { trackExtent } from '@/levels/environments/shared/trackScatter'
import { CITY_REACH, cityOf, streetTowers, type Tower } from './cityLayout'
import { bakeSunShade, setSunShade } from './sunShade'
import { GLYPH_MAP } from './cityNeon'
import { SIGN_MAP, signMap } from './cityShaders'
import { glyphMap } from './signGlyphs'
import Towers from './Towers'
import { wallsOf } from './towerMasses'
import Traffic from './Traffic'
import { laneRuns, layoutTraffic } from './trafficPaths'

const DRAW_ORDER: readonly Tower['detail'][] = ['full', 'outline', undefined]

/** The city (#323): the towers and skyline in one instanced draw call, all the neon in one more, the traffic (#324) in a third. On the Sunrise Ride (#2769) it casts the towers' shadows. */
export default function CityDecorations({ groundFn, track, atmosphere }: BiomeDecorationsProps) {
  const extent = useMemo(() => trackExtent(track), [track])
  const layout = useMemo(() => cityOf(track), [track])
  // `terrainNoise`'s city is flat out to the skyline ring
  const ground = groundFn(0, 0)
  const traffic = useMemo(() => layoutTraffic(laneRuns(track, extent * CITY_REACH, streetTowers(layout)), ground), [track, extent, layout, ground])
  // Those by the ride first: drawn first, they spare the GPU the walls behind them
  const towers = useMemo(() => [...layout.towers, ...layout.skyline].sort((a, b) => DRAW_ORDER.indexOf(a.detail) - DRAW_ORDER.indexOf(b.detail)), [layout])
  useLayoutEffect(() => {
    const maps = [(SIGN_MAP.value = signMap(layout.signs)), (GLYPH_MAP.value = glyphMap())]
    return () => maps.forEach((map) => map.dispose())
  }, [layout])
  const sunrise = !!atmosphere.sunlit
  useLayoutEffect(() => {
    if (!sunrise) return
    const shade = setSunShade(bakeSunShade(streetTowers(layout).flatMap(wallsOf), atmosphere.sunDirection), ground)
    return () => shade.dispose()
  }, [layout, ground, sunrise, atmosphere])

  return (
    <>
      <Towers name="city" towers={towers} signs={layout.signs} groundFn={groundFn} sunrise={sunrise} />
      <Traffic traffic={traffic} sunrise={sunrise} />
    </>
  )
}
