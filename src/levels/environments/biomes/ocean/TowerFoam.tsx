import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import type { WaterlineLeg } from '@/track/supportTowers'
import { createFoamMaterial, createFoamRingGeometry } from './seaMaterials'
import StaticInstances from '../../shared/StaticInstances'
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { sceneSeconds } from '@/testing/e2eState'

/** The ring's inner edge, in leg half-thicknesses: wider than the leg, so the wash reads round a thin steel post. */
const RING_INNER = 3.5
/** Thin legs' foam is lost to the pixel well inside the sea stacks' fade. */
const FADE_NEAR = 400
const FADE_FAR = 2000

/** The sea's foam rings round every tower leg standing in it (#1748), on the sea stacks' wave clock. */
export default function TowerFoam({ legs }: { legs: readonly WaterlineLeg[] }) {
  const geometry = useMemo(() => createFoamRingGeometry(), [])
  const foam = useMemo(() => createFoamMaterial(FADE_NEAR, FADE_FAR), [])
  const matrices = useMemo(
    () => legs.map((l) => yawScaleMatrix({ x: l.x, y: 0, z: l.z }, 0, l.half * RING_INNER)),
    [legs],
  )

  useEffect(
    () => () => {
      geometry.dispose()
      foam.material.dispose()
    },
    [geometry, foam],
  )

  useFrame(({ clock }) => {
    foam.uTime.value = sceneSeconds(clock.elapsedTime)
  })

  return <StaticInstances matrices={matrices} geometry={geometry} material={foam.material} renderOrder={1} />
}
