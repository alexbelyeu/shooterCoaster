import { useMemo } from 'react'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { useDispose } from '../../shared/useDispose'
import type { NeonSign, Tower } from './cityLayout'
import { createNeonMaterial, createTowerGeometry, neonGeometry, towerMatrix, useNeonClock } from './cityNeon'
import { createTowerMaterial } from './cityShaders'

interface TowersProps {
  name: string
  towers: readonly Tower[]
  signs: readonly NeonSign[]
  /** The height of the flat street they stand on. */
  ground: number
  /** On the hero tower's generator, lit through Grid Down (#1406). */
  generator?: boolean
}

/** Towers in one instanced draw call and their neon in one more (`<name>-towers`, `<name>-neon`). */
export default function Towers({ name, towers, signs, ground, generator }: TowersProps) {
  const [box, windows, glow] = useMemo(() => [createTowerGeometry(), createTowerMaterial({ generator }), createNeonMaterial({ generator })], [generator])
  const neon = useMemo(() => neonGeometry(signs), [signs])
  const matrices = useMemo(() => towers.map((t) => towerMatrix(t, ground)), [towers, ground])
  useNeonClock()
  useDispose(box, windows, glow, neon)

  return (
    <>
      <group name={`${name}-towers`}>
        <StaticInstances matrices={matrices} geometry={box} material={windows} />
      </group>
      <mesh name={`${name}-neon`} geometry={neon} material={glow} position-y={ground} />
    </>
  )
}
