import { useMemo } from 'react'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { useDispose } from '../../shared/useDispose'
import type { NeonSign, Tower } from './cityLayout'
import { createNeonMaterial, createTowerGeometry, massMatrix, neonGeometry, towerBase, useNeonClock } from './cityNeon'
import { createTowerMaterial } from './cityShaders'
import { massesOf } from './towerMasses'
import type { HeightFunction } from '@/utils/terrainNoise'

interface TowersProps {
  name: string
  towers: readonly Tower[]
  signs: readonly NeonSign[]
  groundFn: HeightFunction
  /** The hero tower: on its generator, lit through Grid Down (#1406), its neon plain trim. */
  generator?: boolean
  /** The Sunrise Ride (#2769). */
  sunrise: boolean
}

/** Towers, every box of them (`towerMasses.ts`), in one instanced draw call and their neon in one more (`<name>-towers`, `<name>-neon`), the signs on the ride's flat streets. */
export default function Towers({ name, towers, signs, groundFn, generator, sunrise }: TowersProps) {
  const [box, matrices] = useMemo(() => {
    const masses = towers.flatMap((tower) => {
      const base = towerBase(tower, groundFn)
      return massesOf(tower, generator).map((mass) => ({ mass, tower, base }))
    })
    return [createTowerGeometry(masses), masses.map(massMatrix)]
  }, [towers, groundFn, generator])
  const [windows, glow] = useMemo(() => [createTowerMaterial({ generator, sunrise }), createNeonMaterial({ generator, sunrise })], [generator, sunrise])
  const neon = useMemo(() => neonGeometry(signs, !generator), [signs, generator])
  useNeonClock()
  useDispose(box, windows, glow, neon)

  return (
    <>
      <group name={`${name}-towers`}>
        <StaticInstances matrices={matrices} geometry={box} material={windows} />
      </group>
      <mesh name={`${name}-neon`} geometry={neon} material={glow} position-y={groundFn(0, 0)} />
    </>
  )
}
