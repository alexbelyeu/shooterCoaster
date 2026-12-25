import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import {
  CRYSTAL_FOOTPRINT,
  SPIRE_SHARDS,
  SPLAY_SHARDS,
  type Shard,
  createClusterGeometry,
  settleNearTrack,
} from './iceProps'
import { roundCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { patchShader } from '../../shared/patchShader'
import { chainLight } from './snow'
import { useDispose } from '../../shared/useDispose'

interface ClusterPlacement {
  shards: Shard[]
  /** How deep the shards reach under the ground. */
  bury: number
  count: number
  scaleRange: [number, number]
  minDist: number
  seed: number
}

const TINTS = [0xffffff, 0xd8f6ff, 0xb8ecff, 0xe8fbff]

// Tall spires stand further back so they don't hide snowmen beside the rails.
const CLUSTERS: ClusterPlacement[] = [
  { shards: SPIRE_SHARDS, bury: 6, count: 90, scaleRange: [1.2, 2.6], minDist: 120, seed: 19 },
  { shards: SPLAY_SHARDS, bury: 4, count: 110, scaleRange: [1.2, 2.2], minDist: 70, seed: 1904 },
]

function placeClusters(site: Pick<BiomeDecorationsProps, 'groundFn' | 'track'>, { shards, bury, seed, ...placement }: ClusterPlacement) {
  const rng = createRng(seed)
  const props = settleNearTrack(site, {
    ...placement,
    height: shards[0][0],
    maxDist: 900,
    maxSlope: Math.PI / 6,
    bias: 1.8,
    footprint: CRYSTAL_FOOTPRINT,
    sink: 1,
    maxBury: 0.2,
    rng,
  })
  const matrices = props.map((p) => yawScaleMatrix(p, rng() * Math.PI * 2, p.scale))
  const colors = props.map(() => new THREE.Color(TINTS[Math.floor(rng() * TINTS.length)]))
  const shadows = props.map((p) => roundCaster(p.x, p.z, CRYSTAL_FOOTPRINT * p.scale, 0.6, 0.8))
  return { geometry: createClusterGeometry(shards, bury), matrices, colors, shadows }
}

/** Glowing cyan crystal clusters around the track. */
export default function IceCrystals({ groundFn, track }: BiomeDecorationsProps) {
  const material = useMemo(
    () =>
      patchShader(
        new THREE.MeshPhongMaterial({
          color: '#b4f4ff',
          emissive: '#1fb4d6',
          emissiveIntensity: 0.55,
          specular: '#ffffff',
          shininess: 90,
          flatShading: true,
        }),
        'ice-crystal',
        { uLit: chainLight.lit },
        {},
        { common: 'uniform float uLit;', emissivemap_fragment: 'totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(1.6, 0.25, 0.6), uLit * 0.22);' },
      ),
    [],
  )

  const clusters = useMemo(() => CLUSTERS.map((c) => placeClusters({ groundFn, track }, c)), [groundFn, track])
  useContactShadows(useMemo(() => clusters.flatMap((c) => c.shadows), [clusters]))

  useDispose(clusters, material)

  return clusters.map(({ geometry, matrices, colors }, i) => (
    <StaticInstances key={i} matrices={matrices} colors={colors} geometry={geometry} material={material} />
  ))
}
