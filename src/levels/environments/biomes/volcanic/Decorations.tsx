import { useMemo, useEffect } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { roundCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { mergePainted, painted } from '../../shared/paintedParts'
import { scatterNearTrack } from '../../shared/trackScatter'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { createCalderaTerrainMaterial } from './lakeLight'

const ROCK = '#0c0a0c'
/** A shard group's footprint at scale 1, for its contact shadow. */
const SHARD_RADIUS = 16

/** Six leaning spikes, the tallest (55 high at scale 1) in the middle, each lower and further out than the last, and two boulders at their feet. */
function shardGroup(): THREE.BufferGeometry {
  const spikes = Array.from({ length: 6 }, (_, i) => {
    const h = 55 - i * 8
    const a = i * 2.4
    const x = Math.cos(a) * a
    const z = Math.sin(a) * a
    return painted(new THREE.ConeGeometry(7 - i * 0.6, h, 5, 1, true), ROCK, [x, h / 2, z], [z * 0.035 + 0.1, a, -x * 0.035])
  })
  return mergePainted([...spikes, ...[7, 4].map((r) => painted(new THREE.DodecahedronGeometry(r), ROCK, [r * 2, 6, r * 4 - 28]))])
}

export default function VolcanicDecorations({ heightFn, groundFn, track }: BiomeDecorationsProps) {
  const assets = useMemo(() => ({
    shardGeo: shardGroup(),
    // The ground's own material: the lake burns at a rock's foot and leaves its top black.
    rockMat: createCalderaTerrainMaterial(),
    poolGeo: new THREE.CircleGeometry(1, 24).scale(1, 0.8, 1).rotateX(-Math.PI / 2),
    poolMat: new THREE.MeshBasicMaterial({ color: '#e63000', transparent: true, opacity: 0.85 }),
  }), [])
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])

  const shards = useMemo(() => {
    const rng = createRng(2510)
    return scatterNearTrack({
      count: 150, track, heightFn: groundFn, minDist: 80, maxDist: 1600, maxRadius: 5000, maxSlope: Math.PI / 4, bias: 1.6, rng,
    })
      .filter((p) => Math.hypot(p.x - VOLCANO_SITE.x, p.z - VOLCANO_SITE.z) > VOLCANO.baseRadius)
      .map((p) => {
        const scale = 0.5 + rng() ** 2 * 1.3
        return { ...p, y: p.y - 5 * scale, yaw: rng() * Math.PI * 2, scale }
      })
  }, [groundFn, track])

  const pools = useMemo(() => {
    const rng = createRng(2515)
    return scatterPositions(createRng(2511), 30, 200, 4000, heightFn, Math.PI / 6).map((p) => ({ ...p, y: p.y + 5, yaw: rng() * Math.PI * 2, scale: 8 + rng() * 12 }))
  }, [heightFn])

  useContactShadows(
    useMemo(() => shards.map(({ x, z, scale }) => roundCaster(x, z, SHARD_RADIUS * scale, 0.5, 1.2)), [shards]),
  )

  return (
    <>
      <StaticInstances geometry={assets.shardGeo} material={assets.rockMat} placements={shards} />
      <StaticInstances geometry={assets.poolGeo} material={assets.poolMat} placements={pools} />
    </>
  )
}
