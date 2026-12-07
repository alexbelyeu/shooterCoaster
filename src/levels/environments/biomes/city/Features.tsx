import { useEffect, useMemo } from 'react'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { layoutHeroTower } from './cityLayout'
import { createHighwayMaterial, highwayGeometry } from './highwayGeometry'
import { HIGHWAY, highwayPylons } from './highwayLayout'
import { createNeonMaterial, createTowerGeometry, neonGeometry, towerMatrix, useNeonClock } from './cityNeon'
import { createTowerMaterial } from './cityShaders'
import { LANDMARK_SITE } from './config'
import BigScreen from './BigScreen'
import GridDown from './GridDown'

/**
 * The hero tower the ride winds round (#323, #871): a stepped skyscraper with lit windows, neon crowns and a lit needle;
 * the Big Screen on its east face, showing the rider live from a drone's camera (#1409); the elevated highway the
 * ride passes under (#921, #871), neon down both edges; and Grid Down when the level has it
 * (#1406), the hero tower on its generator through it.
 */
export default function CityFeatures({ groundFn, track, gridDown }: BiomeFeaturesProps) {
  const hero = useMemo(layoutHeroTower, [])
  const towerGeometry = useMemo(createTowerGeometry, [])
  // The hero tower is on its generator through Grid Down (#1406); the highway's neon is on the mains
  const towerMaterial = useMemo(() => createTowerMaterial({ generator: true }), [])
  const heroNeonMaterial = useMemo(() => createNeonMaterial({ generator: true }), [])
  const neonMaterial = useMemo(createNeonMaterial, [])
  const neon = useMemo(() => neonGeometry(hero.neon), [hero])
  const ground = groundFn(LANDMARK_SITE.x, LANDMARK_SITE.z)
  const matrices = useMemo(() => hero.tiers.map((t) => towerMatrix(t, ground)), [hero, ground])
  // `terrainNoise`'s city is flat out past the skyline
  const highway = useMemo(() => highwayGeometry(HIGHWAY, highwayPylons(HIGHWAY, track), groundFn(0, 0)), [track, groundFn])
  const highwayMaterial = useMemo(createHighwayMaterial, [])
  useNeonClock()

  useEffect(
    () => () => {
      towerGeometry.dispose()
      towerMaterial.dispose()
      heroNeonMaterial.dispose()
      neonMaterial.dispose()
      neon.dispose()
      highwayMaterial.dispose()
    },
    [towerGeometry, towerMaterial, heroNeonMaterial, neonMaterial, neon, highwayMaterial],
  )
  useEffect(
    () => () => {
      highway.structure.dispose()
      highway.neon.dispose()
    },
    [highway],
  )

  return (
    <>
      <group name="hero-tower">
        <StaticInstances matrices={matrices} geometry={towerGeometry} material={towerMaterial} />
      </group>
      <mesh name="hero-neon" geometry={neon} material={heroNeonMaterial} position-y={ground} />
      <BigScreen track={track} ground={ground} />
      <mesh geometry={highway.structure} material={highwayMaterial} />
      <mesh geometry={highway.neon} material={neonMaterial} />
      {gridDown && <GridDown track={track} />}
    </>
  )
}
