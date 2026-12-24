import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { COLOR_RAMP } from './config'
import { snow } from './snow'
import StaticInstances from '../../shared/StaticInstances'
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { DRIFT_HALF_LENGTH, DRIFT_HEIGHT, createDriftGeometry, settleNearTrack } from './iceProps'
import { useDispose } from '../../shared/useDispose'

/** Prevailing wind (yaw): drifts line up with it. */
const WIND_YAW = 0.7

/** Snow drifts on flat ground beside the track. */
export default function SnowDrifts({ groundFn, track }: BiomeDecorationsProps) {
  const geometry = useMemo(() => createDriftGeometry(), [])
  const material = useMemo(
    () =>
      // the ramp's "bright snow" stop
      snow(new THREE.MeshPhongMaterial({ color: COLOR_RAMP.stops[3].color, flatShading: true })),
    [],
  )

  const matrices = useMemo(() => {
    const rng = createRng(77)
    const drifts = settleNearTrack({ groundFn, track }, {
      count: 90,
      minDist: 50,
      maxDist: 700,
      maxSlope: Math.PI / 12,
      bias: 1.5,
      scaleRange: [10, 32],
      footprint: DRIFT_HALF_LENGTH,
      height: DRIFT_HEIGHT,
      sink: 0,
      maxBury: 0.33,
      rng,
    })
    return drifts.map((d) => yawScaleMatrix(d, WIND_YAW + (rng() - 0.5) * 0.8, d.scale))
  }, [groundFn, track])

  useDispose(geometry, material)

  return <StaticInstances matrices={matrices} geometry={geometry} material={material} />
}
