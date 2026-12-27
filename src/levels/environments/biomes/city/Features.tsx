import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import { feedbackSeconds } from '@/testing/e2eState'
import { layoutHeroTower } from './cityLayout'
import { createHighwayMaterial, highwayGeometry } from './highwayGeometry'
import { HIGHWAY, highwayPylons } from './highwayLayout'
import { createNeonMaterial } from './cityNeon'
import { stepDance } from './chainLight'
import Towers from './Towers'
import BigScreen from './BigScreen'
import { useDispose } from '../../shared/useDispose'

/**
 * The hero tower the ride winds round (#323, #871): a stepped skyscraper with lit windows, neon crowns and a lit needle;
 * the Big Screen on its east face, showing the rider live from a drone's camera (#1409); the elevated highway the
 * ride passes under (#921, #871), neon down both edges. Level 7's Grid Down (#1406) is its mechanic (`mechanics/gridDown.ts`),
 * the hero tower on its generator through it.
 */
export default function CityFeatures({ groundFn, track, atmosphere }: BiomeFeaturesProps) {
  const hero = useMemo(layoutHeroTower, [])
  // `terrainNoise`'s city is flat out to the skyline ring
  const ground = groundFn(0, 0)
  const highway = useMemo(() => highwayGeometry(HIGHWAY, highwayPylons(HIGHWAY, track), ground), [track, ground])
  const highwayMaterial = useMemo(createHighwayMaterial, [])
  // On the mains, unlike the hero tower's
  const sunrise = !!atmosphere.sunlit
  const neonMaterial = useMemo(() => createNeonMaterial({ sunrise }), [sunrise])

  useFrame((_, delta) => stepDance(feedbackSeconds(delta)))

  useDispose(neonMaterial, highwayMaterial, highway)

  return (
    <>
      <Towers name="hero" towers={hero.tiers} signs={hero.neon} groundFn={groundFn} generator sunrise={sunrise} />
      <BigScreen track={track} ground={ground} />
      <mesh geometry={highway.structure} material={highwayMaterial} />
      <mesh geometry={highway.neon} material={neonMaterial} />
    </>
  )
}
